//! rustfn-runner: a local HTTP service that compiles and runs Rust code for the
//! rustfn lab and returns real compiler diagnostics, program output and an
//! execution trace (threads, locks, channels, allocations).
//!
//! Security model: binds to 127.0.0.1 only, rejects requests whose Host header
//! isn't loopback (DNS rebinding) and whose Origin isn't allow-listed (other
//! websites). Code runs with your user's permissions — like `cargo run`.

use axum::{
    extract::{Request, State},
    http::{header, HeaderMap, HeaderValue, Method, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    path::{Path, PathBuf},
    process::Stdio,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    time::{Duration, Instant},
};
use tokio::{io::AsyncReadExt, process::Command, sync::Mutex};

const RT_LIB: &str = include_str!("../../rt/src/lib.rs");
const RT_TOML: &str = include_str!("../../rt/Cargo.toml");
const OUTPUT_CAP: usize = 64 * 1024;

struct AppState {
    work: PathBuf,
    port: u16,
    origins: Vec<String>,
    lock: Mutex<()>,
    ready: AtomicBool,
    rustc: String,
    token: String,
}

/* ------------------------------------------------------------------ args */
struct Args {
    port: u16,
    origins: Vec<String>,
    work: PathBuf,
    token: Option<String>,
}

/// 32 random bytes as hex. Reads the OS RNG; falls back to std's randomly seeded hasher keys.
fn new_token() -> String {
    let mut buf = [0u8; 32];
    let ok = std::fs::File::open("/dev/urandom").and_then(|mut f| std::io::Read::read_exact(&mut f, &mut buf)).is_ok();
    if !ok {
        use std::hash::{BuildHasher, Hasher};
        for (i, chunk) in buf.chunks_mut(8).enumerate() {
            let mut h = std::collections::hash_map::RandomState::new().build_hasher();
            h.write_usize(i);
            h.write_u128(std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0));
            h.write_u32(std::process::id());
            chunk.copy_from_slice(&h.finish().to_le_bytes());
        }
    }
    buf.iter().map(|b| format!("{b:02x}")).collect()
}

