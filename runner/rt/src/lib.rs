//! rustfn-rt: tracing, drop-in replacements for parts of `std::thread` and
//! `std::sync`, plus a tracking global allocator.
//!
//! The runner rewrites `std::thread` → `rustfn_rt::thread` and
//! `std::sync` → `rustfn_rt::sync` without changing any line numbers, renames
//! the user's `fn main` and wraps it in [`run`]. Every instrumented call uses
//! `#[track_caller]`, so recorded events carry the user's real source line.
//!
//! Events go into a fixed, preallocated ring of atomics (recording never
//! allocates) and are written as JSON to `$RUSTFN_TRACE` when `main` returns,
//! panics, or the watchdog (`$RUSTFN_TIMEOUT_MS`) fires.

use std::cell::Cell;
use std::fmt::Write as _;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, AtomicUsize, Ordering::*};
use std::sync::OnceLock;
use std::time::{Duration, Instant};

/// Event kinds. Field meaning: `line` (call site), `a`, `b`.
pub mod ev {
    pub const ALLOC: u64 = 1; // a = ptr, b = size
    pub const FREE: u64 = 2; // a = ptr, b = size
    pub const SPAWN: u64 = 3; // a = child thread id
    pub const START: u64 = 4; // thread began running its closure
    pub const END: u64 = 5; // a = 1 if the closure panicked
    pub const JOIN_WAIT: u64 = 6; // a = target thread id
    pub const JOIN_DONE: u64 = 7; // a = target thread id
    pub const SLEEP: u64 = 8; // a = duration in ns
    pub const WAKE: u64 = 9;
    pub const LOCK_WAIT: u64 = 10; // a = mutex id (lock was contended)
    pub const LOCK_ACQ: u64 = 11; // a = mutex id
    pub const UNLOCK: u64 = 12; // a = mutex id
    pub const SEND: u64 = 13; // a = channel id
    pub const RECV_WAIT: u64 = 14; // a = channel id (queue was empty)
    pub const RECV_DONE: u64 = 15; // a = channel id
    pub const RECV_CLOSED: u64 = 16; // a = channel id
    pub const SENDER_NEW: u64 = 17; // a = channel id
    pub const SENDER_DROP: u64 = 18; // a = channel id
    pub const MAIN_START: u64 = 19;
    pub const MAIN_END: u64 = 20;
    pub const PANIC: u64 = 21; // main panicked
}

const CAP: usize = 1 << 17;
const MAIN_TID: u32 = 0;
const WATCHDOG_TID: u32 = 0xFF_FFF0;
const ANON_BASE: u32 = 1000;

struct Slot {
    meta: AtomicU64, // kind << 56 | tid << 32 | line ; 0 = empty
    t: AtomicU64,
    a: AtomicU64,
    b: AtomicU64,
}
impl Slot {
    const fn new() -> Self {
        Slot { meta: AtomicU64::new(0), t: AtomicU64::new(0), a: AtomicU64::new(0), b: AtomicU64::new(0) }
    }
}

static SLOTS: [Slot; CAP] = [const { Slot::new() }; CAP];
static NEXT: AtomicUsize = AtomicUsize::new(0);
static DROPPED: AtomicU64 = AtomicU64::new(0);
static ENABLED: AtomicBool = AtomicBool::new(false);
static DUMPED: AtomicBool = AtomicBool::new(false);
static NEXT_TID: AtomicU32 = AtomicU32::new(1);
static NEXT_ANON: AtomicU32 = AtomicU32::new(ANON_BASE);
static NEXT_OBJ: AtomicU32 = AtomicU32::new(1);
static BASE: OnceLock<Instant> = OnceLock::new();

thread_local! {
    static TID: Cell<u32> = const { Cell::new(u32::MAX) };
    static BUSY: Cell<bool> = const { Cell::new(false) };
}

fn set_tid(id: u32) {
    let _ = TID.try_with(|c| c.set(id));
}

