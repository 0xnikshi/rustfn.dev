<div align="center">

<img src="docs/crab.gif" width="240" alt="rustfn's dithered crab mascot, waving its claws">

# rustfn

### Rust, made visible.

Step through Rust programs line by line and watch values move, borrows end, memory get freed<br>
and threads wait on locks: ownership, lifetimes, traits, threads, async and memory layout.<br>
Then fix broken programs yourself, graded by the real compiler, right in your browser. Nothing to install.

[**Open the lab →**](https://rustfn.dev/) &nbsp;·&nbsp;
[Learning paths](https://rustfn.dev/#/paths) &nbsp;·&nbsp;
[Challenges](https://rustfn.dev/#/challenges) &nbsp;·&nbsp;
[Run it locally](#run-it-locally) &nbsp;·&nbsp;
[Real runs](#real-runs)

<br>

![180 labs](https://img.shields.io/badge/labs-180-f46a2a?style=flat-square)
![19 challenges](https://img.shields.io/badge/challenges-19-f46a2a?style=flat-square)
![checked against real rustc](https://img.shields.io/badge/checked%20against-rustc%201.95%20%2B%20stable-1f1f23?style=flat-square&logo=rust)
![no install](https://img.shields.io/badge/real%20runs-no%20install-4fc98f?style=flat-square)
![no build step](https://img.shields.io/badge/build%20step-none-1f1f23?style=flat-square)
![no dependencies](https://img.shields.io/badge/dependencies-0-1f1f23?style=flat-square)

<br>

<img src="docs/screenshots/lab.png" alt="A lab: pushing to a Vec reallocates its buffer and leaves the reference dangling, so rustc rejects it with E0502" width="100%">

</div>

<br>

## Why

Most of what makes Rust hard is invisible. Who owns a value, how long a borrow lives, which `impl` a call reaches, how big a type is, why a thread is stuck, what a future holds across an `.await`: none of it is on the screen, and the compiler explains it in text.

rustfn draws it. Every lab is a tiny program with one question. **Predict** the answer, **step** through the program, then switch to the variant that **breaks**: one that fails to compile, panics, deadlocks or never exits. At every line you see:

<table>
<tr>
<td width="25%" valign="top"><b>Memory</b><br><sub>Stack frames, heap allocations and pointer arrows. Owners in orange, <code>&amp;</code> in blue, <code>&amp;mut</code> in purple, <code>Rc</code>/<code>Arc</code> in green, dangling in red.</sub></td>
<td width="25%" valign="top"><b>Timeline</b><br><sub>One lane per variable, or per thread or task, so you can see exactly where two borrows overlap or where a thread blocks.</sub></td>
<td width="25%" valign="top"><b>Console</b><br><sub>Program output plus the real <code>rustc</code> diagnostics, panics and hangs for each broken variant.</sub></td>
<td width="25%" valign="top"><b>Explain</b><br><sub>The concept, the one-line takeaway, and a link that opens the exact code in the Rust Playground.</sub></td>
</tr>
</table>

<img src="docs/screenshots/threads.png" alt="The deadlock lab: main holds lock A and waits for B while thread #1 holds B and waits for A" width="100%">

## Labs

180 labs in 11 categories, from `let mut` to `select!` cancellation, what your types look like in memory and what `unsafe` really promises.

| | Category | Labs |
| :-: | --- | --- |
| 🌱 | **Foundations** | Mutability and shadowing · `String`, `&str` and UTF-8 · `HashMap` and the entry API · `macro_rules!` · Integer overflow: checked, wrapping, saturating · `const` vs `static` · Joining strings: `+`, `push_str` and `format!` · Blocks are expressions · Arrays vs `Vec` · `loop`, `break` values and labels · Tuples and destructuring · Ranges: `..`, `..=`, `rev` and `step_by` · Modules and privacy: `pub` and private fields · `HashSet`, `BTreeMap` and iteration order · `assert!`, `assert_eq!` and `debug_assert!` |
| 📦 | **Ownership** | Move semantics · Copy vs move · Clone · Drop order · Ownership and functions · Moving out of structs and Options · `mem::take` and `mem::replace` · A panic still runs `Drop` · Struct update syntax: `..base` moves fields · Moving a `String` out of a Vec by index · Moved in a previous loop iteration · Assigning drops the old value |
| 🔗 | **Borrowing & lifetimes** | Shared borrows · Borrowing into a Vec · When does a borrow end? · Dangling references · Lifetime parameters · Slices: `&str` and `&[T]` · Structs that borrow · Lifetime elision · `'static`: two meanings · Reborrowing `&mut` · Two-phase borrows · When the borrow checker is too strict · Borrowing two fields at once · Returning iterators that borrow: `+ '_` · Self-referential structs · Changing what's inside an `Option` · No aliasing `&mut` |
| 🧩 | **Structs & traits** | `self`, `&self` and `&mut self` · Generics and trait bounds · Trait objects: `Box<dyn Trait>` · Deref coercion · Implementing `Iterator` · Associated types vs generic parameters · `PhantomData` and typestate · Which traits can be `dyn`? · Operator overloading: `impl Add` · `derive`: `Debug`, `Clone`, `PartialEq`, `Eq`, `Hash` · `From`, `Into` and `TryFrom` · `AsRef` and `Borrow` · The orphan rule and newtypes · `dyn Any` · Default methods and supertraits · Blanket impls · `Display` vs `Debug` · Sorting floats: `PartialOrd` vs `Ord` · `impl Trait` in arguments vs generics · `IntoIterator` for your own type · `Sized` and `?Sized` · The builder pattern · `derive(Ord)`: fields compare in order · Named, tuple and unit structs, and newtypes · Fully qualified syntax: `<Type as Trait>::name` |
| 🔀 | **Enums & errors** | Matching moves the value · Errors as values: `Result` and `?` · `unwrap` and `expect` · Exhaustive matching · How `?` converts errors: `From` · Matching by reference · `let-else`, `@` bindings and guards · `Box<dyn Error>` · Slice patterns · `Option` and `Result` combinators · `while let` and `matches!` · Enums as state machines · `main` can return `Result` · Error chains and `source()` · `transpose` and `flatten` · A recursive enum: evaluating an expression tree · Refutable vs irrefutable patterns · The never type `!` |
| 🔁 | **Closures & iterators** | What closures capture · `iter`, `iter_mut` and `into_iter` · Iterators are lazy · Changing a Vec while iterating · `Fn`, `FnMut` and `FnOnce` · Returning closures · `collect()` into `Result` · `sort_by_key` and borrowed keys · Iterator chains: `map`, `filter_map`, `fold` · Closures that take references: `for<'a>` · `windows`, `chunks` and `zip` · `partition` and `unzip` · `take_while`, `skip_while` and `scan` · `flatten` and `flat_map` · Function pointers vs closures: `fn(i32) -> i32` |
| 🧱 | **Smart pointers** | `Box` and recursive types · `Rc` · `RefCell` · Reference cycles and `Weak` · `Cell` · Clone-on-write with `Rc::make_mut` · A linked list with `Box` and `Option::take` · Your own smart pointer: `Deref` and `DerefMut` · Storing callbacks: `Vec<Box<dyn FnMut>>` · Graphs as indices into a Vec · Cloning a `Box<dyn Trait>` |
| 🧵 | **Threads** | Spawn and join · `move` closures · `Arc<Mutex<T>>` · `mpsc` channels · Deadlock · `Send`: `Rc` vs `Arc` · Scoped threads · `RwLock` · Atomics · `Condvar` · Mutex poisoning · `OnceLock` and `LazyLock` · Bounded channels: `sync_channel` · `thread_local!` · `Barrier` · A tiny thread pool · Getting the value back: `Arc::try_unwrap` · When a spawned thread panics · A lock guard that lives too long · Splitting work with `chunks_mut` · Acquire and Release · `park` and `unpark` |
| ⏱️ | **Async** | Futures are lazy · Sequential `.await` vs `join!` · Blocking inside async · `tokio::spawn` needs `'static` · A std `Mutex` across `.await` · `select!` cancels the loser · Build a tiny executor: poll and `Waker` · `async fn` in traits · `tokio::mpsc` channels · `JoinSet` · `tokio::sync::Mutex` · `tokio::time::timeout` · Recursive `async fn` and `Box::pin` · `oneshot`: one reply · `broadcast`: every receiver gets every message · `Semaphore`: at most N at a time · `async` vs `async move` blocks · `watch`: only the latest value |
| 🔬 | **Under the hood** | Size, alignment and padding · `Option<Box<T>>` costs nothing · Fat pointers: `&str` and `&[T]` · How a `Vec` grows · Generics are copied, `dyn` is looked up · `Cow` · Leaking is safe: `mem::forget` and `Box::leak` · An async fn is a state machine · `Pin` · How big is an enum? · `String`, `&str`, `Box<str>`, `Rc<str>` and `Arc<str>` · Zero-sized types · Drop flags · `as` casts: truncate, sign-extend, saturate · A closure is a struct · `Vec<Vec<T>>` vs one flat Vec · Byte order · Inside an `Rc` |
| ⚠️ | **Unsafe Rust** | Raw pointers: `*const T` and `*mut T` · `split_at_mut`: two `&mut` from one slice · `UnsafeCell` · `Send` and `Sync`: `unsafe impl` · Calling C: `extern "C"` and `CString` · `MaybeUninit` · `Box::into_raw` and `from_raw` · `transmute` and its safe replacements · `static mut` and what to use instead |

**Where to start:** follow a [learning path](https://rustfn.dev/#/paths). Each one is an ordered route through labs from several categories, and every lab in it shows where you are and links to the next:

| Path | Level | Labs |
|---|---|---|
| [New to Rust](https://rustfn.dev/#/paths/new-to-rust) | Beginner | 19 |
| [Ownership and borrowing in depth](https://rustfn.dev/#/paths/ownership-in-depth) | Intermediate | 17 |
| [Concurrency: threads to async](https://rustfn.dev/#/paths/concurrency) | Intermediate | 18 |
| [Memory under the hood](https://rustfn.dev/#/paths/memory) | Advanced | 17 |

Or browse by category in the sidebar: each lab stands on its own.

Every step is a link: `#/lab/<lab>/<variant>/<step>`, for example [`#/lab/deadlock/broken/5`](https://rustfn.dev/#/lab/deadlock/broken/5).

## Challenges

Reading about Rust is one thing; writing code the compiler accepts is another. 19 challenges in 3 tracks, each a real program you edit in the browser:

| Track | | What you do |
| --- | :-: | --- |
| **Fix the borrow checker** | 7 | rustc rejects the program. Make the smallest idiomatic change that compiles and prints the right output, without reaching for `.clone()`. |
| **Concurrency bugs** | 6 | Programs that hang, deadlock or won't compile across threads and tasks. Make them finish with the right result. |
| **Implement it** | 6 | Fill in the `todo!()`s and pick the right ownership for each signature, so `main`'s checks pass. |

Press **Check** and your code is compiled and run by the real `rustc` ([on the Rust Playground by default](#real-runs)), then graded:

```
✓ No .clone()      ✓ Compiles      ✓ No compiler warnings
✓ Finishes without hanging     ✓ Exits cleanly (no panic)     ✓ Prints the expected output
```

Each challenge has graduated hints, a reference solution and a link to the lab that teaches the idea. Progress is saved in your browser.

<img src="docs/screenshots/challenges.png" alt="The challenges page with a list of challenges, the prompt, rules and an editor" width="100%">

## Run it locally

A static site with no build step and no dependencies:

```sh
git clone https://github.com/0xnikshi/rustfn.dev && cd rustfn.dev
python3 -m http.server 4173
# open http://localhost:4173
```

Any static host works (GitHub Pages, Netlify, Vercel, S3). Routes are hash-based, so no rewrites are needed. On GitHub Pages, keep the `.nojekyll` file: Jekyll would otherwise drop `assets/js/labs/_core.js`.

## Real runs

**Run for real**, **Scratch** and challenge **Check** compile and run code with the real compiler. Pick where in the sidebar's runner badge:

| | Rust Playground *(default)* | Local runner | Remote runner |
| --- | :-: | :-: | :-: |
| Install | nothing | `cargo install` | nothing |
| Real compiler errors, output, panics | ✓ | ✓ | ✓ |
| Hangs and deadlocks stopped after 3 s | ✓ | ✓ | ✓ |
| Grades challenges | ✓ | ✓ | ✓ |
| Real trace: threads, locks, heap | | ✓ | ✓ |
| Where your code goes | [play.rust-lang.org](https://play.rust-lang.org) | stays on your machine | the host you choose |

**The Playground** is the public service behind the Rust Book's *Run* buttons. rustfn sends your code there only when you press Run or Check. To keep line numbers exact while still catching hangs, `main` is renamed in place to a same-length name and a small wrapper is appended that stops the program after the timeout (see [`assets/js/playground.js`](assets/js/playground.js)). It's a shared community resource, so please be kind to it.

### The local runner

```sh
cargo install --git https://github.com/0xnikshi/rustfn.dev rustfn-runner
rustfn-runner
#   rustfn-runner listening on http://127.0.0.1:7171
#   session token: 3f9c…
#   ready.
```

Click the runner badge in the sidebar and paste the session token. The *Connect a runner* dialog shows the exact start command for the site you're on, with a copy button. Needs a recent stable Rust (tested with 1.95). The first start builds `tokio` and the trace runtime once, in about a minute.

A real run gives you rustc's own diagnostics and a **real trace**: one lane per thread with lock waits, joins, sleeps and channel receives, which mutex each thread holds, every heap allocation, and each event tied to its source line. On a deadlock the runner stops the program and names the cycle: *main → thread #1 → main*.

<details>
<summary><b>Flags</b></summary>

<br>

```
rustfn-runner [--port 7171] [--allow-origin URL]... [--work-dir PATH] [--token T]
```

| Flag | Default | |
| --- | --- | --- |
| `--port` | `7171` | Always binds `127.0.0.1` |
| `--allow-origin` | `http://localhost:4173`, `http://127.0.0.1:4173`, `https://rustfn.dev` | Repeat to allow other origins, such as your own deployment: `--allow-origin https://you.github.io` |
| `--work-dir` | `~/.cache/rustfn/work` | Cargo project and build cache reused between runs |
| `--token` | new random token on every start | Fixed token instead (16+ characters). Also read from `RUSTFN_TOKEN` |

From a clone you can also use `cargo install --path runner/server`, or `cd runner && cargo run --release -p rustfn-runner`.

</details>

<details>
<summary><b>How a run is traced</b></summary>

<br>

1. **`cargo check`** on your code, unchanged. Diagnostics are rustc's own JSON output.
2. **Traced build.** The code is rewritten without moving a single line: `std::thread` → `rustfn_rt::thread` and `std::sync` → `rustfn_rt::sync`, plus a tracking `#[global_allocator]`. `rustfn-rt` wraps `spawn`/`join`/`sleep`, `Mutex::lock` and `mpsc` send/recv, records events into a preallocated lock-free ring, and gets each event's line from `#[track_caller]`. If the traced build fails, the original code runs untraced.
3. **Run** with a timeout (3 s by default, 15 s max). On timeout a watchdog dumps the trace before exiting, so a hang still shows who waits on what.

`POST /run {"code", "timeout_ms"}` with `Authorization: Bearer <token>` returns diagnostics, stdout, stderr, exit code, timings and the trace. `GET /health` is open and reports the rustc version, readiness and whether the token sent is valid.

**Traced:** threads, `Mutex`, `mpsc`, heap allocations. **Not yet:** async tasks (tokio workers show as runtime lanes), `RwLock`, `Condvar`, atomics, `sync_channel`. Ownership and borrows are never traced: they don't exist at runtime. That's what the step-through models are for.

</details>

<details>
<summary><b>Security model</b></summary>

<br>

The runner executes arbitrary code **with your user's permissions**, like `cargo run`. It's built for one person on their own machine:

- listens on `127.0.0.1` only, and rejects non-loopback `Host` headers (DNS rebinding);
- rejects any `Origin` not on the allow-list, so other sites you visit can't use it;
- requires `Content-Type: application/json`, which forces a CORS preflight;
- requires a **session token** on `/run`: 32 random bytes per start, compared in constant time. The site keeps it in `sessionStorage` (one tab only), and stopping the runner revokes it;
- runs one program at a time.

**Don't expose it to a network or run it as a shared service.** It has no sandbox. A hosted runner would need a per-run sandbox (container or microVM, no network, CPU/memory/PID/time limits), pre-warmed workers, a queue and rate limits; the dialog's **Remote runner** tab already speaks the same API and token.

</details>

## How it works

Most of what the labs show leaves no trace at runtime: ownership, borrows and lifetimes are checked at compile time and erased, trait calls are resolved by the compiler, and a type's layout is just bytes. Each lab is therefore a **model**: a hand-written sequence of snapshots of what `rustc` and the runtime do. Models stay honest because they're checked against the real compiler:

- every variant is compiled and run, and its error codes, panics, hangs and exact output must match the lab;
- labs are checked on two compilers (a pinned local rustc and current stable on the Playground), so a new Rust release can't quietly break them;
- every challenge's starter must fail grading and its reference solution must pass;
- the steps in between are audited for states Rust can't reach: a live pointer to freed memory, two owners of one allocation, a `&mut` alongside another borrow, an `Rc` count that doesn't match its pointers, a finished thread still holding a value.

```sh
RUSTFN_TOKEN=<session token> node tools/check-labs.js        # 180 labs, 394 variants, local runner
node tools/check-labs.js --playground --only <lab-id>        # one lab, on current stable
RUSTFN_TOKEN=<session token> node tools/check-challenges.js  # 19 challenges
node tools/check-challenges.js --playground                  # same, graded through the Playground
node tools/audit-labs.js                                     # memory-model consistency, no compiler needed
```

Thread interleavings in the models show one plausible run; **Run for real** shows the one your machine produced.

<details>
<summary><b>Project layout</b></summary>

<br>

```
index.html                  the whole app shell; plain scripts, no bundler
assets/
  css/style.css             design system, light and dark themes
  js/
    app.js                  router, landing page, sidebar, scratch, challenges
    player.js               lab player: code, memory view, timeline, console, stepper
    runner.js               runner client, "where should code run?" dialog, real trace view
    playground.js           Rust Playground backend: watchdog wrapper, output → diagnostics
    crab.js                 dithered crab mascot (canvas)
    highlight.js            tiny Rust syntax highlighter
    icons.js                inline SVG icons
    labs/                   _core.js (registry + step DSL) and one file per category
    challenges/             _grade.js (grader) and one file per track
runner/
  rt/                       rustfn-rt: traced thread / sync / mpsc + allocator
  server/                   rustfn-runner: axum server, cargo check / build / run
tools/                      check-labs.js, check-challenges.js (local runner or --playground), audit-labs.js
docs/                       screenshots, crab.gif
CNAME                       custom domain for GitHub Pages (rustfn.dev)
```

</details>

## Contributing

Labs and challenges are plain data, so adding one needs no build step. Add it, then run the checkers above: a lab isn't done until every variant matches real rustc.

<details>
<summary><b>Adding a lab</b></summary>

<br>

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

Lab files share one global scope, so wrap any helper `const`s together with your `RF.lab` calls in a `{ … }` block. A new category is one line, `RF.category(id, title, blurb, icon)`, in its own file under `assets/js/labs/`, added to `index.html` and to `ALL` in `tools/check-labs.js`.

A variant that breaks an audit rule on purpose (two `&mut` to disjoint halves, say) lists it in `audit: { skip: ["aliasing"] }` with a comment saying why.

States: variables `own rc ref mut val moved dropped end uninit bad`, frames `run block wait sleep ready done killed pending`, heap `live freed leak zombie`. Pointer targets: `"h1"` (heap) or `"@name"` / `"@frame.name"` (a variable), with a `~` prefix for weak edges.

</details>

<details>
<summary><b>Adding a challenge</b></summary>

<br>

```js
RF.challenge({
  id: "fix-my-bug", track: "fix", title: "Short and specific", level: "easy", lab: "vec-push",
  prompt: `<p>What the program should do, and the exact output.</p>`,
  starter: `fn main() { … }`,           // must fail grading
  solution: `fn main() { … }`,          // must pass
  expect: { stdout: "first: 70\ncount: 4" },
  rules: [{ forbid: "\\.clone\\(\\)", msg: "No `.clone()`" }],   // regexes, comments stripped
  noWarnings: true,
  hints: ["a nudge", "more specific", "almost the answer"],
});
```

</details>

<br>

<div align="center">
<sub>Made with 🦀 · Not affiliated with the Rust Project or the Rust Foundation.</sub>
</div>
