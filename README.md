# rustfn

**Rust ownership. Made visible.**

Each lab asks one question, has you predict the answer, then steps through a small program line by line:

- **Memory view:** stack frames, heap allocations and pointer arrows. Owners are orange, `&` borrows blue, `&mut` purple, `Rc`/`Arc` green, and dangling or rejected pointers red.
- **Timeline:** one lane per variable (memory labs) or per thread or task (concurrency labs), so you can see where borrows overlap or where threads block.
- **Console:** program output, plus real `rustc` diagnostics, panics and hangs for the **Broken** variants.
- **Explain:** the concept, a key takeaway, and a one-click link to run the exact code on the Rust Playground.
- **Run for real** (optional): compile and run the lab with your own `rustc` through the local runner, and get a **real trace** of threads, lock waits, channel receives and heap allocations, each tied to a source line. **Scratch** (`#/scratch`) does the same for your own code.

## Labs (45)

| Category | Labs |
| --- | --- |
| Ownership | Move semantics · Copy vs move · Clone · Drop order · Ownership and functions · Moving out of structs and Options · mem::take and mem::replace |
| Borrowing & lifetimes | Shared borrows · Borrowing into a Vec · When does a borrow end? · Dangling references · Lifetime parameters · Slices: &str and &[T] · Structs that borrow |
| Structs & traits | self, &self and &mut self · Generics and trait bounds · Trait objects: Box<dyn Trait> |
| Enums & errors | Matching moves the value · Errors as values: Result and ? · unwrap and expect · Exhaustive matching |
| Closures & iterators | What closures capture · iter, iter_mut and into_iter · Iterators are lazy · Changing a Vec while iterating |
| Smart pointers | Box and recursive types · Rc: shared ownership · RefCell: borrows checked at runtime · Reference cycles and Weak · Cell: copy in, copy out |
| Threads | Spawn and join · move closures · Arc<Mutex<T>> · mpsc channels · Deadlock · Send: Rc vs Arc · Scoped threads borrow locals · RwLock: many readers, one writer · Atomics without a lock |
| Async | Futures are lazy · Sequential await vs join! · Blocking inside async · tokio::spawn needs 'static · Holding a std Mutex across .await · select! cancels the loser |

## Run locally

It's a static site with no build step and no dependencies.

```sh
python3 -m http.server 4173
# open http://localhost:4173
```

Any static host works: GitHub Pages, Netlify, Vercel or S3. Routing is hash-based (`#/lab/move`), so no rewrites are needed.

## Real runs: the local runner (optional)

The site works without it. With it, the **Run for real** button and the **Scratch** page compile and execute code on your machine.

```sh
# once
cargo install --git https://github.com/0xnikshi/rustfn.dev rustfn-runner

rustfn-runner
# rustfn-runner listening on http://127.0.0.1:7171
#   session token: 3f9c…
# ready.
```

From a clone, use `cargo install --path runner/server`, or run it without installing: `cd runner && cargo run --release -p rustfn-runner`.

Then click **Run for real** (or the runner badge in the sidebar), and paste the **session token** into the *Connect a runner* dialog. The dialog shows the exact start command for the site you're on, with a copy button.

Needs a recent stable Rust (tested with 1.95). The first start builds the dependencies (`tokio` and the trace runtime), which takes about a minute. After that a run takes well under a second plus your program's run time.

```
rustfn-runner [--port 7171] [--allow-origin URL]... [--work-dir PATH] [--token T]
```

| Flag | Default | |
| --- | --- | --- |
| `--port` | `7171` | Always binds `127.0.0.1` |
| `--allow-origin` | `http://localhost:4173`, `http://127.0.0.1:4173` | Repeat it to allow the site from another origin, such as your deployed URL |
| `--work-dir` | `~/.cache/rustfn/work` | Cargo project and build cache reused between runs |
| `--token` | new random token on every start | Fixed token instead (at least 16 characters). Also read from `RUSTFN_TOKEN` |

### What a run does

1. **`cargo check`** on your code, unchanged. The diagnostics you see are rustc's own JSON output.
2. **Traced build.** The code is rewritten without moving any line: `std::thread` → `rustfn_rt::thread` and `std::sync` → `rustfn_rt::sync`, plus a tracking `#[global_allocator]`. `rustfn-rt` (in `runner/rt`) wraps `spawn`/`join`/`sleep`, `Mutex::lock` and `mpsc` send/recv. It records events into a preallocated lock-free ring, and gets each event's source line from `#[track_caller]`. If the traced build fails, the original code runs without a trace.
3. **Run** with a timeout (3 s by default, at most 15 s). On timeout a watchdog dumps the trace before the process exits, so a deadlock shows exactly which thread waits on which lock, held by whom, at which line.

