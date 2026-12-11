RF.track("concurrency", "Concurrency bugs", "Programs that hang, deadlock, lose updates or don't compile across threads and tasks. Make them finish with the right result.");

RF.challenge({
  id: "conc-channel-never-closes",
  track: "concurrency",
  title: "The receiver loop that never ends",
  level: "easy",
  lab: "channels",
  prompt: `<p>Three worker threads each send one number into a channel, and <code>main</code> adds up everything it receives. The workers finish almost instantly, yet the program never prints anything.</p>
<p>Make it finish and print <code>total = 60</code>. Keep the <code>for</code> loop over the receiver; don't count messages by hand.</p>`,
  starter: `use std::sync::mpsc;
use std::thread;

fn main() {
    let (tx, rx) = mpsc::channel();

    for id in 1..=3u32 {
        let tx = tx.clone();
        thread::spawn(move || {
            tx.send(id * 10).unwrap();
        });
    }

    let mut total = 0;
    for value in rx {
        total += value;
    }
    println!("total = {}", total);
}
`,
  solution: `use std::sync::mpsc;
use std::thread;

fn main() {
    let (tx, rx) = mpsc::channel();

    for id in 1..=3u32 {
        let tx = tx.clone();
        thread::spawn(move || {
            tx.send(id * 10).unwrap();
        });
    }
    drop(tx);

    let mut total = 0;
    for value in rx {
        total += value;
    }
    println!("total = {}", total);
}
`,
  expect: { stdout: "total = 60" },
  rules: [
    { require: "thread::spawn", msg: "The values are still sent from spawned threads" },
    { require: "for\\s+\\w+\\s+in\\s+&?rx\\b", msg: "Keep the for loop over the receiver" },
    { forbid: "\\.recv\\(|\\.take\\(", msg: "Don't stop after a fixed number of messages" },
  ],
  noWarnings: true,
  hints: [
    "A for loop over a Receiver stops only when the channel is closed.",
    "The channel closes when every Sender has been dropped. Count the Senders: one per worker, plus one more.",
    "The original tx in main is still alive while main waits. Drop it once the workers have their clones.",
  ],
});

RF.challenge({
  id: "conc-thread-borrows-local",
  track: "concurrency",
  title: "A thread that borrows a local vector",
  level: "easy",
  lab: "move-closure",
  prompt: `<p>A spawned thread finds the largest reading, and <code>main</code> prints how many readings there were together with that peak. The program doesn't compile: the closure borrows <code>readings</code>, and rustc can't prove the vector outlives the thread.</p>
<p>Make it compile and print <code>5 readings, peak 9</code>. The peak must still be computed on another thread.</p>`,
  starter: `use std::thread;

fn main() {
    let readings = vec![3, 8, 1, 9, 4];

    let handle = thread::spawn(|| {
        readings.iter().max().copied().unwrap_or(0)
    });

    let peak = handle.join().unwrap();
    println!("{} readings, peak {}", readings.len(), peak);
}
`,
  solution: `use std::thread;

fn main() {
    let readings = vec![3, 8, 1, 9, 4];
    let count = readings.len();

    let handle = thread::spawn(move || {
        readings.iter().max().copied().unwrap_or(0)
    });

    let peak = handle.join().unwrap();
    println!("{} readings, peak {}", count, peak);
}
`,
  expect: { stdout: "5 readings, peak 9" },
  rules: [
    { require: "thread::(spawn|scope)", msg: "The peak is still computed on a spawned thread" },
    { forbid: "\\bunsafe\\b|static\\s+mut", msg: "No unsafe code or static mut" },
  ],
  noWarnings: true,
  hints: [
    "thread::spawn needs a closure that owns everything it uses ('static), because the thread might outlive main's locals.",
    "Adding move hands the vector to the thread, but then main can no longer call readings.len() afterwards.",
    "Either take the length before moving the vector in, or use thread::scope so the thread may borrow it.",
  ],
});

