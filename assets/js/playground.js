/* Runs code on the public Rust Playground (play.rust-lang.org) and turns its answer into
   the same response shape the local runner returns, minus the trace.
   Pure translation functions, so tools/check-challenges.js can use it from Node too. */
(function (root) {
  const API = "https://play.rust-lang.org";
  // `main` is renamed in place to an identifier of the same length, so line and column
  // numbers in rustc's output stay exactly where the user wrote them.
  const ALIAS = "_rfm";
  const TIMEOUT_EXIT = 213;
  const MAIN_RE = /^([ \t]*(?:pub(?:\([^)]*\))?[ \t]+)?(?:async[ \t]+)?fn[ \t]+)main(?=[ \t]*\()/m;
  const SUMMARY_RE = /^(warning: `\w+` \(bin|error: could not compile|For more information|Some errors have detailed)/;

  /** The code actually sent: user code with a watchdog that stops hangs after `timeoutMs`. */
  function wrap(code, timeoutMs) {
    if (!MAIN_RE.test(code) || new RegExp(`\\b${ALIAS}\\b`).test(code)) return { code, watchdog: false };
    const body = code.replace(MAIN_RE, `$1${ALIAS}`);
    const tail =
      `\nfn main() -> impl std::process::Termination { std::thread::spawn(|| { std::thread::sleep(std::time::Duration::from_millis(${timeoutMs})); std::process::exit(${TIMEOUT_EXIT}) }); ${ALIAS}() }\n`;
    return { code: body.replace(/\n?$/, "\n") + tail, watchdog: true };
  }

  function request(code, timeoutMs = 3000) {
    const w = wrap(code, timeoutMs);
    return {
      watchdog: w.watchdog,
      body: { channel: "stable", mode: "debug", edition: "2021", crateType: "bin", tests: false, backtrace: false, code: w.code },
    };
  }

  const unalias = (s) => s.replace(new RegExp(`\\b${ALIAS}\\b`, "g"), "main");

  /** Splits cargo's human output into diagnostics shaped like rustc's JSON ones. */
  function parseDiagnostics(text, nLines) {
    const out = [];
    let cur = null;
    for (const line of text.split("\n")) {
      const h = line.match(/^(error|warning)(?:\[(E\d{4})\])?: (.*)$/);
      if (h && !SUMMARY_RE.test(line)) {
        cur = { level: h[1], code: h[2] || null, message: h[3], spans: [], lines: [line] };
        out.push(cur);
        continue;
      }
      if (!cur) continue;
      if (SUMMARY_RE.test(line) || /^\s+(Compiling|Finished|Running) /.test(line)) { cur = null; continue; }
      cur.lines.push(line);
      const sp = !cur.spans.length && line.match(/^\s*--> src\/main\.rs:(\d+):(\d+)/);
      if (sp && +sp[1] <= nLines) cur.spans.push({ is_primary: true, line_start: +sp[1], line_end: +sp[1], column_start: +sp[2] });
    }
    return out.map(({ lines, ...d }) => ({ ...d, rendered: lines.join("\n").replace(/\n+$/, "") }));
  }

  /** Playground JSON → runner response. */
  function response(json, code, { watchdog, ms, timeoutMs = 3000 }) {
    const nLines = code.split("\n").length;
    if (json.error) {
      const slow = /timed out|deadline/i.test(json.error);
      return {
        compile_ok: slow, diagnostics: [], stdout: "", stderr: "", exit_code: null, timed_out: slow, run_ms: ms,
        check_ms: 0, build_ms: 0, trace: null, instrumented: false, backend: "playground",
        error: slow ? null : `Rust Playground: ${json.error}`,
        instrument_note: NOTE,
      };
    }
    const stderr = unalias(json.stderr || "");
    const runAt = stderr.search(/^\s+Running `target\//m);
    const compile_ok = runAt >= 0;
    const buildText = compile_ok ? stderr.slice(0, runAt) : stderr;
    const progStderr = compile_ok ? stderr.slice(runAt).replace(/^.*\n/, "") : "";
    const code_ = Number(((json.exitDetail || "").match(/status (\d+)/) || [])[1]);
    const exit_code = Number.isFinite(code_) ? code_ : json.success ? 0 : null;
    const timed_out = compile_ok && watchdog && exit_code === TIMEOUT_EXIT;
    const fin = buildText.match(/Finished .* in ([\d.]+)s/);
    const build_ms = fin ? Math.round(parseFloat(fin[1]) * 1000) : 0;
    return {
      compile_ok,
      diagnostics: parseDiagnostics(buildText, nLines),
      stdout: json.stdout || "",
      stderr: progStderr,
      exit_code: timed_out ? null : exit_code,
      timed_out,
      run_ms: timed_out ? timeoutMs : Math.max(0, ms - build_ms),
      check_ms: 0,
      build_ms,
      trace: null,
      instrumented: false,
      backend: "playground",
      instrument_note: NOTE,
    };
  }

  const NOTE = "Ran on the Rust Playground, which doesn't record a trace. Start the runner on this computer to see threads, locks and heap events.";

  /** Browser: run code and return a runner-shaped response. */
  async function run(code, timeoutMs = 3000) {
    const req = request(code, timeoutMs);
    const t0 = performance.now();
    const r = await fetch(API + "/execute", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req.body) });
    if (r.status === 429) throw new Error("the Rust Playground is rate limiting requests. Wait a minute and try again.");
    if (!r.ok && r.status !== 400) throw new Error(`Rust Playground answered ${r.status}`);
    const json = await r.json();
    return response(json, code, { watchdog: req.watchdog, ms: Math.round(performance.now() - t0), timeoutMs });
  }

  async function version() {
    const r = await fetch(API + "/meta/versions");
    if (!r.ok) throw new Error(`Rust Playground answered ${r.status}`);
    const j = await r.json();
    return `rustc ${j.stable.rustc.version} (${j.stable.rustc.date})`;
  }

  root.RFPlayground = { API, wrap, request, response, parseDiagnostics, run, version };
})(typeof window !== "undefined" ? window : globalThis);