fn tid() -> u32 {
    TID.try_with(|c| {
        let v = c.get();
        if v == u32::MAX {
            let n = NEXT_ANON.fetch_add(1, Relaxed);
            c.set(n);
            n
        } else {
            v
        }
    })
    .unwrap_or(0xFF_FFFF)
}

fn now() -> u64 {
    BASE.get().map(|b| b.elapsed().as_nanos() as u64).unwrap_or(0)
}

fn next_obj() -> u32 {
    NEXT_OBJ.fetch_add(1, Relaxed)
}

/// Record one event. Never allocates; safe to call from the allocator.
fn record(kind: u64, line: u32, a: u64, b: u64) {
    if !ENABLED.load(Relaxed) {
        return;
    }
    let reentered = BUSY.try_with(|c| c.replace(true)).unwrap_or(true);
    if reentered {
        return;
    }
    let i = NEXT.fetch_add(1, Relaxed);
    if i < CAP {
        let s = &SLOTS[i];
        s.t.store(now(), Relaxed);
        s.a.store(a, Relaxed);
        s.b.store(b, Relaxed);
        let meta = (kind << 56) | ((tid() as u64 & 0xFF_FFFF) << 32) | line as u64;
        s.meta.store(meta, Release);
    } else {
        DROPPED.fetch_add(1, Relaxed);
    }
    let _ = BUSY.try_with(|c| c.set(false));
}

#[track_caller]
fn caller_line() -> u32 {
    std::panic::Location::caller().line()
}

fn dump(reason: &str) {
    if DUMPED.swap(true, SeqCst) {
        return;
    }
    let end = now();
    ENABLED.store(false, SeqCst);
    let Ok(path) = std::env::var("RUSTFN_TRACE") else { return };
    let n = NEXT.load(SeqCst).min(CAP);
    let mut out = String::with_capacity(n * 40 + 128);
    let _ = write!(out, "{{\"reason\":\"{reason}\",\"end_ns\":{end},\"dropped\":{},\"events\":[", DROPPED.load(SeqCst));
    let mut first = true;
    for s in SLOTS.iter().take(n) {
        let meta = s.meta.load(Acquire);
        if meta == 0 {
            continue;
        }
        let kind = meta >> 56;
        let tid = (meta >> 32) & 0xFF_FFFF;
        let line = meta & 0xFFFF_FFFF;
        if !first {
            out.push(',');
        }
        first = false;
        let _ = write!(out, "[{kind},{tid},{},{line},{},{}]", s.t.load(Relaxed), s.a.load(Relaxed), s.b.load(Relaxed));
    }
    out.push_str("]}");
    let _ = std::fs::write(path, out);
}

/// Entry point used by the instrumented build in place of the user's `main`.
pub fn run<T: std::process::Termination>(user_main: fn() -> T) -> std::process::ExitCode {
    let _ = BASE.set(Instant::now());
    set_tid(MAIN_TID);
    let ms: u64 = std::env::var("RUSTFN_TIMEOUT_MS").ok().and_then(|s| s.parse().ok()).unwrap_or(3000);
    let _ = std::thread::Builder::new().name("rustfn-watchdog".into()).spawn(move || {
        set_tid(WATCHDOG_TID);
        std::thread::sleep(Duration::from_millis(ms));
        dump("timeout");
        std::process::exit(124);
    });
    ENABLED.store(true, SeqCst);
    record(ev::MAIN_START, 0, 0, 0);
    match std::panic::catch_unwind(user_main) {
        Ok(v) => {
            record(ev::MAIN_END, 0, 0, 0);
            dump("exit");
            v.report()
        }
        Err(e) => {
            record(ev::PANIC, 0, 0, 0);
            dump("panic");
            std::panic::resume_unwind(e)
        }
    }
}

/* ------------------------------------------------------------------ allocator */
pub mod alloc {
    use super::{ev, record};
    use std::alloc::{GlobalAlloc, Layout, System};

    /// Global allocator that records every allocation and free.
    pub struct Tracker;