RF.challenge({
  id: "conc-rc-counter",
  track: "concurrency",
  title: "An Rc counter shared by four threads",
  level: "medium",
  lab: "arc-mutex",
  prompt: `<p>Four threads each record 1000 hits on a shared counter, then <code>main</code> prints the total. The starter uses <code>Rc&lt;RefCell&lt;u32&gt;&gt;</code>, which rustc refuses to send to another thread.</p>
<p>Make it print <code>hits = 4000</code> every time. Keep the four spawned threads, and use a thread-safe type instead of <code>Rc</code> and <code>RefCell</code>.</p>`,
  starter: `use std::cell::RefCell;
use std::rc::Rc;
use std::thread;

fn main() {
    let hits = Rc::new(RefCell::new(0u32));
    let mut handles = Vec::new();

    for _ in 0..4 {
        let hits = Rc::clone(&hits);
        handles.push(thread::spawn(move || {
            for _ in 0..1000 {
                *hits.borrow_mut() += 1;
            }
        }));
    }

    for h in handles {
        h.join().unwrap();
    }
    println!("hits = {}", hits.borrow());
}
`,
  solution: `use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let hits = Arc::new(Mutex::new(0u32));
    let mut handles = Vec::new();

    for _ in 0..4 {
        let hits = Arc::clone(&hits);
        handles.push(thread::spawn(move || {
            for _ in 0..1000 {
                *hits.lock().unwrap() += 1;
            }
        }));
    }

    for h in handles {
        h.join().unwrap();
    }
    println!("hits = {}", hits.lock().unwrap());
}
`,
  expect: { stdout: "hits = 4000" },
  rules: [
    { require: "thread::spawn", msg: "Keep the spawned threads" },
    { forbid: "\\bRc\\b|RefCell", msg: "Replace Rc and RefCell with thread-safe types" },
    { forbid: "\\bunsafe\\b|static\\s+mut", msg: "No unsafe code or static mut" },
  ],
  noWarnings: true,
  hints: [
    "Rc's reference count isn't updated atomically, so Rc is not Send. RefCell's borrow flag has the same problem (not Sync).",
    "Arc is the thread-safe Rc. For the interior mutability you need a lock or an atomic.",
    "Use Arc<Mutex<u32>> and lock() inside the loop, or Arc<AtomicU32> with fetch_add.",
  ],
});

RF.challenge({
  id: "conc-while-let-guard",
  track: "concurrency",
  title: "A job queue that locks itself out",
  level: "medium",
  lab: "deadlock",
  prompt: `<p>A queue of jobs sits behind a <code>Mutex</code>. The loop pops a job; an even job is split, pushing half of it back onto the queue, and an odd job is finished. The program hangs (or aborts) as soon as the first even job tries to push.</p>
<p>Make it print exactly:</p>
<pre>processed 8 jobs
finished: [5, 7, 3]</pre>
<p>Keep the queue inside the <code>Mutex</code>.</p>`,
  starter: `use std::sync::Mutex;

fn main() {
    let queue = Mutex::new(vec![12u32, 7, 40]);
    let mut processed = 0;
    let mut finished = Vec::new();

    while let Some(job) = queue.lock().unwrap().pop() {
        processed += 1;
        if job % 2 == 0 {
            queue.lock().unwrap().push(job / 2);
        } else {
            finished.push(job);
        }
    }

    println!("processed {} jobs", processed);
    println!("finished: {:?}", finished);
}
`,
  solution: `use std::sync::Mutex;

fn main() {
    let queue = Mutex::new(vec![12u32, 7, 40]);
    let mut processed = 0;
    let mut finished = Vec::new();

    loop {
        let next = queue.lock().unwrap().pop();
        let Some(job) = next else { break };
        processed += 1;
        if job % 2 == 0 {
            queue.lock().unwrap().push(job / 2);
        } else {
            finished.push(job);
        }
    }

    println!("processed {} jobs", processed);
    println!("finished: {:?}", finished);
}
`,
  expect: { stdout: "processed 8 jobs\nfinished: [5, 7, 3]" },
  rules: [
    { require: "Mutex::new", msg: "Keep the queue in a Mutex" },
    { forbid: "try_lock|into_inner|get_mut", msg: "Lock the queue with lock(), and release the guard in time" },
  ],
  noWarnings: true,
  hints: [
    "A std Mutex is not reentrant: locking it again on the same thread while a guard is alive never succeeds.",
    "Temporaries in a while let condition, like the MutexGuard from queue.lock(), live until the end of the loop body.",
    "Pop into a local variable in its own statement, so the guard is dropped at the semicolon, then match on that variable.",
  ],
});