/// Constant-time comparison so the token can't be guessed byte by byte from timings.
fn token_eq(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn parse_args() -> Args {
    let mut port = 7171;
    let mut origins = vec![
        "http://localhost:4173".to_string(),
        "http://127.0.0.1:4173".to_string(),
        "https://rustfn.dev".to_string(),
    ];
    let home = std::env::var_os("HOME").map(PathBuf::from).unwrap_or_else(std::env::temp_dir);
    let mut work = home.join(".cache").join("rustfn").join("work");
    let mut token = std::env::var("RUSTFN_TOKEN").ok().filter(|t| !t.is_empty());
    let mut it = std::env::args().skip(1);
    while let Some(a) = it.next() {
        match a.as_str() {
            "--port" => port = it.next().and_then(|v| v.parse().ok()).expect("--port <number>"),
            "--allow-origin" => origins.push(it.next().expect("--allow-origin <origin>").trim_end_matches('/').to_string()),
            "--work-dir" => work = PathBuf::from(it.next().expect("--work-dir <path>")),
            "--token" => token = Some(it.next().expect("--token <string>")),
            "-h" | "--help" => {
                println!(
                    "rustfn-runner — compile and trace Rust code for the rustfn lab\n\n\
                     USAGE: rustfn-runner [--port 7171] [--allow-origin URL]... [--work-dir PATH] [--token T]\n\n\
                     Allowed origins by default: http://localhost:4173, http://127.0.0.1:4173, https://rustfn.dev\n\
                     A new session token is generated on every start unless --token or RUSTFN_TOKEN is set.\n\
                     Paste it into the site's runner dialog. Stopping the runner revokes it."
                );
                std::process::exit(0);
            }
            other => {
                eprintln!("unknown argument: {other} (try --help)");
                std::process::exit(2);
            }
        }
    }
    if let Some(t) = &token {
        if t.len() < 16 {
            eprintln!("--token / RUSTFN_TOKEN must be at least 16 characters");
            std::process::exit(2);
        }
    }
    Args { port, origins, work, token }
}

/* ------------------------------------------------------------------ sandbox project */
fn write_project(work: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(work.join("src"))?;
    std::fs::create_dir_all(work.join("rt/src"))?;
    std::fs::write(
        work.join("Cargo.toml"),
        "[package]\nname = \"rustfn\"\nversion = \"0.1.0\"\nedition = \"2021\"\n\n\
         [dependencies]\ntokio = { version = \"1\", features = [\"full\"] }\nrustfn-rt = { path = \"rt\" }\n\n\
         [workspace]\n",
    )?;
    std::fs::write(work.join("rt/Cargo.toml"), RT_TOML)?;
    std::fs::write(work.join("rt/src/lib.rs"), RT_LIB)?;
    // always reset: a leftover (possibly broken) program would fail the warm-up build
    std::fs::write(work.join("src/main.rs"), "fn main() {\n    println!(\"hello from rustfn\");\n}\n")?;
    Ok(())
}

/// Replace `from` with `to` where it appears as a whole path segment.
fn replace_path(src: &str, from: &str, to: &str) -> String {
    let ident = |c: char| c.is_alphanumeric() || c == '_';
    let mut out = String::with_capacity(src.len() + 64);
    let mut rest = src;
    while let Some(i) = rest.find(from) {
        let before = rest[..i].chars().next_back();
        let after = rest[i + from.len()..].chars().next();
        out.push_str(&rest[..i]);
        if before.map_or(true, |c| !ident(c)) && after.map_or(true, |c| !ident(c)) {
            out.push_str(to);
        } else {
            out.push_str(from);
        }
        rest = &rest[i + from.len()..];
    }
    out.push_str(rest);
    out
}

/// Line-preserving instrumentation. Returns None if there's no `fn main`.
fn instrument(code: &str) -> Option<String> {
    let s = replace_path(code, "std::thread", "rustfn_rt::thread");
    let s = replace_path(&s, "std::sync", "rustfn_rt::sync");
    // rename the first `fn main(` / `fn main (`
    let bytes = s.as_bytes();
    let mut search = 0;
    let pos = loop {
        let i = s[search..].find("fn main")? + search;
        let before_ok = i == 0 || !(bytes[i - 1].is_ascii_alphanumeric() || bytes[i - 1] == b'_');
        let after = s[i + 7..].trim_start();
        if before_ok && after.starts_with('(') {
            break i;
        }
        search = i + 7;
    };
    let mut out = String::with_capacity(s.len() + 256);
    out.push_str(&s[..pos]);
    out.push_str("fn __rustfn_user_main");
    out.push_str(&s[pos + 7..]);
    if !out.ends_with('\n') {
        out.push('\n');
    }
    out.push_str(
        "#[global_allocator] static __RUSTFN_ALLOC: rustfn_rt::alloc::Tracker = rustfn_rt::alloc::Tracker;\n\
         fn main() -> std::process::ExitCode { rustfn_rt::run(__rustfn_user_main) }\n",
    );
    Some(out)
}

/* ------------------------------------------------------------------ cargo */
#[derive(Serialize, Clone)]
struct Span {
    line_start: u64,
    line_end: u64,
    col_start: u64,
    col_end: u64,
    is_primary: bool,
    label: Option<String>,
}

#[derive(Serialize, Clone)]
struct Diagnostic {
    level: String,
    code: Option<String>,
    message: String,
    rendered: String,
    spans: Vec<Span>,
}

struct CargoResult {
    success: bool,
    diagnostics: Vec<Diagnostic>,
    stderr_tail: String,
}

async fn cargo(work: &Path, sub: &str) -> std::io::Result<CargoResult> {
    let out = Command::new("cargo")
        .args([sub, "--message-format=json", "--color", "never"])
        .current_dir(work)
        .env("CARGO_TERM_COLOR", "never")
        .stdin(Stdio::null())
        .output()
        .await?;
    let mut diagnostics = Vec::new();
    let mut success = out.status.success();
    for line in String::from_utf8_lossy(&out.stdout).lines() {
        let Ok(v) = serde_json::from_str::<Value>(line) else { continue };
        match v["reason"].as_str() {
            Some("compiler-message") => {
                if v["target"]["name"].as_str() != Some("rustfn") || v["package_id"].as_str().map_or(false, |p| p.contains("rustfn-rt")) {
                    continue;
                }
                let m = &v["message"];
                let message = m["message"].as_str().unwrap_or_default().to_string();
                if m["level"].as_str() == Some("failure-note") || message.starts_with("aborting due to") || message.ends_with("emitted") {
                    continue;
                }
                let spans = m["spans"]
                    .as_array()
                    .map(|a| {
                        a.iter()
                            .filter(|s| s["file_name"].as_str() == Some("src/main.rs"))
                            .map(|s| Span {
                                line_start: s["line_start"].as_u64().unwrap_or(0),
                                line_end: s["line_end"].as_u64().unwrap_or(0),
                                col_start: s["column_start"].as_u64().unwrap_or(0),
                                col_end: s["column_end"].as_u64().unwrap_or(0),
                                is_primary: s["is_primary"].as_bool().unwrap_or(false),
                                label: s["label"].as_str().map(String::from),
                            })
                            .collect()
                    })
                    .unwrap_or_default();
                diagnostics.push(Diagnostic {
                    level: m["level"].as_str().unwrap_or("error").to_string(),
                    code: m["code"]["code"].as_str().map(String::from),
                    message,
                    rendered: m["rendered"].as_str().unwrap_or_default().trim_end().to_string(),
                    spans,
                });
            }
            Some("build-finished") => success = v["success"].as_bool().unwrap_or(success),
            _ => {}
        }
    }
    let err = String::from_utf8_lossy(&out.stderr);
    let stderr_tail = err.lines().rev().take(12).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join("\n");
    Ok(CargoResult { success, diagnostics, stderr_tail })
}

/* ------------------------------------------------------------------ run */
#[derive(Deserialize)]
struct RunReq {
    code: String,
    timeout_ms: Option<u64>,
}

#[derive(Serialize, Default)]
struct RunResp {
    phase: &'static str,
    compile_ok: bool,
    diagnostics: Vec<Diagnostic>,
    instrumented: bool,
    instrument_note: Option<String>,
    stdout: String,
    stderr: String,
    exit_code: Option<i32>,
    timed_out: bool,
    check_ms: u64,
    build_ms: u64,
    run_ms: u64,
    trace: Option<Value>,
    error: Option<String>,
}

fn cap(mut s: String) -> String {
    if s.len() > OUTPUT_CAP {
        let mut cut = OUTPUT_CAP;
        while !s.is_char_boundary(cut) {
            cut -= 1;
        }
        s.truncate(cut);
        s.push_str("\n… output truncated");
    }
    s
}

async fn read_all<R: tokio::io::AsyncRead + Unpin>(mut r: R) -> String {
    let mut buf = Vec::new();
    let mut chunk = [0u8; 8192];
    loop {
        match r.read(&mut chunk).await {
            Ok(0) | Err(_) => break,
            Ok(n) => {
                if buf.len() < OUTPUT_CAP + 1024 {
                    buf.extend_from_slice(&chunk[..n]);
                }
            }
        }
    }
    cap(String::from_utf8_lossy(&buf).into_owned())
}

async fn run_handler(State(st): State<Arc<AppState>>, Json(req): Json<RunReq>) -> Response {
    if req.code.len() > 200_000 {
        return (StatusCode::PAYLOAD_TOO_LARGE, "code too large").into_response();
    }
    let _guard = st.lock.lock().await;
    let mut resp = RunResp { phase: "check", ..Default::default() };
    match do_run(&st, &req, &mut resp).await {
        Ok(()) => {}
        Err(e) => resp.error = Some(e.to_string()),
    }
    Json(resp).into_response()
}

async fn do_run(st: &AppState, req: &RunReq, resp: &mut RunResp) -> std::io::Result<()> {
    let work = &st.work;
    let main = work.join("src/main.rs");
    let timeout = req.timeout_ms.unwrap_or(3000).clamp(200, 15_000);

    // 1. check the code exactly as written → real diagnostics
    std::fs::write(&main, &req.code)?;
    let t = Instant::now();
    let check = cargo(work, "check").await?;
    resp.check_ms = t.elapsed().as_millis() as u64;
    resp.diagnostics = check.diagnostics.clone();
    if !check.success {
        resp.compile_ok = false;
        if resp.diagnostics.is_empty() {
            resp.error = Some(check.stderr_tail);
        }
        return Ok(());
    }
    resp.compile_ok = true;

    // 2. build the instrumented copy; fall back to the original
    let t = Instant::now();
    let mut instrumented = false;
    if let Some(code) = instrument(&req.code) {
        std::fs::write(&main, code)?;
        let b = cargo(work, "build").await?;
        if b.success {
            instrumented = true;
        } else {
            let first = b.diagnostics.iter().find(|d| d.level == "error").map(|d| d.message.clone()).unwrap_or_default();
            resp.instrument_note = Some(format!("this code uses an API the tracer doesn't wrap yet ({first}); ran it without a trace"));
        }
    } else {
        resp.instrument_note = Some("no `fn main` found; ran without a trace".into());
    }
    if !instrumented {
        std::fs::write(&main, &req.code)?;
        let b = cargo(work, "build").await?;
        if !b.success {
            resp.error = Some(format!("build failed after a successful check:\n{}", b.stderr_tail));
            return Ok(());
        }
    }
    resp.build_ms = t.elapsed().as_millis() as u64;
    resp.instrumented = instrumented;
    resp.phase = "run";

    // 3. run with a watchdog
    let trace_path = work.join("trace.json");
    let _ = std::fs::remove_file(&trace_path);
    let bin = work.join("target/debug").join(if cfg!(windows) { "rustfn.exe" } else { "rustfn" });
    let t = Instant::now();
    let mut child = Command::new(&bin)
        .current_dir(work)
        .env("RUSTFN_TRACE", &trace_path)
        .env("RUSTFN_TIMEOUT_MS", timeout.to_string())
        .env("RUST_BACKTRACE", "0")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()?;
    let out_task = tokio::spawn(read_all(child.stdout.take().unwrap()));
    let err_task = tokio::spawn(read_all(child.stderr.take().unwrap()));
    let status = match tokio::time::timeout(Duration::from_millis(timeout + 5000), child.wait()).await {
        Ok(s) => s.ok(),
        Err(_) => {
            let _ = child.kill().await;
            resp.timed_out = true;
            None
        }
    };
    resp.run_ms = t.elapsed().as_millis() as u64;
    resp.stdout = out_task.await.unwrap_or_default();
    resp.stderr = err_task.await.unwrap_or_default();
    resp.exit_code = status.and_then(|s| s.code());
    if resp.exit_code == Some(124) && instrumented {
        resp.timed_out = true;
    }
    if let Ok(text) = std::fs::read_to_string(&trace_path) {
        resp.trace = serde_json::from_str(&text).ok();
    }
    Ok(())
}

/* ------------------------------------------------------------------ http */
fn bearer(headers: &HeaderMap) -> Option<&str> {
    headers.get(header::AUTHORIZATION)?.to_str().ok()?.strip_prefix("Bearer ").map(str::trim)
}

/// Open, so the site can tell "runner is up" apart from "token is wrong".
async fn health(State(st): State<Arc<AppState>>, headers: HeaderMap) -> Json<Value> {
    let authorized = bearer(&headers).is_some_and(|t| token_eq(t, &st.token));
    Json(serde_json::json!({
        "name": "rustfn-runner",
        "version": env!("CARGO_PKG_VERSION"),
        "rustc": st.rustc,
        "ready": st.ready.load(Ordering::SeqCst),
        "auth": "token",
        "authorized": authorized,
    }))
}

fn cors(headers: &mut HeaderMap, origin: &str) {
    if let Ok(v) = HeaderValue::from_str(origin) {
        headers.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, v);
    }
    headers.insert(header::ACCESS_CONTROL_ALLOW_METHODS, HeaderValue::from_static("GET, POST, OPTIONS"));
    headers.insert(header::ACCESS_CONTROL_ALLOW_HEADERS, HeaderValue::from_static("content-type, authorization"));
    headers.insert(header::VARY, HeaderValue::from_static("Origin"));
    headers.insert("access-control-allow-private-network", HeaderValue::from_static("true"));
}

