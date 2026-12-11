RF.category("async", "Async", "Futures are lazy state machines. Nothing happens until something polls them.", "clock");

const task = (name, st, l, vars = []) => f(name, vars, { st, l });

/* ------------------------------------------------------------------ lazy futures */
RF.lab({
  id: "lazy-futures", cat: "async", kind: "async", title: "Futures are lazy",
  q: "Does calling an `async fn` start running its body?",
  opts: ["Yes, like spawning a thread", "No. It returns a future that does nothing until it's polled", "Yes, but its output is buffered"],
  ans: 1,
  why: "An `async fn` call only builds a state machine holding the arguments. The body runs when the future is polled, which `.await` (or an executor) does.",
  key: "Futures are inert values. `.await` drives one to completion, and dropping one cancels it.",
  explain: `<p>The compiler turns <code>async fn greet()</code> into a regular function returning <code>impl Future&lt;Output = ()&gt;</code>. Calling it allocates nothing and runs nothing. It just creates the future.</p>
<p>In the Timeline, <code>greet()</code> stays striped (not started) until line 9, where <code>.await</code> polls it.</p>
<p>The <b>Never awaited</b> variant drops the future without polling it, so its <code>println!</code> never runs. rustc warns you because futures are marked <code>#[must_use]</code>.</p>`,
  variants: [
    {
      id: "works", name: "Awaited",
      code: `async fn greet() {
    println!("hello from greet");
}

#[tokio::main]
async fn main() {
    let fut = greet();
    println!("future created");
    fut.await;
    println!("done");
}`,
      steps: [
        S(7, [task("main task", "run", 7, [v("fut", "impl Future", "own", "unpolled")]), task("greet()", "pending", null)], [],
          { n: "`greet()` returns a future immediately. Its body hasn't run." }),
        S(8, [task("main task", "run", 8, [v("fut", "impl Future", "own", "unpolled")]), task("greet()", "pending", null)], [],
          { o: "future created", n: "Note the order: this prints before greet's message." }),
        S(2, [task("main task", "wait", 9, [v("fut", "impl Future", "mut", "polling")]), task("greet()", "run", 2)], [],
          { o: "hello from greet", n: "`.await` polls the future, and only now does greet's body run." }),
        S(3, [task("main task", "run", 9, [v("fut", "impl Future", "moved", "consumed")]), task("greet()", "ready", null)], [],
          { n: "The future returns `Poll::Ready(())`. `.await` consumed it." }),
        S(10, [task("main task", "run", 10), task("greet()", "ready", null)], [], { o: "done" }),
        S(11, [task("main task", "done", null), task("greet()", "ready", null)], []),
      ],
    },
    {
      id: "never", name: "Never awaited",
      code: `async fn greet() {
    println!("hello from greet");
}

#[tokio::main]
async fn main() {
    greet();
    println!("done");
}`,
      err: {
        kind: "warn", lines: [7],
        text: `warning: unused implementer of \`Future\` that must be used
 --> src/main.rs:7:5
  |
7 |     greet();
  |     ^^^^^^^
  |
  = note: futures do nothing unless you \`.await\` or poll them
  = note: \`#[warn(unused_must_use)]\` on by default`,
      },
      steps: [
        S(7, [task("main task", "run", 7), task("greet()", "pending", null)], [],
          { n: "The future is created and immediately dropped at `;`. It's never polled." }),
        S(8, [task("main task", "run", 8), task("greet()", "killed", null)], [],
          { o: "done", n: "Dropping a future cancels it. \"hello from greet\" never appears." }),
        S(9, [task("main task", "done", null), task("greet()", "killed", null)], []),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ join vs sequential */
RF.lab({
  id: "join", cat: "async", kind: "async", title: "Sequential await vs join!",
  q: "Two futures each sleep for 100 ms. How long does each version take?",
  opts: ["About 200 ms both ways", "Sequential about 200 ms, `join!` about 100 ms", "About 100 ms both ways"],
  ans: 1,
  why: "Each `.await` waits for its future to finish before the next line starts. `join!` polls both futures together, so their sleeps overlap, on a single task with no extra threads.",
  key: "`.await` in sequence means one after another. Use `join!` (or spawned tasks) to make independent waits overlap.",
  explain: `<p>Async code is sequential by default. Concurrency is something you ask for: <code>tokio::join!</code>, <code>futures::join_all</code>, or <code>tokio::spawn</code>.</p>
<p><code>join!</code> doesn't create threads. It polls each future in turn on the current task. While a future is sleeping it returns <code>Pending</code>, and the timer wakes the task when it's time to poll again.</p>
<p>Each step in this lab is 50 ms of wall-clock time. Compare the length of the two Timeline tracks.</p>`,
  variants: [
    {
      id: "seq", name: "Sequential",
      code: `use tokio::time::{sleep, Duration};

async fn fetch(name: &str, ms: u64) -> &str {
    sleep(Duration::from_millis(ms)).await;
    name
}

#[tokio::main]
async fn main() {
    let a = fetch("a", 100).await;
    let b = fetch("b", 100).await;
    println!("{a} {b}");
}`,
      steps: [
        S(4, [task("main task", "wait", 10), task('fetch("a")', "sleep", 4), task('fetch("b")', "pending", null)], [], { time: "t = 0 ms", n: "`main` awaits `fetch(\"a\")`, which starts a 100 ms timer and returns `Pending`." }),
        S(4, [task("main task", "wait", 10), task('fetch("a")', "sleep", 4), task('fetch("b")', "pending", null)], [], { time: "t = 50 ms", n: "`fetch(\"b\")` hasn't even been created yet." }),
        S(11, [task("main task", "wait", 11, [v("a", "&str", "val", '"a"')]), task('fetch("a")', "ready", null), task('fetch("b")', "sleep", 4)], [], { time: "t = 100 ms", n: "`a` is done, and only now does `fetch(\"b\")` start its timer." }),
        S(4, [task("main task", "wait", 11, [v("a", "&str", "val", '"a"')]), task('fetch("a")', "ready", null), task('fetch("b")', "sleep", 4)], [], { time: "t = 150 ms" }),
        S(12, [task("main task", "run", 12, [v("a", "&str", "val", '"a"'), v("b", "&str", "val", '"b"')]), task('fetch("a")', "ready", null), task('fetch("b")', "ready", null)], [],
          { time: "t = 200 ms", o: "a b", n: "Total ≈ 200 ms: the waits ran back to back." }),
      ],
    },
    {
      id: "join", name: "join!",
      code: `use tokio::time::{sleep, Duration};

async fn fetch(name: &str, ms: u64) -> &str {
    sleep(Duration::from_millis(ms)).await;
    name
}

#[tokio::main]
async fn main() {
    let (a, b) = tokio::join!(fetch("a", 100), fetch("b", 100));
    println!("{a} {b}");
}`,
      steps: [
        S(4, [task("main task", "wait", 10), task('fetch("a")', "sleep", 4), task('fetch("b")', "sleep", 4)], [], { time: "t = 0 ms", n: "`join!` polls both futures. Each one registers a timer and returns `Pending`." }),
        S(4, [task("main task", "wait", 10), task('fetch("a")', "sleep", 4), task('fetch("b")', "sleep", 4)], [], { time: "t = 50 ms", n: "Both timers are counting down at the same time, on one task and one thread." }),
        S(10, [task("main task", "run", 10, [v("a", "&str", "val", '"a"'), v("b", "&str", "val", '"b"')]), task('fetch("a")', "ready", null), task('fetch("b")', "ready", null)], [], { time: "t = 100 ms", n: "Both timers fire. `join!` returns the outputs as a tuple." }),
        S(11, [task("main task", "run", 11, [v("a", "&str", "val", '"a"'), v("b", "&str", "val", '"b"')]), task('fetch("a")', "ready", null), task('fetch("b")', "ready", null)], [],
          { time: "t = 100 ms", o: "a b", n: "Total ≈ 100 ms: the waits overlapped." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ blocking in async */
RF.lab({
  id: "blocking", cat: "async", kind: "async", title: "Blocking inside async",
  q: "`join!` runs two futures that each call `std::thread::sleep(100ms)`. How long does it take?",
  opts: ["About 100 ms, because `join!` runs them concurrently", "About 200 ms: `thread::sleep` blocks the whole thread, so the other future can't run", "It deadlocks"],
  ans: 1,
  why: "Async concurrency is cooperative. A future only gives up the thread at an `.await` that returns `Pending`. `std::thread::sleep` never yields, so it freezes everything else scheduled on that thread.",
  key: "Never block in async code. Use async versions (`tokio::time::sleep`, async I/O) or move blocking work to `spawn_blocking`.",
  explain: `<p>Both futures share one task here, and under <code>join!</code> one thread. The first poll of <code>fetch("a")</code> runs <code>std::thread::sleep</code>, which parks the OS thread for 100 ms. <code>fetch("b")</code> can't be polled until it returns.</p>
<p>The same thing happens with heavy CPU loops, synchronous file or network I/O, and holding a <code>std::sync::Mutex</code> across a slow operation. On a multi-threaded runtime, a blocked worker also stalls every other task queued on it.</p>
<p>The <b>Fixed</b> variant uses <code>tokio::time::sleep(..).await</code>, which registers a timer and yields.</p>`,
  variants: [
    {
      id: "blocking", name: "Blocking",
      code: `use std::time::Duration;

async fn fetch(name: &str) -> &str {
    std::thread::sleep(Duration::from_millis(100));
    name
}

#[tokio::main]
async fn main() {
    let (a, b) = tokio::join!(fetch("a"), fetch("b"));
    println!("{a} {b}");
}`,
      steps: [
        S(4, [task("main task", "wait", 10), task('fetch("a")', "block", 4), task('fetch("b")', "pending", null)], [], { time: "t = 0 ms", n: "Polling `fetch(\"a\")` blocks the thread inside `thread::sleep`. There's no `.await`, so it never yields." }),
        S(4, [task("main task", "wait", 10), task('fetch("a")', "block", 4), task('fetch("b")', "pending", null)], [], { time: "t = 50 ms", n: "`fetch(\"b\")` is ready to start but can't be polled: the thread is busy sleeping." }),
        S(4, [task("main task", "wait", 10), task('fetch("a")', "ready", null), task('fetch("b")', "block", 4)], [], { time: "t = 100 ms", n: "`a` finally returns, and `b` begins blocking the thread in turn." }),
        S(4, [task("main task", "wait", 10), task('fetch("a")', "ready", null), task('fetch("b")', "block", 4)], [], { time: "t = 150 ms" }),
        S(11, [task("main task", "run", 11, [v("a", "&str", "val", '"a"'), v("b", "&str", "val", '"b"')]), task('fetch("a")', "ready", null), task('fetch("b")', "ready", null)], [],
          { time: "t = 200 ms", o: "a b", n: "≈ 200 ms. `join!` couldn't overlap anything." }),
      ],
    },
    {
      id: "fixed", name: "Fixed",
      code: `use std::time::Duration;

async fn fetch(name: &str) -> &str {
    tokio::time::sleep(Duration::from_millis(100)).await;
    name
}

#[tokio::main]
async fn main() {
    let (a, b) = tokio::join!(fetch("a"), fetch("b"));
    println!("{a} {b}");
}`,
      steps: [
        S(4, [task("main task", "wait", 10), task('fetch("a")', "sleep", 4), task('fetch("b")', "sleep", 4)], [], { time: "t = 0 ms", n: "`tokio::time::sleep` registers a timer and returns `Pending`, freeing the thread to poll `b`." }),
        S(4, [task("main task", "wait", 10), task('fetch("a")', "sleep", 4), task('fetch("b")', "sleep", 4)], [], { time: "t = 50 ms" }),
        S(11, [task("main task", "run", 11, [v("a", "&str", "val", '"a"'), v("b", "&str", "val", '"b"')]), task('fetch("a")', "ready", null), task('fetch("b")', "ready", null)], [],
          { time: "t = 100 ms", o: "a b", n: "≈ 100 ms." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ spawn needs 'static */
RF.lab({
  id: "spawn-static", cat: "async", kind: "async", title: "tokio::spawn needs 'static",
  q: "Can a task started with `tokio::spawn` borrow a local from the function that spawned it?",
  opts: ["Yes, if you `.await` its handle before returning", "No: a spawned task may outlive that function, so it must own its data", "Yes, async blocks borrow automatically"],
  ans: 1,
  why: "`tokio::spawn` requires a `'static` future. The runtime can run the task on any worker thread for as long as it likes, and awaiting the handle later isn't part of `spawn`'s signature.",
  key: "Give spawned tasks owned data: `async move` with a value, or a clone of an `Arc` when several tasks need it.",
  explain: `<p><code>tokio::spawn</code> is the async version of <code>thread::spawn</code>: its bound is <code>F: Future + Send + 'static</code>. Without <code>move</code>, the <code>async</code> block captures <code>&amp;name</code>, a borrow of <code>main</code>'s local, which can't satisfy <code>'static</code>.</p>
<p>The <b>Arc + move</b> variant clones an <code>Arc&lt;String&gt;</code> and moves the clone into the task. The task owns a strong reference, so the string lives as long as anyone uses it, and <code>main</code> can still read its own handle afterwards.</p>
<p>If the task is the only user, plain <code>async move</code> with the <code>String</code> itself is enough. Unlike threads, there's no scoped version of <code>tokio::spawn</code>. To borrow locals, run futures on the current task with <code>join!</code> or <code>select!</code> instead.</p>`,
  variants: [
    {
      id: "works", name: "Arc + move",
      code: `use std::sync::Arc;

#[tokio::main]
async fn main() {
    let name = Arc::new(String::from("ferris"));
    let n = Arc::clone(&name);
    let handle = tokio::spawn(async move {
        println!("hello from {n}");
    });
    handle.await.unwrap();
    println!("main still has {name}");
}`,
      steps: [
        S(5, [task("main task", "run", 5, [v("name", "Arc<String>", "rc", null, "h1")])], [hp("h1", "ArcInner<String>", '"ferris"', "strong 1")]),
        S(6, [task("main task", "run", 6, [v("name", "Arc<String>", "rc", null, "h1"), v("n", "Arc<String>", "rc", null, "h1")])], [hp("h1", "ArcInner<String>", '"ferris"', "strong 2")]),
        S(7, [task("main task", "run", 7, [v("name", "Arc<String>", "rc", null, "h1"), v("n", "Arc<String>", "moved", "moved → task"), v("handle", "JoinHandle<()>", "own", "spawned task")]),
          task("spawned task", "ready", null, [v("n", "Arc<String>", "rc", null, "h1")])], [hp("h1", "ArcInner<String>", '"ferris"', "strong 2")],
          { n: "`async move` moves `n` into the task. The task owns its own strong reference, so it's `'static`." }),
        S(8, [task("main task", "wait", 10, [v("name", "Arc<String>", "rc", null, "h1"), v("handle", "JoinHandle<()>", "own", "spawned task")]),
          task("spawned task", "run", 8, [v("n", "Arc<String>", "rc", null, "h1")])], [hp("h1", "ArcInner<String>", '"ferris"', "strong 2")],
          { o: "hello from ferris", n: "`main` awaits the handle while the runtime runs the task." }),
        S(9, [task("main task", "wait", 10, [v("name", "Arc<String>", "rc", null, "h1"), v("handle", "JoinHandle<()>", "own", "spawned task")]),
          task("spawned task", "ready", null, [v("n", "Arc<String>", "dropped")])], [hp("h1", "ArcInner<String>", '"ferris"', "strong 1")],
          { n: "The task finishes and drops `n`. The count goes back to 1." }),
        S(11, [task("main task", "run", 11, [v("name", "Arc<String>", "rc", null, "h1"), v("handle", "JoinHandle<()>", "moved", "awaited")]), task("spawned task", "ready", null)], [hp("h1", "ArcInner<String>", '"ferris"', "strong 1")],
          { o: "main still has ferris" }),
        S(12, [task("main task", "done", null, [v("name", "Arc<String>", "dropped")]), task("spawned task", "ready", null)], [hp("h1", "ArcInner<String>", '"ferris"', "strong 0", "freed")]),
      ],
    },
    {
      id: "broken", name: "Borrows",
      code: `#[tokio::main]
async fn main() {
    let name = String::from("ferris");
    let handle = tokio::spawn(async {
        println!("hello from {name}");
    });
    handle.await.unwrap();
}`,
      err: {
        kind: "compile", lines: [4],
        text: `error[E0373]: async block may outlive the current function, but it borrows \`name\`, which is owned by the current function
 --> src/main.rs:4:31
  |
4 |     let handle = tokio::spawn(async {
  |                               ^^^^^ may outlive borrowed value \`name\`
5 |         println!("hello from {name}");
  |                               ---- \`name\` is borrowed here
  |
  = note: async blocks are not executed immediately and must either take a reference or ownership of outside variables they use
help: to force the async block to take ownership of \`name\` (and any other referenced variables), use the \`move\` keyword
  |
4 |     let handle = tokio::spawn(async move {
  |                                     ++++`,
      },
      steps: [
        S(3, [task("main task", "run", 3, [v("name", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")]),
        S(4, [task("main task", "run", 4, [v("name", "String", "own", null, "h1")]), task("spawned task", "pending", null, [v("name", "&String", "bad", "may dangle", "@name")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "The `async` block captures `&name`. `tokio::spawn` needs a `'static` future, and a borrow of a local can't be one." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ std Mutex across await */
const cntBox = (val, strong, lock) => hp("h1", "ArcInner<Mutex<i32>>", val, `strong ${strong} · ${lock}`);
RF.lab({
  id: "mutex-await", cat: "async", kind: "async", title: "Holding a std Mutex across .await",
  q: "A spawned task locks a `std::sync::Mutex` and then hits an `.await` while still holding the guard. What happens?",
  opts: ["It works, but the lock stays held during the sleep", "It doesn't compile: the future is no longer `Send`", "It deadlocks at runtime"],
  ans: 1,
  why: "A future stores every local that's alive at an `.await`. `std::sync::MutexGuard` isn't `Send`, so a future holding one across an `.await` isn't `Send` either, and `tokio::spawn` requires `Send`.",
  key: "Drop a `std` `MutexGuard` before any `.await`, usually by putting the lock in its own block. If you really need to hold a lock across an `.await`, use `tokio::sync::Mutex`.",
  explain: `<p>An <code>async</code> block compiles to a state machine. At each <code>.await</code> it saves the locals still in use, so the guard <code>n</code> would become part of the future. On a multi-threaded runtime the task can resume on a different worker thread, and a <code>std</code> mutex must be unlocked by the thread that locked it. That's why <code>MutexGuard</code> is <code>!Send</code>.</p>
<p>Even where it compiled, holding a blocking lock while suspended is a bad idea: other tasks that call <code>lock()</code> would block their whole worker thread until this task woke up.</p>
<p>The <b>Fixed</b> variant puts the lock in a block, so the guard is dropped at the closing brace before the <code>.await</code>. The future no longer contains it, so it's <code>Send</code> again.</p>`,
  variants: [
    {
      id: "fixed", name: "Fixed",
      code: `use std::sync::{Arc, Mutex};
use tokio::time::{sleep, Duration};

#[tokio::main]
async fn main() {
    let count = Arc::new(Mutex::new(0));
    let c = Arc::clone(&count);
    let handle = tokio::spawn(async move {
        {
            let mut n = c.lock().unwrap();
            *n += 1;
        }
        sleep(Duration::from_millis(10)).await;
    });
    handle.await.unwrap();
    println!("count = {}", count.lock().unwrap());
}`,
      steps: [
        S(7, [task("main task", "run", 7, [v("count", "Arc<Mutex<i32>>", "rc", null, "h1"), v("c", "Arc<Mutex<i32>>", "rc", null, "h1")])], [cntBox("0", 2, "unlocked")]),
        S(10, [task("main task", "wait", 15, [v("count", "Arc<Mutex<i32>>", "rc", null, "h1"), v("c", "Arc<Mutex<i32>>", "moved", "moved → task")]), task("spawned task", "run", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "mut", null, "h1")])],
          [cntBox("0", 2, "locked")], { n: "`c` moved into the task, and the task takes the lock inside its own block." }),
        S(11, [task("main task", "wait", 15, [v("count", "Arc<Mutex<i32>>", "rc", null, "h1")]), task("spawned task", "run", 11, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "mut", null, "h1")])],
          [cntBox("1", 2, "locked")]),
        S(12, [task("main task", "wait", 15, [v("count", "Arc<Mutex<i32>>", "rc", null, "h1")]), task("spawned task", "run", 12, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "dropped")])],
          [cntBox("1", 2, "unlocked")], { n: "The block ends, `n` is dropped and the mutex unlocks, all before any `.await`." }),
        S(13, [task("main task", "wait", 15, [v("count", "Arc<Mutex<i32>>", "rc", null, "h1")]), task("spawned task", "sleep", 13, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")])],
          [cntBox("1", 2, "unlocked")], { n: "The task suspends holding only `c`, an `Arc`, which is `Send`. The future is `Send` and the spawn compiles." }),
        S(16, [task("main task", "run", 16, [v("count", "Arc<Mutex<i32>>", "rc", null, "h1")]), task("spawned task", "ready", null)],
          [cntBox("1", 1, "locked by main")], { o: "count = 1" }),
        S(17, [task("main task", "done", null, [v("count", "Arc<Mutex<i32>>", "dropped")]), task("spawned task", "ready", null)],
          [hp("h1", "ArcInner<Mutex<i32>>", "1", "strong 0", "freed")]),
      ],
    },
    {
      id: "broken", name: "Guard across await",
      code: `use std::sync::{Arc, Mutex};
use tokio::time::{sleep, Duration};

#[tokio::main]
async fn main() {
    let count = Arc::new(Mutex::new(0));
    let c = Arc::clone(&count);
    let handle = tokio::spawn(async move {
        let mut n = c.lock().unwrap();
        *n += 1;
        sleep(Duration::from_millis(10)).await;
    });
    handle.await.unwrap();
    println!("count = {}", count.lock().unwrap());
}`,
      err: {
        kind: "compile", lines: [8, 9, 11],
        text: `error: future cannot be sent between threads safely
   --> src/main.rs:8:18
    |
8   |       let handle = tokio::spawn(async move {
    |  __________________^
9   | |         let mut n = c.lock().unwrap();
10  | |         *n += 1;
11  | |         sleep(Duration::from_millis(10)).await;
12  | |     });
    | |______^ future created by async block is not \`Send\`
    |
    = help: within \`{async block@src/main.rs:8:31: 8:41}\`, the trait \`Send\` is not implemented for \`std::sync::MutexGuard<'_, i32>\`
note: future is not \`Send\` as this value is used across an await
   --> src/main.rs:11:42
    |
9   |         let mut n = c.lock().unwrap();
    |             ----- has type \`std::sync::MutexGuard<'_, i32>\` which is not \`Send\`
10  |         *n += 1;
11  |         sleep(Duration::from_millis(10)).await;
    |                                          ^^^^^ await occurs here, with \`mut n\` maybe used later
note: required by a bound in \`tokio::spawn\``,
      },
      steps: [
        S(9, [task("main task", "wait", 13, [v("count", "Arc<Mutex<i32>>", "rc", null, "h1")]), task("spawned task", "run", 9, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "mut", null, "h1")])],
          [cntBox("0", 2, "locked")], { n: "The task takes the lock. The guard `n` lives until the end of the block." }),
        S(11, [task("main task", "wait", 13, [v("count", "Arc<Mutex<i32>>", "rc", null, "h1")]), task("spawned task", "sleep", 11, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "bad", "stored in future", "h1")])],
          [cntBox("1", 2, "locked")], { n: "At `.await` the task would suspend with `n` saved inside the future. The guard isn't `Send`, so neither is the future, and `tokio::spawn` rejects it." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ select! cancels */
RF.lab({
  id: "select-cancel", cat: "async", kind: "async", title: "select! cancels the loser",
  q: "`select!` races a 50 ms future against a 10 ms one. What happens to the slow one?",
  opts: ["It keeps running in the background and finishes later", "It's dropped as soon as the fast one wins, so its remaining code never runs", "`select!` waits for both, then returns the faster result"],
  ans: 1,
  why: "`select!` polls all its branches until one completes, then drops the others. Dropping a future cancels it: whatever came after its pending `.await` never runs.",
  key: "Cancellation in async Rust is just `drop`. Any `.await` is a point where your future may be stopped for good, so don't leave state half-updated across one.",
  explain: `<p><code>tokio::select!</code> polls every branch on the current task. The first branch to finish runs its handler, and the other futures are dropped right there, at the <code>.await</code> where they were suspended.</p>
<p><code>biased;</code> makes <code>select!</code> poll the branches top to bottom instead of in random order, so "slow started" always prints first here. Without it, the two "started" lines could come out in either order.</p>
<p>Compare the <b>join!</b> variant, which waits for both futures, so "slow finished" does print. In the <b>select!</b> variant, <code>main</code> sleeps another 50 ms after the race, long enough for the slow future to have finished if it were still alive. It isn't.</p>`,
  variants: [
    {
      id: "select", name: "select!",
      code: `use tokio::time::{sleep, Duration};

async fn work(name: &str, ms: u64) -> &str {
    println!("{name} started");
    sleep(Duration::from_millis(ms)).await;
    println!("{name} finished");
    name
}

#[tokio::main]
async fn main() {
    let winner = tokio::select! {
        biased;
        w = work("slow", 50) => w,
        w = work("fast", 10) => w,
    };
    println!("winner: {winner}");
    sleep(Duration::from_millis(50)).await;
    println!("done");
}`,
      steps: [
        S(4, [task("main task", "wait", 12), task('work("slow")', "run", 4), task('work("fast")', "pending", null)], [], { time: "t = 0 ms", o: "slow started", n: "`select!` polls the first branch. It prints and reaches its sleep." }),
        S(4, [task("main task", "wait", 12), task('work("slow")', "sleep", 5), task('work("fast")', "run", 4)], [], { time: "t = 0 ms", o: "fast started", n: "The slow future returned `Pending`, so `select!` polls the next one." }),
        S(5, [task("main task", "wait", 12), task('work("slow")', "sleep", 5), task('work("fast")', "sleep", 5)], [], { time: "t = 0 ms", n: "Both are waiting on timers. `select!` returns `Pending` too, and the task sleeps." }),
        S(6, [task("main task", "wait", 12), task('work("slow")', "sleep", 5), task('work("fast")', "run", 6)], [], { time: "t = 10 ms", o: "fast finished", n: "The 10 ms timer fires and the fast future runs to completion." }),
        S(17, [task("main task", "run", 17, [v("winner", "&str", "val", '"fast"')]), task('work("slow")', "killed", 5), task('work("fast")', "ready", null)], [],
          { time: "t = 10 ms", o: "winner: fast", n: "The fast branch won. `select!` dropped the slow future while it was suspended at line 5." }),
        S(18, [task("main task", "sleep", 18, [v("winner", "&str", "val", '"fast"')]), task('work("slow")', "killed", null), task('work("fast")', "ready", null)], [], { time: "t = 10 ms" }),
        S(18, [task("main task", "sleep", 18, [v("winner", "&str", "val", '"fast"')]), task('work("slow")', "killed", null), task('work("fast")', "ready", null)], [],
          { time: "t = 50 ms", n: "This is when the slow timer would have fired. Nothing happens: that future no longer exists." }),
        S(19, [task("main task", "run", 19, [v("winner", "&str", "val", '"fast"')]), task('work("slow")', "killed", null), task('work("fast")', "ready", null)], [],
          { time: "t = 60 ms", o: "done", n: "\"slow finished\" never printed." }),
        S(20, [task("main task", "done", null), task('work("slow")', "killed", null), task('work("fast")', "ready", null)], [], { time: "t = 60 ms" }),
      ],
    },
    {
      id: "join", name: "join!",
      code: `use tokio::time::{sleep, Duration};

async fn work(name: &str, ms: u64) -> &str {
    println!("{name} started");
    sleep(Duration::from_millis(ms)).await;
    println!("{name} finished");
    name
}

#[tokio::main]
async fn main() {
    let (a, b) = tokio::join!(work("slow", 50), work("fast", 10));
    println!("both: {a} {b}");
}`,
      steps: [
        S(4, [task("main task", "wait", 12), task('work("slow")', "run", 4), task('work("fast")', "pending", null)], [], { time: "t = 0 ms", o: "slow started" }),
        S(4, [task("main task", "wait", 12), task('work("slow")', "sleep", 5), task('work("fast")', "run", 4)], [], { time: "t = 0 ms", o: "fast started" }),
        S(6, [task("main task", "wait", 12), task('work("slow")', "sleep", 5), task('work("fast")', "run", 6)], [], { time: "t = 10 ms", o: "fast finished", n: "The fast future finishes first, but `join!` keeps polling the other one." }),
        S(6, [task("main task", "wait", 12), task('work("slow")', "run", 6), task('work("fast")', "ready", null)], [], { time: "t = 50 ms", o: "slow finished", n: "Nothing was dropped, so the slow future gets to finish." }),
        S(13, [task("main task", "run", 13, [v("a", "&str", "val", '"slow"'), v("b", "&str", "val", '"fast"')]), task('work("slow")', "ready", null), task('work("fast")', "ready", null)], [],
          { time: "t = 50 ms", o: "both: slow fast" }),
        S(14, [task("main task", "done", null), task('work("slow")', "ready", null), task('work("fast")', "ready", null)], [], { time: "t = 50 ms" }),
      ],
    },
  ],
});