    unsafe impl GlobalAlloc for Tracker {
        unsafe fn alloc(&self, l: Layout) -> *mut u8 {
            let p = System.alloc(l);
            if !p.is_null() {
                record(ev::ALLOC, 0, p as u64, l.size() as u64);
            }
            p
        }
        unsafe fn alloc_zeroed(&self, l: Layout) -> *mut u8 {
            let p = System.alloc_zeroed(l);
            if !p.is_null() {
                record(ev::ALLOC, 0, p as u64, l.size() as u64);
            }
            p
        }
        unsafe fn dealloc(&self, p: *mut u8, l: Layout) {
            record(ev::FREE, 0, p as u64, l.size() as u64);
            System.dealloc(p, l)
        }
        unsafe fn realloc(&self, p: *mut u8, l: Layout, new: usize) -> *mut u8 {
            let np = System.realloc(p, l, new);
            if !np.is_null() {
                record(ev::FREE, 0, p as u64, l.size() as u64);
                record(ev::ALLOC, 0, np as u64, new as u64);
            }
            np
        }
    }
}

/* ------------------------------------------------------------------ thread */
pub mod thread {
    use super::{caller_line, ev, record, set_tid, NEXT_TID};
    use std::fmt;
    use std::panic::{catch_unwind, resume_unwind, AssertUnwindSafe};
    use std::sync::atomic::Ordering::Relaxed;
    use std::time::Duration;

    pub use std::thread::{
        available_parallelism, current, panicking, park, park_timeout, scope, yield_now, AccessError, Builder,
        LocalKey, Result, Scope, ScopedJoinHandle, Thread, ThreadId,
    };

    #[track_caller]
    pub fn spawn<F, T>(f: F) -> JoinHandle<T>
    where
        F: FnOnce() -> T + Send + 'static,
        T: Send + 'static,
    {
        let line = caller_line();
        let id = NEXT_TID.fetch_add(1, Relaxed);
        record(ev::SPAWN, line, id as u64, 0);
        let inner = std::thread::spawn(move || {
            set_tid(id);
            record(ev::START, line, 0, 0);
            let r = catch_unwind(AssertUnwindSafe(f));
            record(ev::END, 0, r.is_err() as u64, 0);
            match r {
                Ok(v) => v,
                Err(e) => resume_unwind(e),
            }
        });
        JoinHandle { inner, id }
    }

    pub struct JoinHandle<T> {
        inner: std::thread::JoinHandle<T>,
        id: u32,
    }

    impl<T> JoinHandle<T> {
        #[track_caller]
        pub fn join(self) -> Result<T> {
            let line = caller_line();
            record(ev::JOIN_WAIT, line, self.id as u64, 0);
            let r = self.inner.join();
            record(ev::JOIN_DONE, line, self.id as u64, 0);
            r
        }
        pub fn thread(&self) -> &Thread {
            self.inner.thread()
        }
        pub fn is_finished(&self) -> bool {
            self.inner.is_finished()
        }
    }

    impl<T> fmt::Debug for JoinHandle<T> {
        fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
            f.debug_struct("JoinHandle").finish_non_exhaustive()
        }
    }

    #[track_caller]
    pub fn sleep(d: Duration) {
        let line = caller_line();
        record(ev::SLEEP, line, d.as_nanos() as u64, 0);
        std::thread::sleep(d);
        record(ev::WAKE, line, 0, 0);
    }
}

/* ------------------------------------------------------------------ sync */
pub mod sync {
    use super::{caller_line, ev, next_obj, record};
    use std::fmt;
    use std::ops::{Deref, DerefMut};
    use std::sync::atomic::{AtomicU32, Ordering::*};

    pub use std::sync::{
        atomic, Arc, Barrier, BarrierWaitResult, Condvar, LazyLock, LockResult, Once, OnceLock, OnceState, PoisonError,
        RwLock, RwLockReadGuard, RwLockWriteGuard, TryLockError, TryLockResult, WaitTimeoutResult, Weak,
    };

    pub struct Mutex<T: ?Sized> {
        id: AtomicU32,
        inner: std::sync::Mutex<T>,
    }