async fn guard(State(st): State<Arc<AppState>>, req: Request, next: Next) -> Response {
    let host = req.headers().get(header::HOST).and_then(|h| h.to_str().ok()).unwrap_or("");
    let port = st.port;
    let host_ok = [format!("127.0.0.1:{port}"), format!("localhost:{port}"), format!("[::1]:{port}")].iter().any(|h| h == host);
    if !host_ok {
        return (StatusCode::FORBIDDEN, "rustfn-runner: bad Host header").into_response();
    }
    let origin = req.headers().get(header::ORIGIN).and_then(|o| o.to_str().ok()).map(String::from);
    if let Some(o) = &origin {
        if !st.origins.iter().any(|a| a == o) {
            eprintln!("rejected request from origin {o} (restart with --allow-origin {o} to allow it)");
            return (StatusCode::FORBIDDEN, format!("rustfn-runner: origin {o} is not allowed; restart with --allow-origin {o}")).into_response();
        }
    }
    let mut resp = if req.method() == Method::OPTIONS {
        StatusCode::NO_CONTENT.into_response()
    } else if req.uri().path() != "/health" && !bearer(req.headers()).is_some_and(|t| token_eq(t, &st.token)) {
        (StatusCode::UNAUTHORIZED, "rustfn-runner: missing or wrong session token; copy it from the runner's terminal").into_response()
    } else {
        next.run(req).await
    };
    if let Some(o) = origin {
        cors(resp.headers_mut(), &o);
    }
    resp
}