RF.challenge({
  id: "conc-guard-across-await",
  track: "concurrency",
  title: "A MutexGuard held across .await",
  level: "medium",
  lab: "mutex-await",
  prompt: `<p>Three tokio tasks each write two entries to a shared log, pausing briefly between the writes. <code>tokio::spawn</code> rejects the task: its future holds a <code>std::sync::MutexGuard</code> across an <code>.await</code>, so it isn't <code>Send</code>.</p>
<p>Make it compile and print the sorted log, <code>[1, 2, 3, 10, 20, 30]</code>. Keep the <code>tokio::spawn</code> calls and the sleep between the two writes.</p>`,
  starter: `use std::sync::{Arc, Mutex};
use std::time::Duration;

async fn record(log: Arc<Mutex<Vec<u32>>>, id: u32) {
    let mut entries = log.lock().unwrap();
    entries.push(id);
    tokio::time::sleep(Duration::from_millis(10)).await;
    entries.push(id * 10);
}

#[tokio::main]
async fn main() {
    let log = Arc::new(Mutex::new(Vec::new()));
    let mut handles = Vec::new();
    for id in 1..=3 {
        handles.push(tokio::spawn(record(Arc::clone(&log), id)));
    }
    for h in handles {
        h.await.unwrap();
    }
    let mut entries = log.lock().unwrap().clone();
    entries.sort();
    println!("{:?}", entries);
}
`,
  solution: `use std::sync::{Arc, Mutex};
use std::time::Duration;

async fn record(log: Arc<Mutex<Vec<u32>>>, id: u32) {
    {
        let mut entries = log.lock().unwrap();
        entries.push(id);
    }
    tokio::time::sleep(Duration::from_millis(10)).await;
    log.lock().unwrap().push(id * 10);
}

#[tokio::main]
async fn main() {
    let log = Arc::new(Mutex::new(Vec::new()));
    let mut handles = Vec::new();
    for id in 1..=3 {
        handles.push(tokio::spawn(record(Arc::clone(&log), id)));
    }
    for h in handles {
        h.await.unwrap();
    }
    let mut entries = log.lock().unwrap().clone();
    entries.sort();
    println!("{:?}", entries);
}
`,
  expect: { stdout: "[1, 2, 3, 10, 20, 30]" },
  rules: [
    { require: "tokio::spawn", msg: "Keep the tasks on tokio::spawn" },
    { require: "sleep\\s*\\(", msg: "Keep the sleep between the two writes" },
    { forbid: "std::thread::sleep|thread::sleep", msg: "Don't block the runtime with a thread sleep" },
  ],
  noWarnings: true,
  hints: [
    "A task spawned with tokio::spawn may move between worker threads at every .await, so everything alive across an .await must be Send.",
    "std::sync::MutexGuard is not Send. The guard named entries is still alive when the sleep is awaited.",
    "Lock, push and release the guard before the sleep, then lock again for the second push. (tokio::sync::Mutex also works.)",
  ],
});