    impl<T> Mutex<T> {
        pub const fn new(t: T) -> Self {
            Mutex { id: AtomicU32::new(0), inner: std::sync::Mutex::new(t) }
        }
        pub fn into_inner(self) -> LockResult<T> {
            self.inner.into_inner()
        }
    }

    impl<T: ?Sized> Mutex<T> {
        fn id(&self) -> u32 {
            let v = self.id.load(Relaxed);
            if v != 0 {
                return v;
            }
            let n = next_obj();
            match self.id.compare_exchange(0, n, AcqRel, Acquire) {
                Ok(_) => n,
                Err(cur) => cur,
            }
        }

        #[track_caller]
        pub fn lock(&self) -> LockResult<MutexGuard<'_, T>> {
            let line = caller_line();
            let id = self.id();
            let r = match self.inner.try_lock() {
                Ok(g) => Ok(g),
                Err(TryLockError::Poisoned(p)) => Err(p),
                Err(TryLockError::WouldBlock) => {
                    record(ev::LOCK_WAIT, line, id as u64, 0);
                    self.inner.lock()
                }
            };
            record(ev::LOCK_ACQ, line, id as u64, 0);
            match r {
                Ok(g) => Ok(MutexGuard { g, id }),
                Err(p) => Err(PoisonError::new(MutexGuard { g: p.into_inner(), id })),
            }
        }