#[tokio::main]
async fn main() {
    let args = parse_args();
    if let Err(e) = write_project(&args.work) {
        eprintln!("could not create work dir {}: {e}", args.work.display());
        std::process::exit(1);
    }
    let rustc = std::process::Command::new("rustc")
        .arg("--version")
        .output()
        .ok()
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .unwrap_or_else(|| "rustc not found".into());
    let st = Arc::new(AppState {
        work: args.work.clone(),
        port: args.port,
        origins: args.origins.clone(),
        lock: Mutex::new(()),
        ready: AtomicBool::new(false),
        rustc: rustc.clone(),
        token: args.token.clone().unwrap_or_else(new_token),
    });

    // warm up: compile tokio + rustfn-rt once so the first real run is fast
    {
        let st = st.clone();
        tokio::spawn(async move {
            let _g = st.lock.lock().await;
            eprintln!("warming up: building dependencies in {} (first time can take a minute)…", st.work.display());
            match cargo(&st.work, "build").await {
                Ok(r) if r.success => eprintln!("ready."),
                Ok(r) => eprintln!("warm-up build failed:\n{}", r.stderr_tail),
                Err(e) => eprintln!("warm-up failed: {e} (is cargo on PATH?)"),
            }
            st.ready.store(true, Ordering::SeqCst);
        });
    }

    let app = Router::new()
        .route("/health", get(health))
        .route("/run", post(run_handler))
        .layer(middleware::from_fn_with_state(st.clone(), guard))
        .with_state(st.clone());

    let addr = std::net::SocketAddr::from(([127, 0, 0, 1], args.port));
    let listener = match tokio::net::TcpListener::bind(addr).await {
        Ok(l) => l,
        Err(e) => {
            eprintln!("could not listen on {addr}: {e}");
            std::process::exit(1);
        }
    };
    eprintln!("rustfn-runner listening on http://{addr}  ({rustc})");
    eprintln!("allowed origins: {}", args.origins.join(", "));
    eprintln!();
    eprintln!("  session token: {}", st.token);
    eprintln!("  paste it into the rustfn runner dialog. stopping the runner revokes it.");
    eprintln!("  only run code you trust: it runs with your user's permissions.");
    eprintln!();
    axum::serve(listener, app).await.unwrap();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokens() {
        let a = new_token();
        assert_eq!(a.len(), 64);
        assert_ne!(a, new_token());
        assert!(token_eq(&a, &a.clone()));
        assert!(!token_eq(&a, &a[..63]));
        assert!(!token_eq(&a, &new_token()));
    }

    #[test]
    fn instrument_preserves_lines() {
        let src = "use std::sync::{Arc, Mutex};\nuse std::thread;\n\nfn main() {\n    thread::sleep(std::time::Duration::from_millis(1));\n}\n";
        let out = instrument(src).unwrap();
        assert!(out.contains("use rustfn_rt::sync::{Arc, Mutex};"));
        assert!(out.contains("use rustfn_rt::thread;"));
        assert!(out.contains("fn __rustfn_user_main() {"));
        assert_eq!(src.lines().count(), out.lines().count() - 2);
    }

    #[test]
    fn replace_path_respects_boundaries() {
        assert_eq!(replace_path("std::thread_local!", "std::thread", "x"), "std::thread_local!");
        assert_eq!(replace_path("mystd::thread", "std::thread", "x"), "mystd::thread");
        assert_eq!(replace_path("::std::thread::sleep", "std::thread", "x"), "::x::sleep");
    }
}
