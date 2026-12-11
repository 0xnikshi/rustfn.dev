RF.category("threads", "Threads", "Fearless concurrency: ownership rules that also prevent data races.", "threads");

const T = (i, st, l, vars = []) => f(`thread #${i}`, vars, { st, l });
const M = (st, l, vars = []) => f("main", vars, { st, l });

/* ------------------------------------------------------------------ spawn / join */
RF.lab({
  id: "spawn-join", cat: "threads", kind: "threads", title: "Spawn and join",
  q: "Does `main` wait for the threads it spawns before the program exits?",
  opts: ["Yes, `main` always waits", "No: when `main` returns the process exits, and other threads are stopped mid-work", "Only if the thread is still printing"],
  ans: 1,
  why: "Returning from `main` ends the process. Spawned threads that are still running are torn down without being joined, and their destructors never run. `JoinHandle::join` is how you wait for one.",
  key: "Keep the `JoinHandle` and call `.join()`. Otherwise a spawned thread can be cut off at any point.",
  explain: `<p><code>thread::spawn</code> starts an OS thread right away and returns a <code>JoinHandle&lt;T&gt;</code>. <code>join()</code> blocks the caller until the thread finishes and returns its result: <code>Err</code> if the thread panicked.</p>
<p>In the <b>Timeline</b> tab, each lane is a thread. Green means running, amber means blocked and blue means sleeping. In the <b>No join</b> variant, <code>main</code>'s lane ends while <code>thread #1</code> is mid-loop, and its lane turns red.</p>
<p>The OS schedules threads, so real interleavings vary from run to run. This trace shows one plausible run.</p>`,
  variants: [
    {
      id: "works", name: "Joined",
      code: `use std::thread;
use std::time::Duration;

fn main() {
    let handle = thread::spawn(|| {
        for i in 1..=3 {
            println!("worker {i}");
            thread::sleep(Duration::from_millis(1));
        }
    });
    println!("main waiting");
    handle.join().unwrap();
    println!("main done");
}`,
      steps: [
        S(5, [M("run", 5, [v("handle", "JoinHandle<()>", "own", "thread #1")]), T(1, "ready", null)], [], { n: "`spawn` creates an OS thread. It's ready to run, but the scheduler decides when it does." }),
        S(11, [M("run", 11, [v("handle", "JoinHandle<()>", "own", "thread #1")]), T(1, "ready", null)], [], { o: "main waiting" }),
        S(12, [M("block", 12, [v("handle", "JoinHandle<()>", "own", "thread #1")]), T(1, "run", 7, [v("i", "i32", "val", "1")])], [],
          { o: "worker 1", n: "`join` blocks `main` until `thread #1` finishes." }),
        S(8, [M("block", 12, [v("handle", "JoinHandle<()>", "own", "thread #1")]), T(1, "sleep", 8, [v("i", "i32", "val", "1")])], []),
        S(7, [M("block", 12, [v("handle", "JoinHandle<()>", "own", "thread #1")]), T(1, "run", 7, [v("i", "i32", "val", "2")])], [], { o: "worker 2" }),
        S(8, [M("block", 12, [v("handle", "JoinHandle<()>", "own", "thread #1")]), T(1, "sleep", 8, [v("i", "i32", "val", "2")])], []),
        S(7, [M("block", 12, [v("handle", "JoinHandle<()>", "own", "thread #1")]), T(1, "run", 7, [v("i", "i32", "val", "3")])], [], { o: "worker 3" }),
        S(10, [M("run", 12, [v("handle", "JoinHandle<()>", "moved", "joined")]), T(1, "done", null)], [], { n: "The thread returns and `join` wakes `main` up." }),
        S(13, [M("run", 13), T(1, "done", null)], [], { o: "main done" }),
        S(14, [M("done", null), T(1, "done", null)], [], { n: "Every thread finished before the process exited." }),
      ],
    },
    {
      id: "nojoin", name: "No join",
      code: `use std::thread;
use std::time::Duration;

fn main() {
    thread::spawn(|| {
        for i in 1..=3 {
            println!("worker {i}");
            thread::sleep(Duration::from_millis(1));
        }
    });
    println!("main done");
}`,
      err: {
        kind: "note", lines: [5],
        text: `note: the process exited while thread #1 was still running.
      "worker 2" and "worker 3" were never printed in this run.
      Output varies between runs; nothing guarantees the thread gets to run at all.`,
      },
      steps: [
        S(5, [M("run", 5), T(1, "ready", null)], [], { n: "The `JoinHandle` is dropped immediately. Dropping it *detaches* the thread; it doesn't wait for it." }),
        S(11, [M("run", 11), T(1, "run", 7, [v("i", "i32", "val", "1")])], [], { o: "main done\nworker 1" }),
        S(12, [M("run", 12), T(1, "sleep", 8, [v("i", "i32", "val", "1")])], [], { n: "`main` reaches its closing brace while the worker is asleep." }),
        S(12, [M("done", null), T(1, "killed", 8, [v("i", "i32", "val", "1")])], [], { n: "The process exits and `thread #1` is torn down mid-loop. No more output." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ move closures */
RF.lab({
  id: "move-closure", cat: "threads", kind: "threads", title: "move closures",
  q: "Why does the closure passed to `thread::spawn` need `move`?",
  opts: ["To make the thread start faster", "The thread might outlive `main`'s stack frame, so it must own what it uses", "It doesn't. `move` only silences a warning"],
  ans: 1,
  why: "`spawn` requires a `'static` closure: the compiler can't prove the new thread finishes before `name` is dropped. `move` transfers ownership of `name` into the closure, and so into the thread.",
  key: "Data sent to a spawned thread must be owned by it, or be `'static`. `move` turns captured borrows into captured values.",
  explain: `<p>Without <code>move</code>, the closure captures <code>&amp;name</code>, a pointer into <code>main</code>'s stack. If <code>main</code> returned first, that pointer would dangle in another thread.</p>
<p>With <code>move</code>, the <code>String</code> header moves into the closure. Watch the Memory view: <code>main.name</code> becomes <i>moved</i>, and the thread frees the buffer when it finishes.</p>
<p>Want to borrow instead? <code>std::thread::scope</code> guarantees that every scoped thread is joined before the scope ends, so its closures can borrow locals without <code>move</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::thread;

fn main() {
    let name = String::from("ferris");
    let handle = thread::spawn(move || {
        println!("hello from {name}");
    });
    handle.join().unwrap();
}`,
      steps: [
        S(4, [M("run", 4, [v("name", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")]),
        S(5, [M("run", 5, [v("name", "String", "moved", "moved → thread"), v("handle", "JoinHandle<()>", "own", "thread #1")]), T(1, "ready", null, [v("name", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "`move` puts `name` inside the closure, and the closure is handed to the new thread. The thread now owns the string." }),
        S(6, [M("block", 8, [v("name", "String", "moved", "moved → thread"), v("handle", "JoinHandle<()>", "own", "thread #1")]), T(1, "run", 6, [v("name", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { o: "hello from ferris" }),
        S(7, [M("block", 8, [v("name", "String", "moved", "moved → thread"), v("handle", "JoinHandle<()>", "own", "thread #1")]), T(1, "done", null, [v("name", "String", "dropped")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6", "freed")],
          { n: "The closure ends and drops `name`. The buffer is freed on the worker thread." }),
        S(8, [M("run", 8, [v("name", "String", "moved", "moved → thread"), v("handle", "JoinHandle<()>", "moved", "joined")]), T(1, "done", null)], []),
        S(9, [M("done", null), T(1, "done", null)], []),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `use std::thread;

fn main() {
    let name = String::from("ferris");
    let handle = thread::spawn(|| {
        println!("hello from {name}");
    });
    handle.join().unwrap();
}`,
      err: {
        kind: "compile", lines: [5],
        text: `error[E0373]: closure may outlive the current function, but it borrows \`name\`, which is owned by the current function
 --> src/main.rs:5:32
  |
5 |     let handle = thread::spawn(|| {
  |                                ^^ may outlive borrowed value \`name\`
6 |         println!("hello from {name}");
  |                               ---- \`name\` is borrowed here
  |
note: function requires argument type to outlive \`'static\`
 --> src/main.rs:5:18
  |
5 |       let handle = thread::spawn(|| {
  |  __________________^
6 | |         println!("hello from {name}");
7 | |     });
  | |______^
help: to force the closure to take ownership of \`name\` (and any other referenced variables), use the \`move\` keyword
  |
5 |     let handle = thread::spawn(move || {
  |                                ++++`,
      },
      steps: [
        S(4, [M("run", 4, [v("name", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")]),
        S(5, [M("run", 5, [v("name", "String", "own", null, "h1")]), T(1, "ready", null, [v("name", "&String", "ref", null, "@main.name")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "Without `move`, the closure only captures `&name`, a pointer into another thread's stack." }),
        S(9, [M("done", null, [v("name", "String", "dropped")]), T(1, "run", 6, [v("name", "&String", "bad", "dangling", "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6", "freed")],
          { n: "Nothing in `spawn`'s signature stops `main` from finishing first. This is the dangling read rustc refuses to allow." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ arc + mutex */
const counterBox = (val, strong, lock) => hp("h1", "ArcInner<Mutex<i32>>", val, `strong ${strong} · ${lock}`);
RF.lab({
  id: "arc-mutex", cat: "threads", kind: "threads", title: "Arc<Mutex<T>>",
  q: "Three threads each run `*n += 1` on a shared counter. Is the total always 3?",
  opts: ["No, the increments can race and get lost", "Yes: the `Mutex` lets only one thread at a time hold the guard", "Only on single-core machines"],
  ans: 1,
  why: "`Mutex::lock` returns a guard, and only one guard can exist at a time. The other threads block until it's dropped. `Arc` gives each thread shared ownership of the mutex.",
  key: "`Arc` handles shared ownership across threads and `Mutex` handles exclusive access. The guard releases the lock when it's dropped.",
  explain: `<p><code>Arc&lt;T&gt;</code> is <code>Rc&lt;T&gt;</code> with an <b>atomic</b> reference count, so it's safe to clone and drop from several threads. On its own it only hands out <code>&amp;T</code>, which is read-only.</p>
<p><code>Mutex&lt;T&gt;</code> turns that <code>&amp;</code> into exclusive access at runtime. <code>lock()</code> returns a <code>MutexGuard</code> that dereferences to <code>&amp;mut T</code>. When the guard goes out of scope, the lock is released. There's no <code>unlock()</code> call to forget.</p>
<p>In the Timeline, amber cells are threads blocked on the lock. The <b>Broken</b> variant drops the <code>Mutex</code> and fails to compile: you can't get <code>&amp;mut</code> through an <code>Arc</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let counter = Arc::new(Mutex::new(0));
    let mut handles = vec![];
    for _ in 0..3 {
        let c = Arc::clone(&counter);
        handles.push(thread::spawn(move || {
            let mut n = c.lock().unwrap();
            *n += 1;
        }));
    }
    for h in handles { h.join().unwrap(); }
    println!("total = {}", *counter.lock().unwrap());
}`,
      steps: [
        S(5, [M("run", 5, [v("counter", "Arc<Mutex<i32>>", "rc", null, "h1")])], [counterBox("0", 1, "unlocked")]),
        S(9, [M("run", 9, [v("counter", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handles", "Vec<JoinHandle>", "val", "[#1]")]), T(1, "ready", null, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")])], [counterBox("0", 2, "unlocked")],
          { n: "Each iteration clones the `Arc`, which atomically increments the count, and moves the clone into a new thread." }),
        S(9, [M("run", 9, [v("counter", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handles", "Vec<JoinHandle>", "val", "[#1, #2, #3]")]),
          T(1, "ready", null, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")]), T(2, "ready", null, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")]), T(3, "ready", null, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")])],
          [counterBox("0", 4, "unlocked")]),
        S(10, [M("block", 14, [v("counter", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handles", "Vec<JoinHandle>", "val", "[#1, #2, #3]")]),
          T(1, "run", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "mut", null, "h1")]),
          T(2, "block", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")]), T(3, "block", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")])],
          [counterBox("0", 4, "locked by #1")],
          { n: "`#1` wins the lock. `#2` and `#3` block in `lock()`, and `main` blocks in `join()`." }),
        S(11, [M("block", 14, [v("counter", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handles", "Vec<JoinHandle>", "val", "[#1, #2, #3]")]),
          T(1, "run", 11, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "mut", null, "h1")]),
          T(2, "block", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")]), T(3, "block", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")])],
          [counterBox("1", 4, "locked by #1")]),
        S(10, [M("block", 14, [v("counter", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handles", "Vec<JoinHandle>", "val", "[#1, #2, #3]")]),
          T(1, "done", null), T(2, "run", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "mut", null, "h1")]), T(3, "block", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")])],
          [counterBox("1", 3, "locked by #2")],
          { n: "`#1`'s closure ends: dropping `n` unlocks the mutex and dropping `c` decrements the count. `#2` gets the lock." }),
        S(11, [M("block", 14, [v("counter", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handles", "Vec<JoinHandle>", "val", "[#1, #2, #3]")]),
          T(1, "done", null), T(2, "run", 11, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "mut", null, "h1")]), T(3, "block", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")])],
          [counterBox("2", 3, "locked by #2")]),
        S(11, [M("block", 14, [v("counter", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handles", "Vec<JoinHandle>", "val", "[#1, #2, #3]")]),
          T(1, "done", null), T(2, "done", null), T(3, "run", 11, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "mut", null, "h1")])],
          [counterBox("3", 2, "locked by #3")]),
        S(15, [M("run", 15, [v("counter", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handles", "Vec<JoinHandle>", "moved", "joined")]),
          T(1, "done", null), T(2, "done", null), T(3, "done", null)],
          [counterBox("3", 1, "unlocked")], { o: "total = 3", n: "Every thread has been joined, and their `Arc`s were dropped. Only `counter` is left." }),
        S(16, [M("done", null, [v("counter", "Arc<Mutex<i32>>", "dropped")]), T(1, "done", null), T(2, "done", null), T(3, "done", null)],
          [hp("h1", "ArcInner<Mutex<i32>>", "3", "strong 0", "freed")]),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `use std::sync::Arc;
use std::thread;

fn main() {
    let counter = Arc::new(0);
    let mut handles = vec![];
    for _ in 0..3 {
        let c = Arc::clone(&counter);
        handles.push(thread::spawn(move || {
            *c += 1;
        }));
    }
    for h in handles { h.join().unwrap(); }
}`,
      err: {
        kind: "compile", lines: [10],
        text: `error[E0594]: cannot assign to data in an \`Arc\`
  --> src/main.rs:10:13
   |
10 |             *c += 1;
   |             ^^^^^^^ cannot assign
   |
   = help: trait \`DerefMut\` is required to modify through a dereference, but it is not implemented for \`Arc<i32>\``,
      },
      steps: [
        S(10, [M("block", 13), T(1, "run", 10, [v("c", "Arc<i32>", "bad", "+= 1", "h1")]), T(2, "run", 10, [v("c", "Arc<i32>", "bad", "+= 1", "h1")]), T(3, "run", 10, [v("c", "Arc<i32>", "bad", "+= 1", "h1")])],
          [hp("h1", "ArcInner<i32>", "0", "strong 4")],
          { n: "If this compiled, three threads would read, add and write the same integer at the same time: a data race. Without a `Mutex` or an atomic, the compiler won't hand out `&mut`." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ channels */
const chan = (queue, senders) => hp("h1", "channel<String>", queue, `senders ${senders} · receiver 1`);
RF.lab({
  id: "channels", cat: "threads", kind: "threads", title: "mpsc channels",
  q: "When does `for msg in rx` stop looping?",
  opts: ["After it has received 3 messages", "When every `Sender` has been dropped and the queue is empty", "Never. It blocks forever"],
  ans: 1,
  why: "Iterating over a `Receiver` calls `recv()` repeatedly. `recv` blocks while senders still exist, and returns `Err`, which ends the loop, once the queue is empty and the last `Sender` is gone.",
  key: "A channel closes when its last `Sender` is dropped. Senders kept alive by mistake are a common cause of hangs.",
  explain: `<p><code>mpsc</code> means <i>multiple producer, single consumer</i>. <code>Sender</code> can be cloned and every clone counts as a producer. <code>Receiver</code> can't be cloned.</p>
<p><code>send</code> moves the value into the channel, which is ownership transfer across threads, so the sender can't use it afterwards.</p>
<p>The OS decides which thread runs when, so without the short sleep in thread <code>#2</code> the <code>"B0"</code> message could arrive first on some runs. Messages from <i>one</i> sender always arrive in the order they were sent.</p>
<p>The <b>Hangs</b> variant clones <code>tx</code> for each worker but never drops the original in <code>main</code>. The workers finish, but the channel still has one live sender, so <code>main</code> waits forever. Fix it with <code>drop(tx);</code> before the loop.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::sync::mpsc;
use std::thread;
use std::time::Duration;

fn main() {
    let (tx, rx) = mpsc::channel();
    let tx2 = tx.clone();
    thread::spawn(move || {
        for i in 0..2 { tx.send(format!("A{i}")).unwrap(); }
    });
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(20));
        tx2.send(String::from("B0")).unwrap();
    });
    for msg in rx {
        println!("got {msg}");
    }
    println!("channel closed");
}`,
      steps: [
        S(6, [M("run", 6, [v("tx", "Sender<String>", "rc", null, "h1"), v("rx", "Receiver<String>", "own", null, "h1")])], [chan("[]", 1)]),
        S(7, [M("run", 7, [v("tx", "Sender<String>", "rc", null, "h1"), v("rx", "Receiver<String>", "own", null, "h1"), v("tx2", "Sender<String>", "rc", null, "h1")])], [chan("[]", 2)]),
        S(11, [M("run", 11, [v("tx", "Sender<String>", "moved", "moved → #1"), v("rx", "Receiver<String>", "own", null, "h1"), v("tx2", "Sender<String>", "moved", "moved → #2")]),
          T(1, "ready", null, [v("tx", "Sender<String>", "rc", null, "h1")]), T(2, "ready", null, [v("tx2", "Sender<String>", "rc", null, "h1")])], [chan("[]", 2)],
          { n: "Each sender moves into its own thread. `main` keeps only `rx`." }),
        S(15, [M("block", 15, [v("rx", "Receiver<String>", "own", null, "h1")]),
          T(1, "run", 9, [v("tx", "Sender<String>", "rc", null, "h1")]), T(2, "sleep", 12, [v("tx2", "Sender<String>", "rc", null, "h1")])], [chan('["A0"]', 2)],
          { n: "`main` blocks in `recv()` until `#1` sends `\"A0\"`." }),
        S(16, [M("run", 16, [v("rx", "Receiver<String>", "own", null, "h1"), v("msg", "String", "own", '"A0"')]),
          T(1, "run", 9, [v("tx", "Sender<String>", "rc", null, "h1")]), T(2, "sleep", 12, [v("tx2", "Sender<String>", "rc", null, "h1")])], [chan('["A1"]', 2)],
          { o: "got A0", n: "Ownership of the `String` went from `#1` into the channel and then to `main`'s `msg`." }),
        S(16, [M("run", 16, [v("rx", "Receiver<String>", "own", null, "h1"), v("msg", "String", "own", '"A1"')]),
          T(1, "done", null), T(2, "sleep", 12, [v("tx2", "Sender<String>", "rc", null, "h1")])], [chan("[]", 1)],
          { o: "got A1", n: "`#1` finishes and drops `tx`. One sender is left, still sleeping, so `main` blocks in `recv()` again." }),
        S(16, [M("run", 16, [v("rx", "Receiver<String>", "own", null, "h1"), v("msg", "String", "own", '"B0"')]),
          T(1, "done", null), T(2, "done", null)], [chan("[]", 0)],
          { o: "got B0", n: "`#2` wakes, sends `\"B0\"` and drops `tx2`. Zero senders now." }),
        S(18, [M("run", 18, [v("rx", "Receiver<String>", "own", null, "h1")]), T(1, "done", null), T(2, "done", null)], [chan("[] (closed)", 0)],
          { o: "channel closed", n: "The queue is empty and there are no senders, so `recv` returns `Err` and the `for` loop ends." }),
        S(19, [M("done", null, [v("rx", "Receiver<String>", "dropped")]), T(1, "done", null), T(2, "done", null)], [hp("h1", "channel<String>", "[]", "closed", "freed")]),
      ],
    },
    {
      id: "hang", name: "Hangs",
      code: `use std::sync::mpsc;
use std::thread;

fn main() {
    let (tx, rx) = mpsc::channel();
    for id in 0..2 {
        let tx = tx.clone();
        thread::spawn(move || tx.send(id).unwrap());
    }
    for msg in rx {
        println!("got {msg}");
    }
    println!("channel closed");
}`,
      err: {
        kind: "hang", lines: [10],
        text: `⏳ the program never exits.
   main still owns the original \`tx\`, so the channel has 1 live sender.
   \`for msg in rx\` keeps waiting for a message that can never arrive.
   fix: add \`drop(tx);\` before the loop.`,
      },
      steps: [
        S(5, [M("run", 5, [v("tx", "Sender<i32>", "rc", null, "h1"), v("rx", "Receiver<i32>", "own", null, "h1")])], [hp("h1", "channel<i32>", "[]", "senders 1 · receiver 1")]),
        S(8, [M("run", 8, [v("tx", "Sender<i32>", "rc", null, "h1"), v("rx", "Receiver<i32>", "own", null, "h1")]),
          T(1, "ready", null, [v("tx", "Sender<i32>", "rc", null, "h1")]), T(2, "ready", null, [v("tx", "Sender<i32>", "rc", null, "h1")])], [hp("h1", "channel<i32>", "[]", "senders 3 · receiver 1")],
          { n: "Each worker gets a clone. The original `tx` stays in `main`." }),
        S(10, [M("block", 10, [v("tx", "Sender<i32>", "rc", null, "h1"), v("rx", "Receiver<i32>", "own", null, "h1")]),
          T(1, "done", null), T(2, "done", null)], [hp("h1", "channel<i32>", "[0, 1]", "senders 1 · receiver 1")],
          { n: "Both workers sent and exited, dropping their clones. One sender is still alive." }),
        S(11, [M("run", 11, [v("tx", "Sender<i32>", "rc", null, "h1"), v("rx", "Receiver<i32>", "own", null, "h1")]), T(1, "done", null), T(2, "done", null)], [hp("h1", "channel<i32>", "[]", "senders 1 · receiver 1")],
          { o: "got 0\ngot 1" }),
        S(10, [M("block", 10, [v("tx", "Sender<i32>", "bad", "still alive", "h1"), v("rx", "Receiver<i32>", "own", null, "h1")]), T(1, "done", null), T(2, "done", null)], [hp("h1", "channel<i32>", "[]", "senders 1 · receiver 1")],
          { n: "The queue is empty, but a sender exists, so `recv` keeps waiting. That sender is `main`'s own `tx`." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ deadlock */
const mtx = (id, name, val, lock) => hp(id, `ArcInner<Mutex<&str>> ${name}`, val, `strong 2 · ${lock}`);
const dlMain = (st, l, p, q) => M(st, l, [v("a", "Arc<Mutex>", "rc", null, "h1"), v("b", "Arc<Mutex>", "rc", null, "h2"), v("_p", "MutexGuard", p ? "mut" : "uninit", null, p ? "h1" : null), v("_q", "MutexGuard", q ? "mut" : "uninit", null, q ? "h2" : null)]);
RF.lab({
  id: "deadlock", cat: "threads", kind: "threads", title: "Deadlock",
  q: "Does the borrow checker stop two threads from deadlocking on two mutexes?",
  opts: ["Yes, safe Rust can't deadlock", "No. It prevents data races, not deadlocks", "Only when you use `Arc`"],
  ans: 1,
  why: "Rust guarantees that no two threads access the same data unsynchronized. Waiting forever on a lock is memory-safe, so the compiler allows it. Lock ordering is still your job.",
  key: "Always take multiple locks in the same global order, or restructure so that you hold only one lock at a time.",
  explain: `<p>In the <b>Deadlocks</b> variant, <code>main</code> locks A and then wants B, while <code>thread #1</code> locks B and then wants A. Each holds what the other needs. The Timeline ends with both lanes amber (blocked) forever.</p>
<p>The <b>Same order</b> variant takes A before B in both threads, so whoever gets A first can always finish.</p>
<p>Other tools: hold locks for the shortest possible time, use <code>try_lock</code> with a back-off, or put the related data behind one <code>Mutex</code>.</p>`,
  variants: [
    {
      id: "works", name: "Same order",
      code: `use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

fn main() {
    let a = Arc::new(Mutex::new("A"));
    let b = Arc::new(Mutex::new("B"));
    let (a2, b2) = (Arc::clone(&a), Arc::clone(&b));
    let t = thread::spawn(move || {
        let _x = a2.lock().unwrap();
        thread::sleep(Duration::from_millis(10));
        let _y = b2.lock().unwrap();
        println!("thread got both");
    });
    let _p = a.lock().unwrap();
    thread::sleep(Duration::from_millis(10));
    let _q = b.lock().unwrap();
    println!("main got both");
    drop((_p, _q));
    t.join().unwrap();
}`,
      steps: [
        S(9, [dlMain("run", 9), T(1, "ready", null)], [mtx("h1", "A", '"A"', "unlocked"), mtx("h2", "B", '"B"', "unlocked")]),
        S(15, [dlMain("run", 15, true), T(1, "block", 10)], [mtx("h1", "A", '"A"', "locked by main"), mtx("h2", "B", '"B"', "unlocked")],
          { n: "`main` takes A first. `#1` wants A too, so it waits without holding anything." }),
        S(16, [dlMain("sleep", 16, true), T(1, "block", 10)], [mtx("h1", "A", '"A"', "locked by main"), mtx("h2", "B", '"B"', "unlocked")]),
        S(17, [dlMain("run", 17, true, true), T(1, "block", 10)], [mtx("h1", "A", '"A"', "locked by main"), mtx("h2", "B", '"B"', "locked by main")],
          { n: "B is free, because nobody can hold B without first holding A." }),
        S(18, [dlMain("run", 18, true, true), T(1, "block", 10)], [mtx("h1", "A", '"A"', "locked by main"), mtx("h2", "B", '"B"', "locked by main")], { o: "main got both" }),
        S(19, [dlMain("run", 19), T(1, "run", 10, [v("_x", "MutexGuard", "mut", null, "h1")])], [mtx("h1", "A", '"A"', "locked by #1"), mtx("h2", "B", '"B"', "unlocked")],
          { n: "`main` drops both guards. `#1` wakes up and takes A." }),
        S(20, [dlMain("block", 20), T(1, "sleep", 11, [v("_x", "MutexGuard", "mut", null, "h1")])], [mtx("h1", "A", '"A"', "locked by #1"), mtx("h2", "B", '"B"', "unlocked")]),
        S(13, [dlMain("block", 20), T(1, "run", 13, [v("_x", "MutexGuard", "mut", null, "h1"), v("_y", "MutexGuard", "mut", null, "h2")])], [mtx("h1", "A", '"A"', "locked by #1"), mtx("h2", "B", '"B"', "locked by #1")], { o: "thread got both" }),
        S(21, [dlMain("done", null), T(1, "done", null)], [mtx("h1", "A", '"A"', "unlocked"), mtx("h2", "B", '"B"', "unlocked")]),
      ],
    },
    {
      id: "broken", name: "Deadlocks",
      code: `use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

fn main() {
    let a = Arc::new(Mutex::new("A"));
    let b = Arc::new(Mutex::new("B"));
    let (a2, b2) = (Arc::clone(&a), Arc::clone(&b));
    let t = thread::spawn(move || {
        let _x = b2.lock().unwrap();
        thread::sleep(Duration::from_millis(10));
        let _y = a2.lock().unwrap();
        println!("thread got both");
    });
    let _p = a.lock().unwrap();
    thread::sleep(Duration::from_millis(10));
    let _q = b.lock().unwrap();
    println!("main got both");
    drop((_p, _q));
    t.join().unwrap();
}`,
      err: {
        kind: "hang", lines: [12, 17],
        text: `⏳ deadlock: the program never exits.
   main      holds A, waits for B   (line 17)
   thread #1 holds B, waits for A   (line 12)
   It compiles fine: deadlocks are memory-safe, so rustc can't reject them.`,
      },
      steps: [
        S(9, [dlMain("run", 9), T(1, "ready", null)], [mtx("h1", "A", '"A"', "unlocked"), mtx("h2", "B", '"B"', "unlocked")]),
        S(15, [dlMain("run", 15, true), T(1, "run", 10, [v("_x", "MutexGuard", "mut", null, "h2")])], [mtx("h1", "A", '"A"', "locked by main"), mtx("h2", "B", '"B"', "locked by #1")],
          { n: "`main` takes A while `#1` takes B. Each now holds one lock." }),
        S(16, [dlMain("sleep", 16, true), T(1, "sleep", 11, [v("_x", "MutexGuard", "mut", null, "h2")])], [mtx("h1", "A", '"A"', "locked by main"), mtx("h2", "B", '"B"', "locked by #1")]),
        S(17, [dlMain("block", 17, true), T(1, "block", 12, [v("_x", "MutexGuard", "mut", null, "h2")])], [mtx("h1", "A", '"A"', "locked by main · #1 waiting"), mtx("h2", "B", '"B"', "locked by #1 · main waiting")],
          { n: "`main` waits for B, held by `#1`. `#1` waits for A, held by `main`. Neither can make progress." }),
        S(17, [dlMain("block", 17, true), T(1, "block", 12, [v("_x", "MutexGuard", "mut", null, "h2")])], [mtx("h1", "A", '"A"', "locked by main · #1 waiting"), mtx("h2", "B", '"B"', "locked by #1 · main waiting")],
          { n: "…forever. Nothing is printed and the process never exits." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ Send */
RF.lab({
  id: "send-sync", cat: "threads", kind: "threads", title: "Send: Rc vs Arc",
  q: "Can you move an `Rc` into another thread?",
  opts: ["Yes, an `Rc` is just a pointer", "No: `Rc` isn't `Send` because its count isn't atomic. Use `Arc`", "Yes, if you wrap it in a `Mutex`"],
  ans: 1,
  why: "Two threads updating `Rc`'s plain integer count at the same time could lose an update and free the value too early. The compiler marks `Rc` as `!Send`, and `spawn` requires `Send`.",
  key: "`Send`: safe to move to another thread. `Sync`: safe to share `&T` between threads. The compiler derives both automatically.",
  explain: `<p><code>thread::spawn</code> requires <code>F: Send + 'static</code>. The compiler checks every captured value. <code>Rc</code> opts out of <code>Send</code>, so a closure that captures one isn't <code>Send</code> either.</p>
<p><code>Arc</code> does the same job with atomic increments and decrements. They're a bit slower, which is why <code>Rc</code> still exists for single-threaded code.</p>
<p>Wrapping it in a <code>Mutex</code> doesn't help: <code>Mutex&lt;T&gt;</code> is <code>Send</code> only if <code>T: Send</code>. These marker traits are how thread safety becomes a compile-time property.</p>`,
  variants: [
    {
      id: "works", name: "Arc works",
      code: `use std::sync::Arc;
use std::thread;

fn main() {
    let data = Arc::new(vec![1, 2, 3]);
    let d = Arc::clone(&data);
    let t = thread::spawn(move || {
        println!("{d:?}");
    });
    t.join().unwrap();
    println!("{}", Arc::strong_count(&data));
}`,
      steps: [
        S(5, [M("run", 5, [v("data", "Arc<Vec<i32>>", "rc", null, "h1")])], [hp("h1", "ArcInner<Vec<i32>>", "Vec { len 3 }", "strong 1 (atomic)", "live", "h2"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")]),
        S(6, [M("run", 6, [v("data", "Arc<Vec<i32>>", "rc", null, "h1"), v("d", "Arc<Vec<i32>>", "rc", null, "h1")])], [hp("h1", "ArcInner<Vec<i32>>", "Vec { len 3 }", "strong 2 (atomic)", "live", "h2"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")]),
        S(8, [M("block", 10, [v("data", "Arc<Vec<i32>>", "rc", null, "h1"), v("d", "Arc<Vec<i32>>", "moved", "moved → #1")]), T(1, "run", 8, [v("d", "Arc<Vec<i32>>", "rc", null, "h1")])], [hp("h1", "ArcInner<Vec<i32>>", "Vec { len 3 }", "strong 2 (atomic)", "live", "h2"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { o: "[1, 2, 3]", n: "`Arc<Vec<i32>>` is `Send`, so the closure is `Send` and `spawn` accepts it." }),
        S(9, [M("block", 10, [v("data", "Arc<Vec<i32>>", "rc", null, "h1")]), T(1, "done", null, [v("d", "Arc<Vec<i32>>", "dropped")])], [hp("h1", "ArcInner<Vec<i32>>", "Vec { len 3 }", "strong 1 (atomic)", "live", "h2"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { n: "`#1` drops `d` with an atomic decrement. That's safe even if `main` touches the count at the same moment." }),
        S(11, [M("run", 11, [v("data", "Arc<Vec<i32>>", "rc", null, "h1")]), T(1, "done", null)], [hp("h1", "ArcInner<Vec<i32>>", "Vec { len 3 }", "strong 1 (atomic)", "live", "h2"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")], { o: "1" }),
        S(12, [M("done", null, [v("data", "Arc<Vec<i32>>", "dropped")]), T(1, "done", null)], [hp("h1", "ArcInner<Vec<i32>>", "Vec { len 3 }", "strong 0", "freed"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3", "freed")]),
      ],
    },
    {
      id: "broken", name: "Rc fails",
      code: `use std::rc::Rc;
use std::thread;

fn main() {
    let data = Rc::new(vec![1, 2, 3]);
    let d = Rc::clone(&data);
    let t = thread::spawn(move || {
        println!("{d:?}");
    });
    t.join().unwrap();
}`,
      err: {
        kind: "compile", lines: [7],
        text: `error[E0277]: \`Rc<Vec<i32>>\` cannot be sent between threads safely
   --> src/main.rs:7:27
    |
7   |       let t = thread::spawn(move || {
    |               ------------- ^------
    |               |             |
    |  _____________|_____________within this \`{closure@src/main.rs:7:27: 7:34}\`
    | |             |
    | |             required by a bound introduced by this call
8   | |         println!("{d:?}");
9   | |     });
    | |_____^ \`Rc<Vec<i32>>\` cannot be sent between threads safely
    |
    = help: within \`{closure@src/main.rs:7:27: 7:34}\`, the trait \`Send\` is not implemented for \`Rc<Vec<i32>>\`
note: required because it's used within this closure
   --> src/main.rs:7:27
    |
7   |     let t = thread::spawn(move || {
    |                           ^^^^^^^
note: required by a bound in \`spawn\``,
      },
      steps: [
        S(6, [M("run", 6, [v("data", "Rc<Vec<i32>>", "rc", null, "h1"), v("d", "Rc<Vec<i32>>", "rc", null, "h1")])], [hp("h1", "RcBox<Vec<i32>>", "Vec { len 3 }", "strong 2 (plain usize)", "live", "h2"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")]),
        S(8, [M("run", 10, [v("data", "Rc<Vec<i32>>", "bad", "count -= 1", "h1")]), T(1, "run", 9, [v("d", "Rc<Vec<i32>>", "bad", "count -= 1", "h1")])], [hp("h1", "RcBox<Vec<i32>>", "Vec { len 3 }", "strong ? (race)", "live", "h2"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { n: "Hypothetically: both threads decrement a non-atomic count at once. Lose one update and the `Vec` is freed twice, or freed while still in use." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ scoped threads */
const numsHeap = (s = "live") => hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3", s);
RF.lab({
  id: "scoped-threads", cat: "threads", kind: "threads", title: "Scoped threads borrow locals",
  q: "Can a thread borrow `main`'s local `Vec` without `move` or `Arc`?",
  opts: ["Never. Threads must own everything they touch", "Yes, inside `thread::scope`: every scoped thread is joined before the scope returns", "Yes, as long as you call `join()` somewhere"],
  ans: 1,
  why: "`thread::scope` joins all the threads it spawned before it returns, so the borrowed locals are guaranteed to outlive them. Plain `thread::spawn` gives no such guarantee, so it demands `'static` data.",
  key: "Use `thread::scope` when threads only need to borrow for a bounded stretch of work. The normal borrow rules still apply: many `&` or one `&mut`.",
  explain: `<p><code>thread::scope(|s| { ... })</code> hands you a scope <code>s</code>. Threads started with <code>s.spawn</code> may borrow anything that outlives the scope, because <code>scope</code> doesn't return until every one of them has finished.</p>
<p>The borrow checker still applies across threads. Here <code>thread #1</code> and <code>thread #2</code> both read <code>nums</code> through <code>&amp;</code>, and only <code>thread #2</code> writes <code>total</code> through <code>&amp;mut</code>. In the Threads view, their variables point straight into <code>main</code>'s frame.</p>
<p>The <b>Plain spawn</b> variant tries the same borrow with <code>thread::spawn</code>. Calling <code>join()</code> a line later doesn't help: <code>spawn</code>'s signature requires <code>'static</code>, and rustc checks that signature, not what you do with the handle afterwards.</p>`,
  variants: [
    {
      id: "works", name: "Scoped",
      code: `use std::thread;

fn main() {
    let nums = vec![1, 2, 3];
    let mut total = 0;
    thread::scope(|s| {
        s.spawn(|| {
            println!("len = {}", nums.len());
        });
        s.spawn(|| {
            total = nums.iter().sum();
        });
    });
    println!("total = {total}");
    println!("{nums:?}");
}`,
      steps: [
        S(4, [M("run", 4, [v("nums", "Vec<i32>", "own", null, "h1")])], [numsHeap()]),
        S(5, [M("run", 5, [v("nums", "Vec<i32>", "own", null, "h1"), v("total", "i32", "own", "0")])], [numsHeap()]),
        S(7, [M("run", 7, [v("nums", "Vec<i32>", "own", null, "h1"), v("total", "i32", "own", "0")]), T(1, "ready", null, [v("nums", "&Vec<i32>", "ref", null, "@main.nums")])], [numsHeap()],
          { n: "No `move`: the closure captures `&nums`, a pointer into `main`'s stack. `s.spawn` accepts it because the scope will join this thread." }),
        S(8, [M("run", 10, [v("nums", "Vec<i32>", "own", null, "h1"), v("total", "i32", "mut", "0")]),
          T(1, "run", 8, [v("nums", "&Vec<i32>", "ref", null, "@main.nums")]),
          T(2, "ready", null, [v("nums", "&Vec<i32>", "ref", null, "@main.nums"), v("total", "&mut i32", "mut", null, "@main.total")])], [numsHeap()],
          { o: "len = 3", n: "Two threads share `&nums` at once, which is fine for reads. `#2` also holds the only `&mut total`." }),
        S(11, [M("block", 13, [v("nums", "Vec<i32>", "own", null, "h1"), v("total", "i32", "mut", "6")]),
          T(1, "done", null),
          T(2, "run", 11, [v("nums", "&Vec<i32>", "ref", null, "@main.nums"), v("total", "&mut i32", "mut", null, "@main.total")])], [numsHeap()],
          { n: "`#2` writes 6 straight into `main`'s `total`. `main` is blocked at the end of the scope, waiting for both threads." }),
        S(14, [M("run", 14, [v("nums", "Vec<i32>", "own", null, "h1"), v("total", "i32", "own", "6")]), T(1, "done", null), T(2, "done", null)], [numsHeap()],
          { o: "total = 6", n: "`scope` returned, so every thread is joined and every borrow has ended. `main` can use `total` again." }),
        S(15, [M("run", 15, [v("nums", "Vec<i32>", "own", null, "h1"), v("total", "i32", "own", "6")]), T(1, "done", null), T(2, "done", null)], [numsHeap()],
          { o: "[1, 2, 3]", n: "`nums` never moved. It was only lent out." }),
        S(16, [M("done", null, [v("nums", "Vec<i32>", "dropped"), v("total", "i32", "dropped")]), T(1, "done", null), T(2, "done", null)], [numsHeap("freed")]),
      ],
    },
    {
      id: "broken", name: "Plain spawn",
      code: `use std::thread;

fn main() {
    let nums = vec![1, 2, 3];
    let t = thread::spawn(|| {
        println!("len = {}", nums.len());
    });
    t.join().unwrap();
    println!("{nums:?}");
}`,
      err: {
        kind: "compile", lines: [5],
        text: `error[E0373]: closure may outlive the current function, but it borrows \`nums\`, which is owned by the current function
 --> src/main.rs:5:27
  |
5 |     let t = thread::spawn(|| {
  |                           ^^ may outlive borrowed value \`nums\`
6 |         println!("len = {}", nums.len());
  |                              ---- \`nums\` is borrowed here
  |
note: function requires argument type to outlive \`'static\`
 --> src/main.rs:5:13
  |
5 |       let t = thread::spawn(|| {
  |  _____________^
6 | |         println!("len = {}", nums.len());
7 | |     });
  | |______^
help: to force the closure to take ownership of \`nums\` (and any other referenced variables), use the \`move\` keyword
  |
5 |     let t = thread::spawn(move || {
  |                           ++++`,
      },
      steps: [
        S(4, [M("run", 4, [v("nums", "Vec<i32>", "own", null, "h1")])], [numsHeap()]),
        S(5, [M("run", 5, [v("nums", "Vec<i32>", "own", null, "h1")]), T(1, "ready", null, [v("nums", "&Vec<i32>", "bad", "may dangle", "@main.nums")])], [numsHeap()],
          { n: "`thread::spawn` requires a `'static` closure. A borrow of a local isn't `'static`, because nothing in `spawn`'s signature ties the thread's lifetime to `main`'s frame." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ rwlock */
const cfg = (lock, st = "own") => v("config", "RwLock<String>", st, lock, "h1");
const cfgHeap = (val, s = "live") => hp("h1", "heap bytes", `"${val}"`, `len ${val.length}`, s);
const rguard = () => v("guard", "RwLockReadGuard", "ref", null, "@main.config");
const rwMain = (st, l, lock, extra = []) => M(st, l, [cfg(lock), v("r1", "ScopedJoinHandle", "own", "thread #1"), v("r2", "ScopedJoinHandle", "own", "thread #2"), ...extra]);
RF.lab({
  id: "rwlock", cat: "threads", kind: "threads", title: "RwLock: many readers, one writer",
  q: "Two threads hold read guards on an `RwLock`. What happens when a third thread calls `write()`?",
  opts: ["The write goes ahead and the readers see the change immediately", "It blocks until both read guards are dropped", "It panics, because the lock is already taken"],
  ans: 1,
  why: "An `RwLock` allows any number of `&T` readers or exactly one `&mut T` writer, never both. `write()` waits until the reader count drops to zero, so readers never see a half-finished write.",
  key: "`RwLock` is the runtime version of the borrow rules: many `read()` guards or one `write()` guard. Use it when reads far outnumber writes.",
  explain: `<p><code>read()</code> returns an <code>RwLockReadGuard</code> that dereferences to <code>&amp;T</code>. Several can exist at once, so readers don't wait for each other. <code>write()</code> returns an <code>RwLockWriteGuard</code> that dereferences to <code>&amp;mut T</code>, and it's only handed out when no other guard exists.</p>
<p>In the Timeline, both readers sleep while holding their guards: with a <code>Mutex</code> they would have taken turns. <code>main</code>'s lane turns amber at line 16 while it waits for them to finish.</p>
<p>Both readers saw <code>"v1"</code>, because the write couldn't start until they were done. The sleeps only make the overlap long enough to see. Like a <code>Mutex</code>, an <code>RwLock</code> can still deadlock, for example if one thread holds a read guard and then asks for <code>write()</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::sync::RwLock;
use std::thread;
use std::time::Duration;

fn main() {
    let config = RwLock::new(String::from("v1"));
    thread::scope(|s| {
        let read = || {
            let guard = config.read().unwrap();
            thread::sleep(Duration::from_millis(30));
            guard.clone()
        };
        let r1 = s.spawn(read);
        let r2 = s.spawn(read);
        thread::sleep(Duration::from_millis(10));
        config.write().unwrap().push_str("+v2");
        println!("reader 1 saw {}", r1.join().unwrap());
        println!("reader 2 saw {}", r2.join().unwrap());
    });
    println!("now {}", config.read().unwrap());
}`,
      steps: [
        S(6, [M("run", 6, [cfg("unlocked")])], [cfgHeap("v1")]),
        S(14, [rwMain("run", 14, "read by #1"), T(1, "sleep", 10, [rguard()]), T(2, "ready", null)], [cfgHeap("v1")],
          { time: "t = 0 ms", n: "Both threads run the same `read` closure, which borrows `config`. `#1` takes a read guard right away." }),
        S(15, [rwMain("sleep", 15, "read by #1, #2"), T(1, "sleep", 10, [rguard()]), T(2, "sleep", 10, [rguard()])], [cfgHeap("v1")],
          { time: "t = 0 ms", n: "`#2` gets a read guard too, without waiting. Two readers now hold the lock at the same time." }),
        S(16, [rwMain("block", 16, "read by #1, #2 · writer waiting"), T(1, "sleep", 10, [rguard()]), T(2, "sleep", 10, [rguard()])], [cfgHeap("v1")],
          { time: "t = 10 ms", n: "`main` asks for `write()`. It can't have `&mut` while readers exist, so it blocks." }),
        S(11, [rwMain("block", 16, "read by #1, #2 · writer waiting"), T(1, "run", 11, [rguard()]), T(2, "run", 11, [rguard()])], [cfgHeap("v1")],
          { time: "t = 30 ms", n: "Both readers wake up and clone the string they're guarding: `\"v1\"`." }),
        S(16, [rwMain("run", 16, "write-locked by main", [v("(write guard)", "RwLockWriteGuard", "mut", null, "@main.config")]), T(1, "done", null), T(2, "done", null)], [cfgHeap("v1+v2")],
          { time: "t = 30 ms", n: "The last read guard is dropped and `main` gets the write guard. `push_str` changes the string, then the temporary guard is dropped at the `;`." }),
        S(17, [rwMain("run", 17, "unlocked"), T(1, "done", null), T(2, "done", null)], [cfgHeap("v1+v2")], { o: "reader 1 saw v1" }),
        S(18, [rwMain("run", 18, "unlocked"), T(1, "done", null), T(2, "done", null)], [cfgHeap("v1+v2")], { o: "reader 2 saw v1", n: "Neither reader saw the write, which happened only after they let go." }),
        S(20, [M("run", 20, [cfg("read by main")]), T(1, "done", null), T(2, "done", null)], [cfgHeap("v1+v2")], { o: "now v1+v2" }),
        S(21, [M("done", null, [v("config", "RwLock<String>", "dropped")]), T(1, "done", null), T(2, "done", null)], [cfgHeap("v1+v2", "freed")]),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ atomics */
const hitsBox = (val, strong) => hp("h1", "ArcInner<AtomicUsize>", val, `strong ${strong}`);
const hArc = () => v("h", "Arc<AtomicUsize>", "rc", null, "h1");
const atMain = (st, l, handles, extra = []) => M(st, l, [v("hits", "Arc<AtomicUsize>", "rc", null, "h1"), v("handles", "Vec<JoinHandle>", handles === "joined" ? "moved" : "val", handles), ...extra]);
RF.lab({
  id: "atomics", cat: "threads", kind: "threads", title: "Atomics without a lock",
  q: "Three threads each call `fetch_add(1)` 1000 times on a shared `AtomicUsize`. What's the total?",
  opts: ["Somewhere below 3000, because some increments race", "Exactly 3000: each `fetch_add` is one indivisible read-modify-write", "It doesn't compile without a `Mutex`"],
  ans: 1,
  why: "`fetch_add` is a single atomic CPU instruction. No other thread can slip in between its read and its write, so no increment is lost, and there's no lock to wait for.",
  key: "For a single counter or flag, an atomic is simpler and cheaper than `Mutex<usize>`. Its methods take `&self`, so an `Arc` is enough to share it.",
  explain: `<p>Atomic types like <code>AtomicUsize</code> and <code>AtomicBool</code> change through <code>&amp;self</code> methods (<code>fetch_add</code>, <code>store</code>, <code>compare_exchange</code>), so they need no <code>&amp;mut</code> and no guard. That's why <code>Arc&lt;AtomicUsize&gt;</code> works where <code>Arc&lt;usize&gt;</code> can't be changed.</p>
<p><code>Ordering::Relaxed</code> is enough for a counter that's only read after <code>join()</code>. Stronger orderings matter when the atomic is guarding other data.</p>
<p>The <b>Data race</b> variant tries <code>count += 1</code> on a plain integer from three scoped threads. Each closure needs <code>&amp;mut count</code>, and Rust allows only one <code>&amp;mut</code> at a time. That rule is what makes data races a compile error rather than a bug you find later.</p>`,
  variants: [
    {
      id: "works", name: "AtomicUsize",
      code: `use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::thread;

fn main() {
    let hits = Arc::new(AtomicUsize::new(0));
    let mut handles = vec![];
    for _ in 0..3 {
        let h = Arc::clone(&hits);
        handles.push(thread::spawn(move || {
            for _ in 0..1000 {
                h.fetch_add(1, Ordering::Relaxed);
            }
        }));
    }
    for t in handles { t.join().unwrap(); }
    println!("hits = {}", hits.load(Ordering::Relaxed));
}`,
      steps: [
        S(6, [M("run", 6, [v("hits", "Arc<AtomicUsize>", "rc", null, "h1")])], [hitsBox("0", 1)]),
        S(10, [atMain("run", 10, "[#1, #2, #3]"), T(1, "ready", null, [hArc()]), T(2, "ready", null, [hArc()]), T(3, "ready", null, [hArc()])], [hitsBox("0", 4)],
          { n: "Each thread gets its own `Arc` clone pointing at one shared `AtomicUsize`." }),
        S(12, [atMain("block", 16, "[#1, #2, #3]"), T(1, "run", 12, [hArc()]), T(2, "run", 12, [hArc()]), T(3, "run", 12, [hArc()])], [hitsBox("1187", 4)],
          { n: "All three threads add at the same time. Nobody blocks: each `fetch_add` reads, adds and writes in one atomic step." }),
        S(12, [atMain("block", 16, "[#1, #2, #3]"), T(1, "done", null), T(2, "run", 12, [hArc()]), T(3, "run", 12, [hArc()])], [hitsBox("2410", 3)],
          { n: "`#1` finishes its 1000 and drops its `Arc`." }),
        S(16, [atMain("run", 16, "joined"), T(1, "done", null), T(2, "done", null), T(3, "done", null)], [hitsBox("3000", 1)],
          { n: "After every `join()`, all 3000 increments are visible." }),
        S(17, [atMain("run", 17, "joined"), T(1, "done", null), T(2, "done", null), T(3, "done", null)], [hitsBox("3000", 1)], { o: "hits = 3000" }),
        S(18, [M("done", null, [v("hits", "Arc<AtomicUsize>", "dropped")]), T(1, "done", null), T(2, "done", null), T(3, "done", null)], [hp("h1", "ArcInner<AtomicUsize>", "3000", "strong 0", "freed")]),
      ],
    },
    {
      id: "broken", name: "Data race",
      code: `use std::thread;

fn main() {
    let mut count = 0;
    thread::scope(|s| {
        for _ in 0..3 {
            s.spawn(|| {
                for _ in 0..1000 {
                    count += 1;
                }
            });
        }
    });
    println!("count = {count}");
}`,
      err: {
        kind: "compile", lines: [7, 9],
        text: `error[E0499]: cannot borrow \`count\` as mutable more than once at a time
  --> src/main.rs:7:21
   |
 5 |       thread::scope(|s| {
   |                      - has type \`&'1 Scope<'1, '_>\`
 6 |           for _ in 0..3 {
 7 |               s.spawn(|| {
   |               -       ^^ \`count\` was mutably borrowed here in the previous iteration of the loop
   |  _____________|
   | |
 8 | |                 for _ in 0..1000 {
 9 | |                     count += 1;
   | |                     ----- borrows occur due to use of \`count\` in closure
10 | |                 }
11 | |             });
   | |______________- argument requires that \`count\` is borrowed for \`'1\``,
      },
      steps: [
        S(4, [M("run", 4, [v("count", "i32", "own", "0")])], []),
        S(9, [M("block", 13, [v("count", "i32", "bad", "0 → ?")]),
          T(1, "run", 9, [v("count", "&mut i32", "bad", "+= 1", "@main.count")]),
          T(2, "run", 9, [v("count", "&mut i32", "bad", "+= 1", "@main.count")]),
          T(3, "run", 9, [v("count", "&mut i32", "bad", "+= 1", "@main.count")])], [],
          { n: "If this compiled, three threads would each read `count`, add 1 and write it back with no coordination. Two threads reading the same old value would lose an increment. Three `&mut` to one place is exactly what the borrow checker forbids." }),
      ],
    },
  ],
});
