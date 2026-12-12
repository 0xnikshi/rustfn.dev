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
        S(7, [task("main task", "run", 7), task("greet()", "killed", null)], [],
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
        S(4, [task("main task", "wait", 10), task('fetch("a")', "sleep", 4)], [], { time: "t = 0 ms", n: "`main` awaits `fetch(\"a\")`, which starts a 100 ms timer and returns `Pending`." }),
        S(4, [task("main task", "wait", 10), task('fetch("a")', "sleep", 4)], [], { time: "t = 50 ms", n: "`fetch(\"b\")` hasn't even been created yet." }),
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
        S(10, [task("main task", "wait", 15, [v("count", "Arc<Mutex<i32>>", "rc", null, "h1"), v("c", "Arc<Mutex<i32>>", "moved", "moved → task"), v("handle", "JoinHandle<()>", "own", "spawned task")]), task("spawned task", "run", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "mut", null, "h1")])],
          [cntBox("0", 2, "locked")], { n: "`c` moved into the task, and the task takes the lock inside its own block." }),
        S(11, [task("main task", "wait", 15, [v("count", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handle", "JoinHandle<()>", "own", "spawned task")]), task("spawned task", "run", 11, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "mut", null, "h1")])],
          [cntBox("1", 2, "locked")]),
        S(12, [task("main task", "wait", 15, [v("count", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handle", "JoinHandle<()>", "own", "spawned task")]), task("spawned task", "run", 12, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "dropped")])],
          [cntBox("1", 2, "unlocked")], { n: "The block ends, `n` is dropped and the mutex unlocks, all before any `.await`." }),
        S(13, [task("main task", "wait", 15, [v("count", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handle", "JoinHandle<()>", "own", "spawned task")]), task("spawned task", "sleep", 13, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")])],
          [cntBox("1", 2, "unlocked")], { n: "The task suspends holding only `c`, an `Arc`, which is `Send`. The future is `Send` and the spawn compiles." }),
        S(16, [task("main task", "run", 16, [v("count", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handle", "JoinHandle<()>", "moved", "awaited")]), task("spawned task", "ready", null)],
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
        S(9, [task("main task", "wait", 13, [v("count", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handle", "JoinHandle<()>", "own", "spawned task")]), task("spawned task", "run", 9, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "mut", null, "h1")])],
          [cntBox("0", 2, "locked")], { n: "The task takes the lock. The guard `n` lives until the end of the block." }),
        S(11, [task("main task", "wait", 13, [v("count", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handle", "JoinHandle<()>", "own", "spawned task")]), task("spawned task", "sleep", 11, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "bad", "stored in future", "h1")])],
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


{
/* ------------------------------------------------------------------ tiny executor */
const EXEC_CODE = `use std::future::Future;
use std::pin::{pin, Pin};
use std::sync::Arc;
use std::task::{Context, Poll, Wake, Waker};
use std::thread::{self, Thread};

struct Countdown(u32);

impl Future for Countdown {
    type Output = &'static str;
    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<&'static str> {
        if self.0 == 0 {
            println!("countdown: Ready");
            return Poll::Ready("liftoff");
        }
        println!("countdown {}: Pending", self.0);
        self.0 -= 1;
        cx.waker().wake_by_ref();
        Poll::Pending
    }
}

struct Unpark(Thread);

impl Wake for Unpark {
    fn wake(self: Arc<Self>) {
        self.0.unpark();
    }
}

fn block_on<F: Future>(fut: F) -> F::Output {
    let waker = Waker::from(Arc::new(Unpark(thread::current())));
    let mut cx = Context::from_waker(&waker);
    let mut fut = pin!(fut);
    loop {
        println!("executor: poll");
        if let Poll::Ready(out) = fut.as_mut().poll(&mut cx) {
            return out;
        }
        thread::park();
    }
}

async fn launch() -> &'static str {
    println!("launch: start");
    let msg = Countdown(2).await;
    println!("launch: got {msg}");
    msg
}

fn main() {
    let out = block_on(launch());
    println!("main: {out}");
}`;
const EXEC_HANG = EXEC_CODE
  .replace("cx: &mut Context<'_>", "_cx: &mut Context<'_>")
  .replace("        cx.waker().wake_by_ref();", "        // no wake_by_ref(): nobody will ask for another poll");

const exArc = (meta = "strong 1", s = "live") => hp("h1", "Arc<Unpark>", "Unpark(main thread)", meta, s);
const exMain = (st, l, vars = []) => f("main", vars, { st, l });
const exBo = (st, l, fut, vars = []) => f("block_on", [v("waker", "Waker", "own", null, "h1"), v("cx", "Context", "own", "&waker"), v("fut", "Pin<&mut impl Future>", "mut", fut, "@state"), ...vars], { st, l });
const exLaunch = (st, l, state, vars = []) => f("launch() future", [v("state", "tag", "val", state), ...vars], { st, l });
const exCd = (st, l, count) => f("Countdown future", [v("self.0", "u32", "val", count)], { st, l });

RF.lab({
  id: "tiny-executor", cat: "async", kind: "async", title: "Build a tiny executor: poll and Waker",
  q: "`Countdown(2)` returns `Pending` twice, then `Ready`. When the executor polls `launch()` a second time, where does `launch` continue?",
  opts: ["From the top: `launch: start` prints again", "At its `.await`: it polls `Countdown` again and skips the lines before it", "Nowhere: once a future returns `Pending`, the executor drops it"],
  ans: 1,
  why: "`.await` is a loop: poll the inner future, and if it's `Pending`, return `Pending` from the outer future too, remembering where it stopped. The next poll of `launch` jumps straight back to that `.await` and polls `Countdown` again. The code before it has already run.",
  key: "An executor is a loop that calls `poll`. A future that returns `Pending` must arrange a wake-up through `cx.waker()`, or nobody polls it again.",
  explain: `<p>No runtime here: about 20 lines of std give a working executor. <code>block_on</code> pins the future, then loops: call <code>poll</code>; on <code>Ready</code> return the value; on <code>Pending</code> sleep with <code>thread::park()</code> until someone wakes the thread.</p>
<ul><li><b>Waker</b>: the <code>Context</code> passed to <code>poll</code> carries a <code>Waker</code>. Here it's built from <code>Arc&lt;Unpark&gt;</code> through the <code>Wake</code> trait, so calling <code>wake</code> unparks the executor's thread.</li><li><b>The contract</b>: a future that returns <code>Pending</code> must make sure <code>wake</code> gets called when it can make progress. A timer or socket would hand the waker to the OS. <code>Countdown</code> is always ready to try again, so it wakes itself right away.</li><li><b><code>.await</code></b> in <code>launch</code> compiles to roughly <code>loop { match inner.poll(cx) { Ready(v) =&gt; break v, Pending =&gt; return Pending } }</code>, with the state saved so the next poll resumes inside that loop. The same <code>cx</code> is passed down, so the inner future wakes the outer task.</li></ul>
<p>The <b>Never woken</b> variant forgets the wake-up. The executor parks and nothing ever unparks it, so the program hangs, even though one more poll would have made progress. tokio works the same way, with a queue of tasks instead of one parked thread.</p>`,
  variants: [
    {
      id: "works", name: "Wakes itself",
      code: EXEC_CODE,
      steps: [
        S(52, [exMain("run", 52), exLaunch("pending", null, "0: not started")], [],
          { n: "`launch()` only builds the future, as in **Futures are lazy**. Nothing has printed yet. The future is passed to `block_on`." }),
        S(32, [f("block_on", [v("waker", "Waker", "own", null, "h1")], { st: "run", l: 32 }), exMain("wait", 52), exLaunch("pending", null, "0: not started")], [exArc()],
          { n: "The waker is an `Arc<Unpark>` holding a handle to the current thread. `Waker::from` works for any `Arc<T>` where `T: Wake`. Calling `wake` will run `Unpark::wake`." }),
        S(34, [exBo("run", 34, "state 0: not started"), exMain("wait", 52), exLaunch("pending", null, "0: not started")], [exArc()],
          { n: "`cx` wraps a reference to the waker. `pin!` pins the future in `block_on`'s frame, because `poll` takes `Pin<&mut Self>` (see the **Pin** lab)." }),
        S(36, [exBo("run", 36, "state 0: not started"), exMain("wait", 52), exLaunch("pending", null, "0: not started")], [exArc()],
          { o: "executor: poll" }),
        S(45, [exBo("wait", 37, "polling"), exMain("wait", 52), exLaunch("run", 45, "running")], [exArc()],
          { o: "launch: start", n: "Poll #1. `launch`'s body starts from the top." }),
        S(46, [exBo("wait", 37, "polling"), exMain("wait", 52), exLaunch("wait", 46, "at .await", [v("inner", "Countdown", "own", "Countdown(2)")]), exCd("pending", null, "2")], [exArc()],
          { n: "`Countdown(2)` is created and stored inside `launch`'s future. `.await` polls it right away, passing down the same `cx`." }),
        S(16, [exBo("wait", 37, "polling"), exMain("wait", 52), exLaunch("wait", 46, "at .await", [v("inner", "Countdown", "own", "Countdown(2)")]), exCd("run", 16, "2")], [exArc()],
          { o: "countdown 2: Pending" }),
        S(18, [exBo("wait", 37, "polling"), exMain("wait", 52), exLaunch("wait", 46, "at .await", [v("inner", "Countdown", "own", "Countdown(1)")]), exCd("run", 18, "1")], [exArc("strong 2 → 1 · unpark token set")],
          { n: "`wake_by_ref` means \"poll me again\". It clones the `Arc` (strong count 2) and calls `Unpark::wake`, which unparks the main thread and drops the clone. The thread isn't parked yet, so `unpark` leaves a token: the next `park` returns at once." }),
        S(19, [exBo("wait", 37, "polling"), exMain("wait", 52), exLaunch("wait", 46, "suspended at await #1", [v("inner", "Countdown", "own", "Countdown(1)")]), exCd("wait", 19, "1")], [exArc("strong 1 · unpark token set")],
          { n: "`Countdown` returns `Pending`. `.await` can't continue, so `launch` records that it stopped at await #1 and returns `Pending` to the executor." }),
        S(40, [exBo("run", 40, "suspended at await #1"), exMain("wait", 52), exLaunch("wait", 46, "suspended at await #1", [v("inner", "Countdown", "own", "Countdown(1)")]), exCd("wait", null, "1")], [exArc()],
          { n: "`poll` returned `Pending`, so the executor parks. The token is there, so `park` consumes it and returns immediately." }),
        S(36, [exBo("run", 36, "suspended at await #1"), exMain("wait", 52), exLaunch("wait", 46, "suspended at await #1", [v("inner", "Countdown", "own", "Countdown(1)")]), exCd("wait", null, "1")], [exArc()],
          { o: "executor: poll" }),
        S(16, [exBo("wait", 37, "polling"), exMain("wait", 52), exLaunch("wait", 46, "resumed at await #1", [v("inner", "Countdown", "own", "Countdown(1)")]), exCd("run", 16, "1")], [exArc()],
          { o: "countdown 1: Pending", n: "Poll #2. `launch` jumps straight back into its `.await` and polls `Countdown` again. `launch: start` does not print a second time." }),
        S(19, [exBo("wait", 37, "polling"), exMain("wait", 52), exLaunch("wait", 46, "suspended at await #1", [v("inner", "Countdown", "own", "Countdown(0)")]), exCd("wait", 19, "0")], [exArc("strong 1 · unpark token set")],
          { n: "Same again: count down to 0, wake, return `Pending`. `launch` passes the `Pending` up." }),
        S(36, [exBo("run", 36, "suspended at await #1"), exMain("wait", 52), exLaunch("wait", 46, "suspended at await #1", [v("inner", "Countdown", "own", "Countdown(0)")]), exCd("wait", null, "0")], [exArc()],
          { o: "executor: poll", n: "`park` returned at once again, and the loop polls a third time." }),
        S(13, [exBo("wait", 37, "polling"), exMain("wait", 52), exLaunch("wait", 46, "resumed at await #1", [v("inner", "Countdown", "own", "Countdown(0)")]), exCd("run", 13, "0")], [exArc()],
          { o: "countdown: Ready", n: "The count is 0, so `Countdown` returns `Ready(\"liftoff\")`. No wake-up is needed: it's finished." }),
        S(47, [exBo("wait", 37, "polling"), exMain("wait", 52), exLaunch("run", 47, "running", [v("msg", "&str", "ref", '"liftoff"')]), exCd("ready", null, "0")], [exArc()],
          { o: "launch: got liftoff", n: "`.await` got `Ready`, so it evaluates to the value and `launch` carries on past it, all within the same poll." }),
        S(38, [exBo("run", 38, "returned", [v("out", "&str", "ref", '"liftoff"')]), exMain("wait", 52), exLaunch("ready", null, "returned"), exCd("ready", null, "0")], [exArc()],
          { n: "`launch` returns `Ready(\"liftoff\")` to the executor, which returns the value. Three polls in total: Pending, Pending, Ready." }),
        S(53, [exMain("run", 53, [v("out", "&str", "ref", '"liftoff"')]), exLaunch("ready", null, "returned"), exCd("ready", null, "0")], [exArc("strong 0", "freed")],
          { o: "main: liftoff", n: "`block_on` returned, so its waker was dropped. That was the last `Arc`, so the `Unpark` allocation is freed." }),
        S(54, [exMain("done", null, [v("out", "&str", "end")]), exLaunch("ready", null, "returned"), exCd("ready", null, "0")], [exArc("strong 0", "freed")]),
      ],
    },
    {
      id: "hang", name: "Never woken",
      code: EXEC_HANG,
      err: {
        kind: "hang", lines: [18, 40],
        text: `⏳ the program never exits.
   Countdown returned Pending but never called the waker,
   so the executor parks on line 40 and nothing unparks it.
   It compiles fine: the compiler can't check the wake-up contract.`,
      },
      steps: [
        S(52, [exMain("run", 52), exLaunch("pending", null, "0: not started")], [],
          { n: "Same program, but `Countdown` no longer calls `cx.waker().wake_by_ref()` (line 18)." }),
        S(36, [exBo("run", 36, "state 0: not started"), exMain("wait", 52), exLaunch("pending", null, "0: not started")], [exArc()],
          { o: "executor: poll" }),
        S(45, [exBo("wait", 37, "polling"), exMain("wait", 52), exLaunch("run", 45, "running")], [exArc()],
          { o: "launch: start" }),
        S(16, [exBo("wait", 37, "polling"), exMain("wait", 52), exLaunch("wait", 46, "at .await", [v("inner", "Countdown", "own", "Countdown(2)")]), exCd("run", 16, "2")], [exArc()],
          { o: "countdown 2: Pending" }),
        S(18, [exBo("wait", 37, "polling"), exMain("wait", 52), exLaunch("wait", 46, "at .await", [v("inner", "Countdown", "own", "Countdown(1)")]), exCd("run", 18, "1")], [exArc("strong 1 · no token")],
          { n: "Nothing touches the waker. The `Arc` stays at strong count 1 and no unpark token is left." }),
        S(19, [exBo("wait", 37, "polling"), exMain("wait", 52), exLaunch("wait", 46, "suspended at await #1", [v("inner", "Countdown", "own", "Countdown(1)")]), exCd("wait", 19, "1")], [exArc("strong 1 · no token")],
          { n: "`Countdown` returns `Pending`, and `launch` passes it up. This `Pending` comes with no promise of a wake-up." }),
        S(40, [exBo("block", 40, "suspended at await #1"), exMain("wait", 52), exLaunch("wait", 46, "suspended at await #1", [v("inner", "Countdown", "own", "Countdown(1)")]), exCd("wait", null, "1")], [exArc("strong 1 · no token")],
          { n: "The executor parks and waits for `wake`. No token, and nobody else holds the waker, so the thread sleeps forever. One more poll would have printed `countdown 1: Pending`. The executor trusts the waker instead of polling in a busy loop, so it never tries." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ ASYNC FN IN TRAITS */
const aftT = (name, st, l, vars = []) => f(name, vars, { st, l });
const aftExec = (code) => `use std::future::Future;
use std::pin::${code.pinImport};
use std::task::{Context, Poll, Waker};
${code.top}
struct Disk;
struct Cache { hits: u32 }
${code.impls}
async fn show(src: ${code.param}, id: u32) {
    let s = src.fetch(id).await;
    println!("{s}");
}

fn block_on<F: Future>(fut: F) -> F::Output {
    let mut fut = pin!(fut);
    let mut cx = Context::from_waker(Waker::noop());
    loop {
        if let Poll::Ready(out) = fut.as_mut().poll(&mut cx) {
            return out;
        }
    }
}

fn main() {
    block_on(show(&Disk, 1));
    block_on(show(&Cache { hits: 3 }, 2));
}`;
const AFT_TOP = `
trait Fetch {
    async fn fetch(&self, id: u32) -> String;
}
`;
const AFT_IMPLS = `
impl Fetch for Disk {
    async fn fetch(&self, id: u32) -> String {
        format!("disk: item {id}")
    }
}

impl Fetch for Cache {
    async fn fetch(&self, id: u32) -> String {
        format!("cache: item {id} (hits {})", self.hits)
    }
}
`;
const AFT_BOX_TOP = `
type BoxFut<'a> = Pin<Box<dyn Future<Output = String> + Send + 'a>>;

trait Fetch {
    fn fetch(&self, id: u32) -> BoxFut<'_>;
}
`;
const AFT_BOX_IMPLS = `
impl Fetch for Disk {
    fn fetch(&self, id: u32) -> BoxFut<'_> {
        Box::pin(async move { format!("disk: item {id}") })
    }
}

impl Fetch for Cache {
    fn fetch(&self, id: u32) -> BoxFut<'_> {
        Box::pin(async move { format!("cache: item {id} (hits {})", self.hits) })
    }
}
`;
const aftS1 = (id, s) => hp(id, "String buf", '"disk: item 1"', "len 12", s);
const aftS2 = (id, s) => hp(id, "String buf", '"cache: item 2 (hits 3)"', "len 22", s);

RF.lab({
  id: "async-fn-trait", cat: "async", kind: "async", title: "async fn in traits",
  q: "`trait Fetch { async fn fetch(&self, id: u32) -> String; }` compiles on stable Rust. Can a function take `&dyn Fetch`?",
  opts: ["Yes: an async method is a method like any other", "No: each impl's `fetch` returns a different future type, so it can't go in a vtable. Use generics, or return a boxed future", "Yes, but only with `#[tokio::main]`"],
  ans: 1,
  why: "`async fn fetch` really returns `impl Future<Output = String>`, and every impl has its own anonymous future type with its own size. A vtable slot needs one fixed return type, so `Fetch` is not dyn compatible (E0038). Generic code (`&impl Fetch`) works, because each call site knows the concrete type. For `dyn`, make `fetch` return `Pin<Box<dyn Future>>` yourself.",
  key: "`async fn` in a trait works with generics. For `dyn Trait`, the future must be boxed into one common type: `Pin<Box<dyn Future<Output = T> + Send + '_>>`.",
  explain: `<p>Since Rust 1.75 a trait can declare <code>async fn</code>. It's shorthand for <code>fn fetch(&amp;self, id: u32) -&gt; impl Future&lt;Output = String&gt;</code>. Each impl's body becomes its own state machine type, as in <b>An async fn is a state machine</b>: <code>Disk</code>'s future holds <code>&amp;self</code> and <code>id</code>, <code>Cache</code>'s is a separate type that happens to hold the same fields. The types have no names and can differ in size.</p>
<p>That's fine for <b>generics</b>. <code>show(src: &amp;impl Fetch, ..)</code> is compiled once per type (see <b>Generics are copied, dyn is looked up</b>), and each copy knows exactly which future <code>src.fetch(id)</code> returns and how big it is. There's no runtime here: a 9-line <code>block_on</code> with <code>Waker::noop()</code> polls the future once, and since nothing in it waits, the first poll returns <code>Ready</code>.</p>
<p>With <code>&amp;dyn Fetch</code> the caller doesn't know the type. A vtable slot must return one type, and "a different future per impl" isn't one. So the trait is not dyn compatible, the same E0038 as in <b>Which traits can be dyn?</b>, this time "because method <code>fetch</code> is <code>async</code>".</p>
<ul><li><b>Generics</b> (<code>impl Fetch</code>, <code>T: Fetch</code>): no allocation, static dispatch. Use this when you can.</li><li><b>Boxed future</b>: <code>fn fetch(&amp;self, id: u32) -&gt; Pin&lt;Box&lt;dyn Future&lt;Output = String&gt; + Send + '_&gt;&gt;</code>. Every impl now returns the same type, so the trait is dyn compatible, at the cost of one heap allocation per call. This is what the <code>async-trait</code> crate writes for you.</li></ul>`,
  variants: [
    {
      id: "works", name: "Generic",
      code: aftExec({ pinImport: "pin", top: AFT_TOP, impls: AFT_IMPLS, param: "&impl Fetch" }),
      steps: [
        S(40, [aftT("main", "run", 40), aftT("show::<Disk>", "pending", null, [v("src", "&Disk", "ref", "&Disk"), v("id", "u32", "val", "1")])], [],
          { n: "`show` is generic, so this is `show::<Disk>`. Calling it only builds a future holding `src` and `id`. Nothing has run yet." }),
        S(33, [aftT("block_on", "run", 33, [v("fut", "Pin<&mut _>", "mut", "state 0: not started"), v("cx", "Context", "val", "noop waker")]), aftT("main", "wait", 40), aftT("show::<Disk>", "pending", null, [v("src", "&Disk", "ref", "&Disk"), v("id", "u32", "val", "1")])], [],
          { n: "`block_on` pins the future and polls it. The waker is `Waker::noop()`: nothing here ever waits, so nobody needs to be woken." }),
        S(25, [aftT("block_on", "wait", 33), aftT("main", "wait", 40), aftT("show::<Disk>", "run", 25, [v("src", "&Disk", "ref", "&Disk"), v("id", "u32", "val", "1")]), aftT("<Disk as Fetch>::fetch", "pending", null, [v("self", "&Disk", "ref", "&Disk"), v("id", "u32", "val", "1")])], [],
          { n: "`src.fetch(id)` calls Disk's `fetch`, which returns **Disk's own** anonymous future type: a state machine holding `self` and `id`. The compiler knows this exact type here, so it can store it inside `show`'s future." }),
        S(14, [aftT("block_on", "wait", 33), aftT("main", "wait", 40), aftT("show::<Disk>", "wait", 25, [v("src", "&Disk", "ref", "&Disk"), v("id", "u32", "val", "1")]), aftT("<Disk as Fetch>::fetch", "run", 14, [v("self", "&Disk", "ref", "&Disk"), v("id", "u32", "val", "1")])], [aftS1("h1")],
          { n: "`.await` polls it, and the body runs. `format!` allocates the result string on the heap." }),
        S(26, [aftT("block_on", "wait", 33), aftT("main", "wait", 40), aftT("show::<Disk>", "run", 26, [v("s", "String", "own", null, "h1")]), aftT("<Disk as Fetch>::fetch", "ready", null)], [aftS1("h1")],
          { o: "disk: item 1", n: "`fetch` returned `Ready` on its first poll, so `.await` hands the `String` to `s` without ever suspending." }),
        S(34, [aftT("block_on", "run", 34), aftT("main", "wait", 40), aftT("show::<Disk>", "ready", null), aftT("<Disk as Fetch>::fetch", "ready", null)], [aftS1("h1", "freed")],
          { n: "`show` finished, so `s` was dropped and its buffer freed. The poll returned `Ready(())` and `block_on` returns." }),
        S(41, [aftT("main", "run", 41), aftT("show::<Cache>", "pending", null, [v("src", "&Cache", "ref", "hits 3"), v("id", "u32", "val", "2")])], [],
          { n: "A second copy of `show`, `show::<Cache>`, compiled separately. Its future is a different type from `show::<Disk>`." }),
        S(20, [aftT("block_on", "wait", 33), aftT("main", "wait", 41), aftT("show::<Cache>", "wait", 25, [v("src", "&Cache", "ref", "hits 3"), v("id", "u32", "val", "2")]), aftT("<Cache as Fetch>::fetch", "run", 20, [v("self", "&Cache", "ref", "hits 3"), v("id", "u32", "val", "2")])], [aftS2("h2")],
          { n: "Cache's `fetch` is yet another future type. `show::<Cache>` knows that type at compile time, so again nothing is boxed." }),
        S(26, [aftT("block_on", "wait", 33), aftT("main", "wait", 41), aftT("show::<Cache>", "run", 26, [v("s", "String", "own", null, "h2")]), aftT("<Cache as Fetch>::fetch", "ready", null)], [aftS2("h2")],
          { o: "cache: item 2 (hits 3)" }),
        S(42, [aftT("main", "done", null), aftT("show::<Cache>", "ready", null)], [aftS2("h2", "freed")],
          { n: "Two impls, two future types, zero boxes. The only heap memory was the two result strings." }),
      ],
    },
    {
      id: "broken", name: "&dyn Fetch",
      code: aftExec({ pinImport: "pin", top: AFT_TOP, impls: AFT_IMPLS, param: "&dyn Fetch" }),
      err: {
        kind: "compile", lines: [24, 6],
        text: `error[E0038]: the trait \`Fetch\` is not dyn compatible
  --> src/main.rs:24:21
   |
24 | async fn show(src: &dyn Fetch, id: u32) {
   |                     ^^^^^^^^^ \`Fetch\` is not dyn compatible
   |
note: for a trait to be dyn compatible it needs to allow building a vtable
      for more information, visit <https://doc.rust-lang.org/reference/items/traits.html#dyn-compatibility>
  --> src/main.rs:6:14
   |
 5 | trait Fetch {
   |       ----- this trait is not dyn compatible...
 6 |     async fn fetch(&self, id: u32) -> String;
   |              ^^^^^ ...because method \`fetch\` is \`async\`
   = help: consider moving \`fetch\` to another trait
   = help: the following types implement \`Fetch\`:
             Disk
             Cache
           consider defining an enum where each variant holds one of these types,
           implementing \`Fetch\` for this new enum and using it instead`,
      },
      steps: [
        S(6, [aftT("main", "pending", null)], [],
          { n: "`async fn fetch` means `fn fetch(..) -> impl Future<Output = String>`. Disk's impl returns one anonymous future type, Cache's returns another. They are different types, and they could differ in size too." }),
        S(24, [aftT("main", "pending", null), aftT("show", "pending", null, [v("src", "&dyn Fetch", "bad", "no vtable possible")])], [],
          { n: "Through `&dyn Fetch`, `src.fetch(id)` would be a vtable call. But a vtable slot needs one return type, and the caller would need to know how many bytes the future takes. There's no single answer, so `Fetch` isn't dyn compatible: E0038. Use `&impl Fetch`, or box the future as in **Boxed future**." }),
      ],
    },
    {
      id: "boxed", name: "Boxed future",
      code: aftExec({ pinImport: "{pin, Pin}", top: AFT_BOX_TOP, impls: AFT_BOX_IMPLS, param: "&dyn Fetch" }),
      steps: [
        S(42, [aftT("main", "run", 42), aftT("show", "pending", null, [v("src", "&dyn Fetch", "ref", "&Disk + vtable"), v("id", "u32", "val", "1")])], [],
          { n: "`fetch` is now a plain method returning `BoxFut`, one concrete type for every impl. So `Fetch` is dyn compatible, and `&Disk` coerces to `&dyn Fetch`. Only one copy of `show` exists." }),
        S(16, [aftT("block_on", "wait", 35), aftT("main", "wait", 42), aftT("show", "run", 27, [v("src", "&dyn Fetch", "ref", "&Disk + vtable"), v("id", "u32", "val", "1")]), aftT("Disk::fetch", "run", 16)], [hp("h1", "Disk's async block", "state 0 · id = 1", "behind Pin<Box<dyn Future>>")],
          { n: "`src.fetch(id)` goes through the vtable to Disk's `fetch`. It builds the async block and `Box::pin` moves it to the heap. The caller gets a fat pointer (data + vtable), the same size whatever the impl." }),
        S(27, [aftT("block_on", "wait", 35), aftT("main", "wait", 42), aftT("show", "wait", 27, [v("src", "&dyn Fetch", "ref", "&Disk + vtable"), v("(temp)", "Pin<Box<dyn Future>>", "own", "data + vtable", "h1")])], [hp("h1", "Disk's async block", "running", "behind Pin<Box<dyn Future>>"), aftS1("h2")],
          { n: "`.await` polls the boxed future through its own `Future` vtable. The block runs and `format!` allocates the result." }),
        S(28, [aftT("block_on", "wait", 35), aftT("main", "wait", 42), aftT("show", "run", 28, [v("s", "String", "own", null, "h2")])], [hp("h1", "Disk's async block", "done", "behind Pin<Box<dyn Future>>", "freed"), aftS1("h2")],
          { o: "disk: item 1", n: "The future is done and the temporary `Box` is dropped: that's the extra allocation and free you pay per call for `dyn`." }),
        S(22, [aftT("block_on", "wait", 35), aftT("main", "wait", 43), aftT("show", "wait", 27, [v("src", "&dyn Fetch", "ref", "&Cache + vtable"), v("id", "u32", "val", "2")]), aftT("Cache::fetch", "run", 22)], [aftS1("h2", "freed"), hp("h3", "Cache's async block", "state 0 · self, id = 2", "behind Pin<Box<dyn Future>>")],
          { n: "The same `show` runs for `Cache`. Cache's async block captures `self` too, so its box holds a reference and `id`. The `'_` in `BoxFut<'_>` ties the box to that borrow of `self`." }),
        S(28, [aftT("block_on", "wait", 35), aftT("main", "wait", 43), aftT("show", "run", 28, [v("s", "String", "own", null, "h4")])], [hp("h3", "Cache's async block", "done", "behind Pin<Box<dyn Future>>", "freed"), aftS2("h4")],
          { o: "cache: item 2 (hits 3)" }),
        S(44, [aftT("main", "done", null), aftT("show", "ready", null)], [aftS2("h4", "freed")],
          { n: "Four allocations in total: two boxed futures and two strings. The generic version needed only the strings." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ async channel */
const acCode = (dropTx) => `use tokio::sync::mpsc;

#[tokio::main]
async fn main() {
    let (tx, mut rx) = mpsc::channel(8);
    for id in 1..=2 {
        let tx = tx.clone();
        tokio::spawn(async move {
            for i in 1..=2 {
                tx.send(format!("task {id}: msg {i}")).await.unwrap();
            }
        });
    }
${dropTx ? "    drop(tx);\n" : ""}    let mut got = Vec::new();
    while let Some(msg) = rx.recv().await {
        got.push(msg);
    }
    got.sort();
    for msg in &got { println!("{msg}"); }
    println!("closed after {} messages", got.len());
}`;
const acChan = (q, senders, s = "live") => hp("h1", "channel<String> (cap 8)", q, `senders ${senders} · receiver 1`, s);
const acTx = (s) => s === "rc" ? v("tx", "Sender<String>", "rc", null, "h1") : s === "bad" ? v("tx", "Sender<String>", "bad", "still alive", "h1") : v("tx", "Sender<String>", "dropped");
const acRx = () => v("rx", "Receiver<String>", "own", null, "h1");
const acTask = (id, st, l) => task(`task ${id}`, st, l, st === "done" || st === "pending" ? [] : [v("tx", "Sender<String>", "rc", null, "h1")]);

RF.lab({
  id: "async-channel", cat: "async", kind: "async", title: "tokio::mpsc: tasks talking over a channel",
  q: "`main` loops on `while let Some(msg) = rx.recv().await` while two spawned tasks send. While the queue is empty, what is `main`'s thread doing?",
  opts: ["Blocked inside `recv`, like `std::sync::mpsc`", "Free: the `main` task returns `Pending` and the thread can run other tasks until a message wakes it", "Spinning in a loop, checking the queue"],
  ans: 1,
  why: "`tokio::sync::mpsc::Receiver::recv` is an `async fn`. On an empty queue it registers the task's waker and returns `Pending`, so `.await` suspends the task and gives the thread back to the runtime. A `send` later wakes the task.",
  key: "An async channel closes when its last `Sender` drops: then `recv().await` returns `None`. Waiting on it suspends the task, not the thread.",
  explain: `<p><code>tokio::sync::mpsc::channel(8)</code> works like the <b>mpsc channels</b> lab, but its methods are <code>async</code>. <code>recv().await</code> returns <code>Some(msg)</code> while messages arrive, and <code>None</code> once the queue is empty and every <code>Sender</code> has been dropped. That <code>None</code> is what ends the <code>while let</code> loop.</p>
<p>The difference is what waiting costs. <code>std</code>'s <code>recv()</code> blocks the OS thread. tokio's <code>recv()</code> returns <code>Pending</code> and the task is parked, shown as <b>wait</b> in the Timeline, while the thread goes on to poll other tasks, such as the senders. Calling <code>std</code>'s blocking <code>recv</code> inside async code would stall the thread instead (see <b>Blocking inside async</b>).</p>
<p>The channel is <b>bounded</b>: with 8 messages queued, <code>send().await</code> waits for space, which gives you backpressure like <code>sync_channel</code>. The tasks run concurrently and their messages interleave differently on each run, so <code>main</code> collects and sorts them.</p>
<p>The <b>Hangs</b> variant forgets <code>drop(tx)</code>. Both tasks finish and drop their clones, but <code>main</code>'s own <code>tx</code> keeps the channel open, so <code>recv().await</code> never returns <code>None</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: acCode(true),
      steps: [
        S(5, [task("main task", "run", 5, [acTx("rc"), acRx()])], [acChan("[]", 1)],
          { n: "A bounded channel with room for 8 messages. One `Sender`, one `Receiver`." }),
        S(13, [task("main task", "run", 13, [acTx("rc"), acRx()]), acTask(1, "ready", null), acTask(2, "ready", null)], [acChan("[]", 3)],
          { n: "Each spawned task owns a clone of `tx`, so there are 3 senders. Spawning only queues the tasks: the runtime polls them when a worker thread is free." }),
        S(14, [task("main task", "run", 14, [acTx("dropped"), acRx()]), acTask(1, "ready", null), acTask(2, "ready", null)], [acChan("[]", 2)],
          { n: "`main` drops its own sender. Only the tasks' senders keep the channel open now." }),
        S(16, [task("main task", "wait", 16, [acTx("dropped"), acRx(), v("got", "Vec<String>", "own", "[]")]), acTask(1, "run", 10), acTask(2, "run", 10)], [acChan('["task 2: msg 1", "task 1: msg 1"]', 2)],
          { n: "The queue was empty, so `recv().await` returned `Pending` and `main` is suspended. The thread isn't blocked: the runtime uses it to poll the sender tasks. Their sends interleave in any order." }),
        S(17, [task("main task", "run", 17, [acTx("dropped"), acRx(), v("got", "Vec<String>", "own", '["task 2: msg 1"]'), v("msg", "String", "own", '"task 1: msg 1"')]), acTask(1, "run", 10), acTask(2, "run", 10)], [acChan("[]", 2)],
          { n: "Each `send` wakes `main`. `recv` returns `Some(msg)`, and the `String` moves from the channel into `got`." }),
        S(12, [task("main task", "run", 17, [acTx("dropped"), acRx(), v("got", "Vec<String>", "own", "3 messages")]), acTask(1, "done", null), acTask(2, "done", null)], [acChan('["task 1: msg 2"]', 0)],
          { n: "Both tasks have sent twice and finished, dropping their senders. Zero senders, but one message is still queued." }),
        S(16, [task("main task", "run", 16, [acTx("dropped"), acRx(), v("got", "Vec<String>", "own", "4 messages")]), acTask(1, "done", null), acTask(2, "done", null)], [acChan("[] (closed)", 0)],
          { n: "Queued messages are still delivered. Once the queue is empty and no `Sender` is left, `recv().await` returns `None` and the loop ends." }),
        S(20, [task("main task", "run", 20, [acTx("dropped"), acRx(), v("got", "Vec<String>", "own", "4 messages, sorted")]), acTask(1, "done", null), acTask(2, "done", null)], [acChan("[] (closed)", 0)],
          { o: "task 1: msg 1\ntask 1: msg 2\ntask 2: msg 1\ntask 2: msg 2", n: "From one sender, messages always arrive in order. Between the two tasks the order varies, so sorting makes the output stable." }),
        S(21, [task("main task", "run", 21, [acTx("dropped"), acRx(), v("got", "Vec<String>", "own", "4 messages, sorted")]), acTask(1, "done", null), acTask(2, "done", null)], [acChan("[] (closed)", 0)],
          { o: "closed after 4 messages" }),
        S(22, [task("main task", "done", null), acTask(1, "done", null), acTask(2, "done", null)], [acChan("[]", 0, "freed")]),
      ],
    },
    {
      id: "hang", name: "Hangs",
      code: acCode(false),
      err: {
        kind: "hang", lines: [15],
        text: `⏳ the program never exits.
   main still owns the original tx, so the channel has 1 live sender.
   rx.recv().await on line 15 waits for a message that can never come.
   fix: add drop(tx); after spawning the tasks.`,
      },
      steps: [
        S(5, [task("main task", "run", 5, [acTx("rc"), acRx()])], [acChan("[]", 1)]),
        S(13, [task("main task", "run", 13, [acTx("rc"), acRx()]), acTask(1, "ready", null), acTask(2, "ready", null)], [acChan("[]", 3)],
          { n: "Same as before: 3 senders. But this time `main` goes straight to the loop and keeps its `tx`." }),
        S(15, [task("main task", "wait", 15, [acTx("rc"), acRx(), v("got", "Vec<String>", "own", "[]")]), acTask(1, "run", 10), acTask(2, "run", 10)], [acChan('["task 1: msg 1"]', 3)],
          { n: "The tasks send and `main` receives, exactly like the working version." }),
        S(15, [task("main task", "wait", 15, [acTx("bad"), acRx(), v("got", "Vec<String>", "own", "4 messages")]), acTask(1, "done", null), acTask(2, "done", null)], [acChan("[]", 1)],
          { n: "All 4 messages arrived and both tasks are done. The queue is empty, but one `Sender` is alive: `main`'s own `tx`. `recv` returns `Pending`, not `None`." }),
        S(15, [task("main task", "wait", 15, [acTx("bad"), acRx(), v("got", "Vec<String>", "own", "4 messages")]), acTask(1, "done", null), acTask(2, "done", null)], [acChan("[]", 1)],
          { n: "Nothing will ever wake the task, because only a `send` or the last `Sender` dropping would. The runtime sits idle with no CPU use, and nothing prints." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ joinset */
const jsT = (name, st, l, vars = []) => f(name, vars, { st, l });
const jsSet = (val, s = "own") => v("set", "JoinSet<u32>", s, val);
const jsHead = `use tokio::task::JoinSet;
use tokio::time::{sleep, Duration};
`;
RF.lab({
  id: "joinset", cat: "async", kind: "async", title: "JoinSet: spawn many, collect as they finish",
  q: "Tasks 1, 2 and 3 are spawned into a `JoinSet` in that order. They sleep 30, 10 and 20 ms. In what order does `while let Some(res) = set.join_next().await` see them?",
  opts: ["1, 2, 3: the order they were spawned", "2, 3, 1: the order they finish", "Random: the order changes on every run"],
  ans: 1,
  why: "`join_next()` returns whichever task completes next. Task 2 wakes at 10 ms, task 3 at 20 ms, task 1 at 30 ms. The sleeps are 10 ms apart, so the order is the same on every run.",
  key: "A `JoinSet` owns a group of tasks: `join_next().await` hands them back in completion order, and dropping the set aborts whatever is still running.",
  explain: `<p><code>JoinSet::spawn</code> works like <code>tokio::spawn</code>: the task starts running on the runtime right away, and it must be <code>Send + 'static</code> (see <b>tokio::spawn needs 'static</b>). The difference is who holds the handle. The set keeps every handle, and <code>join_next().await</code> returns <code>Some(result)</code> for the next task to finish, or <code>None</code> once the set is empty.</p>
<p>Compare a <code>Vec&lt;JoinHandle&gt;</code> awaited in a <code>for</code> loop. That also runs all three tasks at once, but you get the results in spawn order: you wait 30 ms for task 1 before you even look at task 2, which finished 20 ms earlier. With a <code>JoinSet</code> you can act on each result as soon as it exists.</p>
<p>Each result is a <code>Result&lt;T, JoinError&gt;</code>. If a task panics, the panic stays inside that task: <code>join_next</code> returns <code>Err</code>, and <code>is_panic()</code> tells you why (<b>Panic</b> variant).</p>
<p>A plain <code>JoinHandle</code> detaches its task when dropped: the task keeps running. A <code>JoinSet</code> is stricter: dropping it aborts every task still inside (<b>Drop</b> variant). The aborted task is cancelled at its pending <code>.await</code>, just like the loser in <b>select! cancels the loser</b>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: jsHead + `
async fn work(id: u32, ms: u64) -> u32 {
    sleep(Duration::from_millis(ms)).await;
    id
}

#[tokio::main]
async fn main() {
    let mut set = JoinSet::new();
    set.spawn(work(1, 30));
    set.spawn(work(2, 10));
    set.spawn(work(3, 20));
    while let Some(res) = set.join_next().await {
        let id = res.unwrap();
        println!("task {id} finished");
    }
    println!("all done");
}`,
      steps: [
        S(11, [jsT("main task", "run", 11, [jsSet("empty")])], [], { n: "An empty `JoinSet`. Its type becomes `JoinSet<u32>` because the tasks return `u32`." }),
        S(14, [jsT("main task", "run", 14, [jsSet("3 tasks")]), jsT("task 1", "ready", null), jsT("task 2", "ready", null), jsT("task 3", "ready", null)], [],
          { n: "Each `spawn` hands a task to the runtime and keeps its handle inside the set. `main` doesn't wait here: all three are queued to start." }),
        S(5, [jsT("main task", "wait", 15, [jsSet("3 running")]), jsT("task 1", "sleep", 5), jsT("task 2", "sleep", 5), jsT("task 3", "sleep", 5)], [],
          { time: "t = 0 ms", n: "All three tasks start their timers at the same time. No task is done yet, so `join_next().await` returns `Pending` and `main` is suspended." }),
        S(17, [jsT("main task", "run", 17, [jsSet("2 running"), v("id", "u32", "val", "2")]), jsT("task 1", "sleep", 5), jsT("task 2", "done", null), jsT("task 3", "sleep", 5)], [],
          { time: "t = 10 ms", o: "task 2 finished", n: "Task 2 finishes first. `join_next` wakes `main` and returns `Some(Ok(2))`, even though task 2 was spawned second." }),
        S(17, [jsT("main task", "run", 17, [jsSet("1 running"), v("id", "u32", "val", "3")]), jsT("task 1", "sleep", 5), jsT("task 2", "done", null), jsT("task 3", "done", null)], [],
          { time: "t = 20 ms", o: "task 3 finished" }),
        S(17, [jsT("main task", "run", 17, [jsSet("empty"), v("id", "u32", "val", "1")]), jsT("task 1", "done", null), jsT("task 2", "done", null), jsT("task 3", "done", null)], [],
          { time: "t = 30 ms", o: "task 1 finished", n: "Task 1 was spawned first but sleeps longest, so it comes back last." }),
        S(15, [jsT("main task", "run", 15, [jsSet("empty")]), jsT("task 1", "done", null), jsT("task 2", "done", null), jsT("task 3", "done", null)], [],
          { time: "t = 30 ms", n: "The set is empty, so `join_next()` returns `None` and the loop ends." }),
        S(19, [jsT("main task", "run", 19, [jsSet("empty")]), jsT("task 1", "done", null), jsT("task 2", "done", null), jsT("task 3", "done", null)], [],
          { time: "t = 30 ms", o: "all done", n: "Total ≈ 30 ms, the longest single sleep. Awaiting three `JoinHandle`s in spawn order would also take 30 ms, but would print 1, 2, 3." }),
        S(20, [jsT("main task", "done", null, [jsSet("dropped", "dropped")]), jsT("task 1", "done", null), jsT("task 2", "done", null), jsT("task 3", "done", null)], []),
      ],
    },
    {
      id: "drop", name: "Drop",
      code: jsHead + `
async fn work(id: u32, ms: u64) -> u32 {
    sleep(Duration::from_millis(ms)).await;
    println!("task {id} woke up");
    id
}

#[tokio::main]
async fn main() {
    let mut set = JoinSet::new();
    set.spawn(work(1, 30));
    set.spawn(work(2, 10));
    set.spawn(work(3, 20));
    let first = set.join_next().await.unwrap().unwrap();
    println!("first: task {first}");
    drop(set);
    sleep(Duration::from_millis(50)).await;
    println!("main done");
}`,
      err: {
        kind: "note", status: "EXITED 0 · tasks cancelled", lines: [18],
        text: `note: "task 1 woke up" and "task 3 woke up" never print.
      drop(set) aborts every task still in the set. They were sleeping at line 5,
      and they are cancelled right there. main waits 50 ms afterwards: nothing wakes.`,
      },
      steps: [
        S(15, [jsT("main task", "run", 15, [jsSet("3 tasks")]), jsT("task 1", "ready", null), jsT("task 2", "ready", null), jsT("task 3", "ready", null)], [],
          { n: "Same three tasks. This time `work` prints when it wakes, so you can see which tasks get that far." }),
        S(5, [jsT("main task", "wait", 16, [jsSet("3 running")]), jsT("task 1", "sleep", 5), jsT("task 2", "sleep", 5), jsT("task 3", "sleep", 5)], [],
          { time: "t = 0 ms", n: "`main` waits for the first task to finish, just once instead of in a loop." }),
        S(6, [jsT("main task", "wait", 16, [jsSet("3 running")]), jsT("task 1", "sleep", 5), jsT("task 2", "run", 6), jsT("task 3", "sleep", 5)], [],
          { time: "t = 10 ms", o: "task 2 woke up" }),
        S(17, [jsT("main task", "run", 17, [jsSet("2 running"), v("first", "u32", "val", "2")]), jsT("task 1", "sleep", 5), jsT("task 2", "done", null), jsT("task 3", "sleep", 5)], [],
          { time: "t = 10 ms", o: "first: task 2", n: "`main` has the result it wanted. Tasks 1 and 3 are still sleeping inside the set." }),
        S(18, [jsT("main task", "run", 18, [jsSet("dropped", "dropped"), v("first", "u32", "val", "2")]), jsT("task 1", "killed", 5), jsT("task 2", "done", null), jsT("task 3", "killed", 5)], [],
          { time: "t = 10 ms", n: "Dropping a `JoinSet` aborts every task it still holds. Tasks 1 and 3 are cancelled at their pending `.await` on line 5. A dropped `JoinHandle` would have let them keep running." }),
        S(19, [jsT("main task", "sleep", 19, [v("first", "u32", "val", "2")]), jsT("task 1", "killed", null), jsT("task 2", "done", null), jsT("task 3", "killed", null)], [],
          { time: "t = 30 ms", n: "Their timers would have fired by now. Nothing prints: those tasks no longer exist." }),
        S(20, [jsT("main task", "run", 20, [v("first", "u32", "val", "2")]), jsT("task 1", "killed", null), jsT("task 2", "done", null), jsT("task 3", "killed", null)], [],
          { time: "t = 60 ms", o: "main done" }),
        S(21, [jsT("main task", "done", null), jsT("task 1", "killed", null), jsT("task 2", "done", null), jsT("task 3", "killed", null)], []),
      ],
    },
    {
      id: "panic", name: "Panic",
      code: jsHead + `
async fn work(id: u32, ms: u64) -> u32 {
    sleep(Duration::from_millis(ms)).await;
    if id == 3 {
        panic!("task 3 failed");
    }
    id
}

#[tokio::main]
async fn main() {
    let mut set = JoinSet::new();
    set.spawn(work(1, 30));
    set.spawn(work(2, 10));
    set.spawn(work(3, 20));
    while let Some(res) = set.join_next().await {
        match res {
            Ok(id) => println!("task {id} finished"),
            Err(e) => println!("a task panicked: {}", e.is_panic()),
        }
    }
    println!("all done");
}`,
      err: {
        kind: "note", lines: [7, 21],
        text: `thread 'tokio-rt-worker' panicked at src/main.rs:7:9:
task 3 failed
note: the program still exits normally (code 0).
      The panic ends task 3 only. The runtime catches it, and join_next
      returns Err(JoinError) for that task. main keeps looping.`,
      },
      steps: [
        S(17, [jsT("main task", "run", 17, [jsSet("3 tasks")]), jsT("task 1", "ready", null), jsT("task 2", "ready", null), jsT("task 3", "ready", null)], []),
        S(5, [jsT("main task", "wait", 18, [jsSet("3 running")]), jsT("task 1", "sleep", 5), jsT("task 2", "sleep", 5), jsT("task 3", "sleep", 5)], [], { time: "t = 0 ms" }),
        S(20, [jsT("main task", "run", 20, [jsSet("2 running"), v("res", "Result<u32, JoinError>", "own", "Ok(2)")]), jsT("task 1", "sleep", 5), jsT("task 2", "done", null), jsT("task 3", "sleep", 5)], [],
          { time: "t = 10 ms", o: "task 2 finished" }),
        S(7, [jsT("main task", "wait", 18, [jsSet("2 running")]), jsT("task 1", "sleep", 5), jsT("task 2", "done", null), jsT("task 3", "killed", 7)], [],
          { time: "t = 20 ms", n: "Task 3 panics. The panic message goes to stderr, but it only unwinds task 3. The runtime catches it at the task boundary, and the worker thread carries on." }),
        S(21, [jsT("main task", "run", 21, [jsSet("1 running"), v("res", "Result<u32, JoinError>", "own", "Err(JoinError)")]), jsT("task 1", "sleep", 5), jsT("task 2", "done", null), jsT("task 3", "killed", null)], [],
          { time: "t = 20 ms", o: "a task panicked: true", n: "`join_next` returns `Some(Err(e))`. `e.is_panic()` is `true` (the other kind of `JoinError` is a cancelled task). Calling `res.unwrap()` here would re-panic in `main`." }),
        S(20, [jsT("main task", "run", 20, [jsSet("empty"), v("res", "Result<u32, JoinError>", "own", "Ok(1)")]), jsT("task 1", "done", null), jsT("task 2", "done", null), jsT("task 3", "killed", null)], [],
          { time: "t = 30 ms", o: "task 1 finished", n: "The other tasks were never affected." }),
        S(24, [jsT("main task", "run", 24, [jsSet("empty")]), jsT("task 1", "done", null), jsT("task 2", "done", null), jsT("task 3", "killed", null)], [],
          { time: "t = 30 ms", o: "all done" }),
        S(25, [jsT("main task", "done", null), jsT("task 1", "done", null), jsT("task 2", "done", null), jsT("task 3", "killed", null)], []),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ tokio-mutex */
const tmT = (name, st, l, vars = []) => f(name, vars, { st, l });
const tmLog = (val, strong, lock, s = "live") => hp("h1", "ArcInner<Mutex<Vec<String>>>", val, `strong ${strong} · ${lock}`, s);
const tmL = (s = "rc") => s === "rc" ? v("l", "Arc<Mutex<..>>", "rc", null, "h1") : v("l", "Arc<Mutex<..>>", s, s === "moved" ? "moved → task" : null);
const tmMain = (st, l, extra = []) => tmT("main task", st, l, [v("log", "Arc<Mutex<Vec<String>>>", "rc", null, "h1"), ...extra]);
const tmA = '["a: locked"]', tmAA = '["a: locked", "a: done"]', tmAAB = '["a: locked", "a: done", "b: locked"]';
RF.lab({
  id: "tokio-mutex", cat: "async", kind: "async", title: "tokio::sync::Mutex: holding a lock across .await",
  q: "Task `a` holds a `tokio::sync::Mutex` guard across a 30 ms sleep. Task `b` calls `.lock().await` on the same mutex meanwhile. What does `b` do while it waits?",
  opts: ["It blocks its worker thread until `a` unlocks", "It yields: `lock().await` returns `Pending`, and the thread runs other tasks until `a` unlocks", "It fails to compile, like a `std` guard across `.await`"],
  ans: 1,
  why: "`tokio::sync::Mutex::lock` is an `async fn`. When the mutex is taken, it registers the task's waker and returns `Pending`. Dropping `a`'s guard wakes `b`. The guard is `Send`, so holding it across an `.await` inside `tokio::spawn` compiles.",
  key: "Use `tokio::sync::Mutex` only when you must hold the lock across an `.await`. For short critical sections with no `.await` inside, a `std::sync::Mutex` is simpler and faster.",
  explain: `<p><b>Holding a std Mutex across .await</b> showed why a <code>std::sync::MutexGuard</code> can't be stored in a spawned future. <code>tokio::sync::Mutex</code> is built for exactly that case. Its guard is <code>Send</code>, so the task may suspend while holding it and resume on another worker thread, and waiting for the lock is an <code>.await</code> that frees the thread instead of blocking it.</p>
<p>It is also fair: waiters get the lock in the order they asked for it. Here <code>b</code> asks at 10 ms, while <code>a</code> is still asleep holding the guard, so <code>b</code>'s entry always lands after both of <code>a</code>'s.</p>
<p>tokio's own docs say to prefer <code>std::sync::Mutex</code> when you can. It's cheaper, and if you lock, change some data and unlock with no <code>.await</code> in between, nothing can go wrong. The async mutex is for things like a connection that must stay locked during an I/O call. Even then, it's often better to hand the resource to one task and talk to it over a channel (see <b>tokio::mpsc: tasks talking over a channel</b>).</p>
<p>An async mutex is still a mutex. It is not reentrant, so locking it twice in the same task waits forever (<b>Hangs</b> variant), like the <b>Deadlock</b> lab with one participant.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::sync::Arc;
use tokio::sync::Mutex;
use tokio::time::{sleep, Duration};

#[tokio::main]
async fn main() {
    let log: Arc<Mutex<Vec<String>>> = Arc::new(Mutex::new(Vec::new()));
    let l = Arc::clone(&log);
    let a = tokio::spawn(async move {
        let mut v = l.lock().await;
        v.push(String::from("a: locked"));
        sleep(Duration::from_millis(30)).await;
        v.push(String::from("a: done"));
    });
    sleep(Duration::from_millis(10)).await;
    let l = Arc::clone(&log);
    let b = tokio::spawn(async move {
        let mut v = l.lock().await;
        v.push(String::from("b: locked"));
    });
    a.await.unwrap();
    b.await.unwrap();
    for line in log.lock().await.iter() {
        println!("{line}");
    }
}`,
      steps: [
        S(7, [tmMain("run", 7)], [tmLog("[]", 1, "unlocked")],
          { n: "One shared log behind an `Arc`. The `Mutex` here is `tokio::sync::Mutex`, imported on line 2." }),
        S(9, [tmMain("run", 9, [tmL("moved"), v("a", "JoinHandle<()>", "own", "task a")]), tmT("task a", "ready", null, [tmL()])], [tmLog("[]", 2, "unlocked")],
          { n: "Task `a` gets its own `Arc` clone, like in the std version." }),
        S(10, [tmMain("sleep", 15, [v("a", "JoinHandle<()>", "own", "task a")]), tmT("task a", "run", 10, [tmL(), v("v", "MutexGuard<Vec<String>>", "mut", null, "h1")])], [tmLog("[]", 2, "locked by a")],
          { time: "t = 0 ms", n: "The mutex is free, so `lock().await` completes at once and `a` gets a guard." }),
        S(12, [tmMain("sleep", 15, [v("a", "JoinHandle<()>", "own", "task a")]), tmT("task a", "sleep", 12, [tmL(), v("v", "MutexGuard<Vec<String>>", "mut", "held across .await", "h1")])], [tmLog(tmA, 2, "locked by a")],
          { time: "t = 0 ms", n: "`a` suspends with the guard saved inside its future. This compiles: tokio's `MutexGuard` is `Send`, so the future is too." }),
        S(18, [tmMain("wait", 21, [v("a", "JoinHandle<()>", "own", "task a"), v("b", "JoinHandle<()>", "own", "task b")]),
          tmT("task a", "sleep", 12, [tmL(), v("v", "MutexGuard<Vec<String>>", "mut", "held across .await", "h1")]),
          tmT("task b", "wait", 18, [tmL(), v("v", "MutexGuard<Vec<String>>", "uninit", "waiting")])], [tmLog(tmA, 3, "locked by a · 1 waiter")],
          { time: "t = 10 ms", n: "`b` asks for the lock while `a` holds it. `lock().await` returns `Pending`: `b` is queued as a waiter and its worker thread is free to run other tasks. A `std` mutex would block the thread here." }),
        S(13, [tmMain("wait", 21, [v("a", "JoinHandle<()>", "own", "task a"), v("b", "JoinHandle<()>", "own", "task b")]),
          tmT("task a", "run", 13, [tmL(), v("v", "MutexGuard<Vec<String>>", "mut", null, "h1")]),
          tmT("task b", "wait", 18, [tmL(), v("v", "MutexGuard<Vec<String>>", "uninit", "waiting")])], [tmLog(tmAA, 3, "locked by a · 1 waiter")],
          { time: "t = 30 ms", n: "`a` wakes up still holding the lock, so nothing could have changed the log in between." }),
        S(14, [tmMain("wait", 21, [v("a", "JoinHandle<()>", "own", "task a"), v("b", "JoinHandle<()>", "own", "task b")]),
          tmT("task a", "done", null), tmT("task b", "ready", 18, [tmL(), v("v", "MutexGuard<Vec<String>>", "uninit", "waiting")])], [tmLog(tmAA, 2, "handed to b")],
          { time: "t = 30 ms", n: "`a` ends: its guard drops, then its `Arc`. Unlocking wakes the first waiter, `b`." }),
        S(19, [tmMain("wait", 22, [v("a", "JoinHandle<()>", "moved", "awaited"), v("b", "JoinHandle<()>", "own", "task b")]),
          tmT("task a", "done", null), tmT("task b", "run", 19, [tmL(), v("v", "MutexGuard<Vec<String>>", "mut", null, "h1")])], [tmLog(tmAAB, 2, "locked by b")],
          { time: "t = 30 ms" }),
        S(23, [tmMain("run", 23, [v("a", "JoinHandle<()>", "moved", "awaited"), v("b", "JoinHandle<()>", "moved", "awaited")]), tmT("task a", "done", null), tmT("task b", "done", null)], [tmLog(tmAAB, 1, "locked by main")],
          { time: "t = 30 ms", n: "Both tasks are done. `main` locks the log with `.await` too: async code always locks a tokio mutex this way." }),
        S(24, [tmMain("run", 24, [v("a", "JoinHandle<()>", "moved", "awaited"), v("b", "JoinHandle<()>", "moved", "awaited")]), tmT("task a", "done", null), tmT("task b", "done", null)], [tmLog(tmAAB, 1, "locked by main")],
          { o: "a: locked\na: done\nb: locked", n: "`a`'s two entries are together, because no one else could lock the log while `a` slept." }),
        S(26, [tmT("main task", "done", null, [v("log", "Arc<Mutex<Vec<String>>>", "dropped")]), tmT("task a", "done", null), tmT("task b", "done", null)], [tmLog(tmAAB, 0, "unlocked", "freed")]),
      ],
    },
    {
      id: "hang", name: "Hangs",
      code: `use std::sync::Arc;
use tokio::sync::Mutex;

async fn count(log: &Mutex<Vec<String>>) -> usize {
    log.lock().await.len()
}

#[tokio::main]
async fn main() {
    let log: Arc<Mutex<Vec<String>>> = Arc::new(Mutex::new(Vec::new()));
    let mut v = log.lock().await;
    v.push(String::from("hello"));
    println!("pushed while holding the lock");
    let n = count(&log).await;
    println!("entries: {n}");
}`,
      err: {
        kind: "hang", lines: [11, 14],
        text: `⏳ the program never exits.
   main still holds the guard v from line 11 when it calls count on line 14.
   count asks for the same lock and waits for v to drop, which only happens
   when main returns. tokio's Mutex is not reentrant, and nothing detects this.
   fix: drop(v); before calling count, or pass &v to the code that needs it.`,
      },
      steps: [
        S(11, [tmT("main", "run", 11, [v("log", "Arc<Mutex<Vec<String>>>", "rc", null, "h1"), v("v", "MutexGuard<Vec<String>>", "mut", null, "h1")])], [tmLog("[]", 1, "locked by main")],
          { n: "`main` takes the lock and keeps the guard in `v`." }),
        S(13, [tmT("main", "run", 13, [v("log", "Arc<Mutex<Vec<String>>>", "rc", null, "h1"), v("v", "MutexGuard<Vec<String>>", "mut", null, "h1")])], [tmLog('["hello"]', 1, "locked by main")],
          { o: "pushed while holding the lock" }),
        S(5, [tmT("count()", "wait", 5, [v("log", "&Mutex<Vec<String>>", "ref", null, "h1")]), tmT("main", "wait", 14, [v("log", "Arc<Mutex<Vec<String>>>", "rc", null, "h1"), v("v", "MutexGuard<Vec<String>>", "bad", "still held", "h1")])], [tmLog('["hello"]', 1, "locked by main · 1 waiter")],
          { n: "`count` runs inside the same task and asks for the lock. It's taken, by `v`, so `lock().await` returns `Pending` and the task is queued as a waiter." }),
        S(5, [tmT("count()", "wait", 5, [v("log", "&Mutex<Vec<String>>", "ref", null, "h1")]), tmT("main", "wait", 14, [v("log", "Arc<Mutex<Vec<String>>>", "rc", null, "h1"), v("v", "MutexGuard<Vec<String>>", "bad", "still held", "h1")])], [tmLog('["hello"]', 1, "locked by main · 1 waiter")],
          { n: "Only dropping `v` would wake it, and `v` lives in the very task that is waiting. The runtime is idle and line 15 never runs. A `std` mutex would deadlock or panic the same way." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ timeout */
const toT = (name, st, l, vars = []) => f(name, vars, { st, l });
const toLimit = () => v("limit", "Duration", "val", "100 ms");
RF.lab({
  id: "timeout", cat: "async", kind: "async", title: "tokio::time::timeout: give up after a deadline",
  q: "`timeout(100 ms, work(\"slow\", 500))` gives up at 100 ms. What happens to the `work` future at that moment?",
  opts: ["It keeps running and prints \"slow finished\" at 500 ms", "It's dropped right there, so the code after its `.await` never runs", "`timeout` waits for it to finish, then returns `Err` because it was late"],
  ans: 1,
  why: "`timeout` wraps the future and polls it alongside a timer. When the timer fires first, `timeout` returns `Err(Elapsed)` and drops the inner future while it's suspended at its `sleep`. Dropping a future is cancelling it.",
  key: "`timeout(d, fut).await` gives `Ok(output)` if `fut` finishes within `d`, otherwise `Err(Elapsed)`, and `fut` is dropped at the deadline. A spawned task is different: timing out its `JoinHandle` does not stop the task.",
  explain: `<p><code>tokio::time::timeout(duration, future)</code> returns a new future. Each time it's polled, it polls the inner future first, then checks a timer. It's a <code>select!</code> between your future and a sleep, packaged as a function (see <b>select! cancels the loser</b>).</p>
<p>If the inner future finishes in time, you get <code>Ok(value)</code>. If the deadline passes first, you get <code>Err(Elapsed)</code> and the inner future is dropped, so whatever came after its pending <code>.await</code> never runs. In the <b>Future</b> variant, <code>main</code> waits long enough for "slow finished" to have printed. It doesn't print.</p>
<p>The <b>Spawned task</b> variant wraps a <code>JoinHandle</code> instead. Timing out drops the handle, and dropping a <code>JoinHandle</code> <i>detaches</i> the task; it keeps running. If you want the task stopped, keep the handle (<code>timeout(d, &amp;mut handle)</code>) and call <code>handle.abort()</code> after a timeout.</p>`,
  variants: [
    {
      id: "future", name: "Future",
      code: `use tokio::time::{sleep, timeout, Duration};

async fn work(name: &str, ms: u64) -> &str {
    println!("{name} started");
    sleep(Duration::from_millis(ms)).await;
    println!("{name} finished");
    name
}

#[tokio::main]
async fn main() {
    let limit = Duration::from_millis(100);
    match timeout(limit, work("fast", 10)).await {
        Ok(name) => println!("{name}: ok"),
        Err(_) => println!("fast: timed out"),
    }
    match timeout(limit, work("slow", 500)).await {
        Ok(name) => println!("{name}: ok"),
        Err(_) => println!("slow: timed out"),
    }
    sleep(Duration::from_millis(500)).await;
    println!("done");
}`,
      steps: [
        S(4, [toT("main task", "wait", 13, [toLimit()]), toT('work("fast")', "run", 4)], [],
          { time: "t = 0 ms", o: "fast started", n: "`timeout` polls the `work` future, which prints and reaches its sleep. The 100 ms deadline timer starts now too." }),
        S(5, [toT("main task", "wait", 13, [toLimit()]), toT('work("fast")', "sleep", 5)], [],
          { time: "t = 0 ms", n: "Two timers are armed: the future's own 10 ms sleep and `timeout`'s 100 ms deadline." }),
        S(6, [toT("main task", "wait", 13, [toLimit()]), toT('work("fast")', "run", 6)], [],
          { time: "t = 10 ms", o: "fast finished", n: "The 10 ms sleep ends first, and the future runs to completion." }),
        S(14, [toT("main task", "run", 14, [toLimit(), v("name", "&str", "val", '"fast"')]), toT('work("fast")', "done", null)], [],
          { time: "t = 10 ms", o: "fast: ok", n: "It finished before the deadline, so `timeout` returns `Ok` with the future's output. The unused deadline timer is dropped." }),
        S(4, [toT("main task", "wait", 17, [toLimit()]), toT('work("fast")', "done", null), toT('work("slow")', "run", 4)], [],
          { time: "t = 10 ms", o: "slow started", n: "A fresh `timeout`, with its own deadline 100 ms from now: t = 110 ms." }),
        S(5, [toT("main task", "wait", 17, [toLimit()]), toT('work("fast")', "done", null), toT('work("slow")', "sleep", 5)], [],
          { time: "t = 10 ms", n: "This future wants to sleep until t = 510 ms. The deadline comes first." }),
        S(19, [toT("main task", "run", 19, [toLimit()]), toT('work("fast")', "done", null), toT('work("slow")', "killed", 5)], [],
          { time: "t = 110 ms", o: "slow: timed out", n: "The deadline fires. `timeout` returns `Err(Elapsed)` and drops the `work` future while it's suspended at line 5. That drop is the cancellation." }),
        S(21, [toT("main task", "sleep", 21, [toLimit()]), toT('work("fast")', "done", null), toT('work("slow")', "killed", null)], [],
          { time: "t = 510 ms", n: "This is when the slow future's sleep would have ended. Nothing runs: the future no longer exists." }),
        S(22, [toT("main task", "run", 22, [toLimit()]), toT('work("fast")', "done", null), toT('work("slow")', "killed", null)], [],
          { time: "t = 610 ms", o: "done", n: "\"slow finished\" never printed." }),
        S(23, [toT("main task", "done", null), toT('work("fast")', "done", null), toT('work("slow")', "killed", null)], [], { time: "t = 610 ms" }),
      ],
    },
    {
      id: "spawned", name: "Spawned task",
      code: `use tokio::time::{sleep, timeout, Duration};

async fn work(name: &str, ms: u64) -> &str {
    println!("{name} started");
    sleep(Duration::from_millis(ms)).await;
    println!("{name} finished");
    name
}

#[tokio::main]
async fn main() {
    let handle = tokio::spawn(work("slow", 300));
    match timeout(Duration::from_millis(100), handle).await {
        Ok(res) => println!("{}: ok", res.unwrap()),
        Err(_) => println!("slow: timed out"),
    }
    sleep(Duration::from_millis(400)).await;
    println!("done");
}`,
      err: {
        kind: "note", lines: [12, 13],
        text: `note: "slow finished" printed after "slow: timed out".
      timeout dropped the JoinHandle, not the task. Dropping a JoinHandle
      detaches the task, so it kept running to the end.
      fix: timeout(d, &mut handle), then handle.abort() on Err.`,
      },
      steps: [
        S(12, [toT("main task", "run", 12, [v("handle", "JoinHandle<&str>", "own", "task slow")]), toT('task "slow"', "ready", null)], [],
          { time: "t = 0 ms", n: "`tokio::spawn` hands the future to the runtime as its own task. `main` only keeps a `JoinHandle` to it." }),
        S(4, [toT("main task", "wait", 13, [v("handle", "JoinHandle<&str>", "moved", "inside timeout")]), toT('task "slow"', "run", 4)], [],
          { time: "t = 0 ms", o: "slow started", n: "This time `timeout` wraps the `JoinHandle`, a future that completes when the task does. The task runs on its own." }),
        S(5, [toT("main task", "wait", 13, [v("handle", "JoinHandle<&str>", "moved", "inside timeout")]), toT('task "slow"', "sleep", 5)], [],
          { time: "t = 0 ms" }),
        S(15, [toT("main task", "run", 15, [v("handle", "JoinHandle<&str>", "dropped", "detached")]), toT('task "slow"', "sleep", 5)], [],
          { time: "t = 100 ms", o: "slow: timed out", n: "The deadline fires and `timeout` drops what it was waiting on: the `JoinHandle`. Dropping a handle detaches the task. It doesn't cancel it." }),
        S(6, [toT("main task", "sleep", 17), toT('task "slow"', "run", 6)], [],
          { time: "t = 300 ms", o: "slow finished", n: "The task is still alive and finishes on schedule. Its result is thrown away, since nobody holds the handle." }),
        S(18, [toT("main task", "run", 18), toT('task "slow"', "done", null)], [],
          { time: "t = 500 ms", o: "done", n: "To really stop it, keep the handle with `timeout(d, &mut handle)` and call `handle.abort()` on `Err`." }),
        S(19, [toT("main task", "done", null), toT('task "slow"', "done", null)], [], { time: "t = 500 ms" }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ async recursion */
const arT = (name, st, l, vars = []) => f(name, vars, { st, l });
const arBox = (id, n, val, s = "live", to) => hp(id, `Pin<Box<sum_to(${n}) future>>`, val, "heap · a few dozen bytes", s, to);
const arCode = (call) => `async fn sum_to(n: u64) -> u64 {
    println!("enter {n}");
    if n == 0 {
        return 0;
    }
    let rest = ${call}.await;
    println!("leave {n}");
    n + rest
}

#[tokio::main]
async fn main() {
    let total = sum_to(2).await;
    println!("total = {total}");
}`;
const arMain = (st, l, total) => arT("main task", st, l, [total == null ? v("total", "u64", "uninit") : v("total", "u64", "val", `${total}`)]);
const arInner = (to) => v("inner", "Pin<Box<impl Future>>", "own", null, to);
RF.lab({
  id: "async-recursion", cat: "async", kind: "async", title: "Recursive async fn: why it needs Box::pin",
  q: "`async fn sum_to(n)` awaits `sum_to(n - 1)` directly, with no `Box`. What does rustc say?",
  opts: ["It compiles: async recursion works like normal recursion", "error[E0733]: the future would have to contain itself, so its size would be infinite", "It compiles, but overflows the stack at runtime for large `n`"],
  ans: 1,
  why: "An `async fn` compiles to a state machine that stores the future it's awaiting. `sum_to(n)`'s future would store a `sum_to(n - 1)` future, which stores another, and so on: a type that contains itself has no finite size. `Box::pin` breaks the chain: the state stores an 8-byte pointer, and the inner future lives on the heap.",
  key: "A recursive `async fn` needs indirection: `Box::pin(sum_to(n - 1)).await`, or a function returning `Pin<Box<dyn Future>>`. Same reason a recursive struct needs `Box`.",
  explain: `<p>A normal recursive <code>fn</code> is fine, because each call gets a new stack frame at runtime. An <code>async fn</code> works differently: calling it returns a <b>future</b>, a value whose size must be known at compile time (see <b>An async fn is a state machine</b>). While suspended at an <code>.await</code>, the state machine stores the future it is awaiting, inline.</p>
<p>So <code>sum_to</code>'s future would contain a <code>sum_to</code> future, which contains another one, forever. That's the same problem as <code>struct List { next: Option&lt;List&gt; }</code> in <b>Box and recursive types</b>, and the fix is the same: put the inner one behind a pointer.</p>
<ul><li><b>Box::pin at the call</b>: <code>Box::pin(sum_to(n - 1)).await</code>. Since Rust 1.77, rustc accepts recursion in an <code>async fn</code> as long as the recursive call is boxed like this.</li><li><b>Boxed return type</b>: make <code>sum_to</code> a plain <code>fn</code> returning <code>Pin&lt;Box&lt;dyn Future&lt;Output = u64&gt;&gt;&gt;</code> and wrap the body in <code>Box::pin(async move { ... })</code>. This is the older pattern, and it boxes every call, the outermost one too.</li></ul>
<p><code>Pin</code> is needed because <code>.await</code> requires a pinned future, and a future that has started must not move. <code>Box::pin</code> keeps it at one heap address. Each level of recursion costs one small allocation, freed as soon as that level returns.</p>`,
  variants: [
    {
      id: "works", name: "Box::pin at the call",
      code: arCode("Box::pin(sum_to(n - 1))"),
      steps: [
        S(13, [arMain("run", 13), arT("sum_to(2)", "pending", null, [v("n", "u64", "val", "2")])], [],
          { n: "`sum_to(2)` builds a future holding `n = 2` and runs nothing. That future is stored inside `main`'s own future, not on the heap." }),
        S(2, [arMain("wait", 13), arT("sum_to(2)", "run", 2, [v("n", "u64", "val", "2")])], [],
          { o: "enter 2", n: "`.await` polls it, and the body starts." }),
        S(6, [arMain("wait", 13), arT("sum_to(2)", "run", 6, [v("n", "u64", "val", "2"), arInner("h1")]), arT("sum_to(1)", "pending", null, [v("n", "u64", "val", "1")])], [arBox("h1", 1, "n = 1 · not started")],
          { n: "`Box::pin(sum_to(1))` creates the inner future **on the heap**. The outer state machine stores only the `Box`: 8 bytes, however big `sum_to(1)`'s future is. That's what gives the type a finite size." }),
        S(2, [arMain("wait", 13), arT("sum_to(2)", "wait", 6, [v("n", "u64", "val", "2"), arInner("h1")]), arT("sum_to(1)", "run", 2, [v("n", "u64", "val", "1")])], [arBox("h1", 1, "n = 1 · running")],
          { o: "enter 1", n: "Awaiting the box polls `sum_to(1)` in place on the heap." }),
        S(6, [arMain("wait", 13), arT("sum_to(2)", "wait", 6, [v("n", "u64", "val", "2"), arInner("h1")]), arT("sum_to(1)", "run", 6, [v("n", "u64", "val", "1"), arInner("h2")]), arT("sum_to(0)", "pending", null, [v("n", "u64", "val", "0")])], [arBox("h1", 1, "n = 1 · running"), arBox("h2", 0, "n = 0 · not started")],
          { n: "One more level, one more small allocation. Each box holds the next future, like the nodes of a linked list." }),
        S(2, [arMain("wait", 13), arT("sum_to(2)", "wait", 6, [v("n", "u64", "val", "2"), arInner("h1")]), arT("sum_to(1)", "wait", 6, [v("n", "u64", "val", "1"), arInner("h2")]), arT("sum_to(0)", "run", 2, [v("n", "u64", "val", "0")])], [arBox("h1", 1, "n = 1 · awaiting"), arBox("h2", 0, "n = 0 · running")],
          { o: "enter 0" }),
        S(4, [arMain("wait", 13), arT("sum_to(2)", "wait", 6, [v("n", "u64", "val", "2"), arInner("h1")]), arT("sum_to(1)", "wait", 6, [v("n", "u64", "val", "1"), arInner("h2")]), arT("sum_to(0)", "ready", null)], [arBox("h1", 1, "n = 1 · awaiting"), arBox("h2", 0, "n = 0 · returned 0")],
          { n: "The base case returns `0` without awaiting anything, so the recursion stops here." }),
        S(7, [arMain("wait", 13), arT("sum_to(2)", "wait", 6, [v("n", "u64", "val", "2"), arInner("h1")]), arT("sum_to(1)", "run", 7, [v("n", "u64", "val", "1"), v("inner", "Pin<Box<impl Future>>", "dropped"), v("rest", "u64", "val", "0")]), arT("sum_to(0)", "ready", null)], [arBox("h1", 1, "n = 1 · running"), arBox("h2", 0, "returned 0", "freed")],
          { o: "leave 1", n: "The `.await` finished, so the box holding `sum_to(0)` is dropped and freed. `rest` is 0." }),
        S(7, [arMain("wait", 13), arT("sum_to(2)", "run", 7, [v("n", "u64", "val", "2"), v("inner", "Pin<Box<impl Future>>", "dropped"), v("rest", "u64", "val", "1")]), arT("sum_to(1)", "ready", null), arT("sum_to(0)", "ready", null)], [arBox("h1", 1, "returned 1", "freed"), arBox("h2", 0, "returned 0", "freed")],
          { o: "leave 2", n: "`sum_to(1)` returned `1 + 0`. Its box is freed too. Every allocation lived exactly as long as its level of the recursion." }),
        S(14, [arMain("run", 14, 3), arT("sum_to(2)", "ready", null), arT("sum_to(1)", "ready", null), arT("sum_to(0)", "ready", null)], [arBox("h1", 1, "returned 1", "freed"), arBox("h2", 0, "returned 0", "freed")],
          { o: "total = 3", n: "`2 + 1 + 0 = 3`." }),
        S(15, [arMain("done", null, 3), arT("sum_to(2)", "ready", null), arT("sum_to(1)", "ready", null), arT("sum_to(0)", "ready", null)], [arBox("h1", 1, "returned 1", "freed"), arBox("h2", 0, "returned 0", "freed")]),
      ],
    },
    {
      id: "boxed-fn", name: "Boxed return type",
      code: `use std::future::Future;
use std::pin::Pin;

fn sum_to(n: u64) -> Pin<Box<dyn Future<Output = u64>>> {
    Box::pin(async move {
        println!("enter {n}");
        if n == 0 {
            return 0;
        }
        let rest = sum_to(n - 1).await;
        println!("leave {n}");
        n + rest
    })
}

#[tokio::main]
async fn main() {
    let total = sum_to(2).await;
    println!("total = {total}");
}`,
      steps: [
        S(18, [arMain("run", 18), arT("sum_to(2)", "pending", null, [v("n", "u64", "val", "2")])], [arBox("h1", 2, "n = 2 · not started")],
          { n: "`sum_to` is a plain `fn` now. Calling it runs `Box::pin(async move { .. })` right away: the async block becomes a future, which goes straight onto the heap. Its body hasn't run yet." }),
        S(6, [arMain("wait", 18), arT("sum_to(2)", "run", 6, [v("n", "u64", "val", "2")])], [arBox("h1", 2, "n = 2 · running")],
          { o: "enter 2" }),
        S(10, [arMain("wait", 18), arT("sum_to(2)", "wait", 10, [v("n", "u64", "val", "2")]), arT("sum_to(1)", "pending", null, [v("n", "u64", "val", "1")])], [arBox("h1", 2, "n = 2 · awaiting → h2", "live", "h2"), arBox("h2", 1, "n = 1 · not started")],
          { n: "The return type is a `Box`, so the outer state only stores a pointer to the next future. The type `Pin<Box<dyn Future>>` has a fixed size: 16 bytes (data pointer + vtable pointer)." }),
        S(6, [arMain("wait", 18), arT("sum_to(2)", "wait", 10, [v("n", "u64", "val", "2")]), arT("sum_to(1)", "run", 6, [v("n", "u64", "val", "1")])], [arBox("h1", 2, "n = 2 · awaiting → h2", "live", "h2"), arBox("h2", 1, "n = 1 · running")],
          { o: "enter 1" }),
        S(10, [arMain("wait", 18), arT("sum_to(2)", "wait", 10, [v("n", "u64", "val", "2")]), arT("sum_to(1)", "wait", 10, [v("n", "u64", "val", "1")]), arT("sum_to(0)", "pending", null, [v("n", "u64", "val", "0")])], [arBox("h1", 2, "n = 2 · awaiting → h2", "live", "h2"), arBox("h2", 1, "n = 1 · awaiting → h3", "live", "h3"), arBox("h3", 0, "n = 0 · not started")]),
        S(6, [arMain("wait", 18), arT("sum_to(2)", "wait", 10, [v("n", "u64", "val", "2")]), arT("sum_to(1)", "wait", 10, [v("n", "u64", "val", "1")]), arT("sum_to(0)", "run", 6, [v("n", "u64", "val", "0")])], [arBox("h1", 2, "n = 2 · awaiting → h2", "live", "h2"), arBox("h2", 1, "n = 1 · awaiting → h3", "live", "h3"), arBox("h3", 0, "n = 0 · running")],
          { o: "enter 0", n: "Three boxes now, one per call. This version also boxes the outermost call, which the `Box::pin` at the call site version doesn't." }),
        S(8, [arMain("wait", 18), arT("sum_to(2)", "wait", 10, [v("n", "u64", "val", "2")]), arT("sum_to(1)", "wait", 10, [v("n", "u64", "val", "1")]), arT("sum_to(0)", "ready", null)], [arBox("h1", 2, "n = 2 · awaiting → h2", "live", "h2"), arBox("h2", 1, "n = 1 · awaiting → h3", "live", "h3"), arBox("h3", 0, "returned 0")]),
        S(11, [arMain("wait", 18), arT("sum_to(2)", "wait", 10, [v("n", "u64", "val", "2")]), arT("sum_to(1)", "run", 11, [v("n", "u64", "val", "1"), v("rest", "u64", "val", "0")]), arT("sum_to(0)", "ready", null)], [arBox("h1", 2, "n = 2 · awaiting → h2", "live", "h2"), arBox("h2", 1, "n = 1 · running"), arBox("h3", 0, "returned 0", "freed")],
          { o: "leave 1" }),
        S(11, [arMain("wait", 18), arT("sum_to(2)", "run", 11, [v("n", "u64", "val", "2"), v("rest", "u64", "val", "1")]), arT("sum_to(1)", "ready", null), arT("sum_to(0)", "ready", null)], [arBox("h1", 2, "n = 2 · running"), arBox("h2", 1, "returned 1", "freed"), arBox("h3", 0, "returned 0", "freed")],
          { o: "leave 2" }),
        S(19, [arMain("run", 19, 3), arT("sum_to(2)", "ready", null), arT("sum_to(1)", "ready", null), arT("sum_to(0)", "ready", null)], [arBox("h1", 2, "returned 3", "freed"), arBox("h2", 1, "returned 1", "freed"), arBox("h3", 0, "returned 0", "freed")],
          { o: "total = 3", n: "Same result, one more allocation. The `dyn Future` here isn't `Send`, which is fine for `main`. To pass it to `tokio::spawn` you'd write `Pin<Box<dyn Future<Output = u64> + Send>>`." }),
      ],
    },
    {
      id: "broken", name: "No Box",
      code: arCode("sum_to(n - 1)"),
      err: {
        kind: "compile", lines: [1, 6],
        text: `error[E0733]: recursion in an async fn requires boxing
 --> src/main.rs:1:1
  |
1 | async fn sum_to(n: u64) -> u64 {
  | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
...
6 |     let rest = sum_to(n - 1).await;
  |                ------------------- recursive call here
  |
  = note: a recursive \`async fn\` call must introduce indirection such as \`Box::pin\` to avoid an infinitely sized future`,
      },
      steps: [
        S(6, [arMain("pending", null), arT("sum_to(n) future", "pending", null, [v("n", "u64", "val", "8 bytes"), v("awaiting", "sum_to(n-1) future", "bad", "stored inline")]), arT("sum_to(n-1) future", "pending", null, [v("n", "u64", "val", "8 bytes"), v("awaiting", "sum_to(n-2) future", "bad", "stored inline: …")])], [],
          { n: "To lay out `sum_to`'s state machine, rustc lists what it holds while suspended at line 6: `n` and the future it's awaiting, stored inline. That inner future is also a `sum_to` future, so it holds another one, and so on." }),
        S(1, [arMain("pending", null), arT("sum_to(n) future", "pending", null, [v("size", "usize", "bad", "8 + size of itself = ∞")])], [],
          { n: "size = 8 + size, which has no finite answer. It's the same as `struct List { next: Option<List> }` without a `Box`. Changing line 6 to `Box::pin(sum_to(n - 1)).await` makes the inner part a fixed 8-byte pointer." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ oneshot */
const osCode = (n) => `use tokio::sync::oneshot;

async fn square(n: u32, reply: oneshot::Sender<u32>) {
    if n > 100 {
        return; // too big: give up without replying
    }
    let _ = reply.send(n * n);
}

#[tokio::main]
async fn main() {
    let (tx, rx) = oneshot::channel();
    tokio::spawn(square(${n}, tx));
    println!("request sent");
    match rx.await {
        Ok(n) => println!("reply: {n}"),
        Err(_) => println!("no reply"),
    }
}`;
const osT = (name, st, l, vars = []) => f(name, vars, { st, l });
const osChan = (val, senders, s = "live", rx = 1) => hp("h1", "oneshot inner<u32>", val, `sender ${senders} · receiver ${rx}`, s);
const osRx = (s = "own") => v("rx", "Receiver<u32>", s, null, s === "own" ? "h1" : null);
const osTxMoved = () => v("tx", "Sender<u32>", "moved", "moved → square");
const osWorker = (n, st, l, reply = "own") => osT("square task", st, l, [v("n", "u32", "val", `${n}`), reply === "own" ? v("reply", "Sender<u32>", "rc", null, "h1") : v("reply", "Sender<u32>", reply)]);
RF.lab({
  id: "oneshot", cat: "async", kind: "async", title: "oneshot: one reply, then the channel is gone",
  q: "A task gets a `oneshot::Sender` and returns early without calling `send`. What does the caller's `rx.await` do?",
  opts: ["Waits forever for a reply", "Returns `Err(RecvError)`: dropping the `Sender` closes the channel", "Returns `Ok(0)`, the default value"],
  ans: 1,
  why: "A oneshot channel has exactly one `Sender`. When it's dropped without sending, the channel knows no reply can ever come, so it wakes the receiver and `rx.await` resolves to `Err(RecvError)` instead of hanging.",
  key: "`oneshot` carries exactly one value. `send` consumes the `Sender`, so you can't reply twice, and dropping it unsent turns `rx.await` into an `Err`.",
  explain: `<p><code>tokio::sync::oneshot::channel()</code> returns a <code>Sender</code> and a <code>Receiver</code> that share one small heap slot. It's the usual way to get an answer back from a task: put the <code>Sender</code> in the request, keep the <code>Receiver</code>, and <code>.await</code> it. Compare <b>tokio::mpsc: tasks talking over a channel</b>, which carries a stream of messages and has many senders.</p>
<ul><li><code>send(value)</code> is not <code>async</code>: it stores the value, wakes the receiver and returns immediately. It takes <code>self</code>, so the <code>Sender</code> is used up and a second reply is a compile error. It returns <code>Err(value)</code> if the receiver is already gone, which is why the code writes <code>let _ =</code>.</li>
<li>The <code>Receiver</code> is itself a future. <code>rx.await</code> gives <code>Ok(value)</code>, or <code>Err(RecvError)</code> once the <code>Sender</code> is dropped without sending.</li></ul>
<p>The <b>No reply</b> variant asks for 700, and <code>square</code> takes the early <code>return</code>. Leaving the function drops <code>reply</code> unsent. That's not a hang: the caller gets <code>Err</code> right away and prints <code>no reply</code>. Every error path in a worker therefore answers the caller, even if it forgets to.</p>`,
  variants: [
    {
      id: "works", name: "Reply",
      code: osCode(7),
      steps: [
        S(12, [osT("main task", "run", 12, [v("tx", "Sender<u32>", "rc", null, "h1"), osRx()])], [osChan("empty", 1)],
          { n: "One small heap allocation holds the slot for the value. `tx` and `rx` both point at it." }),
        S(13, [osT("main task", "run", 13, [osTxMoved(), osRx()]), osWorker(7, "ready", null)], [osChan("empty", 1)],
          { n: "`square(7, tx)` builds a future that owns `tx`, and `spawn` hands it to the runtime. `main` keeps only `rx`." }),
        S(14, [osT("main task", "run", 14, [osTxMoved(), osRx()]), osWorker(7, "ready", null)], [osChan("empty", 1)], { o: "request sent" }),
        S(15, [osT("main task", "wait", 15, [osTxMoved(), osRx()]), osWorker(7, "run", 4)], [osChan("empty", 1)],
          { n: "The slot is empty, so `rx.await` returns `Pending` and `main` is suspended. The runtime polls `square`: 7 is not over 100." }),
        S(7, [osT("main task", "wait", 15, [osTxMoved(), osRx()]), osWorker(7, "run", 7, "moved")], [osChan("Some(49)", 0)],
          { n: "`send` writes 49 into the slot and wakes `main`. It takes `reply` by value, so the `Sender` is gone: there's no way to send a second value." }),
        S(16, [osT("main task", "run", 16, [osTxMoved(), osRx("moved"), v("n", "u32", "val", "49")]), osT("square task", "done", null)], [osChan("taken", 0, "freed", 0)],
          { o: "reply: 49", n: "`rx.await` resolves to `Ok(49)`. Awaiting consumed `rx`, so the channel can't be read twice either. The `Receiver` is dropped as soon as the `.await` finishes, before the arm runs. The `Sender` was already used up by `send`, so with both ends gone the shared slot is freed." }),
        S(19, [osT("main task", "done", null), osT("square task", "done", null)], [osChan("taken", 0, "freed", 0)]),
      ],
    },
    {
      id: "dropped", name: "No reply",
      code: osCode(700),
      err: {
        kind: "note", lines: [5, 17],
        text: `note: prints "no reply", and the program exits normally.
      square(700, ..) takes the early return on line 5. Leaving the function
      drops reply without sending, which closes the channel. rx.await wakes up
      and returns Err(RecvError) instead of waiting forever.`,
      },
      steps: [
        S(12, [osT("main task", "run", 12, [v("tx", "Sender<u32>", "rc", null, "h1"), osRx()])], [osChan("empty", 1)]),
        S(14, [osT("main task", "run", 14, [osTxMoved(), osRx()]), osWorker(700, "ready", null)], [osChan("empty", 1)], { o: "request sent" }),
        S(15, [osT("main task", "wait", 15, [osTxMoved(), osRx()]), osWorker(700, "run", 4)], [osChan("empty", 1)],
          { n: "`main` waits on `rx` as before. This time `n` is 700, so `square` takes the early `return`." }),
        S(5, [osT("main task", "wait", 15, [osTxMoved(), osRx()]), osWorker(700, "run", 5, "dropped")], [osChan("empty (closed)", 0)],
          { n: "Returning drops `reply` without calling `send`. Its `Drop` marks the channel closed and wakes the receiver." }),
        S(17, [osT("main task", "run", 17, [osTxMoved(), osRx("moved")]), osT("square task", "done", null)], [osChan("empty (closed)", 0, "freed", 0)],
          { o: "no reply", n: "The slot is empty and no `Sender` is left, so no value can ever arrive. `rx.await` returns `Err(RecvError)` instead of hanging. Awaiting consumed `rx`, so both ends are gone and the shared slot is freed." }),
        S(19, [osT("main task", "done", null), osT("square task", "done", null)], [osChan("empty (closed)", 0, "freed", 0)]),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ broadcast */
const bcT = (name, st, l, vars = []) => f(name, vars, { st, l });
const bcChan = (q, meta, s = "live") => hp("h1", "broadcast<String> (cap 16)", q, meta, s);
const bcTx = (s = "own") => s === "own" ? v("tx", "Sender<String>", "rc", null, "h1") : v("tx", "Sender<String>", s);
const bcListener = (name, st, l, got) => bcT(`listen ${name}`, st, l, st === "done" ? [] : [v("rx", "Receiver<String>", "rc", null, "h1"), v("got", "Vec<String>", "own", got)]);
// a, b: the JoinHandles from lines 15-16, moved once `.await` consumes them
const bcAB = (a = "own", b = "own") => [a === "own" ? v("a", "JoinHandle<String>", "own", "task listen a") : v("a", "JoinHandle<String>", "moved", "awaited"), b === "own" ? v("b", "JoinHandle<String>", "own", "task listen b") : v("b", "JoinHandle<String>", "moved", "awaited")];
const bcLagChan = (q, meta, s = "live") => hp("h1", "broadcast<i32> (cap 2)", q, meta, s);
RF.lab({
  id: "broadcast", cat: "async", kind: "async", title: "tokio::sync::broadcast: every receiver gets every message",
  q: "One `broadcast::Sender` sends `\"red\"`, `\"green\"` and `\"blue\"`. Two receivers are subscribed. How many messages does each receiver get?",
  opts: ["3 between them: each message goes to whichever receiver asks first, like `mpsc`", "3 each: every receiver sees every message, as its own clone", "Only the first receiver gets them; the second needs its own `Sender`"],
  ans: 1,
  why: "A broadcast channel keeps each message in a shared ring buffer until every receiver has read it. Each `recv()` returns a clone of the value, so both receivers get all 3 messages in order.",
  key: "`broadcast` is one-to-many: every `Receiver` sees every message (as a clone). `mpsc` is many-to-one: each message goes to exactly one receiver.",
  explain: `<p><code>broadcast::channel(16)</code> returns a <code>Sender</code> and a first <code>Receiver</code>. <code>tx.subscribe()</code> makes more receivers. Each receiver keeps its own position in a shared ring buffer of 16 slots, so a message stays in its slot until every receiver has moved past it. That's why the message type must be <code>Clone</code>: <code>recv()</code> hands each receiver its own copy.</p>
<ul><li><code>send</code> is not <code>async</code>. It never waits: it writes the next slot and returns <code>Ok(n)</code>, the number of receivers that will see the message.</li>
<li>A receiver only sees messages sent after it subscribed. Create receivers before you start sending.</li>
<li>When every <code>Sender</code> is gone and a receiver has read everything, <code>recv()</code> returns <code>Err(RecvError::Closed)</code>, which ends the <code>while let Ok</code> loop.</li></ul>
<p>Compare <b>tokio::mpsc: tasks talking over a channel</b>, where each message goes to exactly one receiver, and <b>oneshot</b>, which carries a single value.</p>
<p>The <b>Lagged</b> variant shows the other side of "never waits". With capacity 2, sending 5 messages before anyone reads overwrites the oldest 3. The slow receiver doesn't block the sender. Instead its next <code>recv()</code> returns <code>Err(RecvError::Lagged(3))</code> and it skips ahead to the oldest message still in the buffer.</p>`,
  variants: [
    {
      id: "works", name: "Two receivers",
      code: `use tokio::sync::broadcast;

async fn listen(name: &str, mut rx: broadcast::Receiver<String>) -> String {
    let mut got = Vec::new();
    while let Ok(msg) = rx.recv().await {
        got.push(msg);
    }
    format!("{name} got {got:?}")
}

#[tokio::main]
async fn main() {
    let (tx, rx1) = broadcast::channel(16);
    let rx2 = tx.subscribe();
    let a = tokio::spawn(listen("a", rx1));
    let b = tokio::spawn(listen("b", rx2));
    for word in ["red", "green", "blue"] {
        let n = tx.send(word.to_string()).unwrap();
        println!("sent {word} to {n} receivers");
    }
    drop(tx);
    println!("{}", a.await.unwrap());
    println!("{}", b.await.unwrap());
}`,
      steps: [
        S(13, [bcT("main task", "run", 13, [bcTx(), v("rx1", "Receiver<String>", "rc", null, "h1")])], [bcChan("[]", "senders 1 · receivers 1")],
          { n: "A ring buffer with 16 slots on the heap. `tx` and `rx1` both point at it." }),
        S(14, [bcT("main task", "run", 14, [bcTx(), v("rx1", "Receiver<String>", "rc", null, "h1"), v("rx2", "Receiver<String>", "rc", null, "h1")])], [bcChan("[]", "senders 1 · receivers 2")],
          { n: "`subscribe()` adds a second receiver. It starts at the current end of the buffer, so it will see everything sent from now on." }),
        S(16, [bcT("main task", "run", 16, [bcTx(), v("rx1", "Receiver<String>", "moved", "moved → a"), v("rx2", "Receiver<String>", "moved", "moved → b"), ...bcAB()]), bcListener("a", "ready", null, "[]"), bcListener("b", "ready", null, "[]")], [bcChan("[]", "senders 1 · receivers 2")],
          { n: "Each `listen` future owns one receiver. Spawning only queues the tasks." }),
        S(19, [bcT("main task", "run", 19, [bcTx(), ...bcAB(), v("n", "usize", "val", "2")]), bcListener("a", "wait", 5, "[]"), bcListener("b", "wait", 5, "[]")], [bcChan('["red"]', "senders 1 · receivers 2 · unread by a, b")],
          { o: "sent red to 2 receivers", n: "`send` doesn't wait for anyone. It stores `\"red\"` in the next slot and returns 2: two receivers will see it. The slot stays until both have read it." }),
        S(5, [bcT("main task", "run", 18, [bcTx(), ...bcAB()]), bcListener("a", "run", 6, '["red"]'), bcListener("b", "run", 6, '["red"]')], [bcChan('["red", "green"]', "senders 1 · receivers 2 · \"red\" read by a, b")],
          { o: "sent green to 2 receivers", n: "Each `recv()` returns a clone of the stored `String`, so `a` and `b` each push their own `\"red\"`. Once both have read a slot, it can be reused." }),
        S(19, [bcT("main task", "run", 19, [bcTx(), ...bcAB()]), bcListener("a", "run", 6, '["red", "green"]'), bcListener("b", "wait", 5, '["red"]')], [bcChan('["green", "blue"]', "senders 1 · receivers 2")],
          { o: "sent blue to 2 receivers", n: "The tasks may run at different speeds. A slower receiver doesn't lose anything as long as the buffer has room: its messages wait in their slots." }),
        S(21, [bcT("main task", "run", 21, [bcTx("dropped"), ...bcAB()]), bcListener("a", "run", 5, '["red", "green", "blue"]'), bcListener("b", "run", 5, '["red", "green", "blue"]')], [bcChan("[] (closed)", "senders 0 · receivers 2")],
          { n: "`drop(tx)` closes the channel. Each receiver still gets what's left in the buffer, then `recv()` returns `Err(Closed)` and the `while let Ok` loop ends." }),
        S(22, [bcT("main task", "run", 22, [bcTx("dropped"), ...bcAB("moved")]), bcT("listen a", "done", null), bcT("listen b", "done", null)], [bcChan("[]", "senders 0 · receivers 0", "freed")],
          { o: 'a got ["red", "green", "blue"]', n: "Both tasks returned and dropped their receivers, so the buffer is freed. `main` awaits the results in a fixed order, so the output is the same on every run." }),
        S(23, [bcT("main task", "run", 23, [bcTx("dropped"), ...bcAB("moved", "moved")]), bcT("listen a", "done", null), bcT("listen b", "done", null)], [bcChan("[]", "senders 0 · receivers 0", "freed")],
          { o: 'b got ["red", "green", "blue"]', n: "Same 3 messages for `b`. With `mpsc` they would have been split between the two." }),
        S(24, [bcT("main task", "done", null), bcT("listen a", "done", null), bcT("listen b", "done", null)], [bcChan("[]", "senders 0 · receivers 0", "freed")]),
      ],
    },
    {
      id: "lagged", name: "Lagged",
      code: `use tokio::sync::broadcast;
use tokio::sync::broadcast::error::RecvError;

#[tokio::main]
async fn main() {
    let (tx, mut rx) = broadcast::channel(2);
    for n in 1..=5 {
        tx.send(n).unwrap();
    }
    drop(tx);
    loop {
        match rx.recv().await {
            Ok(n) => println!("got {n}"),
            Err(RecvError::Lagged(k)) => println!("lagged by {k}"),
            Err(RecvError::Closed) => break,
        }
    }
    println!("closed");
}`,
      err: {
        kind: "note", lines: [6, 14],
        text: `note: prints "lagged by 3", then only "got 4" and "got 5".
      The channel holds 2 messages. Sending 5 before rx reads anything
      overwrites 1, 2 and 3: send never waits for slow receivers.
      rx's first recv returns Err(RecvError::Lagged(3)) and jumps to 4.`,
      },
      steps: [
        S(6, [bcT("main task", "run", 6, [v("tx", "Sender<i32>", "rc", null, "h1"), v("rx", "Receiver<i32>", "rc", null, "h1")])], [bcLagChan("[_, _]", "next for rx: #1")],
          { n: "Capacity 2: the ring buffer has only two slots. `rx` is waiting for message #1." }),
        S(8, [bcT("main task", "run", 8, [v("tx", "Sender<i32>", "rc", null, "h1"), v("rx", "Receiver<i32>", "rc", null, "h1")])], [bcLagChan("[1, 2]", "next for rx: #1")],
          { n: "The first two sends fill both slots. `rx` hasn't read either of them." }),
        S(10, [bcT("main task", "run", 10, [v("tx", "Sender<i32>", "dropped"), v("rx", "Receiver<i32>", "rc", null, "h1")])], [bcLagChan("[5, 4]", "next for rx: #1 (gone) · closed")],
          { n: "Sends 3, 4 and 5 don't wait for `rx`. Each overwrites the oldest slot, so 1, 2 and 3 are lost. Only 4 and 5 are left. Then `drop(tx)` closes the channel." }),
        S(14, [bcT("main task", "run", 14, [v("tx", "Sender<i32>", "dropped"), v("rx", "Receiver<i32>", "rc", null, "h1"), v("k", "u64", "val", "3")])], [bcLagChan("[5, 4]", "next for rx: #4 · closed")],
          { o: "lagged by 3", n: "`rx` wanted #1, but the oldest message still stored is #4. `recv` returns `Err(Lagged(3))`: 3 messages were missed. It also moves `rx` forward to #4." }),
        S(13, [bcT("main task", "run", 13, [v("tx", "Sender<i32>", "dropped"), v("rx", "Receiver<i32>", "rc", null, "h1"), v("n", "i32", "val", "4")])], [bcLagChan("[5, 4]", "next for rx: #5 · closed")],
          { o: "got 4" }),
        S(13, [bcT("main task", "run", 13, [v("tx", "Sender<i32>", "dropped"), v("rx", "Receiver<i32>", "rc", null, "h1"), v("n", "i32", "val", "5")])], [bcLagChan("[5, 4]", "next for rx: #6 · closed")],
          { o: "got 5" }),
        S(15, [bcT("main task", "run", 15, [v("tx", "Sender<i32>", "dropped"), v("rx", "Receiver<i32>", "rc", null, "h1")])], [bcLagChan("[5, 4]", "nothing left · closed")],
          { n: "Nothing left to read and no `Sender` alive, so `recv` returns `Err(Closed)` and the loop breaks." }),
        S(18, [bcT("main task", "run", 18, [v("tx", "Sender<i32>", "dropped"), v("rx", "Receiver<i32>", "rc", null, "h1")])], [bcLagChan("[5, 4]", "closed")],
          { o: "closed", n: "Lagging is not fatal. The receiver just learns how much it missed. Pick a capacity large enough for your slowest receiver." }),
        S(19, [bcT("main task", "done", null, [v("rx", "Receiver<i32>", "dropped")])], [bcLagChan("[]", "closed", "freed")]),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ semaphore */
const smT = (name, st, l, vars = []) => f(name, vars, { st, l });
const smSem = (val, meta, s = "live") => hp("h1", "Arc<Semaphore>", val, meta, s);
const smStats = (busy, max) => [
  hp("s1", "static BUSY: AtomicUsize", `${busy}`, "static memory · tasks inside now"),
  hp("s2", "static MAX: AtomicUsize", `${max}`, "static memory · most seen at once"),
];
const smSemVar = (s = "rc") => v("sem", "Arc<Semaphore>", s, null, s === "rc" ? "h1" : undefined);
const smHeld = () => v("permit", "SemaphorePermit", "ref", "1 of 2", "h1");
const smWaiting = () => v("permit", "SemaphorePermit", "uninit", "waiting");
const smTask = (id, st, l, permit) => smT(`task ${id}`, st, l, st === "done" ? [] : (permit ? [smSemVar(), permit] : [smSemVar()]));
const smMain = (st, l, vars) => smT("main task", st, l, vars);
RF.lab({
  id: "semaphore", cat: "async", kind: "async", title: "tokio::sync::Semaphore: at most N at a time",
  q: "Four tasks share an `Arc<Semaphore::new(2)>`. Each one does `sem.acquire().await`, sleeps 20 ms, then drops the permit. How many tasks are past `acquire` at the same time, at most?",
  opts: ["4: `acquire` only counts, it never makes anyone wait", "2: the other two wait at `acquire().await` until a permit is dropped", "1: a semaphore is a mutex with a different name"],
  ans: 1,
  why: "The semaphore starts with 2 permits. The first two `acquire` calls take them. The next two find 0 left, so `acquire().await` returns `Pending` and those tasks queue up. Dropping a `SemaphorePermit` puts the permit back and wakes the first waiter.",
  key: "A `Semaphore` limits how many tasks are inside a section at once. `acquire().await` waits for a free permit, and dropping the permit hands it to the next waiter.",
  explain: `<p>A mutex lets one task in. A <code>tokio::sync::Semaphore</code> lets <i>N</i> in. It's a counter of permits: <code>acquire().await</code> takes one, or waits if none are left, and returns a <code>SemaphorePermit</code>. The permit is a guard: dropping it gives the permit back and wakes the next waiter. Waiters are served in the order they asked (first in, first out).</p>
<p>The usual use is a limit on work in flight: at most 10 HTTP requests at once, at most 4 files open, at most 2 database connections. You spawn as many tasks as you like, and the semaphore keeps the busy part down to N. Waiting at <code>acquire().await</code> frees the worker thread, the same way waiting for a <b>tokio::sync::Mutex</b> does.</p>
<p>The program counts how many tasks are inside at once in two <code>static</code> atomics (see <b>Atomics without a lock</b>), and prints the maximum, not timings, so the output is the same on every run. <code>acquire</code> borrows the semaphore. For a permit that must outlive the borrow, such as one moved into another task, use <code>acquire_owned</code> on an <code>Arc&lt;Semaphore&gt;</code>: it returns an <code>OwnedSemaphorePermit</code>.</p>
<p>A permit you never give back is gone for good. In the <b>Hangs</b> variant, <code>main</code> keeps every permit in a <code>Vec</code>, and the third <code>acquire</code> waits forever. If you mean to shrink the semaphore on purpose, <code>permit.forget()</code> says so.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::sync::atomic::{AtomicUsize, Ordering::SeqCst};
use std::sync::Arc;
use tokio::sync::Semaphore;
use tokio::time::{sleep, Duration};

static BUSY: AtomicUsize = AtomicUsize::new(0);
static MAX: AtomicUsize = AtomicUsize::new(0);

#[tokio::main]
async fn main() {
    let sem = Arc::new(Semaphore::new(2));
    let mut handles = Vec::new();
    for id in 1..=4 {
        let sem = Arc::clone(&sem);
        handles.push(tokio::spawn(async move {
            let permit = sem.acquire().await.unwrap();
            let now = BUSY.fetch_add(1, SeqCst) + 1;
            MAX.fetch_max(now, SeqCst);
            sleep(Duration::from_millis(20)).await;
            BUSY.fetch_sub(1, SeqCst);
            drop(permit);
            id
        }));
    }
    for h in handles {
        let id = h.await.unwrap();
        println!("task {id} done");
    }
    println!("max at once: {}", MAX.load(SeqCst));
    println!("permits free: {}", sem.available_permits());
}`,
      steps: [
        S(11, [smMain("run", 11, [smSemVar()])], [smSem("2 free", "strong 1"), ...smStats(0, 0)],
          { n: "One semaphore with 2 permits, shared through an `Arc`. Two `static` atomics will count how many tasks are inside at once." }),
        S(15, [smMain("run", 15, [smSemVar(), v("handles", "Vec<JoinHandle<i32>>", "own", "1 handle")]), smTask(1, "ready", null)], [smSem("2 free", "strong 2"), ...smStats(0, 0)],
          { n: "Each task gets its own `Arc` clone of the semaphore, moved into its `async move` block. `spawn` queues the task and returns a handle." }),
        S(25, [smMain("run", 25, [smSemVar(), v("handles", "Vec<JoinHandle<i32>>", "own", "4 handles")]), smTask(1, "ready", null), smTask(2, "ready", null), smTask(3, "ready", null), smTask(4, "ready", null)], [smSem("2 free", "strong 5"), ...smStats(0, 0)],
          { n: "Four tasks are queued. Nothing has asked for a permit yet." }),
        S(16, [smMain("wait", 26, [smSemVar(), v("h", "JoinHandle<i32>", "own", "task 1")]), smTask(1, "run", 16, smHeld()), smTask(2, "ready", null), smTask(3, "ready", null), smTask(4, "ready", null)], [smSem("1 free", "strong 5"), ...smStats(0, 0)],
          { time: "t = 0 ms", n: "`main` waits on task 1's handle. Say task 1 runs first: a permit is free, so `acquire().await` completes at once. The permit borrows `sem`." }),
        S(19, [smMain("wait", 26, [smSemVar(), v("h", "JoinHandle<i32>", "own", "task 1")]), smTask(1, "sleep", 19, smHeld()), smTask(2, "sleep", 19, smHeld()), smTask(3, "ready", null), smTask(4, "ready", null)], [smSem("0 free", "strong 5"), ...smStats(2, 2)],
          { time: "t = 0 ms", n: "Task 2 takes the second permit. Both are inside, so `BUSY` is 2 and `MAX` records 2. They sleep holding their permits." }),
        S(16, [smMain("wait", 26, [smSemVar(), v("h", "JoinHandle<i32>", "own", "task 1")]), smTask(1, "sleep", 19, smHeld()), smTask(2, "sleep", 19, smHeld()), smTask(3, "wait", 16, smWaiting()), smTask(4, "wait", 16, smWaiting())], [smSem("0 free · 2 waiting", "strong 5"), ...smStats(2, 2)],
          { time: "t = 0 ms", n: "Tasks 3 and 4 find 0 permits. `acquire().await` returns `Pending` and puts them in the queue. Their worker threads are free to do other work." }),
        S(21, [smMain("wait", 26, [smSemVar(), v("h", "JoinHandle<i32>", "own", "task 1")]), smTask(1, "run", 21, v("permit", "SemaphorePermit", "dropped")), smTask(2, "run", 21, v("permit", "SemaphorePermit", "dropped")), smTask(3, "ready", 16, smWaiting()), smTask(4, "ready", 16, smWaiting())], [smSem("0 free · handed to 3 and 4", "strong 5"), ...smStats(0, 2)],
          { time: "t = 20 ms", n: "Tasks 1 and 2 wake, decrease `BUSY`, and drop their permits. Each dropped permit goes straight to the next waiter in line, and wakes it." }),
        S(27, [smMain("run", 27, [smSemVar(), v("id", "i32", "val", "1")]), smTask(1, "done", null), smTask(2, "done", null), smTask(3, "sleep", 19, smHeld()), smTask(4, "sleep", 19, smHeld())], [smSem("0 free", "strong 3"), ...smStats(2, 2)],
          { time: "t = 20 ms", o: "task 1 done", n: "Tasks 3 and 4 are inside now, holding the two permits. Again only 2 at once. Finished tasks dropped their `Arc` clones, so the strong count fell to 3." }),
        S(27, [smMain("run", 27, [smSemVar(), v("id", "i32", "val", "2")]), smTask(1, "done", null), smTask(2, "done", null), smTask(3, "sleep", 19, smHeld()), smTask(4, "sleep", 19, smHeld())], [smSem("0 free", "strong 3"), ...smStats(2, 2)],
          { time: "t = 20 ms", o: "task 2 done", n: "`main` awaits the handles in spawn order, so the lines come out 1, 2, 3, 4 on every run." }),
        S(27, [smMain("run", 27, [smSemVar(), v("id", "i32", "val", "3")]), smTask(1, "done", null), smTask(2, "done", null), smTask(3, "done", null), smTask(4, "done", null)], [smSem("2 free", "strong 1"), ...smStats(0, 2)],
          { time: "t = 40 ms", o: "task 3 done", n: "Tasks 3 and 4 finish and give their permits back. No one is waiting, so both go back to the pool." }),
        S(27, [smMain("run", 27, [smSemVar(), v("id", "i32", "val", "4")]), smTask(1, "done", null), smTask(2, "done", null), smTask(3, "done", null), smTask(4, "done", null)], [smSem("2 free", "strong 1"), ...smStats(0, 2)],
          { time: "t = 40 ms", o: "task 4 done" }),
        S(29, [smMain("run", 29, [smSemVar()]), smTask(1, "done", null), smTask(2, "done", null), smTask(3, "done", null), smTask(4, "done", null)], [smSem("2 free", "strong 1"), ...smStats(0, 2)],
          { time: "t = 40 ms", o: "max at once: 2", n: "Four tasks ran, but never more than 2 at once. Total time is about 40 ms: two rounds of two." }),
        S(30, [smMain("run", 30, [smSemVar()]), smTask(1, "done", null), smTask(2, "done", null), smTask(3, "done", null), smTask(4, "done", null)], [smSem("2 free", "strong 1"), ...smStats(0, 2)],
          { time: "t = 40 ms", o: "permits free: 2", n: "Every permit came back, because every task dropped its permit." }),
        S(31, [smMain("done", null, [smSemVar("dropped")]), smTask(1, "done", null), smTask(2, "done", null), smTask(3, "done", null), smTask(4, "done", null)], [smSem("2 free", "strong 0", "freed"), ...smStats(0, 2)]),
      ],
    },
    {
      id: "hang", name: "Hangs",
      code: `use tokio::sync::Semaphore;

#[tokio::main]
async fn main() {
    let sem = Semaphore::new(2);
    let mut held = Vec::new();
    for job in 1..=3 {
        let permit = sem.acquire().await.unwrap();
        println!("job {job}: permits free = {}", sem.available_permits());
        held.push(permit);
    }
    println!("all jobs started");
}`,
      err: {
        kind: "hang", lines: [8, 10],
        text: `⏳ the program never exits.
   held.push(permit) on line 10 keeps every permit alive in a Vec.
   Jobs 1 and 2 take both permits and never give them back, so the
   third sem.acquire().await on line 8 waits for a permit that never comes.
   fix: drop each permit when its job is done, or drop(held) before acquiring again.`,
      },
      steps: [
        S(5, [smMain("run", 5, [v("sem", "Semaphore", "own", "2 free")])], [],
          { n: "A plain `Semaphore` on `main`'s stack this time: there are no tasks, so no `Arc` is needed." }),
        S(8, [smMain("run", 8, [v("sem", "Semaphore", "own", "1 free"), v("held", "Vec<SemaphorePermit>", "own", "[]"), v("permit", "SemaphorePermit", "ref", "job 1", "@sem")])], [],
          { n: "Job 1 takes a permit. `acquire` completes at once." }),
        S(9, [smMain("run", 9, [v("sem", "Semaphore", "own", "1 free"), v("held", "Vec<SemaphorePermit>", "own", "[]"), v("permit", "SemaphorePermit", "ref", "job 1", "@sem")])], [],
          { o: "job 1: permits free = 1" }),
        S(10, [smMain("run", 10, [v("sem", "Semaphore", "own", "1 free"), v("held", "Vec<SemaphorePermit>", "own", "[job 1]", "@sem"), v("permit", "SemaphorePermit", "moved", "→ held")])], [],
          { n: "The permit moves into `held`. Moving a guard doesn't release it: the permit is still taken, it just lives in the `Vec` now." }),
        S(9, [smMain("run", 9, [v("sem", "Semaphore", "own", "0 free"), v("held", "Vec<SemaphorePermit>", "own", "[job 1]", "@sem"), v("permit", "SemaphorePermit", "ref", "job 2", "@sem")])], [],
          { o: "job 2: permits free = 0", n: "Job 2 takes the last permit." }),
        S(8, [smMain("wait", 8, [v("sem", "Semaphore", "own", "0 free · 1 waiting"), v("held", "Vec<SemaphorePermit>", "bad", "[job 1, job 2]", "@sem"), v("permit", "SemaphorePermit", "uninit", "waiting")])], [],
          { n: "Job 3 finds 0 permits, so `acquire().await` returns `Pending` and `main` is queued as a waiter." }),
        S(8, [smMain("wait", 8, [v("sem", "Semaphore", "own", "0 free · 1 waiting"), v("held", "Vec<SemaphorePermit>", "bad", "[job 1, job 2]", "@sem"), v("permit", "SemaphorePermit", "uninit", "waiting")])], [],
          { n: "Only dropping a permit in `held` would wake it, and `held` belongs to the very task that is waiting. Nothing else is running, so the runtime sits idle and line 12 never runs." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ async-move */
const amT = (name, st, l, vars = []) => f(name, vars, { st, l });
const amName = (s = "own") => v("name", "String", s, s === "moved" ? "moved → name_len" : null, s === "moved" ? undefined : "h1");
const amBuf = (s = "live") => hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6", s);
const amBorrow = () => v("name", "&String", "ref", null, "@name");
const amHead = `use std::future::Future;

fn name_len(name: String) -> impl Future<Output = usize> {
`;
const amTail = `}

#[tokio::main]
async fn main() {
    let name = String::from("ferris");
    let greet = async {
        println!("hello, {name}");
    };
    let bye = async {
        println!("bye, {name}");
    };
    tokio::join!(greet, bye);
    println!("main still owns {name}");
    let fut = name_len(name);
    println!("len = {}", fut.await);
}`;
RF.lab({
  id: "async-move", cat: "async", kind: "async", title: "async blocks: borrowing vs async move",
  q: "`fn name_len(name: String) -> impl Future<Output = usize>` returns `async { name.len() }`. Does it compile?",
  opts: ["Yes: the future runs right away, while `name` is still alive", "No: the block borrows `name`, but the future outlives the function that owns it. `async move` fixes it", "Yes, `async` blocks always take ownership of what they use"],
  ans: 1,
  why: "An `async` block doesn't run when it's created. It captures what it uses, like a closure: by reference unless you write `move`. `name` is dropped when `name_len` returns, but the future it returns is polled later, so a borrow of `name` would dangle.",
  key: "A future that only lives inside the current function (`join!`, a direct `.await`) can borrow locals. A future that leaves the function needs `async move` so it owns them.",
  explain: `<p>An <code>async { }</code> block is a value: a future that holds whatever it captured. Without <code>move</code> it captures by reference, so <code>greet</code> and <code>bye</code> each hold a <code>&amp;String</code> pointing at <code>main</code>'s <code>name</code>. That's fine, because <code>tokio::join!</code> polls them right there in <code>main</code> and finishes before the next line. The borrows end before <code>name</code> is used again.</p>
<p><code>name_len</code> is different. It owns <code>name</code>, and the future it returns is awaited <i>after</i> it returns. With <code>async move</code> the future takes the <code>String</code> itself and drops it when it completes. Without <code>move</code> (the <b>Borrows</b> variant), rustc reports E0373, the same error as a closure returned by reference.</p>
<p>This is the cousin of <b>tokio::spawn needs 'static</b>: there the runtime decides when the future runs, here the caller does. Either way, if the future can outlive the function, it must own its data. <code>async fn name_len(name: String) -&gt; usize</code> would also work: an <code>async fn</code> always moves its arguments into its future.</p>`,
  variants: [
    {
      id: "works", name: "Borrow + async move",
      code: amHead + `    async move { name.len() }
` + amTail,
      steps: [
        S(9, [amT("main task", "run", 9, [amName()])], [amBuf()]),
        S(10, [amT("main task", "run", 10, [amName(), v("greet", "impl Future", "own", "not started")]), amT("greet", "pending", null, [amBorrow()])], [amBuf()],
          { n: "Creating `greet` runs nothing. The block captures `&name`, because it only needs to read it and there's no `move`." }),
        S(13, [amT("main task", "run", 13, [amName(), v("greet", "impl Future", "own", "not started"), v("bye", "impl Future", "own", "not started")]),
          amT("greet", "pending", null, [amBorrow()]), amT("bye", "pending", null, [amBorrow()])], [amBuf()],
          { n: "A second future, a second shared borrow. Two `&String` at once is fine." }),
        S(11, [amT("main task", "wait", 16, [amName(), v("greet", "impl Future", "moved", "→ join!"), v("bye", "impl Future", "moved", "→ join!")]),
          amT("greet", "run", 11, [amBorrow()]), amT("bye", "pending", null, [amBorrow()])], [amBuf()],
          { o: "hello, ferris", n: "`join!` polls `greet` first, inside `main`'s own task. `main` can't move past line 16 until both futures are done, so `name` outlives the borrows." }),
        S(14, [amT("main task", "wait", 16, [amName(), v("greet", "impl Future", "moved", "→ join!"), v("bye", "impl Future", "moved", "→ join!")]),
          amT("greet", "ready", null), amT("bye", "run", 14, [amBorrow()])], [amBuf()],
          { o: "bye, ferris" }),
        S(17, [amT("main task", "run", 17, [amName()]), amT("greet", "ready", null), amT("bye", "ready", null)], [amBuf()],
          { o: "main still owns ferris", n: "`join!` consumed both futures, and their borrows ended with them. `main` still owns `name`." }),
        S(4, [amT("main task", "run", 18, [amName("moved"), v("fut", "impl Future", "own", "not started")]), amT("name_len future", "pending", null, [v("name", "String", "own", null, "h1")])], [amBuf()],
          { n: "`name` moves into `name_len`, and `async move` moves it on into the future. `name_len` returns at once: its body only built the future. The `String` now lives inside `fut`, so nothing dangles." }),
        S(4, [amT("main task", "wait", 19, [amName("moved"), v("fut", "impl Future", "moved", "awaited")]), amT("name_len future", "run", 4, [v("name", "String", "own", null, "h1")])], [amBuf()],
          { n: "Only at `.await` does the block run and compute `name.len()`, which is 6." }),
        S(19, [amT("main task", "run", 19, [amName("moved"), v("fut", "impl Future", "moved", "awaited")]), amT("name_len future", "ready", null, [v("name", "String", "dropped")])], [amBuf("freed")],
          { o: "len = 6", n: "The future finished and dropped the `String` it owned, freeing the heap buffer." }),
        S(20, [amT("main task", "done", null, [amName("moved")]), amT("name_len future", "ready", null)], []),
      ],
    },
    {
      id: "broken", name: "Borrows",
      code: amHead + `    async { name.len() }
` + amTail,
      err: {
        kind: "compile", lines: [4],
        text: `error[E0373]: async block may outlive the current function, but it borrows \`name\`, which is owned by the current function
 --> src/main.rs:4:5
  |
4 |     async { name.len() }
  |     ^^^^^   ---- \`name\` is borrowed here
  |     |
  |     may outlive borrowed value \`name\`
  |
note: async block is returned here
 --> src/main.rs:4:5
  |
4 |     async { name.len() }
  |     ^^^^^^^^^^^^^^^^^^^^
help: to force the async block to take ownership of \`name\` (and any other referenced variables), use the \`move\` keyword
  |
4 |     async move { name.len() }
  |           ++++`,
      },
      steps: [
        S(4, [amT("main task", "wait", 18, [amName("moved")]), f("name_len", [v("name", "String", "own", null, "h1")]),
          amT("name_len future", "pending", null, [v("name", "&String", "ref", null, "@name_len.name")])], [amBuf()],
          { n: "Without `move`, the block captures `&name`: a borrow of `name_len`'s own parameter. Then the function returns the future." }),
        S(5, [amT("main task", "wait", 18, [amName("moved"), v("fut", "impl Future", "bad", "not started")]), f("name_len", [v("name", "String", "dropped")]),
          amT("name_len future", "pending", null, [v("name", "&String", "bad", "dangling", "@name_len.name")])], [amBuf("freed")],
          { n: "When `name_len` returns, `name` is dropped and its buffer freed. The future hasn't run yet, and its `&String` would point at nothing. rustc rejects it and suggests `async move`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ watch */
const wtT = (name, st, l, vars = []) => f(name, vars, { st, l });
const wtChan = (val, meta, s = "live") => hp("h1", "watch<String>", val, meta, s);
const wtTx = (s = "own") => s === "own" ? v("tx", "Sender<String>", "rc", null, "h1") : v("tx", "Sender<String>", s);
const wtRx = (s = "own") => s === "own" ? v("rx", "Receiver<String>", "own", null, "h1") : v("rx", "Receiver<String>", s, s === "moved" ? "moved → reader" : undefined);
const wtReader = (st, l, vars = [wtRx()]) => wtT("reader task", st, l, st === "done" ? [] : vars);
const wtIntChan = (val, meta, s = "live") => hp("h1", "watch<i32>", val, meta, s);
RF.lab({
  id: "watch", cat: "async", kind: "async", title: "tokio::sync::watch: only the latest value",
  q: "A `watch` sender sends `\"v2\"`, `\"v3\"` and `\"v4\"` before the receiver looks. Then the receiver calls `rx.changed().await` once and reads the value. What does it see?",
  opts: ["`\"v2\"`: the oldest unread value, like a queue", "`\"v4\"`: each send overwrites the one before, so only the newest is left", "All three, one per `changed()` call"],
  ans: 1,
  why: "A `watch` channel stores exactly one value. `send` replaces it, so `\"v2\"` and `\"v3\"` are gone by the time the receiver reads. `changed()` only says \"there's something newer than what you last saw\", and one wake-up covers all three sends.",
  key: "`watch` holds one value: senders overwrite it, receivers read the newest one. Use it for state (config, status), not for a stream of events.",
  explain: `<p><code>watch::channel(initial)</code> makes a <code>Sender</code> and a <code>Receiver</code> around one shared slot. It always holds a value, starting with <code>initial</code>. <code>tx.send(v)</code> replaces it and wakes the receivers. Nothing queues up: a receiver that's slow just misses the in-between values.</p>
<ul><li><code>rx.changed().await</code> waits until there's a value this receiver hasn't seen yet. If there already is one, it returns at once.</li>
<li><code>rx.borrow()</code> reads the current value without marking it seen. <code>rx.borrow_and_update()</code> reads it and marks it seen. Both return a guard that holds a read lock: copy or clone what you need and let the guard drop. Never keep it across an <code>.await</code>, because the sender can't write while it's held.</li>
<li><code>changed()</code> returns <code>Err</code> once the sender is gone and there's nothing new to see. That's how a watcher loop ends.</li></ul>
<p>Compare <b>tokio::sync::broadcast</b>, where every receiver gets every message in order (and lags if it falls behind), and <b>oneshot</b>, which carries one value once. A typical use of <code>watch</code> is a config or a shutdown flag that many tasks check.</p>`,
  variants: [
    {
      id: "works", name: "Latest only",
      code: `use tokio::sync::watch;

#[tokio::main]
async fn main() {
    let (tx, mut rx) = watch::channel(String::from("v1"));
    println!("start: {}", *rx.borrow());
    for cfg in ["v2", "v3", "v4"] {
        tx.send(cfg.to_string()).unwrap();
        println!("sent {cfg}");
    }
    let reader = tokio::spawn(async move {
        rx.changed().await.unwrap();
        let now = rx.borrow_and_update().clone();
        println!("reader sees {now}");
        println!("changed again? {}", rx.has_changed().unwrap());
    });
    reader.await.unwrap();
}`,
      steps: [
        S(5, [wtT("main task", "run", 5, [wtTx(), wtRx()])], [wtChan('"v1"', "senders 1 · receivers 1 · rx has seen v1")],
          { n: "One shared slot on the heap, already holding `\"v1\"`. Unlike other channels, a `watch` is never empty. The receiver counts the initial value as seen." }),
        S(6, [wtT("main task", "run", 6, [wtTx(), wtRx()])], [wtChan('"v1"', "senders 1 · receivers 1 · rx has seen v1")],
          { o: "start: v1", n: "`borrow()` takes a read lock and returns a guard that derefs to the `String`. The guard is a temporary, so it's dropped at the end of the statement and the lock is released." }),
        S(9, [wtT("main task", "run", 9, [wtTx(), wtRx(), v("cfg", "&str", "ref", '"v2"')])], [wtChan('"v2"', "senders 1 · receivers 1 · rx has seen v1")],
          { o: "sent v2", n: "`send` replaces the value in the slot. The old `\"v1\"` is dropped. Nothing is queued: there is still exactly one value." }),
        S(9, [wtT("main task", "run", 9, [wtTx(), wtRx(), v("cfg", "&str", "ref", '"v3"')])], [wtChan('"v3"', "senders 1 · receivers 1 · rx has seen v1")],
          { o: "sent v3", n: "`\"v2\"` is overwritten before anyone read it. `send` doesn't wait for receivers." }),
        S(9, [wtT("main task", "run", 9, [wtTx(), wtRx(), v("cfg", "&str", "ref", '"v4"')])], [wtChan('"v4"', "senders 1 · receivers 1 · rx has seen v1")],
          { o: "sent v4" }),
        S(11, [wtT("main task", "run", 11, [wtTx(), wtRx("moved"), v("reader", "JoinHandle<()>", "own")]), wtReader("ready", null)], [wtChan('"v4"', "senders 1 · receivers 1 · rx has seen v1")],
          { n: "Only now does a task start watching. The `async move` block owns `rx`." }),
        S(12, [wtT("main task", "wait", 17, [wtTx(), wtRx("moved"), v("reader", "JoinHandle<()>", "own")]), wtReader("run", 12)], [wtChan('"v4"', "senders 1 · receivers 1 · rx has seen v4")],
          { n: "`main` waits on the handle. In the reader, `changed()` sees a value newer than the last one `rx` saw, so it returns `Ok` at once, without suspending, and marks it seen. Three sends, one wake-up." }),
        S(13, [wtT("main task", "wait", 17, [wtTx(), wtRx("moved"), v("reader", "JoinHandle<()>", "own")]), wtReader("run", 13, [wtRx(), v("now", "String", "own", '"v4"')])], [wtChan('"v4"', "senders 1 · receivers 1 · rx has seen v4")],
          { n: "`borrow_and_update()` reads the newest value and marks it seen. `.clone()` copies it out, so the guard and its read lock go away at the `;`." }),
        S(14, [wtT("main task", "wait", 17, [wtTx(), wtRx("moved"), v("reader", "JoinHandle<()>", "own")]), wtReader("run", 14, [wtRx(), v("now", "String", "own", '"v4"')])], [wtChan('"v4"', "senders 1 · receivers 1 · rx has seen v4")],
          { o: "reader sees v4", n: "`\"v2\"` and `\"v3\"` never reached the reader. With `broadcast` it would have received all three." }),
        S(15, [wtT("main task", "wait", 17, [wtTx(), wtRx("moved"), v("reader", "JoinHandle<()>", "own")]), wtReader("run", 15, [wtRx(), v("now", "String", "own", '"v4"')])], [wtChan('"v4"', "senders 1 · receivers 1 · rx has seen v4")],
          { o: "changed again? false", n: "`has_changed()` checks without waiting. The newest value is marked seen, so the answer is `false` until the next `send`." }),
        S(17, [wtT("main task", "run", 17, [wtTx(), wtRx("moved"), v("reader", "JoinHandle<()>", "moved", "awaited")]), wtReader("done", null)], [wtChan('"v4"', "senders 1 · receivers 0")],
          { n: "The reader task finished and dropped `rx`." }),
        S(18, [wtT("main task", "done", null, [wtTx("dropped"), wtRx("moved"), v("reader", "JoinHandle<()>", "moved", "awaited")]), wtReader("done", null)], [wtChan('"v4"', "senders 0 · receivers 0", "freed")],
          { n: "`tx` is dropped at the end of `main`, and the shared slot is freed." }),
      ],
    },
    {
      id: "closed", name: "Sender gone",
      code: `use tokio::sync::watch;

#[tokio::main]
async fn main() {
    let (tx, mut rx) = watch::channel(0);
    tx.send(1).unwrap();
    tx.send(2).unwrap();
    drop(tx);
    while rx.changed().await.is_ok() {
        println!("got {}", *rx.borrow_and_update());
    }
    println!("sender gone, last value {}", *rx.borrow());
}`,
      err: {
        kind: "note", lines: [8, 9],
        text: `note: prints "got 2" once, then "sender gone, last value 2".
      the two sends overwrite each other, so 1 is never seen.
      tx is dropped on line 8, but rx hasn't seen 2 yet, so the first
      changed() still returns Ok. the second has nothing new and no
      sender left, so it returns Err and the loop ends.`,
      },
      steps: [
        S(5, [wtT("main task", "run", 5, [v("tx", "Sender<i32>", "rc", null, "h1"), v("rx", "Receiver<i32>", "own", null, "h1")])], [wtIntChan("0", "senders 1 · rx has seen 0")],
          { n: "A watch of `i32`, starting at 0." }),
        S(7, [wtT("main task", "run", 7, [v("tx", "Sender<i32>", "rc", null, "h1"), v("rx", "Receiver<i32>", "own", null, "h1")])], [wtIntChan("2", "senders 1 · rx has seen 0")],
          { n: "Two sends. The second overwrites the first, so 1 is gone before anyone could read it." }),
        S(8, [wtT("main task", "run", 8, [v("tx", "Sender<i32>", "dropped"), v("rx", "Receiver<i32>", "own", null, "h1")])], [wtIntChan("2", "senders 0 (closed) · rx has seen 0")],
          { n: "The only sender is dropped, which closes the channel. The value 2 stays in the slot." }),
        S(9, [wtT("main task", "run", 9, [v("tx", "Sender<i32>", "dropped"), v("rx", "Receiver<i32>", "own", null, "h1")])], [wtIntChan("2", "senders 0 (closed) · rx has seen 2")],
          { n: "`rx` hasn't seen 2 yet, so `changed()` returns `Ok` even though the sender is gone, and marks 2 seen." }),
        S(10, [wtT("main task", "run", 10, [v("tx", "Sender<i32>", "dropped"), v("rx", "Receiver<i32>", "own", null, "h1")])], [wtIntChan("2", "senders 0 (closed) · rx has seen 2")],
          { o: "got 2" }),
        S(9, [wtT("main task", "run", 9, [v("tx", "Sender<i32>", "dropped"), v("rx", "Receiver<i32>", "own", null, "h1")])], [wtIntChan("2", "senders 0 (closed) · rx has seen 2")],
          { n: "Now there's nothing new and no sender that could ever send again. Instead of waiting forever, `changed()` returns `Err(RecvError)`, and `is_ok()` ends the loop." }),
        S(12, [wtT("main task", "run", 12, [v("tx", "Sender<i32>", "dropped"), v("rx", "Receiver<i32>", "own", null, "h1")])], [wtIntChan("2", "senders 0 (closed) · rx has seen 2")],
          { o: "sender gone, last value 2", n: "The channel is closed, but the last value is still there: `borrow()` keeps working. A watcher loop that ends this way can still read the final state." }),
        S(13, [wtT("main task", "done", null, [v("tx", "Sender<i32>", "dropped"), v("rx", "Receiver<i32>", "dropped")])], [wtIntChan("2", "senders 0 · receivers 0", "freed")]),
      ],
    },
  ],
});
}

{
}
