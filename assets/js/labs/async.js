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
