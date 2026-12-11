RF.category("unsafe", "Unsafe Rust", "Raw pointers, UnsafeCell and unsafe impl: what the compiler stops checking, and the promises you make instead.", "target");

{
/* ------------------------------------------------------------------ RAW POINTERS */
RF.lab({
  id: "raw-pointers", cat: "unsafe", title: "Raw pointers: *const T and *mut T",
  q: "`let p = &x as *const i32;` compiles without `unsafe`. Which line needs the `unsafe` block?",
  opts: ["The cast itself: making a raw pointer is unsafe", "Reading `*p`: dereferencing a raw pointer is unsafe", "Neither: raw pointers are just numbers, so nothing about them is unsafe"],
  ans: 1,
  why: "A raw pointer is only an address, and holding an address can't hurt anyone. Following it can: the address might be null, dangling, unaligned, or aliased by a `&mut`. The compiler can't check any of that, so `*p` is only allowed inside `unsafe`, where you promise the pointer is valid.",
  key: "Making a raw pointer is safe. Dereferencing one is `unsafe`, because the borrow checker no longer tracks it: validity and aliasing are now your job.",
  explain: `<p>Rust has two raw pointer types: <code>*const T</code> (read) and <code>*mut T</code> (read and write). You get one by casting a reference: <code>&amp;x as *const i32</code>. That line is safe. It produces an address and nothing else.</p>
<p>The <b>borrow checker does not track raw pointers</b>. Once <code>p</code> exists, nothing stops <code>x</code> from going out of scope, being moved, or being written through a <code>&amp;mut</code> while you read through <code>p</code>. So reading or writing <code>*p</code> is only allowed in an <code>unsafe</code> block, and the convention is a <code>// SAFETY:</code> comment that says why the pointer is valid at that moment.</p>
<ul><li><b>Valid</b>: it points at a live, initialized, aligned value of the right type.</li><li><b>Aliasing</b>: while you write through a <code>*mut</code>, no other reference may be reading or writing the same value.</li></ul>
<p><code>unsafe</code> doesn't turn off the borrow checker for normal references. It unlocks a small list of extra operations, and dereferencing a raw pointer is the most common one. The program prints only pointer <i>comparisons</i>, never the addresses, because real addresses change from run to run.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let x = 10;
    let mut y = 20;
    let p = &x as *const i32;
    let q = &mut y as *mut i32;
    // SAFETY: p was made from &x. x is alive and nothing writes to it.
    let a = unsafe { *p };
    println!("read through p: {a}");
    // SAFETY: q was made from &mut y. y is alive and nothing else uses y until this write is done.
    unsafe { *q += 5 };
    println!("y is now {y}");
    println!("p points at x: {}", std::ptr::eq(p, &x));
    println!("q points at y: {}", std::ptr::eq(q, &y));
}`,
      steps: [
        S(2, [f("main", [v("x", "i32", "val", "10")])], []),
        S(3, [f("main", [v("x", "i32", "val", "10"), v("y", "i32", "val", "20")])], []),
        S(4, [f("main", [v("x", "i32", "val", "10"), v("y", "i32", "val", "20"), v("p", "*const i32", "ref", "raw → x", "@x")])], [],
          { n: "Casting `&x` to `*const i32` keeps the address and drops the borrow. This line is safe: it only stores an address. From here on, the borrow checker doesn't follow `p`." }),
        S(5, [f("main", [v("x", "i32", "val", "10"), v("y", "i32", "val", "20"), v("p", "*const i32", "ref", "raw → x", "@x"), v("q", "*mut i32", "mut", "raw → y", "@y")])], [],
          { n: "Same for `&mut y as *mut i32`. The `&mut` borrow ends right away, so `y` is usable again, but `q` still holds its address. The compiler won't stop you using both." }),
        S(7, [f("main", [v("x", "i32", "val", "10"), v("y", "i32", "val", "20"), v("p", "*const i32", "ref", "raw → x", "@x"), v("q", "*mut i32", "mut", "raw → y", "@y"), v("a", "i32", "val", "10")])], [],
          { n: "Reading `*p` needs `unsafe`. The SAFETY comment states the promise: `x` is still alive and nobody is writing to it. Under that promise, the read copies 10 into `a`." }),
        S(8, [f("main", [v("x", "i32", "val", "10"), v("y", "i32", "val", "20"), v("p", "*const i32", "ref", "raw → x", "@x"), v("q", "*mut i32", "mut", "raw → y", "@y"), v("a", "i32", "val", "10")])], [],
          { o: "read through p: 10" }),
        S(10, [f("main", [v("x", "i32", "val", "10"), v("y", "i32", "val", "25"), v("p", "*const i32", "ref", "raw → x", "@x"), v("q", "*mut i32", "mut", "raw → y", "@y"), v("a", "i32", "val", "10")])], [],
          { n: "Writing through `q` also needs `unsafe`. `y` goes from 20 to 25. It's sound because no reference to `y` is in use during the write." }),
        S(11, [f("main", [v("x", "i32", "val", "10"), v("y", "i32", "val", "25"), v("p", "*const i32", "ref", "raw → x", "@x"), v("q", "*mut i32", "mut", "raw → y", "@y"), v("a", "i32", "val", "10")])], [],
          { o: "y is now 25", n: "Reading `y` directly shows the write. `q` and `y` are the same 4 bytes." }),
        S(12, [f("main", [v("x", "i32", "val", "10"), v("y", "i32", "val", "25"), v("p", "*const i32", "ref", "raw → x", "@x"), v("q", "*mut i32", "mut", "raw → y", "@y"), v("a", "i32", "val", "10")])], [],
          { o: "p points at x: true", n: "`std::ptr::eq` compares addresses without reading through them, so it's safe. We print the comparison, not the address, which changes every run." }),
        S(13, [f("main", [v("x", "i32", "val", "10"), v("y", "i32", "val", "25"), v("p", "*const i32", "ref", "raw → x", "@x"), v("q", "*mut i32", "mut", "raw → y", "@y"), v("a", "i32", "val", "10")])], [],
          { o: "q points at y: true" }),
        S(14, [f("main", [v("x", "i32", "dropped"), v("y", "i32", "dropped"), v("p", "*const i32", "end"), v("q", "*mut i32", "end"), v("a", "i32", "dropped")])], [],
          { n: "Everything is popped. Raw pointers have no destructor: dropping `p` and `q` frees nothing and checks nothing." }),
      ],
    },
    {
      id: "broken", name: "No unsafe",
      code: `fn main() {
    let x = 10;
    let p = &x as *const i32;
    let a = *p;
    println!("read through p: {a}");
}`,
      err: {
        kind: "compile", lines: [4],
        text: `error[E0133]: dereference of raw pointer is unsafe and requires unsafe function or block
 --> src/main.rs:4:13
  |
4 |     let a = *p;
  |             ^^ dereference of raw pointer
  |
  = note: raw pointers may be null, dangling or unaligned; they can violate aliasing rules and cause data races: all of these are undefined behavior`,
      },
      steps: [
        S(2, [f("main", [v("x", "i32", "val", "10")])], []),
        S(3, [f("main", [v("x", "i32", "val", "10"), v("p", "*const i32", "ref", "raw → x", "@x")])], [],
          { n: "Making `p` is fine. No error here: an address on its own can't cause harm." }),
        S(4, [f("main", [v("x", "i32", "val", "10"), v("p", "*const i32", "bad", "deref outside unsafe", "@x")])], [],
          { n: "Following the address is the risky part. rustc can't prove `p` is valid, so it refuses `*p` outside `unsafe`. Wrap it as `unsafe { *p }` and add a SAFETY comment saying why `x` is still alive." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ SPLIT_AT_MUT */
RF.lab({
  id: "split-at-mut", cat: "unsafe", title: "split_at_mut: two &mut from one slice",
  q: "`&mut v[..2]` and `&mut v[2..]` never overlap. Can you hold both at once?",
  opts: ["Yes, the borrow checker sees the ranges don't overlap", "Not with plain indexing: both borrow all of `v` mutably. A function built on `unsafe` can split it safely", "Only if `v` is an array instead of a `Vec`"],
  ans: 1,
  why: "`v[..2]` calls `index_mut(&mut v, ..)`, so the borrow checker sees two `&mut v`, not two ranges. It doesn't reason about index values. `split_at_mut` uses raw pointers to build two non-overlapping slices, checks `mid <= len` itself, and returns them with safe types.",
  key: "Some correct code is beyond what the borrow checker can prove. A small `unsafe` block, wrapped in a safe function that checks its own preconditions, fills the gap.",
  explain: `<p>In the <b>Broken</b> variant, both lines borrow <code>v</code> mutably, and the first borrow is still used on line 5. The borrow checker tracks <i>which variable</i> is borrowed, not which elements, so it reports E0499 even though <code>[0, 2)</code> and <code>[2, 4)</code> are disjoint.</p>
<p>The <b>Works</b> variant writes <code>split_at_mut</code> by hand. <code>as_mut_ptr</code> gives a <code>*mut i32</code> to the first element, <code>ptr.add(mid)</code> moves it 2 elements along, and <code>std::slice::from_raw_parts_mut</code> turns pointer + length back into a <code>&amp;mut [i32]</code>. Watch the <b>Memory</b> tab: <code>a</code> and <code>b</code> point into the same heap buffer at offsets 0 and 2.</p>
<ul><li>The <code>assert!(mid &lt;= len)</code> is what makes it sound. Without it, <code>split_at_mut(&amp;mut v, 9)</code> would build a slice past the end of the buffer.</li><li>The signature ties both halves to the input's lifetime, so callers get full borrow checking on <code>a</code> and <code>b</code>.</li></ul>
<p>This is the main pattern of <code>unsafe</code> Rust: a few lines of unchecked code behind a <b>safe API</b> that no caller can misuse. You don't need to write this one: the standard library has <code>slice::split_at_mut</code>, and rustc's error even suggests it.</p>`,
  variants: [
    {
      id: "broken", name: "Safe attempt",
      code: `fn main() {
    let mut v = vec![1, 2, 3, 4];
    let a = &mut v[..2];
    let b = &mut v[2..];
    a[0] = 10;
    b[0] = 30;
    println!("{v:?}");
}`,
      err: {
        kind: "compile", lines: [4],
        text: `error[E0499]: cannot borrow \`v\` as mutable more than once at a time
 --> src/main.rs:4:18
  |
3 |     let a = &mut v[..2];
  |                  - first mutable borrow occurs here
4 |     let b = &mut v[2..];
  |                  ^ second mutable borrow occurs here
5 |     a[0] = 10;
  |     ---- first borrow later used here
  |
  = help: use \`.split_at_mut(position)\` to obtain two mutable non-overlapping sub-slices`,
      },
      steps: [
        S(2, [f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4")]),
        S(3, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("a", "&mut [i32]", "mut", "v[0..2]", "h1")])], [hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4")],
          { n: "`&mut v[..2]` is `index_mut(&mut v, ..2)`. To the borrow checker this is an exclusive borrow of all of `v`, and `a` keeps it alive." }),
        S(4, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("a", "&mut [i32]", "mut", "v[0..2]", "h1"), v("b", "&mut [i32]", "bad", "second &mut v", "h1")])], [hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4")],
          { n: "A second `&mut v` while `a` is still live. The halves don't overlap, but rustc doesn't compare index ranges: two exclusive borrows of one variable is E0499." }),
        S(5, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("a", "&mut [i32]", "mut", "v[0..2]", "h1"), v("b", "&mut [i32]", "bad", "second &mut v", "h1")])], [hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4")],
          { n: "This use of `a` is what keeps the first borrow alive across line 4." }),
      ],
    },
    {
      id: "works", name: "Unsafe inside",
      code: `fn split_at_mut(s: &mut [i32], mid: usize) -> (&mut [i32], &mut [i32]) {
    let len = s.len();
    assert!(mid <= len);
    let ptr = s.as_mut_ptr();
    // SAFETY: mid <= len, so [0, mid) and [mid, len) both lie inside \`s\`
    // and don't overlap. Both halves borrow \`s\`, so they can't outlive it.
    unsafe {
        (
            std::slice::from_raw_parts_mut(ptr, mid),
            std::slice::from_raw_parts_mut(ptr.add(mid), len - mid),
        )
    }
}

fn main() {
    let mut v = vec![1, 2, 3, 4];
    let (a, b) = split_at_mut(&mut v, 2);
    a[0] = 10;
    b[0] = 30;
    println!("a = {a:?}, b = {b:?}");
    println!("{v:?}");
}`,
      steps: [
        S(16, [f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4")]),
        S(2, [f("split_at_mut", [v("s", "&mut [i32]", "mut", "ptr+0, len 4", "h1"), v("mid", "usize", "val", "2"), v("len", "usize", "val", "4")]), f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4")],
          { n: "`s` is a fat pointer to the whole buffer: address plus length 4." }),
        S(3, [f("split_at_mut", [v("s", "&mut [i32]", "mut", "ptr+0, len 4", "h1"), v("mid", "usize", "val", "2"), v("len", "usize", "val", "4")]), f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4")],
          { n: "`2 <= 4`, so the assert passes. This check is the precondition the `unsafe` block relies on. A bad `mid` panics here instead of reading past the buffer." }),
        S(4, [f("split_at_mut", [v("s", "&mut [i32]", "mut", "ptr+0, len 4", "h1"), v("mid", "usize", "val", "2"), v("len", "usize", "val", "4"), v("ptr", "*mut i32", "mut", "raw, offset 0", "h1")]), f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4")],
          { n: "`as_mut_ptr` is safe: it just returns the address of element 0 as a `*mut i32`. The borrow checker stops following it." }),
        S(9, [f("split_at_mut", [v("s", "&mut [i32]", "mut", "ptr+0, len 4", "h1"), v("mid", "usize", "val", "2"), v("len", "usize", "val", "4"), v("ptr", "*mut i32", "mut", "raw, offset 0", "h1")]), f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4")],
          { n: "`from_raw_parts_mut(ptr, 2)` makes a `&mut [i32]` covering elements 0 and 1. It's `unsafe` because rustc can't check that the pointer and length describe real, unaliased memory." }),
        S(10, [f("split_at_mut", [v("s", "&mut [i32]", "mut", "ptr+0, len 4", "h1"), v("mid", "usize", "val", "2"), v("len", "usize", "val", "4"), v("ptr", "*mut i32", "mut", "raw, offset 0", "h1")]), f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4")],
          { n: "`ptr.add(2)` moves 2 elements (8 bytes) along. The second slice covers elements 2 and 3. The two ranges touch but share no element." }),
        S(17, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("a", "&mut [i32]", "mut", "ptr+0, len 2", "h1"), v("b", "&mut [i32]", "mut", "ptr+2, len 2", "h1")])], [hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4")],
          { n: "Two `&mut` slices into the same buffer, at offsets 0 and 2. Outside the function these are ordinary references: both borrow `v` and the borrow checker enforces that from here on." }),
        S(18, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("a", "&mut [i32]", "mut", "ptr+0, len 2", "h1"), v("b", "&mut [i32]", "mut", "ptr+2, len 2", "h1")])], [hp("h1", "[i32; 4]", "[10, 2, 3, 4]", "len 4 · cap 4")],
          { n: "`a[0]` is element 0 of the buffer." }),
        S(19, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("a", "&mut [i32]", "mut", "ptr+0, len 2", "h1"), v("b", "&mut [i32]", "mut", "ptr+2, len 2", "h1")])], [hp("h1", "[i32; 4]", "[10, 2, 30, 4]", "len 4 · cap 4")],
          { n: "`b[0]` is element 2 of the buffer, because `b` starts 2 elements in." }),
        S(20, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("a", "&mut [i32]", "mut", "ptr+0, len 2", "h1"), v("b", "&mut [i32]", "mut", "ptr+2, len 2", "h1")])], [hp("h1", "[i32; 4]", "[10, 2, 30, 4]", "len 4 · cap 4")],
          { o: "a = [10, 2], b = [30, 4]", n: "Last use of `a` and `b`. Their borrows of `v` end here." }),
        S(21, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("a", "&mut [i32]", "end"), v("b", "&mut [i32]", "end")])], [hp("h1", "[i32; 4]", "[10, 2, 30, 4]", "len 4 · cap 4")],
          { o: "[10, 2, 30, 4]", n: "`v` is usable again and shows both writes." }),
        S(22, [f("main", [v("v", "Vec<i32>", "dropped"), v("a", "&mut [i32]", "end"), v("b", "&mut [i32]", "end")])], [hp("h1", "[i32; 4]", "[10, 2, 30, 4]", "len 4 · cap 4", "freed")],
          { n: "`v` drops and frees its buffer once. The slices never owned anything." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ UNSAFECELL */
RF.lab({
  id: "unsafecell", cat: "unsafe", title: "UnsafeCell: the only way to mutate through &",
  q: "Inside a `&self` method, could you write to a field by casting `&self.v` to `*mut i32` and writing through it?",
  opts: ["Yes, that's how `Cell` works", "It compiles, but it's undefined behaviour: the compiler assumes data behind `&` never changes unless it's inside an `UnsafeCell`", "No, casting `&T` to `*mut T` is a compile error"],
  ans: 1,
  why: "The cast compiles, and the write needs only an `unsafe` block. But the optimizer assumes memory behind a `&` reference is frozen, and may cache or reorder reads based on that. Writing anyway breaks the assumption. `UnsafeCell<T>` is the one type that tells the compiler: this memory may change behind `&`.",
  key: "Mutating through `&` is only legal inside an `UnsafeCell`. `Cell`, `RefCell`, `Mutex` and atomics are all safe wrappers around it.",
  explain: `<p>A <code>&amp;T</code> is a promise that the <code>T</code> won't change while the reference lives. The compiler relies on it: it can keep a value in a register, or skip a re-read, because nothing can have written to it. So casting <code>&amp;self.v as *const i32 as *mut i32</code> and writing through it is <b>undefined behaviour</b>, even though it compiles and may seem to work. This lab doesn't run that code. The <b>Broken</b> variant shows the honest version, a plain assignment through <code>&amp;self</code>, which rustc rejects with E0594.</p>
<p><code>UnsafeCell&lt;T&gt;</code> is the single exception the compiler knows about. Data inside it may change behind a shared reference, and <code>.get()</code> hands you a <code>*mut T</code> to do it. Reading and writing through that pointer is still <code>unsafe</code>: you must make sure no <code>&amp;T</code> into the cell is alive during a write, and that no other thread races with you.</p>
<p><code>MyCell</code> keeps those promises the same way <code>Cell</code> does (see the <b>Cell: copy in, copy out</b> lab): it never hands out a reference to its contents, only copies, and <code>UnsafeCell</code> makes it <code>!Sync</code> so it can't be shared across threads.</p>
<ul><li><code>Cell</code>: copy in, copy out. <code>RefCell</code>: a runtime borrow counter. <code>Mutex</code>/<code>RwLock</code>: a lock. Atomics: CPU instructions. Each one is an <code>UnsafeCell</code> plus a rule that makes it safe.</li></ul>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::cell::UnsafeCell;

struct MyCell<T: Copy> {
    v: UnsafeCell<T>,
}

impl<T: Copy> MyCell<T> {
    fn new(x: T) -> Self {
        MyCell { v: UnsafeCell::new(x) }
    }
    fn get(&self) -> T {
        // SAFETY: MyCell is !Sync, so only this thread can reach v, and
        // we never hand out a reference into v, so no &T is alive here.
        unsafe { *self.v.get() }
    }
    fn set(&self, x: T) {
        // SAFETY: same reasons as get: one thread, no reference into v.
        unsafe { *self.v.get() = x }
    }
}

fn main() {
    let c = MyCell::new(5);
    let a = &c;
    let b = &c;
    a.set(a.get() + 1);
    b.set(b.get() * 10);
    println!("{}", c.get());
}`,
      steps: [
        S(23, [f("main", [v("c", "MyCell<i32>", "own", "MyCell(5)")])], [],
          { n: "`UnsafeCell<i32>` has the same size and layout as `i32`: 4 bytes on the stack, no heap, no flag. The difference is only in what the compiler is allowed to assume." }),
        S(24, [f("main", [v("c", "MyCell<i32>", "own", "MyCell(5)"), v("a", "&MyCell<i32>", "ref", null, "@c")])], []),
        S(25, [f("main", [v("c", "MyCell<i32>", "own", "MyCell(5)"), v("a", "&MyCell<i32>", "ref", null, "@c"), v("b", "&MyCell<i32>", "ref", null, "@c")])], [],
          { n: "Two shared references to `c`. Neither is `&mut`, yet both will be able to change it." }),
        S(14, [f("get", [v("self", "&MyCell<i32>", "ref", null, "@main.c"), v("self.v.get()", "*mut i32", "mut", "raw → c.v", "@main.c")]), f("main", [v("c", "MyCell<i32>", "own", "MyCell(5)"), v("a", "&MyCell<i32>", "ref", null, "@main.c"), v("b", "&MyCell<i32>", "ref", null, "@main.c")])], [],
          { n: "`self.v.get()` turns `&UnsafeCell<i32>` into a `*mut i32`. Reading through it copies 5 out. No reference into the cell survives the call." }),
        S(18, [f("set", [v("self", "&MyCell<i32>", "ref", null, "@main.c"), v("x", "i32", "val", "6"), v("self.v.get()", "*mut i32", "mut", "raw → c.v", "@main.c")]), f("main", [v("c", "MyCell<i32>", "own", "MyCell(6)"), v("a", "&MyCell<i32>", "ref", null, "@main.c"), v("b", "&MyCell<i32>", "ref", null, "@main.c")])], [],
          { n: "`set` takes `&self` too, and writes 6 through the raw pointer. This is legal only because the memory is inside an `UnsafeCell`, and sound because nobody holds a `&i32` into it." }),
        S(27, [f("main", [v("c", "MyCell<i32>", "own", "MyCell(60)"), v("a", "&MyCell<i32>", "ref", null, "@c"), v("b", "&MyCell<i32>", "ref", null, "@c")])], [],
          { n: "Same through `b`: copy 6 out, multiply, write 60 in. This is exactly what `Cell::get` and `Cell::set` do inside the standard library." }),
        S(28, [f("main", [v("c", "MyCell<i32>", "own", "MyCell(60)"), v("a", "&MyCell<i32>", "end"), v("b", "&MyCell<i32>", "end")])], [], { o: "60" }),
        S(29, [f("main", [v("c", "MyCell<i32>", "dropped"), v("a", "&MyCell<i32>", "end"), v("b", "&MyCell<i32>", "end")])], [],
          { n: "`c` is popped off the stack." }),
      ],
    },
    {
      id: "broken", name: "No UnsafeCell",
      code: `struct MyCell {
    v: i32,
}

impl MyCell {
    fn set(&self, x: i32) {
        self.v = x;
    }
}

fn main() {
    let c = MyCell { v: 5 };
    c.set(6);
    println!("{}", c.v);
}`,
      err: {
        kind: "compile", lines: [7],
        text: `error[E0594]: cannot assign to \`self.v\`, which is behind a \`&\` reference
 --> src/main.rs:7:9
  |
7 |         self.v = x;
  |         ^^^^^^^^^^ \`self\` is a \`&\` reference, so it cannot be written to
  |
help: consider changing this to be a mutable reference
  |
6 |     fn set(&mut self, x: i32) {
  |             +++`,
      },
      steps: [
        S(12, [f("main", [v("c", "MyCell", "own", "MyCell { v: 5 }")])], []),
        S(7, [f("set", [v("self", "&MyCell", "bad", "write via &", "@main.c"), v("x", "i32", "val", "6")]), f("main", [v("c", "MyCell", "own", "MyCell { v: 5 }")])], [],
          { n: "A plain `i32` field behind `&self` is frozen, so rustc rejects the write. Casting `&self.v` to `*mut i32` and writing would compile, but it's undefined behaviour: the compiler may assume `v` never changed. Wrap the field in `UnsafeCell` instead." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ send-sync */
const ssT = (i, st, l, vars = []) => f(`thread #${i}`, vars, { st, l });
const ssM = (st, l, vars = []) => f("main", vars, { st, l });
const ssBuf = (s = "own", val = "ptr · len 4") => v("buf", "Buf", s, val, s === "own" || s === "bad" ? "h1" : undefined);
const ssHeap = (s = "live") => [hp("h1", "[u8; 4]", "[10, 20, 30, 40]", "from Box::into_raw · owned by Buf", s)];
const SS_WORKS = `use std::{ptr, slice, thread};

struct Buf {
    ptr: *mut u8,
    len: usize,
}

// SAFETY: Buf is the only owner of its allocation. No other copy of
// ptr exists, so moving a Buf to another thread moves sole access.
unsafe impl Send for Buf {}

impl Buf {
    fn new(bytes: Box<[u8]>) -> Buf {
        let len = bytes.len();
        Buf { ptr: Box::into_raw(bytes) as *mut u8, len }
    }
    fn sum(&self) -> u32 {
        // SAFETY: ptr points to len bytes that Buf owns and keeps alive.
        let bytes = unsafe { slice::from_raw_parts(self.ptr, self.len) };
        bytes.iter().map(|&b| b as u32).sum()
    }
}

impl Drop for Buf {
    fn drop(&mut self) {
        // SAFETY: ptr and len came from Box::into_raw, and drop runs once.
        drop(unsafe { Box::from_raw(ptr::slice_from_raw_parts_mut(self.ptr, self.len)) });
        println!("freed {} bytes", self.len);
    }
}

fn main() {
    let buf = Buf::new(Box::new([10, 20, 30, 40]));
    let t = thread::spawn(move || println!("sum = {}", buf.sum()));
    t.join().unwrap();
    println!("joined");
}`;
const SS_BROKEN = SS_WORKS.replace(`// SAFETY: Buf is the only owner of its allocation. No other copy of
// ptr exists, so moving a Buf to another thread moves sole access.
unsafe impl Send for Buf {}

`, "");
RF.lab({
  id: "unsafe-send", cat: "unsafe", kind: "threads", title: "Send and Sync: unsafe impl",
  q: "`struct Buf { ptr: *mut u8, len: usize }` owns a heap buffer through a raw pointer. Can you move a `Buf` into `thread::spawn`?",
  opts: ["Yes: it's a plain struct with two fields, so it's `Send`", "No, not until you write `unsafe impl Send for Buf {}` and promise it's safe", "No, and there is no way to send a raw pointer to another thread"],
  ans: 1,
  why: "`Send` is an auto trait: a struct is `Send` only if all its fields are. Raw pointers are deliberately not `Send`, because the compiler can't tell whether another copy of the pointer exists. `Buf` knows it's the only owner, so it can opt back in with `unsafe impl Send`.",
  key: "`Send` and `Sync` are derived from the fields. A raw pointer switches them off. `unsafe impl Send` switches `Send` back on, and the `// SAFETY:` comment records why that is true.",
  explain: `<p><b>Send</b>: a value of the type can be moved to another thread. <b>Sync</b>: a <code>&amp;T</code> can be shared between threads, so <code>T: Sync</code> exactly when <code>&amp;T: Send</code>.</p>
<p>Both are <b>auto traits</b>. The compiler implements them for your struct when every field has them, which is why <code>String</code>, <code>Vec&lt;i32&gt;</code> and most of your own types never need any of this. The <b>Send: Rc vs Arc</b> lab shows a type that opts out on purpose. A raw pointer <code>*mut u8</code> is neither <code>Send</code> nor <code>Sync</code>, so one raw field switches both off for <code>Buf</code>.</p>
<p><code>unsafe impl Send for Buf {}</code> is a promise the compiler can't check. It's true here because <code>Buf</code> came from <code>Box::into_raw</code>, nobody else holds the pointer, and <code>Drop</code> frees it exactly once, on whichever thread owns the <code>Buf</code> at the end. Write that reasoning in a <code>// SAFETY:</code> comment above every <code>unsafe</code> block and <code>unsafe impl</code>.</p>
<p>The <b>Broken</b> variant leaves out the impl, and <code>spawn</code>'s <code>F: Send</code> bound rejects the closure with E0277.</p>`,
  variants: [
    {
      id: "works", name: "unsafe impl Send",
      code: SS_WORKS,
      steps: [
        S(33, [ssM("run", 33, [ssBuf()])], ssHeap(),
          { n: "`Box::new` puts 4 bytes on the heap. `Buf::new` calls `Box::into_raw`, which gives up the `Box` and returns a raw pointer. From here the compiler tracks nothing: `Buf`'s `Drop` has to free those bytes." }),
        S(34, [ssM("block", 35, [ssBuf("moved", "moved → #1")]), ssT(1, "run", 34, [ssBuf()])], ssHeap(),
          { n: "`spawn` needs a `Send` closure, and this one owns a `Buf`. By the field rule `Buf` wouldn't be `Send`: `len: usize` is, `ptr: *mut u8` isn't. Line 10 overrides that rule, so `spawn` accepts it. `main` waits in `join()`." }),
        S(19, [ssM("block", 35, [ssBuf("moved", "moved → #1")]), ssT(1, "run", 19, [ssBuf(), v("bytes", "&[u8]", "ref", null, "h1")])], ssHeap(),
          { n: "Inside the thread, `sum` rebuilds a slice from `ptr` and `len`. The compiler can't check that the pointer is valid, so this needs `unsafe`, and the `// SAFETY:` comment says why it holds." }),
        S(34, [ssM("block", 35, [ssBuf("moved", "moved → #1")]), ssT(1, "run", 34, [ssBuf()])], ssHeap(),
          { o: "sum = 100", n: "10 + 20 + 30 + 40 = 100." }),
        S(28, [ssM("block", 35, [ssBuf("moved", "moved → #1")]), ssT(1, "run", 28, [ssBuf("dropped", "in Drop")])], ssHeap("freed"),
          { o: "freed 4 bytes", n: "The closure ends, so `buf` is dropped on thread `#1`. `Drop` turns the pointer back into a `Box` with `Box::from_raw` and drops it, which frees the 4 bytes. Only one thread frees them, because only one thread owns the `Buf`." }),
        S(35, [ssM("run", 35, [ssBuf("moved", "moved → #1")]), ssT(1, "done", null)], ssHeap("freed"),
          { n: "Thread `#1` has finished, so `join()` returns." }),
        S(36, [ssM("run", 36, [ssBuf("moved", "moved → #1")]), ssT(1, "done", null)], ssHeap("freed"), { o: "joined" }),
        S(37, [ssM("done", null, [ssBuf("moved", "moved → #1")]), ssT(1, "done", null)], ssHeap("freed"),
          { n: "`buf` was moved away, so `main` has nothing to drop. The buffer was freed once, on the thread that owned it last." }),
      ],
    },
    {
      id: "broken", name: "No impl",
      code: SS_BROKEN,
      err: {
        kind: "compile", lines: [30],
        text: `error[E0277]: \`*mut u8\` cannot be sent between threads safely
   --> src/main.rs:30:27
    |
 30 |     let t = thread::spawn(move || println!("sum = {}", buf.sum()));
    |             ------------- -------^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
    |             |             |
    |             |             \`*mut u8\` cannot be sent between threads safely
    |             |             within this \`{closure@src/main.rs:30:27: 30:34}\`
    |             required by a bound introduced by this call
    |
    = help: within \`{closure@src/main.rs:30:27: 30:34}\`, the trait \`Send\` is not implemented for \`*mut u8\`
note: required because it appears within the type \`Buf\`
   --> src/main.rs:3:8
    |
  3 | struct Buf {
    |        ^^^
note: required because it's used within this closure
note: required by a bound in \`spawn\``,
      },
      steps: [
        S(29, [ssM("run", 29, [ssBuf()])], ssHeap(),
          { n: "Same `Buf` as before: 4 heap bytes reached through a raw pointer." }),
        S(30, [ssM("run", 30, [ssBuf("bad", "send to #1?")]), ssT(1, "pending", null)], ssHeap(),
          { n: "`spawn` needs the closure to be `Send`, so `Buf` must be. The compiler checks the fields: `usize` is `Send`, `*mut u8` isn't. It can't know that no other copy of the pointer exists, so it refuses. You know it, and `unsafe impl Send` is how you say so." }),
      ],
    },
  ],
});
}