RF.challenge({
  id: "conc-transfer-deadlock",
  track: "concurrency",
  title: "Two transfers that wait on each other",
  level: "hard",
  lab: "deadlock",
  prompt: `<p>Two threads move money between the same two accounts in opposite directions: thread A sends 10 from account 1 to account 2 five times, thread B sends 3 from account 2 to account 1 five times. <code>transfer</code> locks both balances, with a short delay in between to simulate work. The program deadlocks.</p>
<p>Fix <code>transfer</code> so any pair of transfers can run at the same time without deadlocking, and print:</p>
<pre>account 1: 65
account 2: 135
total: 200</pre>
<p>Keep both threads running at the same time, keep the delay, and don't change how the threads call <code>transfer</code>.</p>`,
  starter: `use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

struct Account {
    id: u32,
    balance: Mutex<i64>,
}

fn transfer(from: &Account, to: &Account, amount: i64) {
    let mut src = from.balance.lock().unwrap();
    thread::sleep(Duration::from_millis(5));
    let mut dst = to.balance.lock().unwrap();
    *src -= amount;
    *dst += amount;
}

fn main() {
    let a = Arc::new(Account { id: 1, balance: Mutex::new(100) });
    let b = Arc::new(Account { id: 2, balance: Mutex::new(100) });

    let (a1, b1) = (Arc::clone(&a), Arc::clone(&b));
    let t1 = thread::spawn(move || for _ in 0..5 { transfer(&a1, &b1, 10) });
    let (a2, b2) = (Arc::clone(&a), Arc::clone(&b));
    let t2 = thread::spawn(move || for _ in 0..5 { transfer(&b2, &a2, 3) });
    t1.join().unwrap();
    t2.join().unwrap();

    let (x, y) = (*a.balance.lock().unwrap(), *b.balance.lock().unwrap());
    println!("account {}: {}", a.id, x);
    println!("account {}: {}", b.id, y);
    println!("total: {}", x + y);
}
`,
  solution: `use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

struct Account {
    id: u32,
    balance: Mutex<i64>,
}

fn transfer(from: &Account, to: &Account, amount: i64) {
    let (first, second) = if from.id < to.id { (from, to) } else { (to, from) };
    let mut g1 = first.balance.lock().unwrap();
    thread::sleep(Duration::from_millis(5));
    let mut g2 = second.balance.lock().unwrap();
    let (src, dst) = if from.id < to.id { (&mut *g1, &mut *g2) } else { (&mut *g2, &mut *g1) };
    *src -= amount;
    *dst += amount;
}

fn main() {
    let a = Arc::new(Account { id: 1, balance: Mutex::new(100) });
    let b = Arc::new(Account { id: 2, balance: Mutex::new(100) });

    let (a1, b1) = (Arc::clone(&a), Arc::clone(&b));
    let t1 = thread::spawn(move || for _ in 0..5 { transfer(&a1, &b1, 10) });
    let (a2, b2) = (Arc::clone(&a), Arc::clone(&b));
    let t2 = thread::spawn(move || for _ in 0..5 { transfer(&b2, &a2, 3) });
    t1.join().unwrap();
    t2.join().unwrap();

    let (x, y) = (*a.balance.lock().unwrap(), *b.balance.lock().unwrap());
    println!("account {}: {}", a.id, x);
    println!("account {}: {}", b.id, y);
    println!("total: {}", x + y);
}
`,
  expect: { stdout: "account 1: 65\naccount 2: 135\ntotal: 200" },
  rules: [
    { require: "transfer\\(\\s*&\\w+\\s*,\\s*&\\w+\\s*,\\s*10\\s*\\)", msg: "Thread A still transfers 10" },
    { require: "transfer\\(\\s*&\\w+\\s*,\\s*&\\w+\\s*,\\s*3\\s*\\)", msg: "Thread B still transfers 3" },
    { require: "thread::sleep\\(", msg: "Keep the delay inside transfer" },
    { forbid: "\\.join\\(\\)[\\s\\S]*thread::spawn", msg: "Run both threads at the same time; don't join one before spawning the other" },
    { forbid: "\\bunsafe\\b|static\\s+mut", msg: "No unsafe code or static mut" },
  ],
  noWarnings: true,
  hints: [
    "Thread A holds account 1 and waits for account 2; thread B holds account 2 and waits for account 1. Neither can continue.",
    "The deadlock disappears if every thread acquires the two locks in the same global order, whichever direction the money moves.",
    "Each Account has an id: always lock the lower id first, then apply the debit and credit to the correct guards.",
  ],
});
