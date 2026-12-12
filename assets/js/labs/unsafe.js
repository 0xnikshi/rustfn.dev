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
      // audit: a and b are two &mut into one buffer on purpose: the halves don't overlap
      audit: { skip: ["aliasing"] },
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
  opts: ["Yes, that's how `Cell` works", "Some casts get past the compiler, but it's undefined behaviour: the compiler assumes data behind `&` never changes unless it's inside an `UnsafeCell`", "No, any cast from `&T` to `*mut T` is a compile error"],
  ans: 1,
  why: "Going through `*const i32` gets the cast past the type checker, and rustc's deny-by-default `invalid_reference_casting` lint only catches the obvious forms of the write. Whatever compiles is still undefined behaviour: the optimizer assumes memory behind a `&` reference is frozen, and may cache or reorder reads based on that. Writing anyway breaks the assumption. `UnsafeCell<T>` is the one type that tells the compiler: this memory may change behind `&`.",
  key: "Mutating through `&` is only legal inside an `UnsafeCell`. `Cell`, `RefCell`, `Mutex` and atomics are all safe wrappers around it.",
  explain: `<p>A <code>&amp;T</code> is a promise that the <code>T</code> won't change while the reference lives. The compiler relies on it: it can keep a value in a register, or skip a re-read, because nothing can have written to it. So writing through a pointer made from <code>&amp;self.v</code> is <b>undefined behaviour</b>. rustc's deny-by-default <code>invalid_reference_casting</code> lint rejects the obvious form, <code>*(&amp;self.v as *const i32 as *mut i32) = x</code>, but some less direct casts get past the compiler and may even seem to work. This lab doesn't run that code. The <b>Broken</b> variant shows the honest version, a plain assignment through <code>&amp;self</code>, which rustc rejects with E0594.</p>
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
        S(27, [f("main", [v("c", "MyCell<i32>", "own", "MyCell(60)"), v("a", "&MyCell<i32>", "end"), v("b", "&MyCell<i32>", "ref", null, "@c")])], [],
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
          { n: "A plain `i32` field behind `&self` is frozen, so rustc rejects the write. Some casts from `&self.v` to `*mut i32` get past the compiler, but writing through a pointer made from `&` is undefined behaviour: the compiler may assume `v` never changed. rustc's `invalid_reference_casting` lint rejects the obvious forms. Wrap the field in `UnsafeCell` instead." }),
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

{
/* ------------------------------------------------------------------ EXTERN C */
const ecBuf = (s = "live") => hp("h1", "[u8; 7]", "f e r r i s \\0", "CString · 6 chars + NUL", s);

RF.lab({
  id: "extern-c", cat: "unsafe", title: "Calling C: extern \"C\" and CString",
  q: "C's `strlen` is declared in an `extern \"C\"` block, and you pass it a valid `CString`. Do you still need `unsafe` to call it?",
  opts: ["No: the pointer comes from a `CString`, so the compiler knows it's valid", "Yes: every function in an `extern` block is unsafe to call, because rustc can't check what C does with the pointer", "Only on edition 2024"],
  ans: 1,
  why: "rustc never sees C's source. It only has the signature you wrote, and it can't check that the signature is right, that the pointer is still alive, or that the string ends in a NUL byte. So every call to a foreign function is `unsafe`, and the `// SAFETY:` comment says why this call is fine.",
  key: "Foreign functions are always `unsafe` to call. `CString` gives you a NUL-terminated heap buffer for C, and it must outlive every pointer you hand out with `as_ptr()`.",
  explain: `<p>An <code>extern "C"</code> block declares functions that live in another library and use the C calling convention. <code>strlen</code> and <code>abs</code> come from the C standard library, which Rust programs link by default, so no build script is needed. Types come from <code>std::ffi</code>: <code>c_char</code> and <code>c_int</code> match the platform's C types.</p>
<p>C strings end with a 0 byte and have no length. Rust's <code>&amp;str</code> has a length and no terminator. <code>CString::new("ferris")</code> copies the bytes into a new heap buffer and adds the <code>\\0</code>: 7 bytes for 6 characters. It fails if the input already contains a 0 byte. <code>.as_ptr()</code> gives C a <code>*const c_char</code> to that buffer, and <code>CStr::from_ptr</code> goes the other way, reading up to the NUL.</p>
<ul><li><b>Every call is <code>unsafe</code></b>. rustc trusts the signature you wrote and can't see what C does. Calling outside <code>unsafe</code> is E0133 (<b>No unsafe</b> variant).</li><li><b>The classic bug</b>: <code>CString::new("hi").unwrap().as_ptr()</code>. The <code>CString</code> is a temporary, dropped at the end of the statement, so the pointer dangles at once. rustc warns (<b>Dangling</b> variant). The fix is to bind the <code>CString</code> to a variable that outlives the pointer, as <code>name</code> does.</li><li>Edition 2024 writes the block as <code>unsafe extern "C" { .. }</code>, to make clear that you vouch for the signatures. These labs use edition 2021, where plain <code>extern</code> is fine.</li></ul>
<p>Raw pointers themselves are covered in <b>Raw pointers: *const T and *mut T</b>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::ffi::{c_char, c_int, CStr, CString};

extern "C" {
    fn strlen(s: *const c_char) -> usize;
    fn abs(x: c_int) -> c_int;
}

fn main() {
    let name = CString::new("ferris").unwrap();
    println!("bytes: {:?}", name.as_bytes_with_nul());
    let p = name.as_ptr();
    // SAFETY: p points into \`name\`, which is alive and ends in a NUL byte.
    let n = unsafe { strlen(p) };
    println!("strlen: {n}");
    // SAFETY: abs takes a plain int. -42 is not INT_MIN, so it can't overflow.
    let a = unsafe { abs(-42) };
    println!("abs: {a}");
    // SAFETY: p is still valid and NUL-terminated, and \`name\` outlives \`back\`.
    let back = unsafe { CStr::from_ptr(p) };
    println!("back in Rust: {}", back.to_str().unwrap());
}`,
      steps: [
        S(9, [f("main", [v("name", "CString", "own", null, "h1")])], [ecBuf()],
          { n: "`CString::new` copies `\"ferris\"` to the heap and appends a 0 byte. 6 characters, 7 bytes. It returns a `Result` because a string with a 0 byte inside can't be a C string." }),
        S(10, [f("main", [v("name", "CString", "own", null, "h1")])], [ecBuf()],
          { o: "bytes: [102, 101, 114, 114, 105, 115, 0]", n: "The trailing `0` is the NUL terminator. That's how C finds the end." }),
        S(11, [f("main", [v("name", "CString", "own", null, "h1"), v("p", "*const c_char", "ref", "raw → buffer", "h1")])], [ecBuf()],
          { n: "`as_ptr()` is safe: it just returns the buffer's address. `name` still owns the buffer, and the borrow checker doesn't track `p`." }),
        S(13, [f("strlen (C)", [v("s", "*const c_char", "ref", "raw → buffer", "h1")]), f("main", [v("name", "CString", "own", null, "h1"), v("p", "*const c_char", "ref", "raw → buffer", "h1"), v("n", "usize", "uninit")])], [ecBuf()],
          { n: "Calling into C needs `unsafe`. C's `strlen` walks the bytes until it hits the 0. If the buffer were freed or had no NUL, it would read past the end, and rustc can't check either." }),
        S(14, [f("main", [v("name", "CString", "own", null, "h1"), v("p", "*const c_char", "ref", "raw → buffer", "h1"), v("n", "usize", "val", "6")])], [ecBuf()],
          { o: "strlen: 6", n: "6: `strlen` doesn't count the terminator." }),
        S(16, [f("main", [v("name", "CString", "own", null, "h1"), v("p", "*const c_char", "ref", "raw → buffer", "h1"), v("n", "usize", "val", "6"), v("a", "c_int", "val", "42")])], [ecBuf()],
          { n: "`abs` takes no pointers, but it's still `unsafe` to call: every foreign function is. The SAFETY comment notes the one way C's `abs` can misbehave: `abs(INT_MIN)` overflows." }),
        S(17, [f("main", [v("name", "CString", "own", null, "h1"), v("p", "*const c_char", "ref", "raw → buffer", "h1"), v("n", "usize", "val", "6"), v("a", "c_int", "val", "42")])], [ecBuf()],
          { o: "abs: 42" }),
        S(19, [f("main", [v("name", "CString", "own", null, "h1"), v("p", "*const c_char", "ref", "raw → buffer", "h1"), v("n", "usize", "val", "6"), v("a", "c_int", "val", "42"), v("back", "&CStr", "ref", null, "h1")])], [ecBuf()],
          { n: "`CStr::from_ptr` is the way back: it scans for the NUL and gives a borrowed `&CStr`. No copy. It's `unsafe` for the same reason as `strlen`, and the returned reference must not outlive `name`." }),
        S(20, [f("main", [v("name", "CString", "own", null, "h1"), v("p", "*const c_char", "ref", "raw → buffer", "h1"), v("n", "usize", "val", "6"), v("a", "c_int", "val", "42"), v("back", "&CStr", "ref", null, "h1")])], [ecBuf()],
          { o: "back in Rust: ferris", n: "`to_str()` checks the bytes are UTF-8 and returns a `&str` without the NUL." }),
        S(21, [f("main", [v("name", "CString", "dropped"), v("p", "*const c_char", "end"), v("n", "usize", "dropped"), v("a", "c_int", "dropped"), v("back", "&CStr", "end")])], [ecBuf("freed")],
          { n: "`name` drops and frees the buffer. `p` and `back` were last used before this, so nothing dangles while in use." }),
      ],
    },
    {
      id: "dangling", name: "Dangling",
      code: `use std::ffi::CString;

fn main() {
    let p = CString::new("hi").unwrap().as_ptr();
    println!("p is null: {}", p.is_null());
}`,
      err: {
        kind: "warn", lines: [4],
        text: `warning: this creates a dangling pointer because temporary \`CString\` is dropped at end of statement
 --> src/main.rs:4:41
  |
4 |     let p = CString::new("hi").unwrap().as_ptr();
  |             --------------------------- ^^^^^^ pointer created here
  |             |
  |             this \`CString\` is dropped at end of statement
  |
  = help: bind the \`CString\` to a variable such that it outlives the pointer returned by \`as_ptr\`
  = note: a dangling pointer is safe, but dereferencing one is undefined behavior
  = note: \`#[warn(dangling_pointers_from_temporaries)]\` on by default`,
      },
      steps: [
        S(4, [f("main", [v("(temp)", "CString", "own", null, "h1"), v("p", "*const c_char", "ref", "raw → buffer", "h1")])], [hp("h1", "[u8; 3]", "h i \\0", "CString · 2 chars + NUL")],
          { n: "The `CString` is never bound to a variable. It's a temporary, and it lives only until the end of this statement. `as_ptr()` takes its address." }),
        S(4, [f("main", [v("(temp)", "CString", "dropped"), v("p", "*const c_char", "bad", "dangling", "h1")])], [hp("h1", "[u8; 3]", "h i \\0", "CString · 2 chars + NUL", "freed")],
          { n: "At the `;` the temporary drops and frees its buffer. `p` already points at freed memory. Passing it to `strlen` would be undefined behaviour. rustc's `dangling_pointers_from_temporaries` lint warns here." }),
        S(5, [f("main", [v("p", "*const c_char", "bad", "dangling", "h1")])], [hp("h1", "[u8; 3]", "h i \\0", "CString · 2 chars + NUL", "freed")],
          { o: "p is null: false", n: "`is_null` only looks at the address, so it's safe, and the address isn't null. A dangling pointer looks exactly like a good one. Fix: `let name = CString::new(\"hi\").unwrap(); let p = name.as_ptr();`" }),
        S(6, [f("main", [v("p", "*const c_char", "end")])], [hp("h1", "[u8; 3]", "h i \\0", "CString · 2 chars + NUL", "freed")]),
      ],
    },
    {
      id: "broken", name: "No unsafe",
      code: `use std::ffi::{c_char, CString};

extern "C" {
    fn strlen(s: *const c_char) -> usize;
}

fn main() {
    let name = CString::new("ferris").unwrap();
    let n = strlen(name.as_ptr());
    println!("strlen: {n}");
}`,
      err: {
        kind: "compile", lines: [9],
        text: `error[E0133]: call to unsafe function \`strlen\` is unsafe and requires unsafe function or block
 --> src/main.rs:9:13
  |
9 |     let n = strlen(name.as_ptr());
  |             ^^^^^^^^^^^^^^^^^^^^^ call to unsafe function
  |
  = note: consult the function's documentation for information on how to avoid undefined behavior`,
      },
      steps: [
        S(8, [f("main", [v("name", "CString", "own", null, "h1")])], [ecBuf()]),
        S(9, [f("main", [v("name", "CString", "own", null, "h1"), v("n", "usize", "bad", "call outside unsafe")])], [ecBuf()],
          { n: "`name.as_ptr()` is fine, and the pointer is valid. But rustc can't know that `strlen` only reads up to the NUL, or that the signature on line 4 matches the real C function. Every foreign function is `unsafe` to call: wrap it in `unsafe { .. }` with a SAFETY comment." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ MaybeUninit */
const muTag = (id, word, s = "live") => hp(id, "String buf", `"${word}"`, `len ${word.length} · owned by a Tag`, s);
const muSlot = (i, word) => word ? v(`slots[${i}]`, "MaybeUninit<Tag>", "own", `init: Tag("${word}")`, `h${i + 1}`) : v(`slots[${i}]`, "MaybeUninit<Tag>", "uninit", "uninit · 24 bytes");
const muSlots = (n) => [0, 1, 2].map((i) => muSlot(i, i < n ? ["red", "green", "blue"][i] : null));
const muLoop = (i) => [v("i", "usize", "val", `${i}`), v("word", "&str", "ref", `"${["red", "green", "blue"][i]}"`)];
const muHeap = (n, s = "live") => [0, 1, 2].slice(0, n).map((i) => muTag(`h${i + 1}`, ["red", "green", "blue"][i], s));
const muTop = `use std::mem::MaybeUninit;

struct Tag(String);

impl Drop for Tag {
    fn drop(&mut self) {
        println!("drop {}", self.0);
    }
}

fn main() {
    let mut slots: [MaybeUninit<Tag>; 3] = [const { MaybeUninit::uninit() }; 3];
    for (i, word) in ["red", "green", "blue"].into_iter().enumerate() {
        slots[i].write(Tag(word.to_string()));
        println!("slot {i} written");
    }
`;
const muFill = () => [
  S(12, [f("main", muSlots(0))], [],
    { n: "Three slots of stack space, 24 bytes each (one `Tag`, which is one `String`). Nothing is written to them: the bytes are whatever was there before. `[const { .. }; 3]` repeats a constant, because `MaybeUninit<Tag>` isn't `Copy`." }),
  S(14, [f("main", [...muSlots(1), ...muLoop(0)])], muHeap(1),
    { n: "`write` moves a new `Tag` into slot 0. It doesn't read or drop the old bytes, which is why it's safe even on garbage. Only you know slot 0 is now initialized: the type still says `MaybeUninit`." }),
  S(15, [f("main", [...muSlots(1), ...muLoop(0)])], muHeap(1), { o: "slot 0 written" }),
  S(14, [f("main", [...muSlots(2), ...muLoop(1)])], muHeap(2)),
  S(15, [f("main", [...muSlots(2), ...muLoop(1)])], muHeap(2), { o: "slot 1 written" }),
  S(14, [f("main", [...muSlots(3), ...muLoop(2)])], muHeap(3)),
  S(15, [f("main", [...muSlots(3), ...muLoop(2)])], muHeap(3), { o: "slot 2 written", n: "All three slots are filled. Before this point, reading any slot that wasn't written yet would be undefined behaviour, and the compiler wouldn't stop you." }),
];
RF.lab({
  id: "maybeuninit", cat: "unsafe", title: "MaybeUninit: memory that isn't initialized yet",
  q: "You fill all three slots of a `[MaybeUninit<Tag>; 3]` with `write`, then let the array go out of scope. `Tag` prints in its `Drop`. How many `drop` lines print?",
  opts: ["Three, one per slot", "None: `MaybeUninit` never drops what's inside, so the Tags leak", "It doesn't compile until you call `assume_init`"],
  ans: 1,
  why: "`MaybeUninit<T>` doesn't know whether it holds a valid `T`, so it can't safely run `T`'s destructor and never does. Until you convert the slots into real `Tag`s with `assume_init`, nothing drops them. The Strings leak, which is safe but probably not what you wanted.",
  key: "`MaybeUninit<T>` is \"room for a `T`, maybe filled\". `write` is safe, `assume_init` is `unsafe` (you promise it was written), and nothing is dropped until you take the `T` out.",
  explain: `<p>Safe Rust never lets you read a variable before it's written: the <b>Safe Rust</b> variant shows rustc rejecting it with E0381. That check works on whole variables. It can't track "slot 2 of this array is written, slot 3 isn't". For that, <code>std::mem::MaybeUninit&lt;T&gt;</code> gives you space for a <code>T</code> with no promise about its contents.</p>
<ul><li><code>MaybeUninit::uninit()</code> makes the space. Safe, no code runs.</li><li><code>slot.write(value)</code> fills it. Safe, because it never reads or drops what was there.</li><li><code>slot.assume_init()</code> turns it into a <code>T</code>. <code>unsafe</code>: you promise it was written. Calling it on an unwritten slot is undefined behaviour, even for an <code>i32</code>.</li></ul>
<p>The <b>Works</b> variant uses <code>slots.map(|s| unsafe { s.assume_init() })</code> to turn the whole array into <code>[Tag; 3]</code> at once, with no <code>transmute</code>. From then on <code>tags</code> is an ordinary array, and it drops its three Tags at the end of <code>main</code>.</p>
<p>The <b>Leak</b> variant never calls <code>assume_init</code>. <code>MaybeUninit</code> has no idea which slots are filled, so it drops nothing, and the three Strings are never freed. Like <code>mem::forget</code> (see <b>Leaking is safe</b>), that's a leak, not undefined behaviour. The old <code>mem::uninitialized()</code> made a <code>T</code> directly from garbage, which is almost always UB. It's deprecated, and <code>MaybeUninit</code> replaced it.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: muTop + `    // SAFETY: the loop wrote every slot, so all 3 are initialized.
    let tags: [Tag; 3] = slots.map(|s| unsafe { s.assume_init() });
    println!("first = {}", tags[0].0);
}`,
      steps: [
        ...muFill(),
        S(18, [f("main", [v("slots", "[MaybeUninit<Tag>; 3]", "moved", "moved into map"), v("tags", "[Tag; 3]", "own", '[Tag("red"), Tag("green"), Tag("blue")]', "h1 h2 h3")])], muHeap(3),
          { n: "`map` takes each slot and calls `assume_init` on it. That's `unsafe` because the compiler can't check that the slot was written. The SAFETY comment states why it holds: the loop wrote all three. The bytes don't move to new heap memory: each `Tag` keeps its buffer, and now its type says it's a real `Tag`." }),
        S(19, [f("main", [v("slots", "[MaybeUninit<Tag>; 3]", "moved", "moved into map"), v("tags", "[Tag; 3]", "own", '[Tag("red"), Tag("green"), Tag("blue")]', "h1 h2 h3")])], muHeap(3),
          { o: "first = red", n: "`tags` is a plain array. Indexing it is safe, and no more `unsafe` is needed." }),
        S(20, [f("main", [v("slots", "[MaybeUninit<Tag>; 3]", "moved", "moved into map"), v("tags", "[Tag; 3]", "dropped")])], muHeap(3, "freed"),
          { o: "drop red\ndrop green\ndrop blue", n: "`tags` goes out of scope and drops its elements in order, 0 to 2. Each `Tag` prints and frees its String. Everything that was allocated is freed." }),
      ],
    },
    {
      id: "leak", name: "Leak",
      code: muTop + `    println!("end of main");
}`,
      err: {
        kind: "note", lines: [17, 18],
        text: `note: no "drop" lines print, and the three Strings are never freed.
      MaybeUninit<Tag> doesn't know which slots hold a Tag, so it never
      runs Tag's destructor. That's a leak, not undefined behaviour.`,
      },
      steps: [
        ...muFill(),
        S(17, [f("main", muSlots(3))], muHeap(3),
          { o: "end of main", n: "We skip `assume_init`. The slots still hold three Tags, but their type is still `MaybeUninit<Tag>`." }),
        S(18, [f("main", [0, 1, 2].map((i) => v(`slots[${i}]`, "MaybeUninit<Tag>", "dropped")))], muHeap(3, "leak"),
          { n: "`slots` goes out of scope. Dropping a `MaybeUninit<Tag>` does nothing at all: it can't tell a filled slot from garbage, and running `Tag::drop` on garbage would be undefined behaviour. So no `drop` line prints and the three heap buffers leak. To clean up, call `assume_init` (as in **Works**) or `assume_init_drop` on each filled slot." }),
      ],
    },
    {
      id: "safe", name: "Safe Rust",
      code: `fn main() {
    let x: i32;
    let ready = false;
    if ready {
        x = 1;
    }
    println!("{x}");
}`,
      err: {
        kind: "compile", lines: [7],
        text: `error[E0381]: used binding \`x\` is possibly-uninitialized
 --> src/main.rs:7:16
  |
2 |     let x: i32;
  |         - binding declared here but left uninitialized
3 |     let ready = false;
4 |     if ready {
  |        ----- if this \`if\` condition is \`false\`, \`x\` is not initialized
5 |         x = 1;
6 |     }
  |      - an \`else\` arm might be missing here, initializing \`x\`
7 |     println!("{x}");
  |                ^ \`x\` used here but it is possibly-uninitialized`,
      },
      steps: [
        S(2, [f("main", [v("x", "i32", "uninit", "uninit · 4 bytes")])], [],
          { n: "`let x: i32;` reserves 4 bytes on the stack without writing them. That's allowed: safe Rust tracks whether `x` has been written yet." }),
        S(5, [f("main", [v("x", "i32", "uninit", "written only if ready"), v("ready", "bool", "val", "false")])], [],
          { n: "rustc checks every path, not values. On the path where `ready` is false, `x` is never written." }),
        S(7, [f("main", [v("x", "i32", "bad", "maybe uninit"), v("ready", "bool", "val", "false")])], [],
          { n: "Reading `x` here could read garbage, so it's E0381. Safe Rust never lets you read uninitialized memory. `MaybeUninit` exists for the cases this per-variable check can't express, like an array filled one slot at a time." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ into-raw */
const irNoisy = `struct Noisy(&'static str);

impl Drop for Noisy {
    fn drop(&mut self) {
        println!("drop {}", self.0);
    }
}
`;
const irA = (val, owner, s = "live") => hp("h1", "Noisy", val, `16 bytes · owner: ${owner}`, s);
const irB = (s = "live") => hp("h2", "Noisy", 'Noisy("b")', "16 bytes · owner: b", s);
const irP = (s = "mut") => v("p", "*mut Noisy", s, "raw", s === "mut" ? "h1" : undefined);
RF.lab({
  id: "into-raw", cat: "unsafe", title: "Box::into_raw and from_raw: handing ownership to a raw pointer",
  q: "`let p = Box::into_raw(b);` turns a `Box<Noisy>` into a `*mut Noisy`. `Noisy` prints in `Drop`. If the program never calls `Box::from_raw(p)`, when does \"drop\" print?",
  opts: ["When `p` goes out of scope at the end of `main`", "Never: a raw pointer owns nothing, so no one drops the value", "Right away, at `into_raw`, because the `Box` is gone"],
  ans: 1,
  why: "`into_raw` consumes the `Box` without running its destructor and returns the bare address. A raw pointer has no `Drop`: when `p` goes out of scope, nothing happens. Only `Box::from_raw(p)` makes a `Box` that owns the value again, and that `Box` drops it.",
  key: "`Box::into_raw` moves ownership out to you: the value lives on until you hand the pointer back with `Box::from_raw`, exactly once.",
  explain: `<p><code>Box::into_raw(b)</code> takes the box by value and returns a <code>*mut T</code> to the same heap allocation. Nothing is freed and no destructor runs. From then on, the allocation has no owner the compiler knows about: you are the owner, by hand. The call itself is safe. Using the pointer is not.</p>
<ul><li>Reading or writing through <code>p</code> needs <code>unsafe</code>, like any raw pointer (see <b>Raw pointers: *const T and *mut T</b>).</li>
<li><code>unsafe { Box::from_raw(p) }</code> builds a <code>Box</code> that owns the allocation again. When it's dropped, <code>Drop</code> runs and the memory is freed.</li></ul>
<p>This is how Rust hands a heap value to C code and takes it back later: pass <code>p</code> out through <code>extern "C"</code>, and when C is done, call <code>from_raw</code> in a "free" function you export. The rule is <b>exactly once</b>. Calling <code>from_raw</code> twice on the same pointer makes two <code>Box</code>es that each free the allocation: a double free, which is undefined behaviour. Using <code>p</code> after <code>from_raw</code> is a use after free. Neither is shown running here.</p>
<p>Never calling <code>from_raw</code> is safe but leaks (<b>Leak</b> variant), the same as <code>Box::leak</code> in <b>Leaking is safe: mem::forget and Box::leak</b>, except you get a raw pointer instead of a <code>&amp;'static mut</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: irNoisy + `
fn main() {
    let b = Box::new(Noisy("a"));
    let p: *mut Noisy = Box::into_raw(b);
    println!("box given up, nothing dropped");
    // SAFETY: p came from Box::into_raw, so it points at a live Noisy and nothing else uses it.
    unsafe { (*p).0 = "a (edited)" };
    // SAFETY: p came from Box::into_raw and is turned back into a Box only once.
    let back = unsafe { Box::from_raw(p) };
    println!("owned again: {}", back.0);
    drop(back);
    println!("end of main");
}`,
      steps: [
        S(10, [f("main", [v("b", "Box<Noisy>", "own", null, "h1")])], [irA('Noisy("a")', "b")],
          { n: "A normal `Box`. `b` owns the 16-byte allocation, so it will drop and free it." }),
        S(11, [f("main", [v("b", "Box<Noisy>", "moved", "→ into_raw"), irP()])], [irA('Noisy("a")', "nobody (raw p)")],
          { n: "`Box::into_raw` consumes `b` and returns its address. No `Drop` runs and nothing is freed. `p` points at the value but doesn't own it: the compiler no longer tracks who frees this memory. You do." }),
        S(12, [f("main", [v("b", "Box<Noisy>", "moved", "→ into_raw"), irP()])], [irA('Noisy("a")', "nobody (raw p)")],
          { o: "box given up, nothing dropped", n: "No \"drop a\" line: giving up the `Box` is not dropping the value." }),
        S(14, [f("main", [v("b", "Box<Noisy>", "moved", "→ into_raw"), irP()])], [irA('Noisy("a (edited)")', "nobody (raw p)")],
          { n: "Writing through `p` needs `unsafe`. It's sound: the allocation is alive, and no reference to it exists while we write." }),
        S(16, [f("main", [v("b", "Box<Noisy>", "moved", "→ into_raw"), v("p", "*mut Noisy", "end", "handed back"), v("back", "Box<Noisy>", "own", null, "h1")])], [irA('Noisy("a (edited)")', "back")],
          { n: "`Box::from_raw(p)` builds a `Box` around the same allocation. `back` owns it now, so it will run `Drop` and free it. `p` still holds the address, but we promise not to use it again." }),
        S(17, [f("main", [v("b", "Box<Noisy>", "moved", "→ into_raw"), v("p", "*mut Noisy", "end", "handed back"), v("back", "Box<Noisy>", "own", null, "h1")])], [irA('Noisy("a (edited)")', "back")],
          { o: "owned again: a (edited)", n: "Same allocation, so the edit made through `p` is there." }),
        S(5, [f("Noisy::drop", [v("self", "&mut Noisy", "mut", null, "h1")]), f("main", [v("b", "Box<Noisy>", "moved", "→ into_raw"), v("p", "*mut Noisy", "end", "handed back"), v("back", "Box<Noisy>", "moved", "→ drop()")])], [irA('Noisy("a (edited)")', "back")],
          { o: "drop a (edited)", n: "`drop(back)` drops the `Box`, which runs `Noisy::drop`..." }),
        S(19, [f("main", [v("b", "Box<Noisy>", "moved", "→ into_raw"), v("p", "*mut Noisy", "bad", "dangling"), v("back", "Box<Noisy>", "moved", "→ drop()")])], [irA('Noisy("a (edited)")', "none", "freed")],
          { o: "end of main", n: "...then frees the memory. `Drop` ran exactly once. `p` now dangles: reading through it, or calling `from_raw(p)` a second time, would be undefined behaviour." }),
        S(20, [f("main", [v("b", "Box<Noisy>", "moved"), v("p", "*mut Noisy", "end"), v("back", "Box<Noisy>", "moved")])], [irA('Noisy("a (edited)")', "none", "freed")],
          { n: "Popping `p` does nothing: raw pointers have no destructor." }),
      ],
    },
    {
      id: "leak", name: "Leak",
      code: irNoisy + `
fn main() {
    let a = Box::new(Noisy("a"));
    let b = Box::new(Noisy("b"));
    let p: *mut Noisy = Box::into_raw(a);
    // SAFETY: p came from Box::into_raw, so it points at a live Noisy and nothing else uses it.
    let name = unsafe { (*p).0 };
    println!("{name} is still on the heap");
    println!("end of main, {} still owned", b.0);
}`,
      err: {
        kind: "note", lines: [12],
        text: `note: "drop a" is never printed.
      into_raw on line 12 gave up the Box, and nothing ever calls Box::from_raw(p).
      When p goes out of scope, nothing happens: a raw pointer owns nothing.
      The 16 bytes leak. That's safe, but it's almost always a bug.`,
      },
      steps: [
        S(10, [f("main", [v("a", "Box<Noisy>", "own", null, "h1")])], [irA('Noisy("a")', "a")]),
        S(11, [f("main", [v("a", "Box<Noisy>", "own", null, "h1"), v("b", "Box<Noisy>", "own", null, "h2")])], [irA('Noisy("a")', "a"), irB()],
          { n: "Two boxes. `b` stays a normal `Box` for comparison." }),
        S(12, [f("main", [v("a", "Box<Noisy>", "moved", "→ into_raw"), v("b", "Box<Noisy>", "own", null, "h2"), irP()])], [irA('Noisy("a")', "nobody (raw p)"), irB()],
          { n: "`a` is turned into a raw pointer. Its allocation now has no owner that will drop it." }),
        S(14, [f("main", [v("a", "Box<Noisy>", "moved", "→ into_raw"), v("b", "Box<Noisy>", "own", null, "h2"), irP(), v("name", "&str", "ref", '"a"')])], [irA('Noisy("a")', "nobody (raw p)"), irB()],
          { n: "Reading through `p` is fine: the value is alive, because nothing freed it." }),
        S(15, [f("main", [v("a", "Box<Noisy>", "moved", "→ into_raw"), v("b", "Box<Noisy>", "own", null, "h2"), irP(), v("name", "&str", "ref", '"a"')])], [irA('Noisy("a")', "nobody (raw p)"), irB()],
          { o: "a is still on the heap" }),
        S(16, [f("main", [v("a", "Box<Noisy>", "moved", "→ into_raw"), v("b", "Box<Noisy>", "own", null, "h2"), irP(), v("name", "&str", "ref", '"a"')])], [irA('Noisy("a")', "nobody (raw p)"), irB()],
          { o: "end of main, b still owned" }),
        S(5, [f("Noisy::drop", [v("self", "&mut Noisy", "mut", null, "h2")]), f("main", [v("a", "Box<Noisy>", "moved", "→ into_raw"), v("b", "Box<Noisy>", "own", null, "h2"), irP(), v("name", "&str", "ref", '"a"')])], [irA('Noisy("a")', "nobody (raw p)"), irB()],
          { o: "drop b", n: "At the closing brace, `b` is dropped as usual. `p` goes out of scope too, and that does nothing at all." }),
        S(17, [f("main", [v("a", "Box<Noisy>", "moved", "→ into_raw"), v("b", "Box<Noisy>", "dropped"), irP("end"), v("name", "&str", "end")])], [irA('Noisy("a")', "nobody", "leak"), irB("freed")],
          { n: "\"drop a\" never prints and the 16 bytes are never freed. To fix it, call `unsafe { drop(Box::from_raw(p)) }` once you're done with `p`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ transmute */
const tmMain = (vars) => [f("main", vars)];
const tmX = () => v("x", "f32", "val", "1.0 · bytes 00 00 80 3f");
RF.lab({
  id: "transmute", cat: "unsafe", title: "transmute: reinterpreting bits, and the safe ways to do it",
  q: "What does `unsafe { mem::transmute::<f32, u32>(1.0) }` return?",
  opts: ["`1`: it converts the number like `as` does", "`0x3f800000`: the same 32 bits read as an integer, exactly what `1.0f32.to_bits()` returns", "Nothing: transmuting a float is undefined behaviour"],
  ans: 1,
  why: "`transmute` converts nothing. It takes the bytes of the value and declares them to be a different type of the same size. The IEEE 754 bits of `1.0` are `0x3f800000`. `f32::to_bits` does the same thing safely, which is why rustc now warns that this transmute is unnecessary.",
  key: "`transmute` copies bits and changes the type. For numbers there's almost always a safe method: `to_bits`/`from_bits`, `to_le_bytes`/`from_le_bytes`, or `as`.",
  explain: `<p><code>mem::transmute::&lt;A, B&gt;(a)</code> reinterprets the bits of an <code>A</code> as a <code>B</code>. The compiler checks one thing: both types have the same size. Everything else is your promise, and it's easy to break: transmuting <code>3u8</code> into a <code>bool</code>, or an integer into a reference, is undefined behaviour because those bit patterns aren't valid values of the target type.</p>
<p>Most uses have a safe replacement that says what you mean:</p>
<ul><li>float ↔ integer bits: <code>f32::to_bits</code>, <code>f32::from_bits</code></li><li>integer ↔ bytes: <code>to_le_bytes</code>/<code>from_le_bytes</code> (or <code>_be_</code>). The <code>_ne_</code> (native-endian) versions give different bytes on different machines.</li><li>numeric conversion, not reinterpretation: <code>as</code> (see <b>as casts</b>)</li></ul>
<p>The <b>Different sizes</b> variant shows the one check transmute does: <code>u32</code> is 4 bytes and <code>u64</code> is 8, so there'd be 4 bytes with nothing in them. It's a compile error, E0512, not a runtime surprise.</p>`,
  variants: [
    {
      id: "transmute", name: "transmute",
      code: `use std::mem;

fn main() {
    let x: f32 = 1.0;
    // SAFETY: f32 and u32 are both 4 bytes, and any 32 bits are a valid u32.
    let bits = unsafe { mem::transmute::<f32, u32>(x) };
    println!("transmute: {bits:#010x}");
    println!("to_bits:   {:#010x}", x.to_bits());
}`,
      err: {
        kind: "warn", lines: [6],
        text: `warning: unnecessary transmute
 --> src/main.rs:6:25
  |
6 |     let bits = unsafe { mem::transmute::<f32, u32>(x) };
  |                         ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  |
  = note: \`#[warn(unnecessary_transmutes)]\` on by default
help: replace this with
  |
6 -     let bits = unsafe { mem::transmute::<f32, u32>(x) };
6 +     let bits = unsafe { f32::to_bits(x) };
  |`,
      },
      steps: [
        S(4, tmMain([tmX()]), [],
          { n: "`1.0` as an IEEE 754 `f32`: sign 0, exponent 127, fraction 0. Written as 32 bits that's `0x3f800000`. The bytes shown are in memory order on a little-endian CPU like x86-64, least significant first: `00 00 80 3f`." }),
        S(6, tmMain([tmX(), v("bits", "u32", "val", "0x3f800000 · bytes 00 00 80 3f")]), [],
          { n: "`transmute` copies the 4 bytes unchanged and calls them a `u32`. No arithmetic happens. It's sound here because every 32-bit pattern is a valid `u32`. rustc warns anyway: there's a safe method for exactly this." }),
        S(7, tmMain([tmX(), v("bits", "u32", "val", "0x3f800000 · bytes 00 00 80 3f")]), [],
          { o: "transmute: 0x3f800000", n: "`{:#010x}` prints hex with `0x` and pads to 10 characters." }),
        S(8, tmMain([tmX(), v("bits", "u32", "val", "0x3f800000 · bytes 00 00 80 3f")]), [],
          { o: "to_bits:   0x3f800000", n: "`to_bits` gives the same answer with no `unsafe`. The warning suggests this call. Once it replaces the transmute, the `unsafe` block can go too." }),
        S(9, tmMain([v("x", "f32", "dropped"), v("bits", "u32", "dropped")]), []),
      ],
    },
    {
      id: "safe", name: "Safe methods",
      code: `fn main() {
    let x: f32 = 1.0;
    let bits = x.to_bits();
    println!("to_bits:    {bits:#010x}");
    println!("from_bits:  {}", f32::from_bits(bits));
    let bytes = bits.to_le_bytes();
    println!("le bytes:   {bytes:?}");
    println!("round trip: {:#010x}", u32::from_le_bytes(bytes));
    let n: i32 = -1;
    println!("-1 as u32:  {}", n as u32);
}`,
      steps: [
        S(2, tmMain([tmX()]), []),
        S(3, tmMain([tmX(), v("bits", "u32", "val", "0x3f800000")]), [],
          { n: "`to_bits` is the safe version of the transmute: same bits, now typed as `u32`." }),
        S(4, tmMain([tmX(), v("bits", "u32", "val", "0x3f800000")]), [],
          { o: "to_bits:    0x3f800000" }),
        S(5, tmMain([tmX(), v("bits", "u32", "val", "0x3f800000")]), [],
          { o: "from_bits:  1", n: "`f32::from_bits` goes back the other way. Every `u32` is some `f32` (possibly NaN), so this is safe too." }),
        S(6, tmMain([tmX(), v("bits", "u32", "val", "0x3f800000"), v("bytes", "[u8; 4]", "val", "[0x00, 0x00, 0x80, 0x3f]")]), [],
          { n: "`to_le_bytes` splits the integer into bytes, least significant first. It gives the same array on every machine. `to_ne_bytes` would depend on the CPU's byte order." }),
        S(7, tmMain([tmX(), v("bits", "u32", "val", "0x3f800000"), v("bytes", "[u8; 4]", "val", "[0x00, 0x00, 0x80, 0x3f]")]), [],
          { o: "le bytes:   [0, 0, 128, 63]", n: "`{:?}` prints the bytes in decimal: 0x80 is 128, 0x3f is 63." }),
        S(8, tmMain([tmX(), v("bits", "u32", "val", "0x3f800000"), v("bytes", "[u8; 4]", "val", "[0x00, 0x00, 0x80, 0x3f]")]), [],
          { o: "round trip: 0x3f800000", n: "`from_le_bytes` puts them back together." }),
        S(10, tmMain([tmX(), v("bits", "u32", "val", "0x3f800000"), v("bytes", "[u8; 4]", "val", "[0x00, 0x00, 0x80, 0x3f]"), v("n", "i32", "val", "-1 · bytes ff ff ff ff")]), [],
          { o: "-1 as u32:  4294967295", n: "Between integers of the same size, `as` keeps the bits too: `-1i32` is `0xffffffff`, which as a `u32` is 4294967295. No `unsafe` needed." }),
        S(11, tmMain([v("x", "f32", "dropped"), v("bits", "u32", "dropped"), v("bytes", "[u8; 4]", "dropped"), v("n", "i32", "dropped")]), []),
      ],
    },
    {
      id: "broken", name: "Different sizes",
      code: `use std::mem;

fn main() {
    let x: u32 = 7;
    // SAFETY: wrong on purpose: u32 is 4 bytes, u64 is 8.
    let y = unsafe { mem::transmute::<u32, u64>(x) };
    println!("{y}");
}`,
      err: {
        kind: "compile", lines: [6],
        text: `error[E0512]: cannot transmute between types of different sizes, or dependently-sized types
 --> src/main.rs:6:22
  |
6 |     let y = unsafe { mem::transmute::<u32, u64>(x) };
  |                      ^^^^^^^^^^^^^^^^^^^^^^^^^^
  |
  = note: source type: \`u32\` (32 bits)
  = note: target type: \`u64\` (64 bits)`,
      },
      steps: [
        S(4, tmMain([v("x", "u32", "val", "7 · bytes 07 00 00 00")]), []),
        S(6, tmMain([v("x", "u32", "val", "7 · bytes 07 00 00 00"), v("y", "u64", "bad", "07 00 00 00 ?? ?? ?? ??")]), [],
          { n: "A `u64` needs 8 bytes, but `x` only has 4. The other 4 would be whatever happened to be next to it. `transmute` refuses at compile time. To widen a number, use `u64::from(x)` or `x as u64`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ static-mut */
const smuM = (st, l, vars = []) => f("main", vars, { st, l });
const smuT = (st, l, vars = []) => f("thread #1", vars, { st, l });
const smuCount = (n) => hp("s1", "static COUNT: AtomicU32", `${n}`, "static memory · never freed");
const smuNames = (val, len) => len
  ? hp("s2", "static NAMES: Mutex<Vec<String>>", val, "static memory · never freed", "live", "h1")
  : hp("s2", "static NAMES: Mutex<Vec<String>>", val, "static memory · empty Vec, no buffer yet");
const smuBuf = (val, len) => hp("h1", "Vec<String> buffer", val, `len ${len} · each String has its own buffer`);
const smuName = (s) => v("name", "&str", "ref", s);
const smuCounter = (n) => hp("s1", "static mut COUNTER: u32", `${n}`, "static memory · anyone can write it inside unsafe");
RF.lab({
  id: "static-mut", cat: "unsafe", kind: "threads", title: "static mut: why it's discouraged, and what to use instead",
  q: "Every access to a `static mut` needs `unsafe`. Why does `static COUNT: AtomicU32` let you change a global counter with no `unsafe` at all?",
  opts: ["Atomics are exempt from the borrow checker", "Its methods take `&self` and are thread-safe, so a shared reference to the static is enough to change it", "`static` without `mut` is copied into each thread"],
  ans: 1,
  why: "Any code in any thread can name a static, so the compiler can only hand out shared `&` references to it. `AtomicU32::fetch_add` and `Mutex::lock` take `&self` and synchronise internally, so changing them through `&` is safe. A plain `u32` behind `static mut` has no such protection, so the compiler makes you promise in `unsafe` that no other access overlaps.",
  key: "Don't use `static mut`. Use a `static` of an atomic, a `Mutex`, or `OnceLock`/`LazyLock`: they change through `&self` and need no `unsafe`.",
  explain: `<p>A <code>static</code> lives at one fixed address for the whole program (see <b>const vs static</b>), and every function in every thread can name it. That's why a plain <code>static</code> is read-only: the compiler can't track who else holds a reference to it. To change one safely, put a type in it that changes through <code>&amp;self</code> and synchronises: <code>AtomicU32</code>, <code>Mutex&lt;T&gt;</code>, <code>RwLock&lt;T&gt;</code>, <code>OnceLock&lt;T&gt;</code>. <code>Mutex::new</code> and <code>Vec::new</code> are <code>const fn</code>, so <code>static NAMES: Mutex&lt;Vec&lt;String&gt;&gt; = Mutex::new(Vec::new())</code> needs no lazy wrapper.</p>
<p><code>static mut</code> is the escape hatch: a global you can write directly, with every access in <code>unsafe</code>. The promise you make there is that no two accesses ever overlap where one is a write. With two threads doing <code>COUNTER += 1</code>, that's a <b>data race</b>, and a data race is undefined behaviour: not just a lost update, the compiler is allowed to assume it never happens and optimise on that basis.</p>
<p>References make it worse. <code>&amp;COUNTER</code> promises the value won't change while the reference lives, and <code>&amp;mut COUNTER</code> promises nobody else looks at it. Any other code can break that promise just by naming the static. So rustc warns on any reference to a <code>static mut</code> (lint <code>static_mut_refs</code>), and in edition 2024 that lint is an error by default. If you really need the address, <code>&amp;raw const COUNTER</code> makes a raw pointer without creating a reference.</p>`,
  variants: [
    {
      id: "works", name: "Atomic + Mutex",
      code: `use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Mutex;
use std::thread;

static COUNT: AtomicU32 = AtomicU32::new(0);
static NAMES: Mutex<Vec<String>> = Mutex::new(Vec::new());

fn register(name: &str) {
    COUNT.fetch_add(1, Ordering::Relaxed);
    NAMES.lock().unwrap().push(name.to_string());
}

fn main() {
    register("main");
    thread::spawn(|| register("worker")).join().unwrap();
    println!("count = {}", COUNT.load(Ordering::Relaxed));
    println!("names = {:?}", *NAMES.lock().unwrap());
}`,
      steps: [
        S(14, [smuM("run", 14)], [smuCount(0), smuNames("unlocked · []", 0)],
          { n: "Both statics exist before `main` starts, in static memory. Their initialisers are `const fn` calls, so the compiler built them into the binary. The empty `Vec` hasn't allocated anything yet." }),
        S(9, [smuM("run", 9, [smuName('"main"')])], [smuCount(1), smuNames("unlocked · []", 0)],
          { n: "`fetch_add` takes `&self`. A shared reference to the static is all it needs, and the atomic makes the add safe even if another thread does the same at the same time. No `unsafe`." }),
        S(10, [smuM("run", 10, [smuName('"main"')])], [smuCount(1), smuNames("unlocked · [\"main\"]", 1), smuBuf('["main"]', 1)],
          { n: "`lock()` also takes `&self`. The guard gives `&mut Vec` only while the lock is held, and it's dropped at the `;`. The `Vec` allocates its buffer on the heap; the static points at it." }),
        S(9, [smuM("block", 15), smuT("run", 9, [smuName('"worker"')])], [smuCount(2), smuNames("unlocked · [\"main\"]", 1), smuBuf('["main"]', 1)],
          { n: "The worker thread calls the same function. The closure borrows nothing from `main`: the statics are `'static` and `Sync`, so any thread may use them." }),
        S(10, [smuM("block", 15), smuT("run", 10, [smuName('"worker"')])], [smuCount(2), smuNames("unlocked · [\"main\", \"worker\"]", 2), smuBuf('["main", "worker"]', 2)],
          { n: "If both threads called `register` at once, one would wait on the lock. The `Vec` can't be changed by two threads at the same time." }),
        S(16, [smuM("run", 16), smuT("done", null)], [smuCount(2), smuNames("unlocked · [\"main\", \"worker\"]", 2), smuBuf('["main", "worker"]', 2)],
          { o: "count = 2", n: "`join` waited for the worker, so its writes are visible here, even with `Relaxed`." }),
        S(17, [smuM("run", 17), smuT("done", null)], [smuCount(2), smuNames("unlocked · [\"main\", \"worker\"]", 2), smuBuf('["main", "worker"]', 2)],
          { o: 'names = ["main", "worker"]' }),
        S(18, [smuM("done", null), smuT("done", null)], [smuCount(2), smuNames("unlocked · [\"main\", \"worker\"]", 2), smuBuf('["main", "worker"]', 2)],
          { n: "Statics are never dropped, so the `Vec`'s buffer stays until the process exits." }),
      ],
    },
    {
      id: "static-mut", name: "static mut",
      code: `static mut COUNTER: u32 = 0;

fn bump() {
    // SAFETY: only main's thread ever touches COUNTER.
    unsafe { COUNTER += 1 }
}

fn main() {
    bump();
    bump();
    // SAFETY: one thread, and nothing writes COUNTER while r is alive.
    let r = unsafe { &COUNTER };
    println!("COUNTER = {r}");
}`,
      err: {
        kind: "warn", lines: [12],
        text: `warning: creating a shared reference to mutable static
  --> src/main.rs:12:22
   |
12 |     let r = unsafe { &COUNTER };
   |                      ^^^^^^^^ shared reference to mutable static
   |
   = note: shared references to mutable statics are dangerous; it's undefined behavior if the static is mutated or if a mutable reference is created for it while the shared reference lives
   = note: for more information, see <https://doc.rust-lang.org/edition-guide/rust-2024/static-mut-references.html>
help: use \`&raw const\` instead to create a raw pointer
   |
12 |     let r = unsafe { &raw const COUNTER };
   |                       +++++++++`,
      },
      steps: [
        S(9, [smuM("run", 9)], [smuCounter(0)],
          { n: "`COUNTER` sits in static memory like any static, but `mut` lets anyone write it directly. The price: every read or write must be inside `unsafe`." }),
        S(5, [smuM("run", 5)], [smuCounter(1)],
          { n: "`bump` reads, adds and writes back, as three separate steps. Here only one thread exists, so nothing can interrupt it. With a second thread calling `bump`, both could read 0 and both write 1. That's a data race, which is undefined behaviour, and the `// SAFETY:` comment would be false." }),
        S(10, [smuM("run", 10)], [smuCounter(2)],
          { n: "The second call. Compare `COUNT.fetch_add(1, ..)` in the other variant: one indivisible step, and no `unsafe` needed." }),
        S(12, [smuM("run", 12, [v("r", "&u32", "ref", null, "s1")])], [smuCounter(2)],
          { n: "`&COUNTER` creates a real shared reference. It promises the value won't change while `r` lives, but any function anywhere can write `COUNTER` without the borrow checker knowing. rustc can't check the promise, so it warns: `static_mut_refs`. In edition 2024 this is an error by default." }),
        S(13, [smuM("run", 13, [v("r", "&u32", "ref", null, "s1")])], [smuCounter(2)],
          { o: "COUNTER = 2", n: "It prints 2 and nothing goes wrong here: one thread, and no write while `r` is alive. The program is correct only because it's tiny. The fix isn't more care, it's a different type: `static COUNTER: AtomicU32`." }),
        S(14, [smuM("done", null, [v("r", "&u32", "end")])], [smuCounter(2)]),
      ],
    },
  ],
});
}
