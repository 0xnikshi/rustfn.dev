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
        kind: "note", status: "EXITED 0 · threads cut off", lines: [5],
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
        S(10, [M("block", 14, [v("counter", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handles", "Vec<JoinHandle>", "moved", "moved → for loop")]),
          T(1, "run", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "mut", null, "h1")]),
          T(2, "block", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")]), T(3, "block", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")])],
          [counterBox("0", 4, "locked by #1")],
          { n: "`#1` wins the lock. `#2` and `#3` block in `lock()`, and `main` blocks in `join()`." }),
        S(11, [M("block", 14, [v("counter", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handles", "Vec<JoinHandle>", "moved", "moved → for loop")]),
          T(1, "run", 11, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "mut", null, "h1")]),
          T(2, "block", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")]), T(3, "block", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")])],
          [counterBox("1", 4, "locked by #1")]),
        S(10, [M("block", 14, [v("counter", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handles", "Vec<JoinHandle>", "moved", "moved → for loop")]),
          T(1, "done", null), T(2, "run", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "mut", null, "h1")]), T(3, "block", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")])],
          [counterBox("1", 3, "locked by #2")],
          { n: "`#1`'s closure ends: dropping `n` unlocks the mutex and dropping `c` decrements the count. `#2` gets the lock." }),
        S(11, [M("block", 14, [v("counter", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handles", "Vec<JoinHandle>", "moved", "moved → for loop")]),
          T(1, "done", null), T(2, "run", 11, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1"), v("n", "MutexGuard<i32>", "mut", null, "h1")]), T(3, "block", 10, [v("c", "Arc<Mutex<i32>>", "rc", null, "h1")])],
          [counterBox("2", 3, "locked by #2")]),
        S(11, [M("block", 14, [v("counter", "Arc<Mutex<i32>>", "rc", null, "h1"), v("handles", "Vec<JoinHandle>", "moved", "moved → for loop")]),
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
        S(10, [M("block", 13, [v("counter", "Arc<i32>", "rc", null, "h1")]), T(1, "run", 10, [v("c", "Arc<i32>", "bad", "+= 1", "h1")]), T(2, "run", 10, [v("c", "Arc<i32>", "bad", "+= 1", "h1")]), T(3, "run", 10, [v("c", "Arc<i32>", "bad", "+= 1", "h1")])],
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
        S(18, [M("run", 18, [v("rx", "Receiver<String>", "moved", "consumed by for")]), T(1, "done", null), T(2, "done", null)], [hp("h1", "channel<String>", "[]", "closed · no senders, no receiver", "freed")],
          { o: "channel closed", n: "The queue is empty and there are no senders, so `recv` returns `Err` and the `for` loop ends. The loop took `rx` by value, so the receiver is dropped with it, and with no senders either the channel is freed." }),
        S(19, [M("done", null, [v("rx", "Receiver<String>", "moved", "consumed by for")]), T(1, "done", null), T(2, "done", null)], [hp("h1", "channel<String>", "[]", "closed", "freed")]),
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
        thread::spawn(move || tx.send(id).unwrap()).join().unwrap();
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
        S(8, [M("block", 8, [v("tx", "Sender<i32>", "rc", null, "h1"), v("rx", "Receiver<i32>", "own", null, "h1")]),
          T(1, "run", 8, [v("tx", "Sender<i32>", "rc", null, "h1")])], [hp("h1", "channel<i32>", "[]", "senders 2 · receiver 1")],
          { n: "Each worker gets a clone of `tx`. The original stays in `main`. `join` waits for the worker to send and exit, so the messages arrive in order: 0, then 1." }),
        S(10, [M("run", 10, [v("tx", "Sender<i32>", "rc", null, "h1"), v("rx", "Receiver<i32>", "own", null, "h1")]),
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
const mtx = (id, name, val, lock, strong = 2, s = "live") => hp(id, `ArcInner<Mutex<&str>> ${name}`, val, `strong ${strong} · ${lock}`, s);
// thread #1 holds the clones a2 and b2 until its closure returns
const dlT = (st, l, extra = []) => T(1, st, l, st === "done" ? [] : [v("a2", "Arc<Mutex>", "rc", null, "h1"), v("b2", "Arc<Mutex>", "rc", null, "h2"), ...extra]);
// guard p / q: falsy = not taken yet, true = held, "moved" = handed to drop((_p, _q))
const dlGuard = (name, g, to) => g === "moved" ? v(name, "MutexGuard", "moved", "moved → drop") : v(name, "MutexGuard", g ? "mut" : "uninit", null, g ? to : null);
const dlMain = (st, l, p, q) => M(st, l, [v("a", "Arc<Mutex>", "rc", null, "h1"), v("b", "Arc<Mutex>", "rc", null, "h2"), v("t", "JoinHandle<()>", "own", "thread #1"), dlGuard("_p", p, "h1"), dlGuard("_q", q, "h2")]);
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
        S(9, [dlMain("run", 9), dlT("ready", null)], [mtx("h1", "A", '"A"', "unlocked"), mtx("h2", "B", '"B"', "unlocked")]),
        S(15, [dlMain("run", 15, true), dlT("block", 10)], [mtx("h1", "A", '"A"', "locked by main"), mtx("h2", "B", '"B"', "unlocked")],
          { n: "`main` takes A first. `#1` wants A too, so it waits without holding anything." }),
        S(16, [dlMain("sleep", 16, true), dlT("block", 10)], [mtx("h1", "A", '"A"', "locked by main"), mtx("h2", "B", '"B"', "unlocked")]),
        S(17, [dlMain("run", 17, true, true), dlT("block", 10)], [mtx("h1", "A", '"A"', "locked by main"), mtx("h2", "B", '"B"', "locked by main")],
          { n: "B is free, because nobody can hold B without first holding A." }),
        S(18, [dlMain("run", 18, true, true), dlT("block", 10)], [mtx("h1", "A", '"A"', "locked by main"), mtx("h2", "B", '"B"', "locked by main")], { o: "main got both" }),
        S(19, [dlMain("run", 19, "moved", "moved"), dlT("run", 10, [v("_x", "MutexGuard", "mut", null, "h1")])], [mtx("h1", "A", '"A"', "locked by #1"), mtx("h2", "B", '"B"', "unlocked")],
          { n: "`main` drops both guards. `#1` wakes up and takes A." }),
        S(20, [dlMain("block", 20, "moved", "moved"), dlT("sleep", 11, [v("_x", "MutexGuard", "mut", null, "h1")])], [mtx("h1", "A", '"A"', "locked by #1"), mtx("h2", "B", '"B"', "unlocked")]),
        S(13, [dlMain("block", 20, "moved", "moved"), dlT("run", 13, [v("_x", "MutexGuard", "mut", null, "h1"), v("_y", "MutexGuard", "mut", null, "h2")])], [mtx("h1", "A", '"A"', "locked by #1"), mtx("h2", "B", '"B"', "locked by #1")], { o: "thread got both" }),
        S(21, [M("done", null, [v("a", "Arc<Mutex>", "dropped"), v("b", "Arc<Mutex>", "dropped"), v("t", "JoinHandle<()>", "moved", "joined")]), dlT("done", null)], [mtx("h1", "A", '"A"', "unlocked", 0, "freed"), mtx("h2", "B", '"B"', "unlocked", 0, "freed")],
          { n: "`#1` dropped its clones when its closure returned. Now `main` returns too: both counts reach 0 and both mutexes are freed." }),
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
        S(9, [dlMain("run", 9), dlT("ready", null)], [mtx("h1", "A", '"A"', "unlocked"), mtx("h2", "B", '"B"', "unlocked")]),
        S(15, [dlMain("run", 15, true), dlT("run", 10, [v("_x", "MutexGuard", "mut", null, "h2")])], [mtx("h1", "A", '"A"', "locked by main"), mtx("h2", "B", '"B"', "locked by #1")],
          { n: "`main` takes A while `#1` takes B. Each now holds one lock." }),
        S(16, [dlMain("sleep", 16, true), dlT("sleep", 11, [v("_x", "MutexGuard", "mut", null, "h2")])], [mtx("h1", "A", '"A"', "locked by main"), mtx("h2", "B", '"B"', "locked by #1")]),
        S(17, [dlMain("block", 17, true), dlT("block", 12, [v("_x", "MutexGuard", "mut", null, "h2")])], [mtx("h1", "A", '"A"', "locked by main · #1 waiting"), mtx("h2", "B", '"B"', "locked by #1 · main waiting")],
          { n: "`main` waits for B, held by `#1`. `#1` waits for A, held by `main`. Neither can make progress." }),
        S(17, [dlMain("block", 17, true), dlT("block", 12, [v("_x", "MutexGuard", "mut", null, "h2")])], [mtx("h1", "A", '"A"', "locked by main · #1 waiting"), mtx("h2", "B", '"B"', "locked by #1 · main waiting")],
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
        S(8, [M("block", 10, [v("data", "Arc<Vec<i32>>", "rc", null, "h1"), v("d", "Arc<Vec<i32>>", "moved", "moved → #1"), v("t", "JoinHandle<()>", "own", "thread #1")]), T(1, "run", 8, [v("d", "Arc<Vec<i32>>", "rc", null, "h1")])], [hp("h1", "ArcInner<Vec<i32>>", "Vec { len 3 }", "strong 2 (atomic)", "live", "h2"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { o: "[1, 2, 3]", n: "`Arc<Vec<i32>>` is `Send`, so the closure is `Send` and `spawn` accepts it." }),
        S(9, [M("block", 10, [v("data", "Arc<Vec<i32>>", "rc", null, "h1"), v("d", "Arc<Vec<i32>>", "moved", "moved → #1"), v("t", "JoinHandle<()>", "own", "thread #1")]), T(1, "done", null, [v("d", "Arc<Vec<i32>>", "dropped")])], [hp("h1", "ArcInner<Vec<i32>>", "Vec { len 3 }", "strong 1 (atomic)", "live", "h2"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { n: "`#1` drops `d` with an atomic decrement. That's safe even if `main` touches the count at the same moment." }),
        S(11, [M("run", 11, [v("data", "Arc<Vec<i32>>", "rc", null, "h1"), v("d", "Arc<Vec<i32>>", "moved", "moved → #1"), v("t", "JoinHandle<()>", "moved", "joined")]), T(1, "done", null)], [hp("h1", "ArcInner<Vec<i32>>", "Vec { len 3 }", "strong 1 (atomic)", "live", "h2"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")], { o: "1" }),
        S(12, [M("done", null, [v("data", "Arc<Vec<i32>>", "dropped"), v("t", "JoinHandle<()>", "moved", "joined")]), T(1, "done", null)], [hp("h1", "ArcInner<Vec<i32>>", "Vec { len 3 }", "strong 0", "freed"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3", "freed")]),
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
        S(5, [M("run", 5, [v("nums", "Vec<i32>", "own", null, "h1"), v("total", "i32", "val", "0")])], [numsHeap()]),
        S(7, [M("run", 7, [v("nums", "Vec<i32>", "own", null, "h1"), v("total", "i32", "val", "0")]), T(1, "ready", null, [v("nums", "&Vec<i32>", "ref", null, "@main.nums")])], [numsHeap()],
          { n: "No `move`: the closure captures `&nums`, a pointer into `main`'s stack. `s.spawn` accepts it because the scope will join this thread." }),
        S(8, [M("run", 10, [v("nums", "Vec<i32>", "own", null, "h1"), v("total", "i32", "mut", "0")]),
          T(1, "run", 8, [v("nums", "&Vec<i32>", "ref", null, "@main.nums")]),
          T(2, "ready", null, [v("nums", "&Vec<i32>", "ref", null, "@main.nums"), v("total", "&mut i32", "mut", null, "@main.total")])], [numsHeap()],
          { o: "len = 3", n: "Two threads share `&nums` at once, which is fine for reads. `#2` also holds the only `&mut total`." }),
        S(11, [M("block", 13, [v("nums", "Vec<i32>", "own", null, "h1"), v("total", "i32", "mut", "6")]),
          T(1, "done", null),
          T(2, "run", 11, [v("nums", "&Vec<i32>", "ref", null, "@main.nums"), v("total", "&mut i32", "mut", null, "@main.total")])], [numsHeap()],
          { n: "`#2` writes 6 straight into `main`'s `total`. `main` is blocked at the end of the scope, waiting for both threads." }),
        S(14, [M("run", 14, [v("nums", "Vec<i32>", "own", null, "h1"), v("total", "i32", "val", "6")]), T(1, "done", null), T(2, "done", null)], [numsHeap()],
          { o: "total = 6", n: "`scope` returned, so every thread is joined and every borrow has ended. `main` can use `total` again." }),
        S(15, [M("run", 15, [v("nums", "Vec<i32>", "own", null, "h1"), v("total", "i32", "val", "6")]), T(1, "done", null), T(2, "done", null)], [numsHeap()],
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
const rwMain = (st, l, lock, extra = [], r1 = v("r1", "ScopedJoinHandle", "own", "thread #1"), r2 = v("r2", "ScopedJoinHandle", "own", "thread #2")) => M(st, l, [cfg(lock), r1, r2, ...extra]);
const rwRes = (i, st = "own") => st === "own" ? v(`r${i}`, "ScopedJoinHandle", "own", `thread #${i} · result "v1"`, `h${i + 1}`) : v(`r${i}`, "ScopedJoinHandle", "moved", "moved → join()");
const rwCopy = (i, s = "live") => hp(`h${i + 1}`, "heap bytes", '"v1"', `len 2 · clone from #${i}`, s);
const rwRet = (i) => v("(return)", "String", "own", null, `h${i + 1}`);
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
        S(11, [rwMain("block", 16, "read by #1, #2 · writer waiting"), T(1, "run", 11, [rguard(), rwRet(1)]), T(2, "run", 11, [rguard(), rwRet(2)])], [cfgHeap("v1"), rwCopy(1), rwCopy(2)],
          { time: "t = 30 ms", n: "Both readers wake up and clone the string they're guarding. `String::clone` allocates, so each reader gets its own `\"v1\"` buffer to return." }),
        S(16, [rwMain("run", 16, "write-locked by main", [v("(write guard)", "RwLockWriteGuard", "mut", null, "@main.config")], rwRes(1), rwRes(2)), T(1, "done", null), T(2, "done", null)], [cfgHeap("v1+v2"), rwCopy(1), rwCopy(2)],
          { time: "t = 30 ms", n: "The last read guard is dropped and `main` gets the write guard. `push_str` changes the string, then the temporary guard is dropped at the `;`. The two clones wait in the finished threads' results." }),
        S(17, [rwMain("run", 17, "unlocked", [], rwRes(1, "moved"), rwRes(2)), T(1, "done", null), T(2, "done", null)], [cfgHeap("v1+v2"), rwCopy(1, "freed"), rwCopy(2)],
          { o: "reader 1 saw v1", n: "`join()` consumes `r1` and hands back `#1`'s clone. It's a temporary, so it's freed at the end of the `println!` statement." }),
        S(18, [rwMain("run", 18, "unlocked", [], rwRes(1, "moved"), rwRes(2, "moved")), T(1, "done", null), T(2, "done", null)], [cfgHeap("v1+v2"), rwCopy(1, "freed"), rwCopy(2, "freed")], { o: "reader 2 saw v1", n: "Neither reader saw the write, which happened only after they let go. `#2`'s clone is freed the same way." }),
        S(20, [M("run", 20, [cfg("read by main")]), T(1, "done", null), T(2, "done", null)], [cfgHeap("v1+v2")], { o: "now v1+v2" }),
        S(21, [M("done", null, [v("config", "RwLock<String>", "dropped")]), T(1, "done", null), T(2, "done", null)], [cfgHeap("v1+v2", "freed")]),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ atomics */
const hitsBox = (val, strong) => hp("h1", "ArcInner<AtomicUsize>", val, `strong ${strong}`);
const hArc = () => v("h", "Arc<AtomicUsize>", "rc", null, "h1");
// handles: "[#1, ...]" while filling, "loop" once `for t in handles` has moved it, "joined" after the loop
const atMain = (st, l, handles, extra = []) => M(st, l, [v("hits", "Arc<AtomicUsize>", "rc", null, "h1"), handles === "loop" ? v("handles", "Vec<JoinHandle>", "moved", "moved → for loop") : v("handles", "Vec<JoinHandle>", handles === "joined" ? "moved" : "val", handles), ...extra]);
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
        S(12, [atMain("block", 16, "loop"), T(1, "run", 12, [hArc()]), T(2, "run", 12, [hArc()]), T(3, "run", 12, [hArc()])], [hitsBox("1187", 4)],
          { n: "All three threads add at the same time. Nobody blocks: each `fetch_add` reads, adds and writes in one atomic step." }),
        S(12, [atMain("block", 16, "loop"), T(1, "done", null), T(2, "run", 12, [hArc()]), T(3, "run", 12, [hArc()])], [hitsBox("2410", 3)],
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
        S(4, [M("run", 4, [v("count", "i32", "val", "0")])], []),
        S(9, [M("block", 13, [v("count", "i32", "bad", "0 → ?")]),
          T(1, "run", 9, [v("count", "&mut i32", "bad", "+= 1", "@main.count")]),
          T(2, "run", 9, [v("count", "&mut i32", "bad", "+= 1", "@main.count")]),
          T(3, "run", 9, [v("count", "&mut i32", "bad", "+= 1", "@main.count")])], [],
          { n: "If this compiled, three threads would each read `count`, add 1 and write it back with no coordination. Two threads reading the same old value would lose an increment. Three `&mut` to one place is exactly what the borrow checker forbids." }),
      ],
    },
  ],
});

{
/* ------------------------------------------------------------------ condvar */
const cvBox = (flag, strong, lock, s = "live") => hp("h1", "ArcInner<(Mutex<bool>, Condvar)>", `ready = ${flag}`, `strong ${strong} · ${lock}`, s);
const cvPair = () => v("pair", "Arc<(Mutex<bool>, Condvar)>", "rc", null, "h1");
const cvMoved = () => v("pair2", "Arc<(Mutex<bool>, Condvar)>", "moved", "moved → #1");
const cvHandle = (joined) => joined ? v("worker", "JoinHandle<()>", "moved", "joined") : v("worker", "JoinHandle<()>", "own", "thread #1");
const cvWorker = (guard) => [
  v("pair2", "Arc<(Mutex<bool>, Condvar)>", "rc", null, "h1"),
  v("lock", "&Mutex<bool>", "ref", null, "h1"),
  v("cv", "&Condvar", "ref", null, "h1"),
  guard === "held" ? v("ready", "MutexGuard<bool>", "mut", null, "h1") : v("ready", "MutexGuard<bool>", "moved", "inside wait(): lock released"),
];
const cvMain = (st, l, extra = [], joined = false) => M(st, l, [cvPair(), cvMoved(), cvHandle(joined), ...extra]);
const cvRefs = (guard) => [
  v("lock", "&Mutex<bool>", "ref", null, "h1"),
  v("cv", "&Condvar", "ref", null, "h1"),
  ...(guard ? [guard === "held" ? v("ready", "MutexGuard<bool>", "mut", null, "h1") : v("ready", "MutexGuard<bool>", "dropped")] : []),
];
RF.lab({
  id: "condvar", cat: "threads", kind: "threads", title: "Condvar: sleep until something changes",
  q: "A worker calls `cv.wait(ready)` while holding the lock on `ready`. How can `main` ever take that lock to set the flag?",
  opts: ["It can't: this always deadlocks", "`wait` unlocks the mutex while the thread sleeps, and locks it again before returning", "`main` skips the lock because it calls `notify_one` first"],
  ans: 1,
  why: "`Condvar::wait` takes the `MutexGuard` by value, releases the lock and parks the thread in one atomic step. When it's woken, it re-acquires the lock before handing the guard back. So the lock is free exactly while the waiter sleeps.",
  key: "Pair a `Condvar` with a `Mutex` around the condition, and always wait in a `while` loop that rechecks it.",
  explain: `<p>A <code>Condvar</code> lets a thread sleep until another thread says \"something changed\". It doesn't hold data itself: the condition (here a <code>bool</code>) lives inside a <code>Mutex</code>, and the two travel together in <code>Arc&lt;(Mutex&lt;bool&gt;, Condvar)&gt;</code>.</p>
<p><code>cv.wait(guard)</code> gives up the lock and puts the thread to sleep. In the Timeline the worker's lane shows <b>wait</b>: it uses no CPU, unlike a loop that keeps locking and checking the flag. <code>notify_one</code> wakes it, and <code>wait</code> then has to get the lock back before it returns, so the worker briefly <b>blocks</b> while <code>main</code> still holds it.</p>
<p>Always use <code>while !*ready { ready = cv.wait(ready).unwrap(); }</code>, never <code>if</code>. A thread can wake up without anyone calling notify (a <b>spurious wakeup</b>), or another thread can change the condition back before it gets the lock. The loop rechecks the flag every time it wakes.</p>
<p>The <b>Hangs</b> variant sets the flag but never calls <code>notify_one</code>. A sleeping waiter doesn't poll, so it never sees the change and <code>join</code> waits forever.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;

fn main() {
    let pair = Arc::new((Mutex::new(false), Condvar::new()));
    let pair2 = Arc::clone(&pair);
    let worker = thread::spawn(move || {
        let (lock, cv) = &*pair2;
        let mut ready = lock.lock().unwrap();
        println!("worker: waiting");
        while !*ready {
            ready = cv.wait(ready).unwrap();
        }
        println!("worker: woke up, ready = {}", *ready);
    });
    thread::sleep(Duration::from_millis(50));
    let (lock, cv) = &*pair;
    let mut ready = lock.lock().unwrap();
    *ready = true;
    println!("main: ready = true");
    cv.notify_one();
    drop(ready);
    worker.join().unwrap();
    println!("main: done");
}`,
      steps: [
        S(6, [M("run", 6, [cvPair()])], [cvBox(false, 1, "unlocked")],
          { n: "The flag and the condvar sit side by side in one `Arc`, so both threads share the same pair." }),
        S(8, [cvMain("run", 8), T(1, "ready", null, [v("pair2", "Arc<(Mutex<bool>, Condvar)>", "rc", null, "h1")])], [cvBox(false, 2, "unlocked")],
          { n: "The clone moves into the worker. The strong count is 2." }),
        S(10, [cvMain("sleep", 17), T(1, "run", 10, cvWorker("held"))], [cvBox(false, 2, "locked by #1")],
          { time: "t = 0 ms", n: "`main` sleeps for 50 ms. The worker locks the mutex so it can read the flag." }),
        S(11, [cvMain("sleep", 17), T(1, "run", 11, cvWorker("held"))], [cvBox(false, 2, "locked by #1")], { time: "t = 0 ms", o: "worker: waiting" }),
        S(13, [cvMain("sleep", 17), T(1, "wait", 13, cvWorker("released"))], [cvBox(false, 2, "unlocked · #1 waiting")],
          { time: "t = 0 ms", n: "The flag is `false`, so the worker calls `wait`. It hands over its guard, which unlocks the mutex, and goes to sleep in the same atomic step. The worker isn't spinning: it uses no CPU until someone notifies it." }),
        S(19, [cvMain("run", 19, cvRefs("held")), T(1, "wait", 13, cvWorker("released"))], [cvBox(false, 2, "locked by main · #1 waiting")],
          { time: "t = 50 ms", n: "`main` wakes up and locks the mutex. It can, because the waiting worker gave the lock up." }),
        S(20, [cvMain("run", 20, cvRefs("held")), T(1, "wait", 13, cvWorker("released"))], [cvBox(true, 2, "locked by main · #1 waiting")],
          { time: "t = 50 ms", n: "Writing the flag needs the guard. That's why the condition lives inside the `Mutex`: the worker can't check it while `main` is halfway through changing it." }),
        S(21, [cvMain("run", 21, cvRefs("held")), T(1, "wait", 13, cvWorker("released"))], [cvBox(true, 2, "locked by main · #1 waiting")], { time: "t = 50 ms", o: "main: ready = true" }),
        S(22, [cvMain("run", 22, cvRefs("held")), T(1, "block", 13, cvWorker("released"))], [cvBox(true, 2, "locked by main · #1 wants it")],
          { time: "t = 50 ms", n: "`notify_one` wakes the worker. Before `wait` can return, it must lock the mutex again, and `main` still holds it. So the worker moves from waiting on the condvar to blocking on the lock." }),
        S(13, [cvMain("run", 23, cvRefs("dropped")), T(1, "run", 13, cvWorker("held"))], [cvBox(true, 2, "locked by #1")],
          { time: "t = 50 ms", n: "`main` drops its guard. The worker gets the lock, and `wait` returns the guard, which goes back into `ready`." }),
        S(12, [cvMain("block", 24, cvRefs("dropped")), T(1, "run", 12, cvWorker("held"))], [cvBox(true, 2, "locked by #1")],
          { n: "The `while` checks the flag again. It's `true`, so the loop ends. After a spurious wakeup the flag would still be `false`, and the loop would simply wait again." }),
        S(15, [cvMain("block", 24, cvRefs("dropped")), T(1, "run", 15, cvWorker("held"))], [cvBox(true, 2, "locked by #1")], { o: "worker: woke up, ready = true" }),
        S(24, [cvMain("run", 24, cvRefs("dropped"), true), T(1, "done", null)], [cvBox(true, 1, "unlocked")],
          { n: "The worker's closure ends: its guard unlocks the mutex and its `Arc` is dropped. `join` returns." }),
        S(25, [cvMain("run", 25, cvRefs("dropped"), true), T(1, "done", null)], [cvBox(true, 1, "unlocked")], { o: "main: done" }),
        S(26, [M("done", null, [v("pair", "Arc<(Mutex<bool>, Condvar)>", "dropped")]), T(1, "done", null)], [cvBox(true, 0, "unlocked", "freed")]),
      ],
    },
    {
      id: "hang", name: "Hangs",
      code: `use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;

fn main() {
    let pair = Arc::new((Mutex::new(false), Condvar::new()));
    let pair2 = Arc::clone(&pair);
    let worker = thread::spawn(move || {
        let (lock, cv) = &*pair2;
        let mut ready = lock.lock().unwrap();
        println!("worker: waiting");
        while !*ready {
            ready = cv.wait(ready).unwrap();
        }
        println!("worker: woke up, ready = {}", *ready);
    });
    thread::sleep(Duration::from_millis(50));
    let lock = &pair.0;
    let mut ready = lock.lock().unwrap();
    *ready = true;
    println!("main: ready = true");
    drop(ready);
    worker.join().unwrap();
    println!("main: done");
}`,
      err: {
        kind: "hang", lines: [13, 23],
        text: `⏳ the program never exits.
   the flag is true, but nobody called notify_one.
   thread #1 is parked in cv.wait (line 13) and never rechecks the flag.
   main waits in join (line 23) for a thread that never wakes.
   fix: call cv.notify_one() after setting the flag.`,
      },
      steps: [
        S(6, [M("run", 6, [cvPair()])], [cvBox(false, 1, "unlocked")]),
        S(8, [cvMain("run", 8), T(1, "ready", null, [v("pair2", "Arc<(Mutex<bool>, Condvar)>", "rc", null, "h1")])], [cvBox(false, 2, "unlocked")]),
        S(11, [cvMain("sleep", 17), T(1, "run", 11, cvWorker("held"))], [cvBox(false, 2, "locked by #1")], { time: "t = 0 ms", o: "worker: waiting" }),
        S(13, [cvMain("sleep", 17), T(1, "wait", 13, cvWorker("released"))], [cvBox(false, 2, "unlocked · #1 waiting")],
          { time: "t = 0 ms", n: "Same as before: the worker releases the lock and sleeps in `wait`." }),
        S(20, [cvMain("run", 20, [v("lock", "&Mutex<bool>", "ref", null, "h1"), v("ready", "MutexGuard<bool>", "mut", null, "h1")]), T(1, "wait", 13, cvWorker("released"))], [cvBox(true, 2, "locked by main · #1 waiting")],
          { time: "t = 50 ms", n: "`main` locks the mutex and sets the flag to `true`." }),
        S(21, [cvMain("run", 21, [v("lock", "&Mutex<bool>", "ref", null, "h1"), v("ready", "MutexGuard<bool>", "mut", null, "h1")]), T(1, "wait", 13, cvWorker("released"))], [cvBox(true, 2, "locked by main · #1 waiting")], { time: "t = 50 ms", o: "main: ready = true" }),
        S(22, [cvMain("run", 22, [v("lock", "&Mutex<bool>", "ref", null, "h1"), v("ready", "MutexGuard<bool>", "dropped")]), T(1, "wait", 13, cvWorker("released"))], [cvBox(true, 2, "unlocked · #1 waiting")],
          { time: "t = 50 ms", n: "The lock is free and the flag is `true`, but the worker is asleep. A waiting thread doesn't poll the flag: it only rechecks it after a notify (or a rare spurious wakeup)." }),
        S(23, [cvMain("block", 23, [v("lock", "&Mutex<bool>", "ref", null, "h1"), v("ready", "MutexGuard<bool>", "dropped")]), T(1, "wait", 13, cvWorker("released"))], [cvBox(true, 2, "unlocked · #1 waiting")],
          { n: "`main` blocks in `join`, waiting for a thread that is waiting for a notify that never comes." }),
        S(23, [cvMain("block", 23, [v("lock", "&Mutex<bool>", "ref", null, "h1"), v("ready", "MutexGuard<bool>", "dropped")]), T(1, "wait", 13, cvWorker("released"))], [cvBox(true, 2, "unlocked · #1 waiting")],
          { n: "…forever. It compiles without a warning: forgetting to notify is a logic bug, not a memory-safety bug." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ mutex poisoning */
const pBox = (poisoned, strong, lock, s = "live") => hp("h1", "ArcInner<Mutex<Vec<i32>>>", `poisoned: ${poisoned}`, `strong ${strong} · ${lock}`, s, "h2");
const pBuf = (val, s = "live") => hp("h2", "heap buffer", val, `len ${val.split(",").length}`, s);
const pData = () => v("data", "Arc<Mutex<Vec<i32>>>", "rc", null, "h1");
const pD2 = () => v("d2", "Arc<Mutex<Vec<i32>>>", "moved", "moved → #1");
const pMain = (st, l, result, extra = []) => M(st, l, [pData(), pD2(), result ? v("result", "thread::Result<()>", "own", "Err(panic payload)", "h3") : v("result", "thread::Result<()>", "uninit"), ...extra]);
const pPay = (s = "live") => hp("h3", "Box<dyn Any + Send>", '&\'static str "worker failed mid-update"', "panic payload", s);
const pThr = (st, l) => T(1, st, l, [v("d2", "Arc<Mutex<Vec<i32>>>", "rc", null, "h1"), v("v", "MutexGuard<Vec<i32>>", "mut", null, "h1")]);
const pDead = () => T(1, "killed", null, [v("d2", "Arc<Mutex<Vec<i32>>>", "dropped"), v("v", "MutexGuard<Vec<i32>>", "dropped")]);
const pCode = (lockLine) => `use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let data = Arc::new(Mutex::new(vec![1, 2]));
    let d2 = Arc::clone(&data);
    let result = thread::spawn(move || {
        let mut v = d2.lock().unwrap();
        v.push(3);
        panic!("worker failed mid-update");
    })
    .join();
    println!("worker panicked: {}", result.is_err());
    println!("poisoned: {}", data.is_poisoned());
    ${lockLine}
    println!("recovered {:?}", *v);
}`;
const pCommon = () => [
  S(5, [M("run", 5, [pData()])], [pBox(false, 1, "unlocked"), pBuf("[1, 2]")]),
  S(7, [pMain("run", 7), T(1, "ready", null, [v("d2", "Arc<Mutex<Vec<i32>>>", "rc", null, "h1")])], [pBox(false, 2, "unlocked"), pBuf("[1, 2]")],
    { n: "The worker gets its own `Arc` to the same mutex. `main` goes straight to `join()` and waits." }),
  S(8, [pMain("block", 12), pThr("run", 8)], [pBox(false, 2, "locked by #1"), pBuf("[1, 2]")],
    { n: "The worker locks the mutex. `v` is a guard that gives it `&mut Vec<i32>`." }),
  S(9, [pMain("block", 12), pThr("run", 9)], [pBox(false, 2, "locked by #1"), pBuf("[1, 2, 3]")],
    { n: "It changes the data. In real code this might be step one of an update that has several steps." }),
  S(10, [pMain("block", 12), pThr("run", 10)], [pBox(false, 2, "locked by #1"), pBuf("[1, 2, 3]"), pPay()],
    { n: "The thread panics while `v` still holds the lock. `panic!` boxes its message on the heap as the payload. The message goes to stderr, and the thread starts unwinding." }),
  S(12, [pMain("run", 12, true), pDead()], [pBox(true, 1, "unlocked"), pBuf("[1, 2, 3]"), pPay()],
    { n: "Unwinding drops `v`. The guard sees that its thread is panicking, so it marks the mutex **poisoned** before it unlocks. `join` returns `Err` holding the payload, because the thread panicked." }),
  S(13, [pMain("run", 13, true), pDead()], [pBox(true, 1, "unlocked"), pBuf("[1, 2, 3]"), pPay()], { o: "worker panicked: true" }),
  S(14, [pMain("run", 14, true), pDead()], [pBox(true, 1, "unlocked"), pBuf("[1, 2, 3]"), pPay()], { o: "poisoned: true",
    n: "The poison flag stays set. From now on every `lock()` returns `Err(PoisonError)`, to warn you that the data may be half-updated." }),
];
RF.lab({
  id: "mutex-poison", cat: "threads", kind: "threads", title: "Mutex poisoning: when a thread panics holding a lock",
  q: "A thread panics while it holds a `MutexGuard`. What does the next `data.lock()` return?",
  opts: ["`Ok(guard)`, because the panic released the lock", "`Err(PoisonError)`, which still contains the guard", "It blocks forever, because the lock was never released"],
  ans: 1,
  why: "Unwinding drops the guard, so the lock is released. But the guard sees the thread is panicking and marks the mutex poisoned first. Every later `lock()` returns `Err(PoisonError)`, and you can still get the guard out with `into_inner()`.",
  key: "A poisoned mutex means \"someone panicked mid-update\". `lock().unwrap()` turns that into a panic in your thread. `unwrap_or_else(|e| e.into_inner())` takes the data anyway.",
  explain: `<p>A panic in a thread doesn't crash the whole program: it unwinds that thread, and <code>join</code> returns <code>Err</code>. Every value on the way out is dropped, including a <code>MutexGuard</code>, so the lock is released and nobody deadlocks.</p>
<p>The data might be half-updated, though. So when a guard is dropped during a panic, the mutex is marked <b>poisoned</b>. Later calls to <code>lock()</code> return <code>Err(PoisonError)</code>. The error holds the guard, and <code>e.into_inner()</code> hands it over.</p>
<ul><li><b>Recover</b>: <code>lock().unwrap_or_else(|e| e.into_inner())</code> reads the data anyway. Do this when you can check or repair it.</li><li><b>Unwrap</b>: <code>lock().unwrap()</code> on a poisoned mutex panics in <code>main</code> too. That's the common choice when a panic elsewhere means the program can't be trusted anymore.</li></ul>
<p>In <code>std</code>, both <code>Mutex</code> and <code>RwLock</code> poison. Atomics have no guard, so they have no poison flag either.</p>`,
  variants: [
    {
      id: "works", name: "Recover",
      code: pCode("let v = data.lock().unwrap_or_else(|e| e.into_inner());"),
      steps: [
        ...pCommon(),
        S(15, [pMain("run", 15, true, [v("v", "MutexGuard<Vec<i32>>", "mut", null, "h1")]), pDead()], [pBox(true, 1, "locked by main"), pBuf("[1, 2, 3]"), pPay()],
          { n: "`lock()` returns `Err(PoisonError)`. `unwrap_or_else` takes the error, and `into_inner()` gives back the guard inside it. `main` now holds the lock as usual." }),
        S(16, [pMain("run", 16, true, [v("v", "MutexGuard<Vec<i32>>", "mut", null, "h1")]), pDead()], [pBox(true, 1, "locked by main"), pBuf("[1, 2, 3]"), pPay()],
          { o: "recovered [1, 2, 3]", n: "The `push` finished before the panic, so the data is fine here. In real code, this is where you'd check or repair it." }),
        S(17, [M("done", null, [v("data", "Arc<Mutex<Vec<i32>>>", "dropped"), v("v", "MutexGuard<Vec<i32>>", "dropped")]), pDead()], [pBox(true, 0, "unlocked", "freed"), pBuf("[1, 2, 3]", "freed"), pPay("freed")]),
      ],
    },
    {
      id: "panic", name: "Unwrap",
      code: pCode("let v = data.lock().unwrap();"),
      err: {
        kind: "panic", lines: [15],
        text: `thread 'main' panicked at src/main.rs:15:25:
called \`Result::unwrap()\` on an \`Err\` value: PoisonError { .. }
note: run with \`RUST_BACKTRACE=1\` environment variable to display a backtrace`,
      },
      steps: [
        ...pCommon(),
        S(15, [M("killed", null, [v("data", "Arc<Mutex<Vec<i32>>>", "dropped"), pD2(), v("result", "thread::Result<()>", "dropped"), v("v", "MutexGuard<Vec<i32>>", "bad", "Err(PoisonError)")]), pDead()], [pBox(true, 0, "unlocked", "freed"), pBuf("[1, 2, 3]", "freed"), pPay("freed")],
          { n: "`lock()` returns `Err(PoisonError)` and `unwrap()` panics, so now `main` panics too. The worker's panic has spread, and the process exits with code 101. Line 16 never runs." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ OnceLock / LazyLock */
const oConfig = (set, s = "live") => set
  ? hp("s1", "static CONFIG: OnceLock<String>", "set", "static memory · never freed", s, "h1")
  : hp("s1", "static CONFIG: OnceLock<String>", "empty", "static memory · never freed", s);
const oRuns = (n) => hp("s2", "static INIT_RUNS: AtomicUsize", `${n}`, "static memory · never freed");
const oWords = (set) => set
  ? hp("s3", "static WORDS: LazyLock<Vec<String>>", "initialized", "static memory · never freed", "live", "h2")
  : hp("s3", "static WORDS: LazyLock<Vec<String>>", "not yet run", "static memory · holds the closure");
const oStr = () => hp("h1", "heap bytes", '"mode=fast"', "len 9");
const oVec = () => hp("h2", "Vec<String> buffer", '["red", "green", "blue"]', "len 3 · each String has its own buffer");
const oHandles = (st, val) => v("handles", "Vec<JoinHandle<&str>>", st, val);
const oDone = () => [T(1, "done", null), T(2, "done", null), T(3, "done", null)];
RF.lab({
  id: "oncelock", cat: "threads", kind: "threads", title: "OnceLock and LazyLock: initialize once, share everywhere",
  q: "Three threads call `CONFIG.get_or_init(...)` at the same time on an empty `OnceLock`. How many times does the init closure run?",
  opts: ["Three times, and the last result wins", "Exactly once: the other callers wait, then get a reference to the same value", "It depends on scheduling: once or twice"],
  ans: 1,
  why: "`OnceLock` lets exactly one caller run the closure. Anyone who arrives during initialization blocks until it's done, and everyone afterwards just reads the stored value. The counter in the program proves it: `init ran 1 time(s)`.",
  key: "Use `OnceLock` (set at runtime, maybe with arguments) or `LazyLock` (closure written next to the static) for globals that need code to build them.",
  explain: `<p>A <code>static</code> must be built at compile time, so its initializer can only call <code>const fn</code>s. <code>String::from</code>, <code>Vec::push</code> or reading a file aren't <code>const</code>. The <b>Broken</b> variant shows the error, and rustc itself suggests <code>LazyLock</code>.</p>
<p><code>OnceLock&lt;T&gt;</code> starts empty (that's <code>const</code>) and is filled at runtime. <code>get_or_init(f)</code> runs <code>f</code> once, even when several threads race, and returns <code>&amp;'static T</code> to everyone. <code>LazyLock&lt;T&gt;</code> (stable since Rust 1.80) stores the closure in the static itself: the first deref runs it.</p>
<p>The statics are shown in the right-hand column but they aren't heap allocations: they live in the program's static memory for the whole run. The <code>String</code> and <code>Vec</code> they own are on the heap, and since statics are never dropped, those buffers stay until the process exits.</p>
<p>These replace older patterns like <code>lazy_static!</code>, <code>once_cell</code> and <code>static mut</code> with <code>unsafe</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{LazyLock, OnceLock};
use std::thread;

static INIT_RUNS: AtomicUsize = AtomicUsize::new(0);
static CONFIG: OnceLock<String> = OnceLock::new();
static WORDS: LazyLock<Vec<String>> =
    LazyLock::new(|| "red green blue".split(' ').map(String::from).collect());

fn config() -> &'static str {
    CONFIG.get_or_init(|| {
        INIT_RUNS.fetch_add(1, Ordering::Relaxed);
        String::from("mode=fast")
    })
}

fn main() {
    let handles: Vec<_> = (0..3).map(|_| thread::spawn(config)).collect();
    for (i, h) in handles.into_iter().enumerate() {
        println!("thread #{} got {}", i + 1, h.join().unwrap());
    }
    println!("init ran {} time(s)", INIT_RUNS.load(Ordering::Relaxed));
    println!("{} words, first {}", WORDS.len(), WORDS[0]);
}`,
      steps: [
        S(17, [M("run", 17)], [oConfig(false), oRuns(0), oWords(false)],
          { n: "The three statics exist before `main` starts. Each initializer is `const`: an empty `OnceLock`, a zero, and a `LazyLock` that only stores its closure." }),
        S(11, [M("block", 20, [oHandles("val", "[#1, #2, #3]")]), T(1, "run", 11), T(2, "block", 11), T(3, "block", 11)], [oConfig(false), oRuns(0), oWords(false)],
          { n: "Each thread runs `config()`. `#1` gets there first and starts initializing. `#2` and `#3` find an init in progress, so `get_or_init` makes them block instead of running the closure a second time." }),
        S(12, [M("block", 20, [oHandles("val", "[#1, #2, #3]")]), T(1, "run", 12), T(2, "block", 11), T(3, "block", 11)], [oConfig(false), oRuns(1), oWords(false)],
          { n: "Inside the closure, the counter goes from 0 to 1." }),
        S(13, [M("block", 20, [oHandles("val", "[#1, #2, #3]")]), T(1, "run", 13), T(2, "block", 11), T(3, "block", 11)], [oConfig(true), oRuns(1), oWords(false), oStr()],
          { n: "The closure returns a heap `String`. `OnceLock` stores it, and `CONFIG` is set for good: there is no way to change or clear it through a shared reference." }),
        S(11, [M("block", 20, [oHandles("val", "[#1, #2, #3]")]), T(1, "done", null), T(2, "run", 11), T(3, "run", 11)], [oConfig(true), oRuns(1), oWords(false), oStr()],
          { n: "`#2` and `#3` wake up, see the value is set, and return a `&'static str` to the same `String` without running the closure." }),
        S(20, [M("run", 20, [oHandles("moved", "joined")]), ...oDone()], [oConfig(true), oRuns(1), oWords(false), oStr()],
          { o: "thread #1 got mode=fast\nthread #2 got mode=fast\nthread #3 got mode=fast", n: "All three got a reference to one `String`. It really is `'static`: the static that owns it is never dropped." }),
        S(22, [M("run", 22), ...oDone()], [oConfig(true), oRuns(1), oWords(false), oStr()], { o: "init ran 1 time(s)" }),
        S(23, [M("run", 23), ...oDone()], [oConfig(true), oRuns(1), oWords(true), oStr(), oVec()],
          { o: "3 words, first red", n: "This is the first time anything touches `WORDS`, so its closure runs now, on this line. `LazyLock` works like `OnceLock` with the closure built in: every access goes through `Deref`, which initializes on first use." }),
        S(24, [M("done", null), ...oDone()], [oConfig(true), oRuns(1), oWords(true), oStr(), oVec()],
          { n: "`main` returns, but statics are never dropped. The heap buffers they own stay until the process exits, which is what a global is for." }),
      ],
    },
    {
      id: "broken", name: "Plain static",
      code: `static CONFIG: String = String::from("mode=fast");

fn main() {
    println!("{}", CONFIG);
}`,
      err: {
        kind: "compile", lines: [1],
        text: `error[E0015]: cannot call non-const associated function \`<String as From<&str>>::from\` in statics
 --> src/main.rs:1:25
  |
1 | static CONFIG: String = String::from("mode=fast");
  |                         ^^^^^^^^^^^^^^^^^^^^^^^^^
  |
  = note: calls in statics are limited to constant functions, tuple structs and tuple variants
  = note: consider wrapping this expression in \`std::sync::LazyLock::new(|| ...)\``,
      },
      steps: [
        S(1, [M("pending", null)], [hp("s1", "static CONFIG: String", "?", "must be built at compile time")],
          { n: "A static's value is computed by the compiler and written into the binary. `String::from` allocates on the heap at runtime, and there's no heap at compile time, so it isn't a `const fn` and can't be called here. `String::new()` would compile, because it's `const` and doesn't allocate, but then you couldn't change it. That gap is what `OnceLock` and `LazyLock` fill." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ sync-channel */
const scT = (st, l, vars = []) => f("thread #1", vars, { st, l });
const scM = (st, l, vars = []) => f("main", vars, { st, l });
const scQ = (queue, senders, cap = 2, s = "live", rx = 1) => hp("h1", "sync_channel<i32>", queue, `capacity ${cap} · senders ${senders} · receiver ${rx}`, s);
const scTx = () => v("tx", "SyncSender<i32>", "rc", null, "h1");
const scRx = () => v("rx", "Receiver<i32>", "own", null, "h1");
const scProd = (st, val) => v("producer", "JoinHandle<()>", st, val);
const scRxFor = () => v("rx", "Receiver<i32>", "moved", "consumed by for");
const scIter = () => v("(for iter)", "IntoIter<i32>", "own", "owns rx", "h1");
// loop = true once `for msg in rx` has moved `rx` into the loop's iterator
const scMain = (st, l, extra = [], loop = false) => scM(st, l, [v("tx", "SyncSender<i32>", "moved", "moved → #1"), loop ? scRxFor() : scRx(), scProd("own", "thread #1"), ...(loop ? [scIter()] : []), ...extra]);
const scWork = (st, l, i) => scT(st, l, [scTx(), v("i", "i32", "val", `${i}`)]);
const scRendezvous = (ctor) => `use std::sync::mpsc;

fn main() {
    let (tx, rx) = mpsc::${ctor};
    println!("sending");
    tx.send(1).unwrap();
    println!("sent");
    println!("got {}", rx.recv().unwrap());
}`;
RF.lab({
  id: "sync-channel", cat: "threads", kind: "threads", title: "Bounded channels: sync_channel and backpressure",
  q: "A producer sends 4 messages into `mpsc::sync_channel(2)` while `main` sleeps for 50 ms. What does the producer do during that time?",
  opts: ["It sends all 4: channels never block the sender", "It sends 2, then blocks in `send` until `main` receives one", "`send` returns `Err` for messages 3 and 4"],
  ans: 1,
  why: "A `sync_channel(2)` holds at most 2 messages. Once the queue is full, `send` blocks the sending thread until the receiver takes a message and frees a slot. Nothing is lost and nothing errors: the producer just waits.",
  key: "`sync_channel(n)` caps the queue at `n` messages, so a fast producer is slowed down to the consumer's pace (backpressure). `sync_channel(0)` makes every `send` wait for a matching `recv`.",
  explain: `<p>The <code>channels</code> lab uses <code>mpsc::channel()</code>, which is <b>unbounded</b>: <code>send</code> never waits, and if the consumer is slow the queue just keeps growing in memory. <code>mpsc::sync_channel(n)</code> is <b>bounded</b>: it has room for <code>n</code> messages, and a <code>send</code> into a full queue blocks until <code>recv</code> makes room.</p>
<p>That blocking is <b>backpressure</b>: a fast producer can't run ahead of a slow consumer by more than <code>n</code> messages, so memory use stays fixed. In the Timeline, the producer's lane turns amber (blocked) while the queue in the heap column is full.</p>
<p>Only <code>main</code> prints, and it receives in the order the producer sent, so the output is the same on every run even though the threads interleave differently.</p>
<p><code>sync_channel(0)</code> is a <b>rendezvous</b> channel: it has no buffer at all, so <code>send</code> returns only when another thread is inside <code>recv</code> at the same moment. The <b>Rendezvous</b> variant sends and receives on the same thread, so <code>send</code> waits for a <code>recv</code> that can never start. The <b>Unbounded</b> variant runs the same code with <code>channel()</code> and finishes.</p>`,
  variants: [
    {
      id: "works", name: "Bounded (2)",
      code: `use std::sync::mpsc;
use std::thread;
use std::time::Duration;

fn main() {
    let (tx, rx) = mpsc::sync_channel(2);
    let producer = thread::spawn(move || {
        for i in 1..=4 {
            tx.send(i).unwrap();
        }
    });
    thread::sleep(Duration::from_millis(50));
    for msg in rx {
        println!("got {msg}");
    }
    producer.join().unwrap();
    println!("done");
}`,
      steps: [
        S(6, [scM("run", 6, [scTx(), scRx()])], [scQ("[]", 1)],
          { n: "`sync_channel` puts the channel's state on the heap: a queue with room for exactly 2 messages. `tx` is a `SyncSender`, the bounded version of `Sender`." }),
        S(7, [scMain("run", 7), scT("ready", null, [scTx()])], [scQ("[]", 1)],
          { n: "`tx` moves into the producer thread. `main` keeps `rx`." }),
        S(9, [scMain("sleep", 12), scWork("run", 9, 1)], [scQ("[1]", 1)],
          { time: "t = 0 ms", n: "`main` sleeps for 50 ms. The producer sends `1`, and there's room, so `send` returns at once." }),
        S(9, [scMain("sleep", 12), scWork("run", 9, 2)], [scQ("[1, 2] (full)", 1)],
          { time: "t = 0 ms", n: "`2` goes in too. The queue now holds 2 messages: it's full." }),
        S(9, [scMain("sleep", 12), scWork("block", 9, 3)], [scQ("[1, 2] (full)", 1)],
          { time: "t = 0 ms", n: "`send(3)` finds no free slot, so it **blocks** the producer. With `channel()` it would return at once and the queue would keep growing." }),
        S(9, [scMain("sleep", 12), scWork("block", 9, 3)], [scQ("[1, 2] (full)", 1)],
          { time: "t = 0 → 50 ms", n: "For the rest of the 50 ms the producer sits blocked. It uses no CPU and the queue never grows past 2." }),
        S(14, [scMain("run", 14, [v("msg", "i32", "val", "1")], true), scWork("run", 9, 3)], [scQ("[2, 3] (full)", 1)],
          { time: "t = 50 ms", o: "got 1", n: "`for msg in rx` moves `rx` into the loop's iterator. `main` wakes up and receives `1`. That frees a slot, so the producer's `send(3)` completes and the queue is full again." }),
        S(14, [scMain("run", 14, [v("msg", "i32", "val", "2")], true), scWork("run", 9, 4)], [scQ("[3, 4] (full)", 1)],
          { time: "t = 50 ms", o: "got 2", n: "Each `recv` lets exactly one more `send` through. The producer can never be more than 2 messages ahead." }),
        S(14, [scMain("run", 14, [v("msg", "i32", "val", "3")], true), scT("done", null)], [scQ("[4]", 0)],
          { time: "t = 50 ms", o: "got 3", n: "The loop ends and the producer's closure returns, dropping `tx`. No senders are left, but `4` is still queued." }),
        S(14, [scMain("run", 14, [v("msg", "i32", "val", "4")], true), scT("done", null)], [scQ("[]", 0)],
          { time: "t = 50 ms", o: "got 4" }),
        S(13, [scM("run", 13, [v("tx", "SyncSender<i32>", "moved", "moved → #1"), scRxFor(), scProd("own", "thread #1")]), scT("done", null)], [scQ("[] (closed)", 0, 2, "freed", 0)],
          { n: "The queue is empty and every sender is gone, so `recv` returns `Err` and the `for` loop ends, just like with `channel()`. The loop drops its iterator and the receiver with it. With no senders or receiver left, the channel is freed." }),
        S(16, [scM("run", 16, [v("tx", "SyncSender<i32>", "moved", "moved → #1"), scRxFor(), scProd("moved", "joined")]), scT("done", null)], [scQ("[] (closed)", 0, 2, "freed", 0)],
          { n: "The producer has already finished, so `join` returns right away." }),
        S(17, [scM("run", 17), scT("done", null)], [scQ("[] (closed)", 0, 2, "freed", 0)], { o: "done" }),
        S(18, [scM("done", null), scT("done", null)], [scQ("[] (closed)", 0, 2, "freed", 0)]),
      ],
    },
    {
      id: "hang", name: "Rendezvous (0)",
      code: scRendezvous("sync_channel(0)"),
      err: {
        kind: "hang", lines: [6],
        text: `⏳ the program never exits.
   sync_channel(0) has no buffer: send waits until another thread is inside recv.
   The only receiver is rx, on this same thread, and line 8 is never reached.
   fix: receive on another thread, or use a buffer: sync_channel(1) or channel().`,
      },
      steps: [
        S(4, [scM("run", 4, [scTx(), scRx()])], [scQ("[] (no buffer)", 1, 0)],
          { n: "Capacity 0: the channel can't hold even one message. A value only passes when a sender and a receiver meet." }),
        S(5, [scM("run", 5, [scTx(), scRx()])], [scQ("[] (no buffer)", 1, 0)], { o: "sending" }),
        S(6, [scM("block", 6, [scTx(), v("rx", "Receiver<i32>", "bad", "never reaches recv", "h1")])], [scQ("[] (no buffer)", 1, 0)],
          { n: "`send(1)` has nowhere to put the value, so it blocks until someone calls `recv`. The receiver is alive, but it belongs to this thread, and this thread is stuck right here." }),
        S(6, [scM("block", 6, [scTx(), v("rx", "Receiver<i32>", "bad", "never reaches recv", "h1")])], [scQ("[] (no buffer)", 1, 0)],
          { n: "…forever. It compiles without a warning: a thread waiting on itself is a logic bug, not a memory-safety bug." }),
      ],
    },
    {
      id: "unbounded", name: "Unbounded",
      code: scRendezvous("channel()"),
      steps: [
        S(4, [scM("run", 4, [v("tx", "Sender<i32>", "rc", null, "h1"), scRx()])], [hp("h1", "channel<i32>", "[]", "unbounded · senders 1 · receiver 1")],
          { n: "Same program with `channel()`. The queue has no fixed size: it grows as needed." }),
        S(5, [scM("run", 5, [v("tx", "Sender<i32>", "rc", null, "h1"), scRx()])], [hp("h1", "channel<i32>", "[]", "unbounded · senders 1 · receiver 1")], { o: "sending" }),
        S(7, [scM("run", 7, [v("tx", "Sender<i32>", "rc", null, "h1"), scRx()])], [hp("h1", "channel<i32>", "[1]", "unbounded · senders 1 · receiver 1")],
          { o: "sent", n: "`send` on an unbounded channel never waits: `1` goes into the queue and the thread moves on." }),
        S(8, [scM("run", 8, [v("tx", "Sender<i32>", "rc", null, "h1"), scRx()])], [hp("h1", "channel<i32>", "[]", "unbounded · senders 1 · receiver 1")],
          { o: "got 1", n: "`recv` finds the message already waiting. The flip side: if nobody ever received, an unbounded queue would keep growing." }),
        S(9, [scM("done", null, [v("tx", "Sender<i32>", "dropped"), v("rx", "Receiver<i32>", "dropped")])], [hp("h1", "channel<i32>", "[]", "closed", "freed")]),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ thread-local */
const tlT = (i, st, l, vars = []) => f(`thread #${i}`, vars, { st, l });
const tlM = (st, l, vars = []) => f("main", vars, { st, l });
const tlCount = (val) => val == null
  ? v("COUNT", "Cell<u32> (this thread's)", "uninit", "not created yet")
  : v("COUNT", "Cell<u32> (this thread's)", "val", `${val}`);
const tlGone = () => v("COUNT", "Cell<u32> (this thread's)", "dropped");
const tlH = (name, n, st = "own") => v(name, "JoinHandle<u32>", st, st === "own" ? `thread #${n}` : "joined");
const tlW = (i, st, l, times, count) => tlT(i, st, l, [v("times", "u32", "val", `${times}`), tlCount(count)]);
RF.lab({
  id: "thread-local", cat: "threads", kind: "threads", title: "thread_local!: one copy per thread",
  q: "Two threads each call `COUNT.with(|c| c.set(c.get() + 1))` on the same `thread_local!` static, 3 and 5 times. What do they see at the end?",
  opts: ["8 in both: they share one counter", "3 and 5: each thread has its own `COUNT`, and `main`'s stays 0", "It doesn't compile: `Cell` isn't `Sync`"],
  ans: 1,
  why: "`thread_local!` gives every thread its own separate copy of the static, created the first time that thread touches it. The two threads never see each other's counter, so there is nothing to synchronize, and a plain `Cell` is fine.",
  key: "A `thread_local!` static has the same name everywhere but one value per thread. Because no other thread can reach it, it doesn't need to be `Sync`.",
  explain: `<p>A normal <code>static</code> is one value shared by every thread, so its type must be <code>Sync</code>. <code>Cell&lt;u32&gt;</code> isn't: its <code>get</code> and <code>set</code> are plain loads and stores, and two threads doing <code>set(get() + 1)</code> at once would lose updates. The <b>Plain static</b> variant shows the compiler rejecting it.</p>
<p><code>thread_local!</code> declares a <code>LocalKey</code>. Each thread that calls <code>COUNT.with(...)</code> gets its own <code>Cell</code>, created from the initializer on that thread's first access and dropped when that thread exits. In the frames, each thread has its own <code>COUNT</code> row: same name, different storage.</p>
<p>You can't take a <code>&amp;'static</code> to a thread-local: <code>with</code> only lends it to a closure, because the value dies with its thread. To get results out, return them, as <code>bump</code> does here, and collect them with <code>join</code>.</p>
<p>Typical uses: per-thread caches, random number generators, and counters that are summed at the end. Threads print nothing here: <code>main</code> prints after each <code>join</code>, so the output is the same on every run.</p>`,
  variants: [
    {
      id: "works", name: "thread_local!",
      code: `use std::cell::Cell;
use std::thread;

thread_local! {
    static COUNT: Cell<u32> = Cell::new(0);
}

fn bump(times: u32) -> u32 {
    for _ in 0..times {
        COUNT.with(|c| c.set(c.get() + 1));
    }
    COUNT.with(|c| c.get())
}

fn main() {
    let a = thread::spawn(|| bump(3));
    let b = thread::spawn(|| bump(5));
    println!("thread a counted {}", a.join().unwrap());
    println!("thread b counted {}", b.join().unwrap());
    println!("main counted {}", COUNT.with(|c| c.get()));
}`,
      steps: [
        S(16, [tlM("run", 16, [tlH("a", 1), tlCount(null)]), tlT(1, "ready", null, [tlCount(null)])], [],
          { n: "`thread #1` will run `bump(3)`. Every thread has a slot for its own `COUNT`, but none is created until the thread first uses it. `main` hasn't touched its copy either." }),
        S(17, [tlM("run", 17, [tlH("a", 1), tlH("b", 2), tlCount(null)]), tlT(1, "ready", null, [tlCount(null)]), tlT(2, "ready", null, [tlCount(null)])], [],
          { n: "`thread #2` will run `bump(5)`." }),
        S(10, [tlM("block", 18, [tlH("a", 1), tlH("b", 2), tlCount(null)]), tlW(1, "run", 10, 3, 1), tlW(2, "run", 10, 5, 1)], [],
          { n: "Both threads run `COUNT.with` at the same time. Each first access creates *that thread's* `Cell` from `Cell::new(0)`, then adds 1. Two `Cell`s now exist, one per thread, and each is `1`." }),
        S(10, [tlM("block", 18, [tlH("a", 1), tlH("b", 2), tlCount(null)]), tlW(1, "run", 10, 3, 3), tlW(2, "run", 10, 5, 2)], [],
          { n: "They run at different speeds, and it doesn't matter: neither can see the other's counter, so there is no race to lose an update." }),
        S(12, [tlM("block", 18, [tlH("a", 1), tlH("b", 2), tlCount(null)]), tlW(1, "run", 12, 3, 3), tlW(2, "run", 10, 5, 4)], [],
          { n: "`thread #1` is done counting. `COUNT.with(|c| c.get())` reads its own copy, `3`, and `bump` returns it." }),
        S(18, [tlM("run", 18, [tlH("a", 1, "moved"), tlH("b", 2), tlCount(null)]), tlT(1, "done", null, [tlGone()]), tlW(2, "run", 12, 5, 5)], [],
          { o: "thread a counted 3", n: "`thread #1` exits and its `COUNT` is dropped with it. The `3` survived because it was returned and handed to `main` by `join`." }),
        S(19, [tlM("run", 19, [tlH("a", 1, "moved"), tlH("b", 2, "moved"), tlCount(null)]), tlT(1, "done", null, [tlGone()]), tlT(2, "done", null, [tlGone()])], [],
          { o: "thread b counted 5", n: "`thread #2` reached `5` on its own copy, untouched by `thread #1`'s three increments." }),
        S(20, [tlM("run", 20, [tlH("a", 1, "moved"), tlH("b", 2, "moved"), tlCount(0)]), tlT(1, "done", null, [tlGone()]), tlT(2, "done", null, [tlGone()])], [],
          { o: "main counted 0", n: "This is `main`'s first access, so `main`'s own `COUNT` is created now, from `Cell::new(0)`. Eight increments happened in other threads, and none of them touched this one." }),
        S(21, [tlM("done", null, [tlCount(0)]), tlT(1, "done", null, [tlGone()]), tlT(2, "done", null, [tlGone()])], []),
      ],
    },
    {
      id: "broken", name: "Plain static",
      code: `use std::cell::Cell;
use std::thread;

static COUNT: Cell<u32> = Cell::new(0);

fn main() {
    let t = thread::spawn(|| COUNT.set(COUNT.get() + 1));
    t.join().unwrap();
    println!("main sees {}", COUNT.get());
}`,
      err: {
        kind: "compile", lines: [4],
        text: `error[E0277]: \`Cell<u32>\` cannot be shared between threads safely
 --> src/main.rs:4:15
  |
4 | static COUNT: Cell<u32> = Cell::new(0);
  |               ^^^^^^^^^ \`Cell<u32>\` cannot be shared between threads safely
  |
  = help: the trait \`Sync\` is not implemented for \`Cell<u32>\`
  = note: if you want to do aliasing and mutation between multiple threads, use \`std::sync::RwLock\` or \`std::sync::atomic::AtomicU32\` instead
  = note: shared static variables must have a type that implements \`Sync\``,
      },
      steps: [
        S(4, [tlM("pending", null)], [hp("s1", "static COUNT: Cell<u32>", "0", "static memory · one copy for every thread")],
          { n: "A plain `static` is a single value in the program's static memory. Every thread that names `COUNT` reaches the same `Cell`." }),
        S(7, [tlM("run", 9, [v("COUNT", "&Cell<u32>", "bad", "get / set", "s1")]), tlT(1, "run", 7, [v("COUNT", "&Cell<u32>", "bad", "get + 1 / set", "s1")])], [hp("s1", "static COUNT: Cell<u32>", "0", "static memory · one copy for every thread")],
          { n: "If this compiled, `main` and `thread #1` could use the same `Cell` at once. Its `get` and `set` are plain reads and writes with no lock, so concurrent `set(get() + 1)` calls could lose updates. That's why a shared `static` must be `Sync`, and `Cell` isn't. Fixes: `thread_local!` for one copy per thread, or `AtomicU32` for one shared counter." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ barrier */
const brCode = (n) => `use std::sync::{Arc, Barrier, Mutex};
use std::thread;

fn main() {
    let barrier = Arc::new(Barrier::new(${n}));
    let log = Arc::new(Mutex::new(Vec::new()));
    let mut handles = Vec::new();
    for _ in 0..3 {
        let (b, log) = (Arc::clone(&barrier), Arc::clone(&log));
        handles.push(thread::spawn(move || {
            log.lock().unwrap().push(1); // phase 1
            b.wait();
            log.lock().unwrap().push(2); // phase 2
        }));
    }
    for h in handles { h.join().unwrap(); }
    println!("order: {:?}", *log.lock().unwrap());
}`;
const brBar = (n, waiting, strong, s = "live") => hp("h1", "ArcInner<Barrier>", waiting, `need ${n} · strong ${strong}`, s);
const brLog = (val, strong, lock = "unlocked", s = "live") => hp("h2", "ArcInner<Mutex<Vec<i32>>>", val, `strong ${strong} · ${lock}`, s);
// handles: "[#1, ...]" while main owns it, "loop" once `for h in handles` has moved it, "joined" after the loop
const brHandles = (h) => h === "loop" ? v("handles", "Vec<JoinHandle>", "moved", "moved → for loop") : v("handles", "Vec<JoinHandle>", h === "joined" ? "moved" : "val", h);
const brMainVars = (handles) => [v("barrier", "Arc<Barrier>", "rc", null, "h1"), v("log", "Arc<Mutex<Vec<i32>>>", "rc", null, "h2"), brHandles(handles)];
const brW = () => [v("b", "Arc<Barrier>", "rc", null, "h1"), v("log", "Arc<Mutex<Vec<i32>>>", "rc", null, "h2")];
const brSpawned = (n) => [
  S(5, [M("run", 5, [v("barrier", "Arc<Barrier>", "rc", null, "h1")])], [brBar(n, "0 waiting", 1)],
    { n: `\`Barrier::new(${n})\` makes a meeting point for ${n} threads. Its count of waiting threads starts at 0.` }),
  S(10, [M("run", 10, brMainVars("[#1, #2, #3]")), T(1, "ready", null, brW()), T(2, "ready", null, brW()), T(3, "ready", null, brW())],
    [brBar(n, "0 waiting", 4), brLog("[]", 4)],
    { n: "Each thread gets its own `Arc` clone of the barrier and of the log. Both strong counts are 4." }),
  S(11, [M("block", 16, brMainVars("loop")), T(1, "run", 11, brW()), T(2, "ready", null, brW()), T(3, "ready", null, brW())],
    [brBar(n, "0 waiting", 4), brLog("[1]", 4)],
    { n: "`#1` does its phase 1 work and records a `1`. `main` blocks in `join`." }),
  S(12, [M("block", 16, brMainVars("loop")), T(1, "wait", 12, brW()), T(2, "run", 11, brW()), T(3, "ready", null, brW())],
    [brBar(n, "1 waiting: #1", 4), brLog("[1, 1]", 4)],
    { n: `\`#1\` reaches \`b.wait()\`. Only 1 of ${n} has arrived, so it goes to sleep. Meanwhile \`#2\` finishes phase 1.` }),
  S(12, [M("block", 16, brMainVars("loop")), T(1, "wait", 12, brW()), T(2, "wait", 12, brW()), T(3, "run", 11, brW())],
    [brBar(n, "2 waiting: #1 #2", 4), brLog("[1, 1, 1]", 4)],
    { n: "`#2` waits too. `#3` is the last one still in phase 1." }),
];

RF.lab({
  id: "barrier", cat: "threads", kind: "threads", title: "Barrier: wait for everyone",
  q: "Three threads each push `1`, call `b.wait()` on a `Barrier::new(3)`, then push `2`. Which orders can the log end up in?",
  opts: ["Any mix, like `[1, 2, 1, 1, 2, 2]`, depending on the scheduler", "Always `[1, 1, 1, 2, 2, 2]`", "Always `[1, 2, 1, 2, 1, 2]`, one thread at a time"],
  ans: 1,
  why: "`wait` blocks until 3 threads have called it. So every thread has pushed its `1` before any thread gets past `wait` and pushes a `2`. Which thread is first inside each phase still varies, but the phases never overlap.",
  key: "A `Barrier` holds every thread at the same line until all N have arrived, then releases them together.",
  explain: `<p><code>Barrier::new(n)</code> is a meeting point. Each call to <code>wait()</code> adds one to a counter and blocks. When the <i>n</i>th thread arrives, all of them are released at once and the barrier resets, so it can be used again for the next round.</p>
<p>In the Timeline, threads that reached the barrier early show <b>wait</b>. They use no CPU until the last thread arrives. The scheduler still decides which thread is first <i>inside</i> each phase. The program records only the phase number, so the output is the same on every run: <code>[1, 1, 1, 2, 2, 2]</code>.</p>
<p><code>wait()</code> returns a <code>BarrierWaitResult</code>. Exactly one thread per round gets <code>is_leader() == true</code>, which is handy when one thread should do a bit of work between phases, such as printing a summary.</p>
<p>The <b>Hangs</b> variant asks for 4 threads but only spawns 3. The third arrival makes 3 of 4, so nobody is released, and <code>main</code> waits in <code>join</code> forever.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: brCode(3),
      steps: [
        ...brSpawned(3),
        S(12, [M("block", 16, brMainVars("loop")), T(1, "run", 12, brW()), T(2, "run", 12, brW()), T(3, "run", 12, brW())],
          [brBar(3, "0 waiting (released)", 4), brLog("[1, 1, 1]", 4)],
          { n: "`#3` calls `wait` and is the 3rd to arrive. The barrier wakes all three and resets to 0. One of them, chosen by the barrier, gets `is_leader() == true`." }),
        S(13, [M("block", 16, brMainVars("loop")), T(1, "run", 13, brW()), T(2, "run", 13, brW()), T(3, "run", 13, brW())],
          [brBar(3, "0 waiting", 4), brLog("[1, 1, 1, 2, 2, 2]", 4)],
          { n: "Now phase 2 runs. The threads take turns on the mutex in whatever order the scheduler picks, but every `2` lands after all the `1`s." }),
        S(17, [M("run", 17, brMainVars("joined")), T(1, "done", null), T(2, "done", null), T(3, "done", null)],
          [brBar(3, "0 waiting", 1), brLog("[1, 1, 1, 2, 2, 2]", 1, "locked by main")],
          { o: "order: [1, 1, 1, 2, 2, 2]", n: "All three threads were joined and dropped their `Arc`s. `main` locks the log and prints it." }),
        S(18, [M("done", null, [v("barrier", "Arc<Barrier>", "dropped"), v("log", "Arc<Mutex<Vec<i32>>>", "dropped")]), T(1, "done", null), T(2, "done", null), T(3, "done", null)],
          [brBar(3, "0 waiting", 0, "freed"), brLog("[1, 1, 1, 2, 2, 2]", 0, "unlocked", "freed")]),
      ],
    },
    {
      id: "hang", name: "Hangs",
      code: brCode(4),
      err: {
        kind: "hang", lines: [5, 12],
        text: `⏳ the program never exits.
   the barrier needs 4 threads, but only 3 ever call wait().
   all 3 sleep on line 12 and main waits in join forever.
   fix: make the count match the number of threads: Barrier::new(3).`,
      },
      steps: [
        ...brSpawned(4),
        S(12, [M("block", 16, brMainVars("loop")), T(1, "wait", 12, brW()), T(2, "wait", 12, brW()), T(3, "wait", 12, brW())],
          [brBar(4, "3 waiting: #1 #2 #3", 4), brLog("[1, 1, 1]", 4)],
          { n: "`#3` arrives: 3 of 4. The barrier only releases on the 4th call, so `#3` goes to sleep too." }),
        S(16, [M("block", 16, brMainVars("loop")), T(1, "wait", 12, brW()), T(2, "wait", 12, brW()), T(3, "wait", 12, brW())],
          [brBar(4, "3 waiting: #1 #2 #3", 4), brLog("[1, 1, 1]", 4)],
          { n: "`main` waits for the threads, the threads wait for a 4th thread that doesn't exist. Nothing prints, and it compiles without a warning: the count is only checked at runtime." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ thread pool */
const tpHead = `use std::sync::{mpsc, Arc, Mutex};
use std::thread;

type Job = Box<dyn FnOnce() + Send>;

fn main() {
    let (tx, rx) = mpsc::channel::<Job>();
    let rx = Arc::new(Mutex::new(rx));
    let mut workers = Vec::new();
    for _ in 0..2 {
        let rx = Arc::clone(&rx);
`;
const tpLoopLet = `        workers.push(thread::spawn(move || loop {
            let msg = rx.lock().unwrap().recv(); // guard dropped at ;
            let Ok(job) = msg else { break };
            job();
        }));
`;
const tpLoopWhile = `        workers.push(thread::spawn(move || {
            while let Ok(job) = rx.lock().unwrap().recv() {
                job(); // the guard is still alive here
            }
        }));
`;
const tpTail = (dropTx) => `    }
    let (res_tx, res_rx) = mpsc::channel();
    for n in 1..=4 {
        let res_tx = res_tx.clone();
        tx.send(Box::new(move || res_tx.send(n * n).unwrap())).unwrap();
    }
${dropTx ? "    drop(tx);\n" : ""}    drop(res_tx);
    for w in workers { w.join().unwrap(); }
    let mut results: Vec<u32> = res_rx.iter().collect();
    results.sort();
    println!("results: {results:?}");
}`;
const tpJobs = (q, senders) => hp("h1", "channel<Job>", q, `senders ${senders} · receiver 1`);
const tpRx = (strong, lock) => hp("h2", "ArcInner<Mutex<Receiver<Job>>>", lock, `strong ${strong}`, "live", "h1");
const tpRes = (q, senders) => hp("h3", "channel<u32>", q, `senders ${senders} · receiver 1`);
const tpTx = (s = "rc") => s === "rc" ? v("tx", "Sender<Job>", "rc", null, "h1") : v("tx", "Sender<Job>", s, s === "bad" ? "still alive" : null, s === "bad" ? "h1" : undefined);
// ws: undefined while main still owns `workers`, "loop" once `for w in workers` has moved it, "joined" after that loop
const tpWorkers = (ws) => ws ? v("workers", "Vec<JoinHandle>", "moved", ws === "loop" ? "moved → for loop" : "joined") : v("workers", "Vec<JoinHandle>", "val", "[#1, #2]");
const tpMain = (st, l, txs, extra = [], ws) => M(st, l, [tpTx(txs), v("rx", "Arc<Mutex<Receiver>>", "rc", null, "h2"), tpWorkers(ws), ...extra]);
// a finished worker's closure has returned, so its Arc clone of the receiver is dropped
const tpW = (i, st, l, extra = []) => T(i, st, l, [st === "done" ? v("rx", "Arc<Mutex<Receiver>>", "dropped") : v("rx", "Arc<Mutex<Receiver>>", "rc", null, "h2"), ...extra]);
const tpGuard = () => v("(guard)", "MutexGuard<Receiver>", "mut", null, "h2");
const tpJob = (n, s = "own") => v("job", "Job", s, `n = ${n}`);
const tpResTx = (s = "rc") => v("res_tx", "Sender<u32>", s, null, s === "rc" ? "h3" : undefined);
const tpStart = () => [
  S(8, [M("run", 8, [tpTx(), v("rx", "Arc<Mutex<Receiver>>", "rc", null, "h2")])], [tpJobs("[]", 1), tpRx(1, "unlocked")],
    { n: "One job queue. The `Receiver` can't be cloned, so it goes behind `Arc<Mutex<_>>`: the workers will share it, one at a time." }),
  S(12, [tpMain("run", 12), tpW(1, "ready", null), tpW(2, "ready", null)], [tpJobs("[]", 1), tpRx(3, "unlocked")],
    { n: "Two workers, each with an `Arc` clone of the shared receiver. The strong count is 3." }),
];

RF.lab({
  id: "thread-pool", cat: "threads", kind: "threads", title: "A tiny thread pool: Arc<Mutex<Receiver>>",
  q: "Two workers loop on `rx.lock().unwrap().recv()`. `main` sends 4 jobs and then joins the workers. What makes the workers' loops end?",
  opts: ["They stop after the queue is empty", "`recv` returns `Err` once every `Sender` is dropped and the queue is empty, so `main` must `drop(tx)`", "`join` tells them to stop"],
  ans: 1,
  why: "An empty queue is not the end: `recv` just blocks, because a sender might still send. `recv` only returns `Err` when the queue is empty and no `Sender` is left. `main` owns the only `tx`, so it has to drop it before joining.",
  key: "A pool is just workers sharing one receiver. Take the job out of the lock before running it, and drop the sender to shut the pool down.",
  explain: `<p>A thread pool starts a few threads once and feeds them work over a channel. A job is a boxed closure, <code>Box&lt;dyn FnOnce() + Send&gt;</code>, so any closure that can move to another thread fits. <code>mpsc</code> has a single consumer, so the workers share one <code>Receiver</code> behind <code>Arc&lt;Mutex&lt;_&gt;&gt;</code> and take turns pulling from it.</p>
<p>The lock should be held only while <i>taking</i> a job. In <code>let msg = rx.lock().unwrap().recv();</code> the guard is a temporary, dropped at the <code>;</code>, so the job runs with the lock free and both workers can run jobs at the same time.</p>
<p>The <b>while let</b> variant looks equivalent but isn't. Temporaries in a <code>while let</code> condition live until the end of the loop body, so the guard stays alive while <code>job()</code> runs. The other worker blocks on the lock the whole time, and the pool runs one job at a time. The output is the same, only slower: the compiler has no way to know you meant otherwise.</p>
<p>Results come back over a second channel, in whatever order the jobs finish, so <code>main</code> sorts them. The <b>Hangs</b> variant forgets <code>drop(tx)</code>: the jobs all run, but the workers wait in <code>recv</code> forever and so does <code>join</code>.</p>`,
  variants: [
    {
      id: "works", name: "let, then run",
      code: tpHead + tpLoopLet + tpTail(true),
      steps: [
        ...tpStart(),
        S(13, [tpMain("run", 18), tpW(1, "wait", 13, [tpGuard()]), tpW(2, "block", 13)], [tpJobs("[]", 1), tpRx(3, "locked by #1")],
          { n: "`#1` takes the lock, then waits in `recv` because the queue is empty. `#2` blocks on the lock. It doesn't matter yet: there is no work." }),
        S(21, [tpMain("run", 21, "rc", [tpResTx()]), tpW(1, "run", 14, [tpJob(1)]), tpW(2, "wait", 13, [tpGuard()])],
          [tpJobs("[]", 1), tpRx(3, "locked by #2"), tpRes("[]", 2)],
          { n: "`main` sends the first job, which carries its own clone of `res_tx`. `#1`'s `recv` returns it, and the guard is dropped at the end of line 13. `#2` gets the lock right away and waits for the next job." }),
        S(15, [tpMain("run", 21, "rc", [tpResTx()]), tpW(1, "run", 15, [tpJob(1)]), tpW(2, "run", 15, [tpJob(2)])],
          [tpJobs("[]", 1), tpRx(3, "unlocked"), tpRes("[1]", 3)],
          { n: "Job 2 arrives and `#2` takes it. Both workers run a job at the same time, because neither is holding the lock. Running a job sends `n * n` back and drops that job's `res_tx` clone." }),
        S(23, [tpMain("run", 23, "rc", [tpResTx()]), tpW(1, "run", 15, [tpJob(3)]), tpW(2, "run", 15, [tpJob(4)])],
          [tpJobs("[]", 1), tpRx(3, "unlocked"), tpRes("[1, 4]", 3)],
          { n: "Jobs 3 and 4 go out the same way. `main` has sent everything and reaches `drop(tx)`." }),
        S(25, [tpMain("block", 25, "dropped", [tpResTx("dropped")], "loop"), tpW(1, "run", 13, [tpGuard()]), tpW(2, "block", 13)],
          [tpJobs("[] (closed)", 0), tpRx(3, "locked by #1"), tpRes("[1, 4, 16, 9]", 0)],
          { n: "Both senders are gone: `tx` on line 23, `res_tx` on line 24. The last jobs finished in some order and dropped their result senders. `main` blocks in `join`." }),
        S(14, [tpMain("block", 25, "dropped", [], "loop"), tpW(1, "done", null), tpW(2, "run", 14)],
          [tpJobs("[] (closed)", 0), tpRx(2, "unlocked"), tpRes("[1, 4, 16, 9]", 0)],
          { n: "The queue is empty and no `Sender` is left, so `recv` returns `Err`. `let Ok(job) = msg else { break }` leaves the loop and `#1` exits. `#2` gets the same `Err` next." }),
        S(26, [tpMain("run", 26, "dropped", [v("results", "Vec<u32>", "own", "[1, 4, 16, 9]")], "joined"), tpW(1, "done", null), tpW(2, "done", null)],
          [tpJobs("[] (closed)", 0), tpRx(1, "unlocked"), tpRes("[] (closed)", 0)],
          { n: "`res_rx.iter()` drains the results and stops because the result channel is closed too. They arrive in finishing order, which changes from run to run." }),
        S(28, [tpMain("run", 28, "dropped", [v("results", "Vec<u32>", "own", "[1, 4, 9, 16]")], "joined"), tpW(1, "done", null), tpW(2, "done", null)],
          [tpJobs("[] (closed)", 0), tpRx(1, "unlocked"), tpRes("[] (closed)", 0)],
          { o: "results: [1, 4, 9, 16]", n: "Sorting makes the output the same on every run." }),
        S(29, [M("done", null), tpW(1, "done", null), tpW(2, "done", null)],
          [hp("h1", "channel<Job>", "[]", "closed", "freed"), hp("h2", "ArcInner<Mutex<Receiver<Job>>>", "unlocked", "strong 0", "freed"), hp("h3", "channel<u32>", "[]", "closed", "freed")]),
      ],
    },
    {
      id: "while-let", name: "while let",
      code: tpHead + tpLoopWhile + tpTail(true),
      err: {
        kind: "note", lines: [13, 14],
        text: `ℹ compiles, runs and prints the right results, but the pool only runs one job at a time.
   the MutexGuard from line 13 is a temporary in the while-let condition,
   so it lives until the end of the loop body and is held during job().
   the other worker blocks on the lock instead of running a job.
   fix: let msg = rx.lock().unwrap().recv(); on its own line, then run the job.`,
      },
      steps: [
        ...tpStart(),
        S(14, [tpMain("run", 21, "rc", [tpResTx()]), tpW(1, "run", 14, [tpGuard(), tpJob(1)]), tpW(2, "block", 13)],
          [tpJobs("[]", 1), tpRx(3, "locked by #1"), tpRes("[]", 2)],
          { n: "`#1` gets job 1, but the guard created on line 13 is still alive inside the loop body. `#2` is blocked on the lock." }),
        S(14, [tpMain("run", 23, "rc", [tpResTx()]), tpW(1, "run", 14, [tpGuard(), tpJob(2)]), tpW(2, "block", 13)],
          [tpJobs("[job 3, job 4]", 1), tpRx(3, "locked by #1"), tpRes("[1]", 4)],
          { n: "After job 1 the guard is dropped, but `#1` loops back and may well take the lock again before `#2` wakes. Jobs 3 and 4 sit in the queue. At most one job runs at any moment." }),
        S(14, [tpMain("block", 25, "dropped", [tpResTx("dropped")], "loop"), tpW(1, "block", 13), tpW(2, "run", 14, [tpGuard(), tpJob(3)])],
          [tpJobs("[job 4] (no senders)", 0), tpRx(3, "locked by #2"), tpRes("[1, 4]", 2)],
          { n: "`#2` finally gets a turn, and now `#1` is the one blocked. The workers take turns instead of working side by side." }),
        S(13, [tpMain("block", 25, "dropped", [], "loop"), tpW(1, "done", null), tpW(2, "done", null)],
          [tpJobs("[] (closed)", 0), tpRx(1, "unlocked"), tpRes("[1, 4, 9, 16]", 0)],
          { n: "Job 4 runs the same way. Then `recv` returns `Err`, the `while let` stops matching, and both workers exit." }),
        S(28, [tpMain("run", 28, "dropped", [v("results", "Vec<u32>", "own", "[1, 4, 9, 16]")], "joined"), tpW(1, "done", null), tpW(2, "done", null)],
          [tpJobs("[] (closed)", 0), tpRx(1, "unlocked"), tpRes("[] (closed)", 0)],
          { o: "results: [1, 4, 9, 16]", n: "Same output as before. The only difference is time: with jobs that take a while, this pool is no faster than a single thread." }),
      ],
    },
    {
      id: "hang", name: "Hangs",
      code: tpHead + tpLoopLet + tpTail(false),
      err: {
        kind: "hang", lines: [13, 24],
        text: `⏳ the program never exits.
   main never drops tx, so the job channel always has 1 live sender.
   after the 4 jobs, both workers wait in recv (line 13) for more work.
   main waits in join (line 24) for workers that never exit.
   fix: drop(tx); before joining.`,
      },
      steps: [
        ...tpStart(),
        S(15, [tpMain("run", 21, "rc", [tpResTx()]), tpW(1, "run", 15, [tpJob(1)]), tpW(2, "run", 15, [tpJob(2)])],
          [tpJobs("[]", 1), tpRx(3, "unlocked"), tpRes("[]", 3)],
          { n: "Same as before: jobs go out and both workers run them in parallel." }),
        S(24, [tpMain("block", 24, "bad", [tpResTx("dropped")], "loop"), tpW(1, "wait", 13, [tpGuard()]), tpW(2, "block", 13)],
          [tpJobs("[]", 1), tpRx(3, "locked by #1"), tpRes("[1, 4, 9, 16]", 0)],
          { n: "All 4 jobs ran. `#1` holds the lock and waits in `recv`, `#2` waits for the lock. `main` dropped `res_tx` but not `tx`, and blocks in `join`." }),
        S(24, [tpMain("block", 24, "bad", [], "loop"), tpW(1, "wait", 13, [tpGuard()]), tpW(2, "block", 13)],
          [tpJobs("[]", 1), tpRx(3, "locked by #1"), tpRes("[1, 4, 9, 16]", 0)],
          { n: "`recv` can't return `Err` while a `Sender` exists, and that sender is `main`'s own `tx`. `main` waits for the workers, the workers wait for `main`. Nothing prints." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ arc-unwrap */
const auM = (st, l, vars = []) => f("main", vars, { st, l });
const auT = (i, st, l, vars = []) => f(`thread #${i}`, vars, { st, l });
const auBox = (val, strong, lock = "unlocked", s = "live") => hp("h1", "ArcInner<Mutex<i32>>", val, `strong ${strong} · ${lock}`, s);
const auCounter = (s = "rc") => v("counter", "Arc<Mutex<i32>>", s, null, s === "rc" ? "h1" : undefined);
const auC = () => v("c", "Arc<Mutex<i32>>", "rc", null, "h1");
const auWatcher = () => v("watcher", "Arc<Mutex<i32>>", "rc", null, "h1");
// once `for h in handles` starts, the Vec has moved into the loop
const auH = (val) => val.startsWith("[") ? v("handles", "Vec<JoinHandle<()>>", "val", val) : v("handles", "Vec<JoinHandle<()>>", "moved", val);
RF.lab({
  id: "arc-unwrap", cat: "threads", kind: "threads", title: "Getting the value back: Arc::try_unwrap and into_inner",
  q: "All three threads have been joined. `Arc::try_unwrap(counter)` is called while `main` still holds a second clone, `watcher`. What does it return?",
  opts: ["`Ok` with the `Mutex`: the threads are done, so nobody else is using it", "`Err` with the `Arc` handed back, because the strong count is 2, not 1", "It blocks until `watcher` is dropped"],
  ans: 1,
  why: "`try_unwrap` only succeeds when the strong count is exactly 1, meaning the caller holds the last `Arc`. It doesn't care whether the other owners are busy: `watcher` still exists, so the count is 2 and you get `Err(arc)` back, unchanged.",
  key: "`Arc::try_unwrap` moves the value out only if yours is the last strong reference. Otherwise it returns `Err` with your `Arc`. `Mutex::into_inner` then removes the lock with no locking at all.",
  explain: `<p>An <code>Arc&lt;T&gt;</code> only hands out <code>&amp;T</code>. To own the value again, for example to return the final result of a parallel job, you need to be the last owner. <code>Arc::try_unwrap(arc)</code> checks the strong count: if it's 1, it frees the <code>ArcInner</code> allocation and gives you the <code>T</code> by value. If not, it returns <code>Err(arc)</code> so you lose nothing.</p>
<p><code>Mutex::into_inner(self)</code> consumes the mutex and returns the data. Because it takes <code>self</code> by value, no other thread can hold a guard, so it doesn't lock. It returns a <code>Result</code> only to report poisoning (see <b>Mutex poisoning</b>).</p>
<p>Joining is what makes the count drop: each thread's closure owns a clone <code>c</code> and drops it when it ends. In the <b>Still shared</b> variant, the extra clone <code>watcher</code> in <code>main</code> keeps the count at 2, and <code>try_unwrap</code> refuses.</p>
<p>There is also <code>Arc::into_inner(arc)</code>, which returns an <code>Option&lt;T&gt;</code>. Use it when several threads might each try to take the last <code>Arc</code>: with <code>try_unwrap</code> in that race, every thread can get <code>Err</code> and drop its copy, and nobody gets the value. <code>into_inner</code> guarantees exactly one of them gets <code>Some</code>.</p>`,
  variants: [
    {
      id: "works", name: "Last owner",
      code: `use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let counter = Arc::new(Mutex::new(0));
    let mut handles = vec![];
    for _ in 0..3 {
        let c = Arc::clone(&counter);
        handles.push(thread::spawn(move || {
            *c.lock().unwrap() += 1;
        }));
    }
    for h in handles {
        h.join().unwrap();
    }
    println!("strong count: {}", Arc::strong_count(&counter));
    let mutex = Arc::try_unwrap(counter).expect("another Arc is still alive");
    let total = mutex.into_inner().unwrap();
    println!("total = {total}");
}`,
      steps: [
        S(5, [auM("run", 5, [auCounter()])], [auBox("0", 1)],
          { n: "One allocation holds the strong count and the `Mutex<i32>`. `counter` is its only owner." }),
        S(9, [auM("run", 9, [auCounter(), auH("[#1, #2, #3]")]), auT(1, "ready", null, [auC()]), auT(2, "ready", null, [auC()]), auT(3, "ready", null, [auC()])],
          [auBox("0", 4)], { n: "Each loop iteration clones the `Arc` and moves the clone into a thread. Four owners now: `counter` and three `c`s." }),
        S(10, [auM("block", 14, [auCounter(), auH("moved → for loop")]), auT(1, "run", 10, [auC()]), auT(2, "block", 10, [auC()]), auT(3, "block", 10, [auC()])],
          [auBox("1", 4, "locked by #1")], { n: "The threads take turns on the lock. `main` waits in `join()`." }),
        S(11, [auM("block", 14, [auCounter(), auH("moved → for loop")]), auT(1, "done", null), auT(2, "run", 10, [auC()]), auT(3, "block", 10, [auC()])],
          [auBox("2", 3, "locked by #2")], { n: "When a closure ends, its `c` is dropped and the strong count goes down by one." }),
        S(14, [auM("run", 14, [auCounter(), auH("all joined")]), auT(1, "done", null), auT(2, "done", null), auT(3, "done", null)],
          [auBox("3", 1)], { n: "Every thread has finished and dropped its clone. `join` returning means that drop already happened." }),
        S(16, [auM("run", 16, [auCounter(), auH("all joined")]), auT(1, "done", null), auT(2, "done", null), auT(3, "done", null)],
          [auBox("3", 1)], { o: "strong count: 1", n: "`counter` is the last owner." }),
        S(17, [auM("run", 17, [auCounter("moved"), v("mutex", "Mutex<i32>", "own", "3 · unlocked")]), auT(1, "done", null), auT(2, "done", null), auT(3, "done", null)],
          [auBox("3", 0, "moved out", "freed")],
          { n: "`try_unwrap` sees a count of 1, so it moves the `Mutex` out onto `main`'s stack and frees the `ArcInner` allocation. `counter` is consumed." }),
        S(18, [auM("run", 18, [auCounter("moved"), v("mutex", "Mutex<i32>", "moved", "consumed"), v("total", "i32", "val", "3")]), auT(1, "done", null), auT(2, "done", null), auT(3, "done", null)], [],
          { n: "`into_inner` takes the `Mutex` by value and returns the `i32`. No lock is taken: owning the mutex proves nobody else can touch it. The `unwrap` is for poisoning only." }),
        S(19, [auM("run", 19, [auCounter("moved"), v("mutex", "Mutex<i32>", "moved", "consumed"), v("total", "i32", "val", "3")]), auT(1, "done", null), auT(2, "done", null), auT(3, "done", null)], [],
          { o: "total = 3", n: "A plain `i32` again, with no `Arc` or lock around it." }),
        S(20, [auM("done", null), auT(1, "done", null), auT(2, "done", null), auT(3, "done", null)], []),
      ],
    },
    {
      id: "shared", name: "Still shared",
      code: `use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let counter = Arc::new(Mutex::new(0));
    let watcher = Arc::clone(&counter);
    let mut handles = vec![];
    for _ in 0..3 {
        let c = Arc::clone(&counter);
        handles.push(thread::spawn(move || {
            *c.lock().unwrap() += 1;
        }));
    }
    for h in handles {
        h.join().unwrap();
    }
    println!("strong count: {}", Arc::strong_count(&counter));
    match Arc::try_unwrap(counter) {
        Ok(m) => println!("total = {}", m.into_inner().unwrap()),
        Err(back) => println!("Err: still shared by {} owners", Arc::strong_count(&back)),
    }
    println!("watcher sees {}", watcher.lock().unwrap());
}`,
      err: {
        kind: "note", lines: [6, 18],
        text: `note: try_unwrap returned Err, even though every thread has finished.
      watcher (line 6) is a second strong reference, so the count is 2.
      try_unwrap only succeeds for the last owner; otherwise it hands the Arc back.`,
      },
      steps: [
        S(6, [auM("run", 6, [auCounter(), auWatcher()])], [auBox("0", 2)],
          { n: "A second clone stays in `main`, say for a progress display. The count starts at 2." }),
        S(10, [auM("run", 10, [auCounter(), auWatcher(), auH("[#1, #2, #3]")]), auT(1, "ready", null, [auC()]), auT(2, "ready", null, [auC()]), auT(3, "ready", null, [auC()])],
          [auBox("0", 5)], { n: "Three more clones go to the threads." }),
        S(15, [auM("run", 15, [auCounter(), auWatcher(), auH("all joined")]), auT(1, "done", null), auT(2, "done", null), auT(3, "done", null)],
          [auBox("3", 2)], { n: "The threads are joined and their clones dropped. That takes the count back to 2, not 1." }),
        S(17, [auM("run", 17, [auCounter(), auWatcher(), auH("all joined")]), auT(1, "done", null), auT(2, "done", null), auT(3, "done", null)],
          [auBox("3", 2)], { o: "strong count: 2" }),
        S(20, [auM("run", 20, [auCounter("moved"), auWatcher(), auH("all joined"), v("back", "Arc<Mutex<i32>>", "rc", null, "h1")]), auT(1, "done", null), auT(2, "done", null), auT(3, "done", null)],
          [auBox("3", 2)],
          { o: "Err: still shared by 2 owners", n: "`try_unwrap` can't take the value while `watcher` exists. It returns `Err(back)`: the same `Arc`, nothing freed and nothing lost. A `.unwrap()` here would have panicked." }),
        S(22, [auM("run", 22, [auCounter("moved"), auWatcher(), auH("all joined")]), auT(1, "done", null), auT(2, "done", null), auT(3, "done", null)],
          [auBox("3", 1, "locked by main")],
          { o: "watcher sees 3", n: "`back` was dropped at the end of the match arm, so `watcher` is now the only owner. Calling `Arc::try_unwrap(watcher)` here would succeed." }),
        S(23, [auM("done", null, [v("watcher", "Arc<Mutex<i32>>", "dropped")]), auT(1, "done", null), auT(2, "done", null), auT(3, "done", null)],
          [auBox("3", 0, "unlocked", "freed")], { n: "The last `Arc` drops and the allocation is freed." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ thread panic / join Err */
const tpM = (st, l, vars = []) => f("main", vars, { st, l });
const tpT = (st, l, vars = []) => f("thread #1", vars, { st, l });
const tpHandle = (s = "own") => s === "own" ? v("handle", "JoinHandle<u32>", "own", "thread #1") : v("handle", "JoinHandle<u32>", s);
const tpItems = (s = "val") => s === "val" ? v("items", "Vec<u32>", "val", "[] · no buffer") : v("items", "Vec<u32>", s);
const tpPayload = (s = "live") => hp("h1", "Box<dyn Any + Send>", '&\'static str "no items to sum"', "panic payload", s);
const tpDead = () => tpT("killed", null, [tpItems("dropped")]);
const tpCode = (tail) => `use std::thread;

fn main() {
    let handle = thread::spawn(|| {
        println!("worker: starting");
        let items: Vec<u32> = Vec::new();
        if items.is_empty() {
            panic!("no items to sum");
        }
        items.iter().sum::<u32>()
    });
${tail}
}`;
const tpCommon = () => [
  S(4, [tpM("run", 4, [tpHandle()]), tpT("ready", null)], [],
    { n: "`thread::spawn` starts the worker and returns a `JoinHandle<u32>`: the closure's return type is `u32`, so a normal finish would hand back a `u32`." }),
  S(5, [tpM("block", 12, [tpHandle()]), tpT("run", 5)], [],
    { o: "worker: starting", n: "`main` reaches `join()` and blocks until the worker ends. `main` prints nothing before that, so the output order is the same on every run." }),
  S(6, [tpM("block", 12, [tpHandle()]), tpT("run", 6, [tpItems()])], [],
    { n: "`Vec::new()` doesn't allocate, so the heap column stays empty. The list is empty, which this worker doesn't expect." }),
  S(8, [tpM("block", 12, [tpHandle()]), tpT("run", 8, [tpItems()])], [tpPayload()],
    { n: "`panic!` boxes its message as the **payload**: a `Box<dyn Any + Send>` on the heap. A plain string literal becomes a `&'static str` inside it. The message goes to stderr as `thread '<unnamed>' panicked at src/main.rs:8:13`, and the thread starts unwinding." }),
];
RF.lab({
  id: "thread-panic", cat: "threads", kind: "threads", title: "When a spawned thread panics: join returns Err",
  q: "A spawned thread calls `panic!(\"no items to sum\")`. What happens to `main`, which is waiting in `handle.join()`?",
  opts: ["The whole process aborts at once, `main` included", "`join()` returns `Err(payload)` and `main` keeps running", "`join()` blocks forever, because the thread never returned a value"],
  ans: 1,
  why: "A panic unwinds only the thread it happens in. The worker's locals are dropped, the thread ends, and `join()` reports it as `Err` holding the panic payload. `main` decides what to do next: here it prints the message and carries on.",
  key: "A panic stops at the thread boundary. `join()` gives you `Err(Box<dyn Any + Send>)`, and `downcast_ref::<&str>()` (or `::<String>()`) reads the message.",
  explain: `<p><code>JoinHandle&lt;T&gt;::join()</code> returns <code>thread::Result&lt;T&gt;</code>, which is <code>Result&lt;T, Box&lt;dyn Any + Send&gt;&gt;</code>. If the closure returns normally you get <code>Ok(value)</code>. If it panics, unwinding drops everything on that thread, the thread ends, and you get <code>Err(payload)</code>. Other threads, including <code>main</code>, are not touched.</p>
<p>The payload is whatever was passed to <code>panic!</code>, boxed as <code>dyn Any</code> (see <b>dyn Any: checking a type at runtime</b>). <code>panic!("literal")</code> stores a <code>&amp;'static str</code>. <code>panic!("bad {x}")</code> formats a <code>String</code>. So try <code>downcast_ref::&lt;&amp;str&gt;()</code>, then <code>downcast_ref::&lt;String&gt;()</code>.</p>
<p>The <b>Unwrap</b> variant calls <code>handle.join().unwrap()</code>. That turns the worker's panic into a second panic in <code>main</code>, and the process exits with code 101. That's a fine choice when a failed worker means the whole program is broken. Both panic messages go to stderr, not stdout. (Newer compilers also print a thread id, like <code>thread 'main' (12345)</code>; it changes every run, so it's left out here.)</p>
<p>If the worker held a <code>MutexGuard</code> when it panicked, the mutex is also poisoned: that's the <b>Mutex poisoning</b> lab.</p>`,
  variants: [
    {
      id: "works", name: "Match on Err",
      code: tpCode(`    let result = handle.join();
    match result {
        Ok(total) => println!("total = {total}"),
        Err(payload) => {
            let msg = payload.downcast_ref::<&str>().unwrap_or(&"?");
            println!("worker panicked: {msg}");
        }
    }
    println!("main is still running");`),
      steps: [
        ...tpCommon(),
        S(12, [tpM("run", 12, [tpHandle("moved"), v("result", "thread::Result<u32>", "own", "Err(payload)", "h1")]), tpDead()], [tpPayload()],
          { n: "Unwinding dropped `items`, and line 10 never ran. The thread is finished, so `join()` returns. The panic didn't spread: `main` gets an ordinary `Err` value holding the payload." }),
        S(16, [tpM("run", 16, [tpHandle("moved"), v("result", "thread::Result<u32>", "moved", "matched"), v("payload", "Box<dyn Any + Send>", "own", null, "h1"), v("msg", "&&str", "ref", '"no items to sum"', "h1")]), tpDead()], [tpPayload()],
          { n: "`downcast_ref::<&str>()` checks the payload's type at runtime. It is a `&'static str`, so it returns `Some`. With `panic!(\"{x}\")` the payload would be a `String` and this would give `None`, so the fallback `\"?\"` would print." }),
        S(17, [tpM("run", 17, [tpHandle("moved"), v("result", "thread::Result<u32>", "moved", "matched"), v("payload", "Box<dyn Any + Send>", "own", null, "h1"), v("msg", "&&str", "ref", '"no items to sum"', "h1")]), tpDead()], [tpPayload()],
          { o: "worker panicked: no items to sum" }),
        S(20, [tpM("run", 20, [tpHandle("moved"), v("result", "thread::Result<u32>", "moved", "matched"), v("payload", "Box<dyn Any + Send>", "dropped")]), tpDead()], [tpPayload("freed")],
          { o: "main is still running", n: "The match arm ended, so `payload` was dropped and its box freed. `main` carries on as if nothing happened: one failed thread didn't take the program down." }),
        S(21, [tpM("done", null, [tpHandle("moved"), v("result", "thread::Result<u32>", "moved", "matched")]), tpDead()], [tpPayload("freed")],
          { n: "`main` returns normally, so the exit code is 0 even though a thread panicked." }),
      ],
    },
    {
      id: "panic", name: "Unwrap",
      code: tpCode(`    let total = handle.join().unwrap();
    println!("total = {total}");
    println!("main is still running");`),
      err: {
        kind: "panic", lines: [8, 12],
        text: `thread '<unnamed>' panicked at src/main.rs:8:13:
no items to sum
note: run with \`RUST_BACKTRACE=1\` environment variable to display a backtrace

thread 'main' panicked at src/main.rs:12:31:
called \`Result::unwrap()\` on an \`Err\` value: Any { .. }`,
      },
      steps: [
        ...tpCommon(),
        S(12, [tpM("killed", null, [tpHandle("moved"), v("total", "u32", "bad", "Err(Any { .. })")]), tpDead()], [tpPayload("freed")],
          { n: "`join()` returns `Err(payload)` as before, but `unwrap()` panics on any `Err`. Now `main` panics too, with `Any { .. }`: `Debug` can't see inside a `dyn Any`. The payload is dropped while `main` unwinds, lines 13 and 14 never run, and the exit code is 101." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ guard-temporaries */
const gtBuf = (val, len) => hp("h1", "Vec<i32> buffer", val, `len ${len} · cap 3`);
const gtJobs = (lock, s = "own") => v("jobs", "Mutex<Vec<i32>>", s, lock, "h1");
const gtGuard = (s = "mut") => v("(temp guard)", "MutexGuard<Vec<i32>>", s, s === "bad" ? "still alive" : null, "@main.jobs");
const gtM = (st, l, vars) => f("main", vars, { st, l });
RF.lab({
  id: "guard-temporaries", cat: "threads", kind: "threads", title: "A lock guard that lives too long: temporaries in match and if let",
  q: "`match jobs.lock().unwrap().pop() { Some(job) => { jobs.lock()... } ... }`: is the first lock released before the arm runs?",
  opts: ["Yes: `pop()` returned an `Option<i32>`, so the guard isn't needed any more", "No: the temporary guard lives until the end of the whole `match`, so the second `lock()` waits forever", "Yes, but only in release builds"],
  ans: 1,
  why: "Temporaries created in a `match` scrutinee are dropped at the end of the `match` statement, not when the scrutinee has been evaluated. The `MutexGuard` from `lock()` is such a temporary, so the mutex stays locked through every arm.",
  key: "Bind the result first: `let next = m.lock().unwrap().pop();`. The guard is dropped at that `;`, before you `match` on `next`.",
  explain: `<p><code>jobs.lock().unwrap()</code> creates a <code>MutexGuard</code> that no variable owns: a <b>temporary</b>. Rust drops temporaries at the end of the enclosing statement. For <code>let next = ...;</code> that is the <code>;</code>. For <code>match expr { ... }</code> the statement is the whole <code>match</code>, so the guard stays alive until its closing brace, even though <code>pop()</code> already returned a plain <code>Option&lt;i32&gt;</code> that doesn't borrow from it.</p>
<p>In the <b>Hangs</b> variant, the arm calls <code>jobs.lock()</code> again on the same thread while that temporary still holds the lock. A <code>std::sync::Mutex</code> isn't reentrant: the docs say locking it twice on one thread may deadlock or panic. Here it deadlocks. Unlike <b>Deadlock</b>, there is only one thread and one mutex: the thread waits for itself.</p>
<p>The rule is the same for <code>if let</code> and <code>while let</code> in edition 2021, which these labs use. Edition 2024 drops <code>if let</code> temporaries before the <code>else</code> block, but they still live through the <code>then</code> block, and <code>match</code> is unchanged. Binding to a variable first is the fix in every edition.</p>`,
  variants: [
    {
      id: "works", name: "Bind first",
      code: `use std::sync::Mutex;

fn main() {
    let jobs = Mutex::new(vec![1, 2, 3]);
    let next = jobs.lock().unwrap().pop();
    match next {
        Some(job) => {
            println!("got job {job}");
            let left = jobs.lock().unwrap().len();
            println!("{left} jobs left");
        }
        None => println!("no jobs"),
    }
    println!("main done");
}`,
      steps: [
        S(4, [gtM("run", 4, [gtJobs("unlocked")])], [gtBuf("[1, 2, 3]", 3)],
          { n: "The `Mutex` itself sits on the stack. It guards a `Vec` whose buffer is on the heap." }),
        S(5, [gtM("run", 5, [gtJobs("locked"), gtGuard()])], [gtBuf("[1, 2]", 2)],
          { n: "`lock()` returns a `MutexGuard` that no variable owns: a temporary. `pop()` goes through it and returns `Some(3)`." }),
        S(5, [gtM("run", 5, [gtJobs("unlocked"), v("next", "Option<i32>", "val", "Some(3)")])], [gtBuf("[1, 2]", 2)],
          { n: "The statement ends at the `;`, so the temporary guard is dropped and the mutex unlocks. `next` is a plain `Option<i32>` that doesn't borrow anything." }),
        S(8, [gtM("run", 8, [gtJobs("unlocked"), v("next", "Option<i32>", "val", "Some(3)"), v("job", "i32", "val", "3")])], [gtBuf("[1, 2]", 2)],
          { o: "got job 3", n: "The `match` only looks at `next`. `Option<i32>` is `Copy`, so `job` is a copy and `next` keeps its value. No lock is held inside the arm." }),
        S(9, [gtM("run", 9, [gtJobs("unlocked"), v("next", "Option<i32>", "val", "Some(3)"), v("job", "i32", "val", "3"), v("left", "usize", "val", "2")])], [gtBuf("[1, 2]", 2)],
          { n: "The second `lock()` finds the mutex free. Its guard is again a temporary, dropped at this line's `;`." }),
        S(10, [gtM("run", 10, [gtJobs("unlocked"), v("next", "Option<i32>", "val", "Some(3)"), v("job", "i32", "val", "3"), v("left", "usize", "val", "2")])], [gtBuf("[1, 2]", 2)], { o: "2 jobs left" }),
        S(14, [gtM("run", 14, [gtJobs("unlocked"), v("next", "Option<i32>", "val", "Some(3)")])], [gtBuf("[1, 2]", 2)], { o: "main done" }),
        S(15, [gtM("done", null, [gtJobs("dropped", "dropped")])], [hp("h1", "Vec<i32> buffer", "[1, 2]", "len 2 · cap 3", "freed")]),
      ],
    },
    {
      id: "hang", name: "Hangs",
      code: `use std::sync::Mutex;

fn main() {
    let jobs = Mutex::new(vec![1, 2, 3]);
    match jobs.lock().unwrap().pop() {
        Some(job) => {
            println!("got job {job}");
            let left = jobs.lock().unwrap().len();
            println!("{left} jobs left");
        }
        None => println!("no jobs"),
    }
    println!("main done");
}`,
      err: {
        kind: "hang", lines: [5, 8],
        text: `⏳ the program never exits after "got job 3".
   line 5: the temporary MutexGuard in the match scrutinee lives until line 12
   line 8: jobs.lock() on the same thread waits for that guard to drop
   One thread, one mutex: it waits for itself. It compiles without a warning.`,
      },
      steps: [
        S(4, [gtM("run", 4, [gtJobs("unlocked")])], [gtBuf("[1, 2, 3]", 3)]),
        S(5, [gtM("run", 5, [gtJobs("locked"), gtGuard()])], [gtBuf("[1, 2]", 2)],
          { n: "Same temporary guard, same `pop()`. But this time the guard is created inside the `match` scrutinee, and the statement is the whole `match`, which ends on line 12." }),
        S(7, [gtM("run", 7, [gtJobs("locked"), gtGuard(), v("job", "i32", "val", "3")])], [gtBuf("[1, 2]", 2)],
          { o: "got job 3", n: "`job` is a copied `i32` and doesn't need the guard. The guard is still alive anyway: the mutex is locked while the arm runs." }),
        S(8, [gtM("block", 8, [gtJobs("locked · main waiting"), gtGuard("bad"), v("job", "i32", "val", "3")])], [gtBuf("[1, 2]", 2)],
          { n: "`lock()` waits until the mutex is free. It's held by the temporary from line 5, which is dropped only when the `match` ends. The `match` can't end until this line returns." }),
        S(8, [gtM("block", 8, [gtJobs("locked · main waiting"), gtGuard("bad"), v("job", "i32", "val", "3")])], [gtBuf("[1, 2]", 2)],
          { n: "…forever. `std::sync::Mutex` doesn't know the waiting thread is the same one that holds it. Fix: `let next = jobs.lock().unwrap().pop();`, then `match next`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ parallel-chunks */
const pcT = (i, st, l, vars = []) => f(`thread #${i}`, vars, { st, l });
const pcM = (st, l, vars = []) => f("main", vars, { st, l });
const pcData = (st = "own") => v("data", "Vec<i32>", st, null, "h1");
const pcHeap = (val, meta = "len 6 · cap 6", s = "live") => hp("h1", "[i32; 6]", val, meta, s);
const pcChunk = (half, st = "mut") => v("chunk", "&mut [i32]", st, half === 1 ? "data[0..3]" : "data[3..6]", "h1");
RF.lab({
  id: "parallel-chunks", cat: "threads", kind: "threads", title: "Splitting work: chunks_mut across scoped threads",
  q: "Two scoped threads each get one half of a `Vec` from `data.chunks_mut(3)` and double it in place. What do they need to avoid a data race?",
  opts: ["A `Mutex<Vec<i32>>`, because both threads write to the same `Vec`", "Nothing extra: each thread holds a `&mut [i32]` to its own half, and the halves don't overlap", "An `Arc<Vec<i32>>`, so each thread owns a share of the data"],
  ans: 1,
  why: "`chunks_mut` hands out `&mut` slices that are guaranteed not to overlap. Each thread has exclusive access to its own elements, so there is nothing to lock. `thread::scope` makes sure both threads finish before `data` is used again.",
  key: "To let threads write to one buffer without locks, split it into disjoint `&mut` slices first (`chunks_mut`, `split_at_mut`) and give each thread one piece.",
  explain: `<p><code>data.chunks_mut(3)</code> yields <code>&amp;mut [i32]</code> slices of up to 3 elements each. They all point into the same heap buffer, but no two cover the same element. The standard library guarantees that, so the borrow checker lets you hold all of them at once.</p>
<p>Each slice is moved into its own scoped thread with <code>move</code>. A thread can only touch its own three numbers, so there is no shared write and no need for a <code>Mutex</code> or atomics. The scope joins both threads before it returns, so the borrows of <code>data</code> end there and <code>main</code> can print the whole <code>Vec</code>. Printing only after the scope keeps the output the same on every run. Borrowing from a scope is covered in <b>Scoped threads borrow locals</b>.</p>
<p>The <b>Index ranges</b> variant writes <code>data[..3]</code> in one closure and <code>data[3..]</code> in the other. The ranges don't overlap either, but the borrow checker doesn't look at index values: both closures need <code>&amp;mut data</code>, the whole <code>Vec</code>, at the same time. That's error E0499. Splitting with <code>chunks_mut</code> or <code>split_at_mut</code> is how you tell the compiler the pieces are disjoint.</p>`,
  variants: [
    {
      id: "works", name: "chunks_mut",
      // audit: each thread's &mut chunk is a different, non-overlapping part of the buffer
      audit: { skip: ["aliasing"] },
      code: `use std::thread;

fn main() {
    let mut data = vec![1, 2, 3, 4, 5, 6];
    thread::scope(|s| {
        for chunk in data.chunks_mut(3) {
            s.spawn(move || {
                for x in chunk.iter_mut() {
                    *x *= 2;
                }
            });
        }
    });
    println!("{data:?}");
}`,
      steps: [
        S(4, [pcM("run", 4, [pcData()])], [pcHeap("[1, 2, 3, 4, 5, 6]")],
          { n: "One `Vec` with 6 numbers. Its buffer of 6 `i32`s is on the heap." }),
        S(6, [pcM("run", 6, [pcData("mut"), v("chunk", "&mut [i32]", "mut", "data[0..3]", "h1")])], [pcHeap("[1, 2, 3, 4, 5, 6]")],
          { n: "`chunks_mut(3)` borrows `data` mutably for the whole loop. Its first item is a `&mut [i32]` covering elements 0, 1 and 2: a pointer into the buffer plus a length of 3." }),
        S(7, [pcM("run", 6, [pcData("mut")]), pcT(1, "ready", null, [pcChunk(1)])], [pcHeap("[1, 2, 3, 4, 5, 6]")],
          { n: "`move` moves the slice reference itself into thread `#1`. Only `#1` can reach elements 0 to 2 now." }),
        S(7, [pcM("run", 7, [pcData("mut")]), pcT(1, "run", 9, [pcChunk(1)]), pcT(2, "ready", null, [pcChunk(2)])], [pcHeap("[2, 2, 3, 4, 5, 6]")],
          { n: "The second chunk covers elements 3 to 5 and goes to thread `#2`. Two `&mut` into one buffer at once is allowed here, because `chunks_mut` promises the ranges don't overlap." }),
        S(9, [pcM("block", 13, [pcData("mut")]), pcT(1, "run", 9, [pcChunk(1)]), pcT(2, "run", 9, [pcChunk(2)])], [pcHeap("[2, 4, 3, 8, 5, 6]")],
          { n: "Both threads write at the same time with no lock. They can't race: `#1` only touches the left half and `#2` only the right. `main` waits at the end of the scope." }),
        S(13, [pcM("run", 13, [pcData()]), pcT(1, "done", null), pcT(2, "done", null)], [pcHeap("[2, 4, 6, 8, 10, 12]")],
          { n: "`scope` returns only after both threads are joined. The chunk borrows are over, so `data` is fully `main`'s again." }),
        S(14, [pcM("run", 14, [pcData()]), pcT(1, "done", null), pcT(2, "done", null)], [pcHeap("[2, 4, 6, 8, 10, 12]")],
          { o: "[2, 4, 6, 8, 10, 12]", n: "Printing after the scope means the output never depends on which thread ran first." }),
        S(15, [pcM("done", null, [v("data", "Vec<i32>", "dropped")]), pcT(1, "done", null), pcT(2, "done", null)], [pcHeap("[2, 4, 6, 8, 10, 12]", "len 6 · cap 6", "freed")]),
      ],
    },
    {
      id: "broken", name: "Index ranges",
      code: `use std::thread;

fn main() {
    let mut data = vec![1, 2, 3, 4, 5, 6];
    thread::scope(|s| {
        s.spawn(|| {
            for x in &mut data[..3] { *x *= 2; }
        });
        s.spawn(|| {
            for x in &mut data[3..] { *x *= 2; }
        });
    });
    println!("{data:?}");
}`,
      err: {
        kind: "compile", lines: [6, 9],
        text: `error[E0499]: cannot borrow \`data\` as mutable more than once at a time
  --> src/main.rs:9:17
   |
5  |       thread::scope(|s| {
   |                      - has type \`&'1 Scope<'1, '_>\`
6  |           s.spawn(|| {
   |           -       -- first mutable borrow occurs here
   |  _________|
   | |
7  | |             for x in &mut data[..3] { *x *= 2; }
   | |                           ---- first borrow occurs due to use of \`data\` in closure
8  | |         });
   | |__________- argument requires that \`data\` is borrowed for \`'1\`
9  |           s.spawn(|| {
   |                   ^^ second mutable borrow occurs here
10 |               for x in &mut data[3..] { *x *= 2; }
   |                             ---- second borrow occurs due to use of \`data\` in closure`,
      },
      steps: [
        S(4, [pcM("run", 4, [pcData()])], [pcHeap("[1, 2, 3, 4, 5, 6]")]),
        S(6, [pcM("run", 6, [pcData("mut")]), pcT(1, "ready", null, [v("data", "&mut Vec<i32>", "mut", null, "@main.data")])], [pcHeap("[1, 2, 3, 4, 5, 6]")],
          { n: "Indexing `data[..3]` inside the closure means it captures `&mut data`: the whole `Vec`, not just three elements. The scope keeps that borrow alive until the thread is joined." }),
        S(9, [pcM("run", 9, [pcData("mut")]), pcT(1, "ready", null, [v("data", "&mut Vec<i32>", "mut", null, "@main.data")]), pcT(2, "ready", null, [v("data", "&mut Vec<i32>", "bad", "second &mut", "@main.data")])], [pcHeap("[1, 2, 3, 4, 5, 6]")],
          { n: "The second closure also needs `&mut data`. The borrow checker doesn't compare `..3` with `3..`: it only sees two `&mut` to the same `Vec` at once, so it rejects the program (E0499)." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ acquire-release */
const arM = (st, l, vars = []) => f("main", vars, { st, l });
const arT = (st, l, vars = []) => f("thread #1", vars, { st, l });
const arH = () => v("consumer", "JoinHandle<()>", "own", "thread #1");
const arStatics = (data, ready) => [
  hp("s1", "static DATA: AtomicU64", data, "static memory · never freed"),
  hp("s2", "static READY: AtomicBool", ready, "static memory · never freed"),
];
const arCode = (store, load) => `use std::hint;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::thread;

static DATA: AtomicU64 = AtomicU64::new(0);
static READY: AtomicBool = AtomicBool::new(false);

fn main() {
    let consumer = thread::spawn(|| {
        while !READY.load(Ordering::${load}) {
            hint::spin_loop();
        }
        let d = DATA.load(Ordering::Relaxed);
        println!("consumer sees DATA = {d}");
    });
    DATA.store(42, Ordering::Relaxed);
    READY.store(true, Ordering::${store});
    consumer.join().unwrap();
    println!("main: done");
}`;
RF.lab({
  id: "acquire-release", cat: "threads", kind: "threads", title: "Acquire and Release: publishing data with an atomic flag",
  q: "`main` stores 42 in `DATA`, then `READY.store(true, Release)`. A thread loops until `READY.load(Acquire)` is `true`, then reads `DATA`. What can it see?",
  opts: ["0 or 42, depending on timing", "Always 42: the Acquire load that sees `true` also sees everything written before the Release store", "Always 42, but only because `DATA` is an atomic too"],
  ans: 1,
  why: "A Release store and an Acquire load that reads its value pair up. Everything `main` wrote before the Release store happens-before everything the consumer does after the Acquire load, so `DATA = 42` is guaranteed to be visible. `DATA` being atomic only means the read isn't a data race: on its own, a Relaxed atomic promises nothing about order.",
  key: "Publish with `store(.., Release)`, read with `load(Acquire)`. Once the load sees the flag, it also sees every write made before the store.",
  explain: `<p>The <b>Atomics without a lock</b> lab used <code>Ordering::Relaxed</code> for a counter, which is fine when you only read it after <code>join()</code>. Here an atomic <i>guards other data</i>: <code>READY</code> says "<code>DATA</code> is filled in". That needs ordering, because both the compiler and the CPU may reorder independent memory operations.</p>
<ul><li><b>Release</b> on a store: no read or write before it in this thread may be moved after it. The store "publishes" those earlier writes.</li><li><b>Acquire</b> on a load: no read or write after it may be moved before it. If it reads the value a Release store wrote, the two <i>synchronise</i>.</li></ul>
<p>Synchronising creates a <b>happens-before</b> edge: line 16 happens before line 17 (same thread), 17 synchronises with the load on line 10, and 10 happens before 13. So line 13 must see 42. That's the same guarantee a <code>Mutex</code> gives you: <code>unlock</code> is a Release, <code>lock</code> is an Acquire.</p>
<p>The <b>All Relaxed</b> variant prints the same thing, but only by luck. A checker can't show a missing ordering: the bug appears on some runs, some compilers and some CPUs, which is why you have to get it right on paper. <code>hint::spin_loop()</code> just tells the CPU it's in a busy-wait. Real code that waits longer should block instead (<code>Condvar</code>, channels, <code>thread::park</code>).</p>`,
  variants: [
    {
      id: "works", name: "Release / Acquire",
      code: arCode("Release", "Acquire"),
      steps: [
        S(9, [arM("run", 9, [arH()]), arT("ready", null)], arStatics("0", "false"),
          { n: "Two statics in static memory, both starting empty. `main` spawns the consumer. The closure uses only statics, so it borrows nothing from `main`." }),
        S(10, [arM("run", 16, [arH()]), arT("run", 10)], arStatics("0", "false"),
          { n: "The consumer spins: `READY.load(Acquire)` keeps reading `false`, and `hint::spin_loop()` tells the CPU it's in a busy-wait." }),
        S(16, [arM("run", 16, [arH()]), arT("run", 10)], arStatics("42", "false"),
          { n: "`main` writes 42 into `DATA` with `Relaxed`. On its own, that store promises nothing about when another thread sees it, or in what order with other stores." }),
        S(17, [arM("run", 17, [arH()]), arT("run", 10)], arStatics("42", "true · Release"),
          { n: "The Release store sets the flag. Release means: every write this thread made before this line (`DATA = 42`) is published together with `READY = true`. Nothing earlier may be moved after it." }),
        S(10, [arM("block", 18, [arH()]), arT("run", 10)], arStatics("42", "true · Release"),
          { n: "The consumer's Acquire load reads `true`, the value the Release store wrote. The two synchronise: line 16 happens-before line 17, which happens-before everything after this load." }),
        S(13, [arM("block", 18, [arH()]), arT("run", 13, [v("d", "u64", "val", "42")])], arStatics("42", "true · Release"),
          { n: "So this read must see 42. It can't see the old 0: Acquire stops the CPU and compiler from moving the `DATA` load above the `READY` load." }),
        S(14, [arM("block", 18, [arH()]), arT("run", 14, [v("d", "u64", "val", "42")])], arStatics("42", "true · Release"),
          { o: "consumer sees DATA = 42" }),
        S(18, [arM("run", 18, [v("consumer", "JoinHandle<()>", "moved", "joined")]), arT("done", null)], arStatics("42", "true · Release"),
          { n: "`join()` waits for the thread. It also synchronises, so `main` could read `DATA` here with `Relaxed` and see 42 too." }),
        S(19, [arM("run", 19, [v("consumer", "JoinHandle<()>", "moved", "joined")]), arT("done", null)], arStatics("42", "true · Release"),
          { o: "main: done" }),
      ],
    },
    {
      id: "relaxed", name: "All Relaxed",
      code: arCode("Relaxed", "Relaxed"),
      err: {
        kind: "note", lines: [10, 17],
        text: `ℹ compiles, runs and prints 42 here, but nothing guarantees it.
   with Relaxed on both sides of READY, seeing true says nothing about DATA.
   the compiler or the CPU may make DATA = 42 visible after READY = true,
   so another run, compiler or CPU (ARM, for example) may print DATA = 0.
   fix: READY.store(true, Release) on line 17 and READY.load(Acquire) on line 10.`,
      },
      steps: [
        S(9, [arM("run", 9, [arH()]), arT("ready", null)], arStatics("0", "false"),
          { n: "Same program, but every ordering is `Relaxed`. It compiles: orderings are a promise about other threads, and the compiler can't check them." }),
        S(10, [arM("run", 16, [arH()]), arT("run", 10)], arStatics("0", "false"),
          { n: "The consumer spins on a Relaxed load. The memory model says the store should become visible in a reasonable time, so in practice it soon sees `true`. Relaxed promises nothing about other memory." }),
        S(16, [arM("run", 16, [arH()]), arT("run", 10)], arStatics("42", "false"),
          { n: "`DATA = 42`, Relaxed." }),
        S(17, [arM("run", 17, [arH()]), arT("run", 10)], arStatics("42", "true · Relaxed"),
          { n: "`READY = true`, also Relaxed. Without Release, the compiler or CPU is allowed to make this store visible to other threads before the `DATA` store. The two lines are independent as far as they know." }),
        S(13, [arM("block", 18, [arH()]), arT("run", 13, [v("d", "u64", "bad", "42 this run · 0 allowed")])], arStatics("42", "true · Relaxed"),
          { n: "The consumer saw `READY == true`, but with no Acquire/Release pair there is no happens-before edge to line 16. Reading 0 here is a legal outcome. On x86 the hardware happens to keep stores in order, and here the store landed long before the read, so we got 42." }),
        S(14, [arM("block", 18, [arH()]), arT("run", 14, [v("d", "u64", "bad", "42 this run · 0 allowed")])], arStatics("42", "true · Relaxed"),
          { o: "consumer sees DATA = 42", n: "Correct output, wrong program. Tests can pass for years and then fail on a different CPU or after a compiler upgrade." }),
        S(18, [arM("run", 18, [v("consumer", "JoinHandle<()>", "moved", "joined")]), arT("done", null)], arStatics("42", "true · Relaxed")),
        S(19, [arM("run", 19, [v("consumer", "JoinHandle<()>", "moved", "joined")]), arT("done", null)], arStatics("42", "true · Relaxed"),
          { o: "main: done" }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ park-unpark */
const puM = (st, l, vars = []) => f("main", vars, { st, l });
const puT = (st, l, vars = []) => f("thread #1", vars, { st, l });
const puFlag = (val, strong, s = "live") => hp("h1", "Arc<AtomicBool>", val, `strong ${strong}`, s);
const puInner = (token, s = "live") => hp("h2", "Thread (thread #1)", token, "the thread's handle · holds its park token", s);
const puReady = () => v("ready", "Arc<AtomicBool>", "rc", null, "h1");
const puWorker = (s = "own") => s === "own" ? v("worker", "JoinHandle<()>", "own", null, "h2") : v("worker", "JoinHandle<()>", s, "joined");
const puMainVars = (w = "own") => [puReady(), v("flag", "Arc<AtomicBool>", "moved", "moved → thread #1"), puWorker(w)];
const puTVars = () => [v("flag", "Arc<AtomicBool>", "rc", null, "h1")];
RF.lab({
  id: "park-unpark", cat: "threads", kind: "threads", title: "thread::park and unpark: a thread's own wake-up token",
  q: "`main` calls `worker.thread().unpark()` 50 ms before the worker reaches `thread::park()`. What happens when the worker parks?",
  opts: ["It sleeps forever: the wake-up came too early and was lost", "`park` returns at once: `unpark` left a token that `park` uses up", "It panics, because you can't unpark a thread that isn't parked"],
  ans: 1,
  why: "Every thread has one park token. `unpark` sets it, and `park` consumes it and returns right away if it's set. So a wake-up sent before the thread parks is saved, not lost. The **Unpark first** variant shows it.",
  key: "`park` sleeps until the thread's token is set; `unpark` sets it. The token is saved, but it can't count, and `park` may wake for no reason, so always park in a loop that rechecks a condition.",
  explain: `<p><code>thread::park()</code> puts the current thread to sleep. <code>handle.thread().unpark()</code> wakes it. There's no mutex and no data: each thread has a single <b>token</b>, stored in its <code>Thread</code> handle. <code>unpark</code> sets the token. <code>park</code> uses it up and returns at once if it's set, and otherwise sleeps until someone sets it.</p>
<ul><li>The token is a flag, not a counter. Two <code>unpark</code> calls before a <code>park</code> leave one token, so only one <code>park</code> returns early.</li>
<li>Because the token is saved, a wake-up can't get lost between "check the flag" and "go to sleep". That's the race <code>Condvar</code> solves with a mutex.</li>
<li><code>park</code> may also return with no <code>unpark</code> at all (a <b>spurious wake-up</b>). So the token alone says nothing: keep the real condition in a shared variable and park in a <code>while</code> loop that rechecks it.</li></ul>
<p>Here the condition is an <code>AtomicBool</code> written with <code>Release</code> and read with <code>Acquire</code> (see <b>Acquire and Release</b>). Compare <b>Condvar: sleep until something changes</b>, which wakes "whoever is waiting on this condvar". <code>unpark</code> names one specific thread. It's the low-level tool that channels, <code>Condvar</code> and async executors are built on.</p>`,
  variants: [
    {
      id: "works", name: "Flag + loop",
      code: `use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

fn main() {
    let ready = Arc::new(AtomicBool::new(false));
    let flag = Arc::clone(&ready);
    let worker = thread::spawn(move || {
        println!("worker: parking");
        while !flag.load(Ordering::Acquire) {
            thread::park();
        }
        println!("worker: flag is set, done");
    });
    thread::sleep(Duration::from_millis(50));
    ready.store(true, Ordering::Release);
    println!("main: flag set, unparking");
    worker.thread().unpark();
    worker.join().unwrap();
    println!("main: done");
}`,
      steps: [
        S(7, [puM("run", 7, [puReady()])], [puFlag("false", 1)],
          { n: "The condition the worker waits for is a plain `AtomicBool` in an `Arc`. `park` and `unpark` don't carry any data, so the flag has to live somewhere both threads can see." }),
        S(9, [puM("run", 9, puMainVars()), puT("ready", null, puTVars())], [puFlag("false", 2), puInner("token: none")],
          { n: "`spawn` starts thread #1 and returns a `JoinHandle`. The handle can give you the thread's `Thread`, which is where its park token lives. The token starts unset." }),
        S(10, [puM("sleep", 16, puMainVars()), puT("run", 10, puTVars())], [puFlag("false", 2), puInner("token: none")],
          { time: "t = 0 ms", o: "worker: parking", n: "`main` sleeps for 50 ms, so the worker runs first." }),
        S(11, [puM("sleep", 16, puMainVars()), puT("run", 11, puTVars())], [puFlag("false", 2), puInner("token: none")],
          { time: "t = 0 ms", n: "The flag is `false`, so the worker enters the loop." }),
        S(12, [puM("sleep", 16, puMainVars()), puT("wait", 12, puTVars())], [puFlag("false", 2), puInner("token: none · parked")],
          { time: "t = 0 ms", n: "No token is set, so `park` puts the thread to sleep. It uses no CPU while it waits." }),
        S(17, [puM("run", 17, puMainVars()), puT("wait", 12, puTVars())], [puFlag("true · Release", 2), puInner("token: none · parked")],
          { time: "t = 50 ms", n: "`main` wakes up and sets the flag with `Release`. Setting a flag doesn't wake anyone: the worker is still parked." }),
        S(18, [puM("run", 18, puMainVars()), puT("wait", 12, puTVars())], [puFlag("true · Release", 2), puInner("token: none · parked")],
          { time: "t = 50 ms", o: "main: flag set, unparking" }),
        S(19, [puM("run", 19, puMainVars()), puT("ready", 12, puTVars())], [puFlag("true · Release", 2), puInner("token: set → wakes #1")],
          { time: "t = 50 ms", n: "`unpark` sets thread #1's token and wakes it. It names one exact thread, unlike `notify_one`, which wakes whoever is waiting on a condvar." }),
        S(11, [puM("block", 20, puMainVars()), puT("run", 11, puTVars())], [puFlag("true · Release", 2), puInner("token: none")],
          { time: "t = 50 ms", n: "`park` uses up the token and returns. The loop checks the flag again with `Acquire`: it's `true`, so the loop ends. If `park` had returned spuriously before line 17, the flag would still be `false` and the worker would simply park again." }),
        S(14, [puM("block", 20, puMainVars()), puT("run", 14, puTVars())], [puFlag("true · Release", 2), puInner("token: none")],
          { o: "worker: flag is set, done" }),
        S(20, [puM("run", 20, puMainVars("moved")), puT("done", null)], [puFlag("true · Release", 1), puInner("token: none", "freed")],
          { n: "The worker's closure ends and drops its `Arc`. `join` consumes the handle." }),
        S(21, [puM("run", 21, puMainVars("moved")), puT("done", null)], [puFlag("true · Release", 1), puInner("token: none", "freed")],
          { o: "main: done" }),
        S(22, [puM("done", null, [v("ready", "Arc<AtomicBool>", "dropped"), v("flag", "Arc<AtomicBool>", "moved", "moved → thread #1"), puWorker("moved")]), puT("done", null)], [puFlag("true · Release", 0, "freed"), puInner("token: none", "freed")]),
      ],
    },
    {
      id: "unpark-first", name: "Unpark first",
      code: `use std::thread;
use std::time::Duration;

fn main() {
    let worker = thread::spawn(|| {
        thread::sleep(Duration::from_millis(50));
        println!("worker: parking");
        thread::park();
        println!("worker: park returned at once");
    });
    worker.thread().unpark();
    println!("main: unparked before the worker parked");
    worker.join().unwrap();
    println!("main: done");
}`,
      err: {
        kind: "note", lines: [8, 11],
        text: `ℹ the worker doesn't sleep forever, and the program exits normally.
   main calls unpark on line 11, 50 ms before the worker parks on line 8.
   nothing is parked yet, so unpark just sets the thread's token.
   park finds the token, uses it up and returns without sleeping.
   the token is one flag, not a count: a second park here would sleep.`,
      },
      steps: [
        S(5, [puM("run", 5, [puWorker()]), puT("ready", null)], [puInner("token: none")],
          { n: "The worker will sleep 50 ms before it parks. `main` keeps the `JoinHandle`, which leads to the worker's `Thread` and its token." }),
        S(6, [puM("run", 11, [puWorker()]), puT("sleep", 6)], [puInner("token: none")],
          { time: "t = 0 ms", n: "The worker is in `thread::sleep`, which isn't parking. `main` goes straight on to `unpark`." }),
        S(11, [puM("run", 11, [puWorker()]), puT("sleep", 6)], [puInner("token: set")],
          { time: "t = 0 ms", n: "`unpark` on a thread that isn't parked has nothing to wake. It isn't thrown away: it sets the token, and the token stays set until the thread next parks." }),
        S(12, [puM("run", 12, [puWorker()]), puT("sleep", 6)], [puInner("token: set")],
          { time: "t = 0 ms", o: "main: unparked before the worker parked" }),
        S(13, [puM("block", 13, [puWorker()]), puT("sleep", 6)], [puInner("token: set")],
          { time: "t = 0 ms", n: "`main` waits in `join`." }),
        S(7, [puM("block", 13, [puWorker()]), puT("run", 7)], [puInner("token: set")],
          { time: "t = 50 ms", o: "worker: parking" }),
        S(8, [puM("block", 13, [puWorker()]), puT("run", 8)], [puInner("token: none")],
          { time: "t = 50 ms", n: "`park` finds the token set, clears it and returns at once. The wake-up sent 50 ms ago wasn't lost. That's what makes `park` safe to use: a thread can't miss an `unpark` that comes between checking a flag and parking." }),
        S(9, [puM("block", 13, [puWorker()]), puT("run", 9)], [puInner("token: none")],
          { time: "t = 50 ms", o: "worker: park returned at once", n: "The token is a flag, not a counter. Calling `unpark` twice would still leave one token, so a second `park` here would go to sleep with nobody left to wake it." }),
        S(14, [puM("run", 14, [puWorker("moved")]), puT("done", null)], [puInner("token: none", "freed")],
          { o: "main: done" }),
      ],
    },
  ],
});
}

{
}
