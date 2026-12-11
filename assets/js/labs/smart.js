RF.category("smart", "Smart pointers", "Box, Rc and RefCell: heap allocation, shared ownership and borrow checks at runtime.", "layers");

/* ------------------------------------------------------------------ box */
RF.lab({
  id: "box", cat: "smart", title: "Box and recursive types",
  q: "Where does `Box::new(5)` put the `5`?",
  opts: ["On the stack, next to `n`", "On the heap, and `n` holds a pointer to it", "In static memory"],
  ans: 1,
  why: "`Box<T>` is an owning pointer. The value is moved to a heap allocation and the box itself is one pointer-sized word on the stack. When the box is dropped, the allocation is freed.",
  key: "`Box` gives a value a fixed-size handle. That's what makes recursive types possible.",
  explain: `<p>To lay out a type, the compiler needs its size. <code>enum List { Cons(i32, List), Nil }</code> would contain itself and be infinitely large. <code>Box&lt;List&gt;</code> is always one pointer, so the size is finite.</p>
<p>In the Memory view, <code>list</code>'s first node is on the stack and every following node is a separate heap allocation, linked by arrows.</p>
<p>Dropping is recursive: dropping <code>list</code> drops its <code>Box</code>, which drops the next node, and so on, freeing every allocation in the chain.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `#[derive(Debug)]
enum List {
    Cons(i32, Box<List>),
    Nil,
}
use List::{Cons, Nil};

fn main() {
    let n = Box::new(5);
    let list = Cons(1, Box::new(Cons(2, Box::new(Nil))));
    println!("{n} {list:?}");
}`,
      steps: [
        S(9, [f("main", [v("n", "Box<i32>", "own", null, "h1")])], [hp("h1", "i32", "5", "4 bytes")],
          { n: "The `5` lives on the heap. `n` is an 8-byte pointer on the stack." }),
        S(10, [f("main", [v("n", "Box<i32>", "own", null, "h1"), v("list", "List", "own", "Cons(1, ●)", "h2")])],
          [hp("h1", "i32", "5", "4 bytes"), hp("h2", "List", "Cons(2, ●)", "16 bytes", "live", "h3"), hp("h3", "List", "Nil", "16 bytes")],
          { n: "The first node is stored inline in `list`. Each `Box` points to the next node on the heap." }),
        S(11, [f("main", [v("n", "Box<i32>", "own", null, "h1"), v("list", "List", "own", "Cons(1, ●)", "h2")])],
          [hp("h1", "i32", "5", "4 bytes"), hp("h2", "List", "Cons(2, ●)", "16 bytes", "live", "h3"), hp("h3", "List", "Nil", "16 bytes")],
          { o: "5 Cons(1, Cons(2, Nil))" }),
        S(12, [f("main", [v("n", "Box<i32>", "own", null, "h1"), v("list", "List", "dropped")])],
          [hp("h1", "i32", "5", "4 bytes"), hp("h2", "List", "Cons(2, ●)", "16 bytes", "freed"), hp("h3", "List", "Nil", "16 bytes", "freed")],
          { n: "`list` is dropped first because it was declared last. Its `Box` frees the whole chain recursively." }),
        S(12, [f("main", [v("n", "Box<i32>", "dropped"), v("list", "List", "dropped")])],
          [hp("h1", "i32", "5", "4 bytes", "freed"), hp("h2", "List", "Cons(2, ●)", "16 bytes", "freed"), hp("h3", "List", "Nil", "16 bytes", "freed")]),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `#[derive(Debug)]
enum List {
    Cons(i32, List),
    Nil,
}
use List::{Cons, Nil};

fn main() {
    let list = Cons(1, Cons(2, Nil));
    println!("{list:?}");
}`,
      err: {
        kind: "compile", lines: [2, 3],
        text: `error[E0072]: recursive type \`List\` has infinite size
 --> src/main.rs:2:1
  |
2 | enum List {
  | ^^^^^^^^^
3 |     Cons(i32, List),
  |               ---- recursive without indirection
  |
help: insert some indirection (e.g., a \`Box\`, \`Rc\`, or \`&\`) to break the cycle
  |
3 |     Cons(i32, Box<List>),
  |               ++++    +`,
      },
      steps: [],
    },
  ],
});