        #[track_caller]
        pub fn try_lock(&self) -> TryLockResult<MutexGuard<'_, T>> {
            let line = caller_line();
            let id = self.id();
            match self.inner.try_lock() {
                Ok(g) => {
                    record(ev::LOCK_ACQ, line, id as u64, 0);
                    Ok(MutexGuard { g, id })
                }
                Err(TryLockError::WouldBlock) => Err(TryLockError::WouldBlock),
                Err(TryLockError::Poisoned(p)) => {
                    record(ev::LOCK_ACQ, line, id as u64, 0);
                    Err(TryLockError::Poisoned(PoisonError::new(MutexGuard { g: p.into_inner(), id })))
                }
            }
        }

        pub fn get_mut(&mut self) -> LockResult<&mut T> {
            self.inner.get_mut()
        }
        pub fn is_poisoned(&self) -> bool {
            self.inner.is_poisoned()
        }
        pub fn clear_poison(&self) {
            self.inner.clear_poison()
        }
    }

    impl<T: Default> Default for Mutex<T> {
        fn default() -> Self {
            Mutex::new(T::default())
        }
    }
    impl<T> From<T> for Mutex<T> {
        fn from(t: T) -> Self {
            Mutex::new(t)
        }
    }
    impl<T: ?Sized + fmt::Debug> fmt::Debug for Mutex<T> {
        fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
            self.inner.fmt(f)
        }
    }

    pub struct MutexGuard<'a, T: ?Sized + 'a> {
        g: std::sync::MutexGuard<'a, T>,
        id: u32,
    }
    impl<T: ?Sized> Deref for MutexGuard<'_, T> {
        type Target = T;
        fn deref(&self) -> &T {
            &self.g
        }
    }
    impl<T: ?Sized> DerefMut for MutexGuard<'_, T> {
        fn deref_mut(&mut self) -> &mut T {
            &mut self.g
        }
    }
    impl<T: ?Sized> Drop for MutexGuard<'_, T> {
        fn drop(&mut self) {
            record(ev::UNLOCK, 0, self.id as u64, 0);
        }
    }
    impl<T: ?Sized + fmt::Debug> fmt::Debug for MutexGuard<'_, T> {
        fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
            (**self).fmt(f)
        }
    }
    impl<T: ?Sized + fmt::Display> fmt::Display for MutexGuard<'_, T> {
        fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
            (**self).fmt(f)
        }
    }

    pub mod mpsc {
        use super::super::{caller_line, ev, next_obj, record};
        use std::fmt;
        use std::time::Duration;

        pub use std::sync::mpsc::{
            sync_channel, RecvError, RecvTimeoutError, SendError, SyncSender, TryIter, TryRecvError, TrySendError,
        };

        #[track_caller]
        pub fn channel<T>() -> (Sender<T>, Receiver<T>) {
            let line = caller_line();
            let id = next_obj();
            let (s, r) = std::sync::mpsc::channel();
            record(ev::SENDER_NEW, line, id as u64, 0);
            (Sender { s, id }, Receiver { r, id })
        }

        pub struct Sender<T> {
            s: std::sync::mpsc::Sender<T>,
            id: u32,
        }
        impl<T> Sender<T> {
            #[track_caller]
            pub fn send(&self, t: T) -> Result<(), SendError<T>> {
                record(ev::SEND, caller_line(), self.id as u64, 0);
                self.s.send(t)
            }
        }
        impl<T> Clone for Sender<T> {
            #[track_caller]
            fn clone(&self) -> Self {
                record(ev::SENDER_NEW, caller_line(), self.id as u64, 0);
                Sender { s: self.s.clone(), id: self.id }
            }
        }
        impl<T> Drop for Sender<T> {
            fn drop(&mut self) {
                record(ev::SENDER_DROP, 0, self.id as u64, 0);
            }
        }
        impl<T> fmt::Debug for Sender<T> {
            fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                f.debug_struct("Sender").finish_non_exhaustive()
            }
        }

        pub struct Receiver<T> {
            r: std::sync::mpsc::Receiver<T>,
            id: u32,
        }

        fn recv_traced<T>(r: &std::sync::mpsc::Receiver<T>, id: u32, line: u32) -> Result<T, RecvError> {
            let res = match r.try_recv() {
                Ok(v) => Ok(v),
                Err(TryRecvError::Disconnected) => Err(RecvError),
                Err(TryRecvError::Empty) => {
                    record(ev::RECV_WAIT, line, id as u64, 0);
                    r.recv()
                }
            };
            record(if res.is_ok() { ev::RECV_DONE } else { ev::RECV_CLOSED }, line, id as u64, 0);
            res
        }

        impl<T> Receiver<T> {
            #[track_caller]
            pub fn recv(&self) -> Result<T, RecvError> {
                recv_traced(&self.r, self.id, caller_line())
            }
            pub fn try_recv(&self) -> Result<T, TryRecvError> {
                self.r.try_recv()
            }
            pub fn recv_timeout(&self, d: Duration) -> Result<T, RecvTimeoutError> {
                self.r.recv_timeout(d)
            }
            pub fn iter(&self) -> Iter<'_, T> {
                Iter { rx: self }
            }
            pub fn try_iter(&self) -> TryIter<'_, T> {
                self.r.try_iter()
            }
        }
        impl<T> fmt::Debug for Receiver<T> {
            fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                f.debug_struct("Receiver").finish_non_exhaustive()
            }
        }

        pub struct Iter<'a, T> {
            rx: &'a Receiver<T>,
        }
        impl<T> Iterator for Iter<'_, T> {
            type Item = T;
            #[track_caller]
            fn next(&mut self) -> Option<T> {
                recv_traced(&self.rx.r, self.rx.id, caller_line()).ok()
            }
        }
        pub struct IntoIter<T> {
            rx: Receiver<T>,
        }
        impl<T> Iterator for IntoIter<T> {
            type Item = T;
            #[track_caller]
            fn next(&mut self) -> Option<T> {
                recv_traced(&self.rx.r, self.rx.id, caller_line()).ok()
            }
        }
        impl<T> IntoIterator for Receiver<T> {
            type Item = T;
            type IntoIter = IntoIter<T>;
            fn into_iter(self) -> IntoIter<T> {
                IntoIter { rx: self }
            }
        }
        impl<'a, T> IntoIterator for &'a Receiver<T> {
            type Item = T;
            type IntoIter = Iter<'a, T>;
            fn into_iter(self) -> Iter<'a, T> {
                self.iter()
            }
        }
    }
}
