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
<p>The <b>Hangs</b> variant clones <code>tx</code> for each worker but never drops the original in <code>main</code>. The workers finish, but the channel still has one live sender, so <code>main</code> waits forever. Fix it with <code>drop(tx);</code> before the loop.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::sync::mpsc;
use std::thread;

fn main() {
    let (tx, rx) = mpsc::channel();
    let tx2 = tx.clone();
    thread::spawn(move || {
        for i in 0..2 { tx.send(format!("A{i}")).unwrap(); }
    });
    thread::spawn(move || {
        tx2.send(String::from("B0")).unwrap();
    });
    for msg in rx {
        println!("got {msg}");
    }
    println!("channel closed");
}`,
      steps: [
        S(5, [M("run", 5, [v("tx", "Sender<String>", "rc", null, "h1"), v("rx", "Receiver<String>", "own", null, "h1")])], [chan("[]", 1)]),
        S(6, [M("run", 6, [v("tx", "Sender<String>", "rc", null, "h1"), v("rx", "Receiver<String>", "own", null, "h1"), v("tx2", "Sender<String>", "rc", null, "h1")])], [chan("[]", 2)]),
        S(10, [M("run", 10, [v("tx", "Sender<String>", "moved", "moved → #1"), v("rx", "Receiver<String>", "own", null, "h1"), v("tx2", "Sender<String>", "moved", "moved → #2")]),
          T(1, "ready", null, [v("tx", "Sender<String>", "rc", null, "h1")]), T(2, "ready", null, [v("tx2", "Sender<String>", "rc", null, "h1")])], [chan("[]", 2)],
          { n: "Each sender moves into its own thread. `main` keeps only `rx`." }),
        S(13, [M("block", 13, [v("rx", "Receiver<String>", "own", null, "h1")]),
          T(1, "run", 8, [v("tx", "Sender<String>", "rc", null, "h1")]), T(2, "ready", null, [v("tx2", "Sender<String>", "rc", null, "h1")])], [chan('["A0"]', 2)],
          { n: "`main` blocks in `recv()` until `#1` sends `\"A0\"`." }),
        S(14, [M("run", 14, [v("rx", "Receiver<String>", "own", null, "h1"), v("msg", "String", "own", '"A0"')]),
          T(1, "run", 8, [v("tx", "Sender<String>", "rc", null, "h1")]), T(2, "run", 11, [v("tx2", "Sender<String>", "rc", null, "h1")])], [chan('["A1", "B0"]', 2)],
          { o: "got A0", n: "Ownership of the `String` went from `#1` into the channel and then to `main`'s `msg`." }),
        S(14, [M("run", 14, [v("rx", "Receiver<String>", "own", null, "h1"), v("msg", "String", "own", '"A1"')]),
          T(1, "done", null), T(2, "run", 12, [v("tx2", "Sender<String>", "rc", null, "h1")])], [chan('["B0"]', 1)],
          { o: "got A1", n: "`#1` finishes and drops `tx`. One sender is left." }),
        S(14, [M("run", 14, [v("rx", "Receiver<String>", "own", null, "h1"), v("msg", "String", "own", '"B0"')]),
          T(1, "done", null), T(2, "done", null)], [chan("[]", 0)],
          { o: "got B0", n: "`#2` drops `tx2`. Zero senders now." }),
        S(16, [M("run", 16, [v("rx", "Receiver<String>", "own", null, "h1")]), T(1, "done", null), T(2, "done", null)], [chan("[] (closed)", 0)],
          { o: "channel closed", n: "The queue is empty and there are no senders, so `recv` returns `Err` and the `for` loop ends." }),
        S(17, [M("done", null, [v("rx", "Receiver<String>", "dropped")]), T(1, "done", null), T(2, "done", null)], [hp("h1", "channel<String>", "[]", "closed", "freed")]),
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