/* ------------------------------------------------------------------ rc */
RF.lab({
  id: "rc", cat: "smart", title: "Rc: shared ownership",
  q: "When is the string inside an `Rc` freed?",
  opts: ["When `a` goes out of scope", "When the last `Rc` pointing to it is dropped", "Never: `Rc` leaks by design"],
  ans: 1,
  why: "`Rc::clone` doesn't copy the string. It increments a *strong count* stored next to it. Each drop decrements the count, and the value is freed when the count reaches zero, whichever handle goes last.",
  key: "`Rc<T>` gives you several owners of one value, counted at runtime. Cloning it is cheap: it just increments a counter.",
  explain: `<p><code>Rc::new</code> allocates an <b>RcBox</b> that holds a strong count, a weak count and the value itself. Every <code>Rc</code> handle is a pointer to that box.</p>
<ul><li><code>Rc::clone(&amp;a)</code> increments the strong count. Writing it this way, rather than <code>a.clone()</code>, signals a cheap clone.</li><li>Each dropped handle decrements it.</li><li>At 0 the value is dropped, and its <code>String</code> buffer is freed.</li></ul>
<p><code>Rc</code> hands out <b>shared</b> access only. To mutate, combine it with <code>RefCell</code>, as the next lab shows. <code>Rc</code> is single-threaded. Across threads, use <code>Arc</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::rc::Rc;

fn main() {
    let a = Rc::new(String::from("shared"));
    println!("count = {}", Rc::strong_count(&a));
    let b = Rc::clone(&a);
    {
        let c = Rc::clone(&a);
        println!("count = {}", Rc::strong_count(&c));
    }
    println!("count = {}", Rc::strong_count(&a));
    drop(b);
    println!("{a}");
}`,
      steps: [
        S(4, [f("main", [v("a", "Rc<String>", "rc", null, "h1")])], [hp("h1", "RcBox<String>", "String { len 6 }", "strong 1 · weak 0", "live", "h2"), hp("h2", "heap bytes", '"shared"', "len 6 · cap 6")],
          { n: "Two allocations: the RcBox with the counts and the `String` header, and the string bytes it owns." }),
        S(5, [f("main", [v("a", "Rc<String>", "rc", null, "h1")])], [hp("h1", "RcBox<String>", "String { len 6 }", "strong 1 · weak 0", "live", "h2"), hp("h2", "heap bytes", '"shared"', "len 6 · cap 6")], { o: "count = 1" }),
        S(6, [f("main", [v("a", "Rc<String>", "rc", null, "h1"), v("b", "Rc<String>", "rc", null, "h1")])], [hp("h1", "RcBox<String>", "String { len 6 }", "strong 2 · weak 0", "live", "h2"), hp("h2", "heap bytes", '"shared"', "len 6 · cap 6")],
          { n: "`Rc::clone` copies a pointer and increments the count. The string isn't copied." }),
        S(8, [f("main", [v("a", "Rc<String>", "rc", null, "h1"), v("b", "Rc<String>", "rc", null, "h1"), v("c", "Rc<String>", "rc", null, "h1")])], [hp("h1", "RcBox<String>", "String { len 6 }", "strong 3 · weak 0", "live", "h2"), hp("h2", "heap bytes", '"shared"', "len 6 · cap 6")]),
        S(9, [f("main", [v("a", "Rc<String>", "rc", null, "h1"), v("b", "Rc<String>", "rc", null, "h1"), v("c", "Rc<String>", "rc", null, "h1")])], [hp("h1", "RcBox<String>", "String { len 6 }", "strong 3 · weak 0", "live", "h2"), hp("h2", "heap bytes", '"shared"', "len 6 · cap 6")], { o: "count = 3" }),
        S(10, [f("main", [v("a", "Rc<String>", "rc", null, "h1"), v("b", "Rc<String>", "rc", null, "h1"), v("c", "Rc<String>", "dropped")])], [hp("h1", "RcBox<String>", "String { len 6 }", "strong 2 · weak 0", "live", "h2"), hp("h2", "heap bytes", '"shared"', "len 6 · cap 6")],
          { n: "`c` goes out of scope, so the count drops to 2. The value survives." }),
        S(11, [f("main", [v("a", "Rc<String>", "rc", null, "h1"), v("b", "Rc<String>", "rc", null, "h1")])], [hp("h1", "RcBox<String>", "String { len 6 }", "strong 2 · weak 0", "live", "h2"), hp("h2", "heap bytes", '"shared"', "len 6 · cap 6")], { o: "count = 2" }),
        S(12, [f("main", [v("a", "Rc<String>", "rc", null, "h1"), v("b", "Rc<String>", "moved", "moved → drop()")])], [hp("h1", "RcBox<String>", "String { len 6 }", "strong 1 · weak 0", "live", "h2"), hp("h2", "heap bytes", '"shared"', "len 6 · cap 6")],
          { n: "`drop(b)` moves `b` into `std::mem::drop`, which drops it right away. The count is now 1." }),
        S(13, [f("main", [v("a", "Rc<String>", "rc", null, "h1"), v("b", "Rc<String>", "moved", "moved → drop()")])], [hp("h1", "RcBox<String>", "String { len 6 }", "strong 1 · weak 0", "live", "h2"), hp("h2", "heap bytes", '"shared"', "len 6 · cap 6")], { o: "shared" }),
        S(14, [f("main", [v("a", "Rc<String>", "dropped"), v("b", "Rc<String>", "moved", "moved → drop()")])], [hp("h1", "RcBox<String>", "String { len 6 }", "strong 0 · weak 0", "freed"), hp("h2", "heap bytes", '"shared"', "len 6 · cap 6", "freed")],
          { n: "The last handle is gone and the count hits 0. The `String` is dropped and both allocations are freed." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `use std::rc::Rc;

fn main() {
    let a = Rc::new(String::from("shared"));
    let b = Rc::clone(&a);
    println!("{a} {b}");
    b.push_str("!");
}`,
      err: {
        kind: "compile", lines: [7],
        text: `error[E0596]: cannot borrow data in an \`Rc\` as mutable
 --> src/main.rs:7:5
  |
7 |     b.push_str("!");
  |     ^ cannot borrow as mutable
  |
  = help: trait \`DerefMut\` is required to modify through a dereference, but it is not implemented for \`Rc<String>\``,
      },
      steps: [
        S(5, [f("main", [v("a", "Rc<String>", "rc", null, "h1"), v("b", "Rc<String>", "rc", null, "h1")])], [hp("h1", "RcBox<String>", "String { len 6 }", "strong 2 · weak 0", "live", "h2"), hp("h2", "heap bytes", '"shared"', "len 6 · cap 6")]),
        S(7, [f("main", [v("a", "Rc<String>", "rc", null, "h1"), v("b", "Rc<String>", "bad", "&mut via Rc", "h1")])], [hp("h1", "RcBox<String>", "String { len 6 }", "strong 2 · weak 0", "live", "h2"), hp("h2", "heap bytes", '"shared"', "len 6 · cap 6")],
          { n: "`a` can see the string too. Mutating through `b` would break the \"shared means read-only\" rule, so use `Rc<RefCell<String>>`." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ refcell */
RF.lab({
  id: "refcell", cat: "smart", title: "RefCell: borrows checked at runtime",
  q: "A `RefCell` is already borrowed by a reader. What happens on `borrow_mut()`?",
  opts: ["A compile error", "A runtime panic: \"RefCell already borrowed\"", "It waits until the reader is dropped"],
  ans: 1,
  why: "`RefCell` moves the borrow rules from compile time to runtime. It keeps a borrow counter, and `borrow_mut` panics if any `Ref` or `RefMut` is alive. It's single-threaded, so there's nothing to wait for.",
  key: "Same rules, checked later: `RefCell` allows many `borrow()`s or one `borrow_mut()` at a time, and breaking the rule panics.",
  explain: `<p><code>RefCell&lt;T&gt;</code> provides <b>interior mutability</b>: you can mutate through a shared <code>&amp;RefCell</code>. In exchange, it tracks borrows in a <b>flag</b>, shown on <code>log</code> in the Memory view:</p>
<ul><li><code>borrow()</code> increments the reader count and returns a <code>Ref</code> guard.</li><li><code>borrow_mut()</code> requires a count of 0, marks the cell as written, and returns a <code>RefMut</code>.</li><li>Dropping a guard restores the flag.</li></ul>
<p>A temporary guard like <code>log.borrow_mut().push(…)</code> lives only until the end of its statement, which is why lines 5 and 11 are safe. Use <code>try_borrow_mut</code> to handle the conflict instead of panicking.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::cell::RefCell;

fn main() {
    let log = RefCell::new(Vec::new());
    log.borrow_mut().push("start");
    {
        let r1 = log.borrow();
        let r2 = log.borrow();
        println!("{} {}", r1.len(), r2.len());
    }
    log.borrow_mut().push("end");
    println!("{:?}", log.borrow());
}`,
      steps: [
        S(4, [f("main", [v("log", "RefCell<Vec<&str>>", "own", "flag 0")])], [],
          { n: "An empty `Vec` doesn't allocate yet. The cell's flag starts at 0, meaning not borrowed." }),
        S(5, [f("main", [v("log", "RefCell<Vec<&str>>", "own", "flag 0", "h1")])], [hp("h1", "[&str; 4]", '["start"]', "len 1 · cap 4")],
          { n: "The temporary `RefMut` set the flag to \"writing\", pushed, and was dropped at `;`. The flag is back to 0." }),
        S(7, [f("main", [v("log", "RefCell<Vec<&str>>", "own", "flag 1 reader", "h1"), v("r1", "Ref<Vec<&str>>", "ref", null, "@log")])], [hp("h1", "[&str; 4]", '["start"]', "len 1 · cap 4")]),
        S(8, [f("main", [v("log", "RefCell<Vec<&str>>", "own", "flag 2 readers", "h1"), v("r1", "Ref<Vec<&str>>", "ref", null, "@log"), v("r2", "Ref<Vec<&str>>", "ref", null, "@log")])], [hp("h1", "[&str; 4]", '["start"]', "len 1 · cap 4")],
          { n: "Any number of readers is fine, same as with `&`." }),
        S(9, [f("main", [v("log", "RefCell<Vec<&str>>", "own", "flag 2 readers", "h1"), v("r1", "Ref<Vec<&str>>", "ref", null, "@log"), v("r2", "Ref<Vec<&str>>", "ref", null, "@log")])], [hp("h1", "[&str; 4]", '["start"]', "len 1 · cap 4")], { o: "1 1" }),
        S(10, [f("main", [v("log", "RefCell<Vec<&str>>", "own", "flag 0", "h1"), v("r1", "Ref<Vec<&str>>", "dropped"), v("r2", "Ref<Vec<&str>>", "dropped")])], [hp("h1", "[&str; 4]", '["start"]', "len 1 · cap 4")],
          { n: "Both guards are dropped at `}`, and the flag returns to 0." }),
        S(11, [f("main", [v("log", "RefCell<Vec<&str>>", "own", "flag 0", "h1")])], [hp("h1", "[&str; 4]", '["start", "end"]', "len 2 · cap 4")]),
        S(12, [f("main", [v("log", "RefCell<Vec<&str>>", "own", "flag 0", "h1")])], [hp("h1", "[&str; 4]", '["start", "end"]', "len 2 · cap 4")], { o: '["start", "end"]' }),
        S(13, [f("main", [v("log", "RefCell<Vec<&str>>", "dropped")])], [hp("h1", "[&str; 4]", '["start", "end"]', "len 2 · cap 4", "freed")]),
      ],
    },
    {
      id: "broken", name: "Panics",
      code: `use std::cell::RefCell;

fn main() {
    let log = RefCell::new(vec!["start"]);
    let reader = log.borrow();
    log.borrow_mut().push("boom");
    println!("{}", reader.len());
}`,
      err: {
        kind: "panic", lines: [6],
        text: `thread 'main' panicked at src/main.rs:6:9:
RefCell already borrowed
note: run with \`RUST_BACKTRACE=1\` environment variable to display a backtrace`,
      },
      steps: [
        S(4, [f("main", [v("log", "RefCell<Vec<&str>>", "own", "flag 0", "h1")])], [hp("h1", "[&str; 1]", '["start"]', "len 1 · cap 1")],
          { n: "This compiles: `borrow` and `borrow_mut` both take `&self`, so the compiler sees no conflict." }),
        S(5, [f("main", [v("log", "RefCell<Vec<&str>>", "own", "flag 1 reader", "h1"), v("reader", "Ref<Vec<&str>>", "ref", null, "@log")])], [hp("h1", "[&str; 1]", '["start"]', "len 1 · cap 1")],
          { n: "`reader` stays alive until the end of `main`." }),
        S(6, [f("main", [v("log", "RefCell<Vec<&str>>", "bad", "flag 1 reader", "h1"), v("reader", "Ref<Vec<&str>>", "ref", null, "@log")])], [hp("h1", "[&str; 1]", '["start"]', "len 1 · cap 1")],
          { n: "`borrow_mut` checks the flag, finds a live reader, and panics. It's the same rule as E0502, enforced at runtime." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ cycles */
RF.lab({
  id: "rc-cycle", cat: "smart", title: "Reference cycles and Weak",
  q: "Two `Rc` nodes point at each other. Are they freed when `main` ends?",
  opts: ["Yes, when `a` and `b` go out of scope", "No: each keeps the other's strong count above zero, so they leak", "Rust detects the cycle and panics"],
  ans: 1,
  why: "Dropping `a` and `b` only removes the stack handles. Each node is still owned by the other node's `next` field, so both strong counts stay at 1 forever. Leaks are memory-safe in Rust, but they're still bugs.",
  key: "Reference counting can't free cycles. Use `Weak` for back edges: it can observe a value without keeping it alive.",
  explain: `<p>Each node is owned by the other, so neither count can ever reach zero. Nothing on the stack can reach them anymore, and they stay allocated until the process exits. The Memory view marks them as leaked.</p>
<p><code>Weak&lt;T&gt;</code>, created with <code>Rc::downgrade</code>, counts toward the <b>weak</b> count only. When the strong count hits 0 the value is dropped, even if weak references remain. Upgrading a <code>Weak</code> later returns <code>None</code>.</p>
<p>The allocation itself is freed only when both counts reach 0. That's why the Weak variant shows a node whose value was dropped but whose memory is still allocated.</p>`,
  variants: [
    {
      id: "works", name: "Cycle (leaks)",
      code: `use std::cell::RefCell;
use std::rc::Rc;

struct Node {
    next: RefCell<Option<Rc<Node>>>,
}

fn main() {
    let a = Rc::new(Node { next: RefCell::new(None) });
    let b = Rc::new(Node { next: RefCell::new(Some(Rc::clone(&a))) });
    *a.next.borrow_mut() = Some(Rc::clone(&b));
    println!("a = {}, b = {}", Rc::strong_count(&a), Rc::strong_count(&b));
}`,
      steps: [
        S(9, [f("main", [v("a", "Rc<Node>", "rc", null, "h1")])], [hp("h1", "RcBox<Node> a", "next: None", "strong 1")]),
        S(10, [f("main", [v("a", "Rc<Node>", "rc", null, "h1"), v("b", "Rc<Node>", "rc", null, "h2")])], [hp("h1", "RcBox<Node> a", "next: None", "strong 2"), hp("h2", "RcBox<Node> b", "next: Some(●)", "strong 1", "live", "h1")],
          { n: "`b.next` owns a strong handle to `a`, so `a`'s count is 2." }),
        S(11, [f("main", [v("a", "Rc<Node>", "rc", null, "h1"), v("b", "Rc<Node>", "rc", null, "h2")])], [hp("h1", "RcBox<Node> a", "next: Some(●)", "strong 2", "live", "h2"), hp("h2", "RcBox<Node> b", "next: Some(●)", "strong 2", "live", "h1")],
          { n: "Now `a.next` points back to `b`. That's a cycle." }),
        S(12, [f("main", [v("a", "Rc<Node>", "rc", null, "h1"), v("b", "Rc<Node>", "rc", null, "h2")])], [hp("h1", "RcBox<Node> a", "next: Some(●)", "strong 2", "live", "h2"), hp("h2", "RcBox<Node> b", "next: Some(●)", "strong 2", "live", "h1")], { o: "a = 2, b = 2" }),
        S(13, [f("main", [v("a", "Rc<Node>", "rc", null, "h1"), v("b", "Rc<Node>", "dropped")])], [hp("h1", "RcBox<Node> a", "next: Some(●)", "strong 2", "live", "h2"), hp("h2", "RcBox<Node> b", "next: Some(●)", "strong 1", "live", "h1")],
          { n: "`b` is dropped first. `b`'s count drops to 1, not 0, so its node survives." }),
        S(13, [f("main", [v("a", "Rc<Node>", "dropped"), v("b", "Rc<Node>", "dropped")])], [hp("h1", "RcBox<Node> a", "next: Some(●)", "strong 1", "leak", "h2"), hp("h2", "RcBox<Node> b", "next: Some(●)", "strong 1", "leak", "h1")],
          { n: "`a` is dropped and its count is 1. Neither node can reach 0: both are leaked." }),
      ],
    },
    {
      id: "weak", name: "Fixed with Weak",
      code: `use std::cell::RefCell;
use std::rc::{Rc, Weak};

struct Node {
    next: RefCell<Option<Weak<Node>>>,
}

fn main() {
    let a = Rc::new(Node { next: RefCell::new(None) });
    let b = Rc::new(Node { next: RefCell::new(Some(Rc::downgrade(&a))) });
    *a.next.borrow_mut() = Some(Rc::downgrade(&b));
    println!("a = {}, b = {}", Rc::strong_count(&a), Rc::strong_count(&b));
}`,
      steps: [
        S(9, [f("main", [v("a", "Rc<Node>", "rc", null, "h1")])], [hp("h1", "RcBox<Node> a", "next: None", "strong 1 · weak 0")]),
        S(10, [f("main", [v("a", "Rc<Node>", "rc", null, "h1"), v("b", "Rc<Node>", "rc", null, "h2")])], [hp("h1", "RcBox<Node> a", "next: None", "strong 1 · weak 1"), hp("h2", "RcBox<Node> b", "next: Weak(●)", "strong 1 · weak 0", "live", "~h1")],
          { n: "`Rc::downgrade` increments the weak count only. The dashed arrow doesn't keep `a` alive." }),
        S(11, [f("main", [v("a", "Rc<Node>", "rc", null, "h1"), v("b", "Rc<Node>", "rc", null, "h2")])], [hp("h1", "RcBox<Node> a", "next: Weak(●)", "strong 1 · weak 1", "live", "~h2"), hp("h2", "RcBox<Node> b", "next: Weak(●)", "strong 1 · weak 1", "live", "~h1")]),
        S(12, [f("main", [v("a", "Rc<Node>", "rc", null, "h1"), v("b", "Rc<Node>", "rc", null, "h2")])], [hp("h1", "RcBox<Node> a", "next: Weak(●)", "strong 1 · weak 1", "live", "~h2"), hp("h2", "RcBox<Node> b", "next: Weak(●)", "strong 1 · weak 1", "live", "~h1")], { o: "a = 1, b = 1" }),
        S(13, [f("main", [v("a", "Rc<Node>", "rc", null, "h1"), v("b", "Rc<Node>", "dropped")])], [hp("h1", "RcBox<Node> a", "next: Weak(●)", "strong 1 · weak 0", "live", "~h2"), hp("h2", "RcBox<Node> b", "value dropped", "strong 0 · weak 1", "zombie")],
          { n: "`b`'s strong count hits 0, so its `Node` is dropped, including its `Weak` to `a`. The allocation stays because `a.next` still holds a weak reference." }),
        S(13, [f("main", [v("a", "Rc<Node>", "dropped"), v("b", "Rc<Node>", "dropped")])], [hp("h1", "RcBox<Node> a", "value dropped", "strong 0 · weak 0", "freed"), hp("h2", "RcBox<Node> b", "value dropped", "strong 0 · weak 0", "freed")],
          { n: "`a` hits 0: its node drops its `Weak` to `b`, which brings `b`'s weak count to 0. Both allocations are freed with no leak." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ cell */
RF.lab({
  id: "cell", cat: "smart", title: "Cell: copy in, copy out",
  q: "`a` and `b` are both `&Cell<i32>` pointing at `n`. Why can `b.set(...)` change `n` without any runtime borrow check?",
  opts: ["It can't: `set` needs `&mut self`", "`Cell` never hands out a reference to its contents. `get` copies the value out and `set` copies a new one in", "`Cell` takes a lock around every `set`"],
  ans: 1,
  why: "References into a `Cell` are impossible, so there's never a borrow of the inner value that a write could invalidate. `get` returns a copy and `set` overwrites the whole value. With nothing to track, `Cell` needs no borrow flag.",
  key: "`Cell<T>` gives mutation through `&` by moving values in and out, never by lending them. No references means no borrows to check.",
  explain: `<p>The rule "shared or mutable, never both" exists because a write could invalidate a reference someone else is holding. <code>Cell&lt;T&gt;</code> sidesteps it by never creating such a reference:</p>
<ul><li><code>get()</code> returns a <b>copy</b> of the value, so it needs <code>T: Copy</code>.</li><li><code>set(v)</code> replaces the whole value. Nobody can be looking at the old one.</li><li>For non-<code>Copy</code> types, use <code>replace</code> or <code>take</code>, which move the old value out.</li></ul>
<p>So <code>Cell</code> has no borrow flag and no runtime cost. It's the same size as the <code>i32</code> inside. Compare <code>RefCell</code>, which does hand out references (<code>Ref</code>/<code>RefMut</code>) and therefore has to count them at runtime and panic on conflicts.</p>
<p>The price: you can't borrow the inside of a <code>Cell</code>, and it's not <code>Sync</code>, so it can't be shared across threads. Atomics like <code>AtomicI32</code> are the thread-safe equivalent.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::cell::Cell;

fn bump(n: &Cell<i32>) {
    n.set(n.get() + 1);
}

fn main() {
    let n = Cell::new(5);
    let a = &n;
    let b = &n;
    bump(a);
    b.set(b.get() * 10);
    println!("{}", n.get());
}`,
      steps: [
        S(8, [f("main", [v("n", "Cell<i32>", "own", "Cell(5)")])], [],
          { n: "A `Cell<i32>` is just an `i32` on the stack, 4 bytes. There's no heap allocation and no borrow flag." }),
        S(9, [f("main", [v("n", "Cell<i32>", "own", "Cell(5)"), v("a", "&Cell<i32>", "ref", null, "@n")])], []),
        S(10, [f("main", [v("n", "Cell<i32>", "own", "Cell(5)"), v("a", "&Cell<i32>", "ref", null, "@n"), v("b", "&Cell<i32>", "ref", null, "@n")])], [],
          { n: "Two shared references to `n`. With a plain `i32`, neither could write." }),
        S(4, [f("bump", [v("n", "&Cell<i32>", "ref", null, "@main.n")]), f("main", [v("n", "Cell<i32>", "own", "Cell(6)"), v("a", "&Cell<i32>", "ref", null, "@main.n"), v("b", "&Cell<i32>", "ref", null, "@main.n")])], [],
          { n: "`n.get()` copies 5 out, and `n.set(6)` copies 6 in. Both take `&self`, and no reference to the inner `i32` ever exists." }),
        S(11, [f("main", [v("n", "Cell<i32>", "own", "Cell(6)"), v("a", "&Cell<i32>", "ref", null, "@n"), v("b", "&Cell<i32>", "ref", null, "@n")])], [],
          { n: "`bump` returns. The change is visible through `n`, `a` and `b`, because they all point at the same cell." }),
        S(12, [f("main", [v("n", "Cell<i32>", "own", "Cell(60)"), v("a", "&Cell<i32>", "ref", null, "@n"), v("b", "&Cell<i32>", "ref", null, "@n")])], [],
          { n: "Same thing through `b`: copy 6 out, multiply, copy 60 in. Nothing is checked at runtime, because there's nothing that could conflict." }),
        S(13, [f("main", [v("n", "Cell<i32>", "own", "Cell(60)"), v("a", "&Cell<i32>", "ref", null, "@n"), v("b", "&Cell<i32>", "ref", null, "@n")])], [], { o: "60" }),
        S(14, [f("main", [v("n", "Cell<i32>", "dropped"), v("a", "&Cell<i32>", "end"), v("b", "&Cell<i32>", "end")])], [],
          { n: "The references end and `n` is popped off the stack." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn bump(n: &i32) {
    *n += 1;
}

fn main() {
    let n = 5;
    bump(&n);
    println!("{n}");
}`,
      err: {
        kind: "compile", lines: [2],
        text: `error[E0594]: cannot assign to \`*n\`, which is behind a \`&\` reference
 --> src/main.rs:2:5
  |
2 |     *n += 1;
  |     ^^^^^^^ \`n\` is a \`&\` reference, so it cannot be written to
  |
help: consider changing this to be a mutable reference
  |
1 | fn bump(n: &mut i32) {
  |             +++`,
      },
      steps: [
        S(6, [f("main", [v("n", "i32", "val", "5")])], []),
        S(2, [f("bump", [v("n", "&i32", "bad", "write via &", "@main.n")]), f("main", [v("n", "i32", "val", "5")])], [],
          { n: "A plain `&i32` is read-only. Writing through it could change a value that other shared references are reading, so rustc rejects it. Wrap the value in `Cell` to allow this through `&`, or take `&mut i32`." }),
      ],
    },
  ],
});