`POST /run {"code": "...", "timeout_ms": 3000}` with `Authorization: Bearer <token>` returns diagnostics, stdout, stderr, the exit code, timings and the trace. `GET /health` needs no token. It returns the rustc version, whether the warm-up build has finished, and `authorized` (whether the token sent, if any, is right), so the site can tell "runner is down" apart from "wrong token".

**What's traced:** threads, `Mutex`, `mpsc`, and heap allocations and frees. **Not yet traced:** async tasks (tokio worker threads appear as runtime lanes), `RwLock`, `Condvar`, atomics, and `std::sync::mpsc::sync_channel`. Ownership and borrows are never traced, because they don't exist at runtime. That's what the step-through models are for.

### Security model

The runner executes arbitrary code **with your user's permissions**, just like `cargo run`. It is meant for a single person on their own machine:

- It listens on `127.0.0.1` only.
- It rejects requests whose `Host` isn't loopback, which blocks DNS rebinding.
- It rejects any `Origin` that isn't on the allow-list, so other websites you visit can't use it.
- It requires `Content-Type: application/json`, which forces a CORS preflight.
- `/run` requires the **session token**: 32 random bytes, generated on every start, compared in constant time. Even a page on an allowed origin can't run code without it. The site keeps the token in `sessionStorage`, so it lives in that one tab, and stopping the runner revokes it.
- One run at a time: a global lock and one shared work directory.

**Don't expose it to a network or run it as a shared service.** It has no sandbox.

## Deploying

- **The site:** deploy the static files anywhere. Every visitor gets an independent copy. Labs, predictions and Scratch code live in their own browser (`localStorage`), and there is no backend.
- **Real runs on a deployed site:** each visitor runs their own runner locally and starts it with `--allow-origin https://your-site.example`. The dialog fills that flag in for them. Their code never leaves their machine.
- **A hosted runner** for visitors without Rust would need a separate service. It would need:
  - a sandbox per run: a container or microVM with no network, a read-only filesystem, and CPU, memory, PID and time limits;
  - a pool of pre-warmed workers with the dependencies already compiled;
  - a job queue, per-IP rate limits and output size caps.

  The `/run` API, the bearer token and the trace format can stay the same. The dialog's **Remote runner** tab already connects to one: an address plus an access token from whoever hosts it. The bundled `rustfn-runner` is local-only: it binds `127.0.0.1` and rejects non-loopback `Host` headers, so it can't be used as a remote runner.

## How it works

Rust has no runtime trace of ownership: moves and borrows are checked at compile time and erased. So the lab views are models: each lab is a hand-written sequence of snapshots of what `rustc` and the runtime do. The code, compiler errors and program output match real Rust, and every variant has been checked against rustc 1.95 through the runner. Thread interleavings show one plausible run. **Run for real** shows the interleaving your machine actually produced.

```
index.html
assets/
  css/style.css
  js/
    app.js          router, landing page, lab home, sidebar, scratch page
    player.js       lab player: code, memory view, timeline, console, stepper
    runner.js       local runner client, setup dialog, real trace view
    crab.js         dithered crab mascot (canvas)
    highlight.js    tiny Rust syntax highlighter
    icons.js        inline SVG icons
    labs/
      _core.js      registry + step DSL
      ownership.js  borrowing.js  traits.js  patterns.js  closures.js
      smart.js  threads.js  async.js
runner/             optional local runner (Cargo workspace)
  rt/               rustfn-rt: traced thread/sync/mpsc + allocator, event ring
  server/           rustfn-runner: axum HTTP server, cargo check/build/run
```

## Adding a lab

```js
RF.lab({
  id: "my-lab", cat: "ownership", title: "My lab",
  q: "Question?", opts: ["A", "B", "C"], ans: 1, why: "…", key: "…", explain: "<p>…</p>",
  // kind: "threads" | "async"  → timeline lanes are frames instead of variables
  variants: [{
    id: "works", name: "Works", code: `fn main() { … }`,
    steps: [
      //  line  frames                                             heap
      S(2, [f("main", [v("a", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")],
        { o: "program output", n: "narration for this step" }),
    ],
  }, {
    id: "broken", name: "Broken", code: `…`,
    err: { kind: "compile" /* | panic | hang | warn | note */, lines: [4], text: `error[E0382]: …` },
    steps: [ … ],
  }],
});
```

States: variables `own rc ref mut val moved dropped end uninit bad`, frames `run block wait sleep ready done killed pending`, heap `live freed leak zombie`. Pointer targets: `"h1"` (heap), `"@name"` (a variable), with a `~` prefix for weak edges.

---

Not affiliated with the Rust Project or the Rust Foundation.
