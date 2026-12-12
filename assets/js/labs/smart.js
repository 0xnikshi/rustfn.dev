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
        S(12, [f("main", [v("n", "Cell<i32>", "own", "Cell(60)"), v("a", "&Cell<i32>", "end", "borrow over"), v("b", "&Cell<i32>", "ref", null, "@n")])], [],
          { n: "`a` isn't used again, so its borrow is over. Same thing through `b`: copy 6 out, multiply, copy 60 in. Nothing is checked at runtime, because there's nothing that could conflict." }),
        S(13, [f("main", [v("n", "Cell<i32>", "own", "Cell(60)"), v("a", "&Cell<i32>", "end", "borrow over"), v("b", "&Cell<i32>", "end", "borrow over")])], [], { o: "60" }),
        S(14, [f("main", [v("n", "Cell<i32>", "dropped"), v("a", "&Cell<i32>", "end"), v("b", "&Cell<i32>", "end")])], [],
          { n: "`n` is popped off the stack. Both references were already finished." }),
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

{
/* ------------------------------------------------------------------ rc-make-mut */
const rmBox = (id, len, strong, to, s = "live") => hp(id, "RcBox<Vec<i32>>", `Vec { len ${len} }`, `strong ${strong} · weak 0`, s, to);
const rmBuf = (id, list, s = "live") => hp(id, "Vec buffer", list, `len ${list.split(",").length}`, s);
const rmA = () => v("a", "Rc<Vec<i32>>", "rc", null, "h3");
const rmB = () => v("b", "Rc<Vec<i32>>", "rc", null, "h1");
const rmOld = (strong) => [rmBox("h1", 3, strong, "h2"), rmBuf("h2", "[1, 2, 3]")];
const rmNew = (list) => [rmBox("h3", list.split(",").length, 1, "h4"), rmBuf("h4", list)];
const rmBefore = () => v("before", "*const Vec<i32>", "ref", null, "h3");
RF.lab({
  id: "rc-make-mut", cat: "smart", title: "Clone-on-write with Rc::make_mut",
  q: "`a` and `b` are two `Rc`s to the same `vec![1, 2, 3]`. What does `Rc::make_mut(&mut a).push(4)` do?",
  opts: ["It pushes into the shared Vec, so `b` sees `[1, 2, 3, 4]` too", "It clones the Vec into a new allocation for `a`, then pushes: `b` still sees `[1, 2, 3]`", "It panics because the `Rc` is shared"],
  ans: 1,
  why: "`make_mut` checks the strong count. With 2 owners, mutating in place would change `b`'s data behind its back, so it clones the value into a fresh `Rc` that only `a` owns, and returns `&mut` to that. If `a` had been the only owner, it would have mutated in place with no clone.",
  key: "`Rc::make_mut` gives you `&mut T`: in place when the `Rc` is unique, after a clone when it's shared. You pay for a copy only when someone else is still looking.",
  explain: `<p><code>Rc</code> only hands out shared access, so <code>a.push(4)</code> doesn't compile (the <b>Broken</b> variant). <code>RefCell</code> is one way out: every owner sees the change. <code>Rc::make_mut(&amp;mut a)</code> is the other: it's <b>clone-on-write</b>, like <code>Cow::to_mut</code> in the <code>cow</code> lab.</p>
<ul><li>Strong count 1 (and no <code>Weak</code>s): nobody else can see the value, so <code>make_mut</code> returns <code>&amp;mut T</code> into the existing allocation.</li><li>Strong count above 1: it calls <code>T::clone</code>, puts the copy in a new <code>Rc</code>, points <code>a</code> at it and drops <code>a</code>'s share of the old one. The other owners keep the old value, unchanged.</li></ul>
<p><code>Rc::try_unwrap(rc)</code> is the owning version of the same check: <code>Ok(T)</code> moves the value out if this was the last strong <code>Rc</code>, and <code>Err(rc)</code> hands the <code>Rc</code> back untouched if anyone else still holds one.</p>
<p>The program never prints an address. It prints facts that don't depend on the allocator: <code>Rc::ptr_eq</code>, strong counts, and whether <code>a</code> still points at the same box after the second <code>make_mut</code>. <code>make_mut</code> needs <code>T: Clone</code>, and <code>Arc::make_mut</code> works the same way across threads.</p>`,
  variants: [
    {
      id: "works", name: "make_mut",
      code: `use std::rc::Rc;

fn main() {
    let mut a = Rc::new(vec![1, 2, 3]);
    let b = Rc::clone(&a);
    println!("strong before: {}", Rc::strong_count(&a));
    Rc::make_mut(&mut a).push(4);
    println!("a = {:?}, b = {:?}", a, b);
    println!("same allocation: {}", Rc::ptr_eq(&a, &b));
    println!("strong: a {}, b {}", Rc::strong_count(&a), Rc::strong_count(&b));
    let before = Rc::as_ptr(&a);
    Rc::make_mut(&mut a).push(5);
    println!("a = {:?}, cloned again: {}", a, before != Rc::as_ptr(&a));
    let c = Rc::clone(&b);
    let r = Rc::try_unwrap(b);
    println!("try_unwrap with strong 2: is_err = {}", r.is_err());
    let b = r.unwrap_err();
    drop(c);
    let v = Rc::try_unwrap(b).unwrap();
    println!("try_unwrap with strong 1: Ok({:?})", v);
}`,
      steps: [
        S(4, [f("main", [v("a", "Rc<Vec<i32>>", "rc", null, "h1")])], rmOld(1),
          { n: "Two allocations: the RcBox with the counts and the `Vec` header, and the buffer that holds the elements." }),
        S(5, [f("main", [v("a", "Rc<Vec<i32>>", "rc", null, "h1"), rmB()])], rmOld(2),
          { n: "`Rc::clone` copies the pointer. Both handles see the same Vec, and the strong count is 2." }),
        S(6, [f("main", [v("a", "Rc<Vec<i32>>", "rc", null, "h1"), rmB()])], rmOld(2), { o: "strong before: 2" }),
        S(7, [f("main", [v("a", "Rc<Vec<i32>>", "mut", null, "h3"), rmB()])], [...rmOld(1), ...rmNew("[1, 2, 3, 4]")],
          { n: "`make_mut` sees strong 2. Pushing in place would change `b`'s Vec too, so it clones the Vec into a new RcBox, points `a` at it, and drops `a`'s share of the old one. Then `push(4)` runs on the copy. Two allocations became four." }),
        S(8, [f("main", [rmA(), rmB()])], [...rmOld(1), ...rmNew("[1, 2, 3, 4]")], { o: "a = [1, 2, 3, 4], b = [1, 2, 3]", n: "`b` is untouched. That's the point: the write only affected the owner that asked for it." }),
        S(9, [f("main", [rmA(), rmB()])], [...rmOld(1), ...rmNew("[1, 2, 3, 4]")], { o: "same allocation: false", n: "`Rc::ptr_eq` compares which box each `Rc` points at, without printing addresses." }),
        S(10, [f("main", [rmA(), rmB()])], [...rmOld(1), ...rmNew("[1, 2, 3, 4]")], { o: "strong: a 1, b 1", n: "Each box now has exactly one owner." }),
        S(11, [f("main", [rmA(), rmB(), rmBefore()])], [...rmOld(1), ...rmNew("[1, 2, 3, 4]")],
          { n: "`before` remembers which box `a` points at, so we can check whether the next `make_mut` moves it." }),
        S(12, [f("main", [v("a", "Rc<Vec<i32>>", "mut", null, "h3"), rmB(), rmBefore()])], [...rmOld(1), ...rmNew("[1, 2, 3, 4, 5]")],
          { n: "This time `a` is the only owner (strong 1, no `Weak`s). Nobody else can see the Vec, so `make_mut` returns `&mut` into the same box. No clone, no new RcBox." }),
        S(13, [f("main", [rmA(), rmB(), rmBefore()])], [...rmOld(1), ...rmNew("[1, 2, 3, 4, 5]")], { o: "a = [1, 2, 3, 4, 5], cloned again: false" }),
        S(14, [f("main", [rmA(), rmB(), rmBefore(), v("c", "Rc<Vec<i32>>", "rc", null, "h1")])], [...rmOld(2), ...rmNew("[1, 2, 3, 4, 5]")],
          { n: "`c` shares `b`'s box, so its strong count is back to 2." }),
        S(15, [f("main", [rmA(), v("b", "Rc<Vec<i32>>", "moved", "moved → try_unwrap"), rmBefore(), v("c", "Rc<Vec<i32>>", "rc", null, "h1"), v("r", "Result<Vec<i32>, Rc<Vec<i32>>>", "rc", "Err(Rc)", "h1")])], [...rmOld(2), ...rmNew("[1, 2, 3, 4, 5]")],
          { n: "`try_unwrap` takes `b` by value. `c` still holds the box, so the Vec can't be moved out. It returns `Err(b)`: the same `Rc`, given back unchanged." }),
        S(16, [f("main", [rmA(), rmBefore(), v("c", "Rc<Vec<i32>>", "rc", null, "h1"), v("r", "Result<Vec<i32>, Rc<Vec<i32>>>", "rc", "Err(Rc)", "h1")])], [...rmOld(2), ...rmNew("[1, 2, 3, 4, 5]")], { o: "try_unwrap with strong 2: is_err = true" }),
        S(17, [f("main", [rmA(), rmBefore(), v("c", "Rc<Vec<i32>>", "rc", null, "h1"), v("r", "Result<Vec<i32>, Rc<Vec<i32>>>", "moved", "unwrapped"), rmB()])], [...rmOld(2), ...rmNew("[1, 2, 3, 4, 5]")],
          { n: "`unwrap_err` takes the `Rc` back out of the `Err`. The new `b` shadows the old name." }),
        S(18, [f("main", [rmA(), rmBefore(), v("c", "Rc<Vec<i32>>", "moved", "moved → drop()"), rmB()])], [...rmOld(1), ...rmNew("[1, 2, 3, 4, 5]")],
          { n: "Dropping `c` brings the count down to 1. `b` is the last owner." }),
        S(19, [f("main", [rmA(), rmBefore(), v("b", "Rc<Vec<i32>>", "moved", "moved → try_unwrap"), v("v", "Vec<i32>", "own", null, "h2")])], [rmBox("h1", 3, 0, null, "freed"), rmBuf("h2", "[1, 2, 3]"), ...rmNew("[1, 2, 3, 4, 5]")],
          { n: "Strong 1, so `try_unwrap` returns `Ok`. The `Vec` header moves out of the RcBox into `v`, and the RcBox is freed. The element buffer isn't copied: `v` now owns it." }),
        S(20, [f("main", [rmA(), rmBefore(), v("v", "Vec<i32>", "own", null, "h2")])], [rmBox("h1", 3, 0, null, "freed"), rmBuf("h2", "[1, 2, 3]"), ...rmNew("[1, 2, 3, 4, 5]")], { o: "try_unwrap with strong 1: Ok([1, 2, 3])" }),
        S(21, [f("main", [v("a", "Rc<Vec<i32>>", "dropped"), v("v", "Vec<i32>", "dropped")])], [rmBox("h1", 3, 0, null, "freed"), rmBuf("h2", "[1, 2, 3]", "freed"), rmBox("h3", 5, 0, "h4", "freed"), rmBuf("h4", "[1, 2, 3, 4, 5]", "freed")],
          { n: "`v` frees its buffer. `a`'s count hits 0, so its RcBox and buffer are freed too." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `use std::rc::Rc;

fn main() {
    let a = Rc::new(vec![1, 2, 3]);
    let b = Rc::clone(&a);
    a.push(4);
    println!("a = {:?}, b = {:?}", a, b);
}`,
      err: {
        kind: "compile", lines: [6],
        text: `error[E0596]: cannot borrow data in an \`Rc\` as mutable
 --> src/main.rs:6:5
  |
6 |     a.push(4);
  |     ^ cannot borrow as mutable
  |
  = help: trait \`DerefMut\` is required to modify through a dereference, but it is not implemented for \`Rc<Vec<i32>>\``,
      },
      steps: [
        S(5, [f("main", [v("a", "Rc<Vec<i32>>", "rc", null, "h1"), rmB()])], rmOld(2),
          { n: "Two `Rc`s, one Vec, strong count 2." }),
        S(6, [f("main", [v("a", "Rc<Vec<i32>>", "bad", "&mut via Rc", "h1"), rmB()])], rmOld(2),
          { n: "`push` needs `&mut Vec`, and `Rc` only implements `Deref`, not `DerefMut`. If it worked, `b` would see its Vec change under it. Even with strong 1, the compiler can't know the count, so it always refuses. Use `Rc::make_mut` for copy-on-write, or `Rc<RefCell<Vec<i32>>>` if both owners should see the change." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ linked list */
const LL_TYPES = `struct Node {
    val: i32,
    next: Option<Box<Node>>,
}

struct Stack {
    head: Option<Box<Node>>,
}
`;
const LL_S = (to) => v("s", "Stack", "own", to ? "head: Some(●)" : "head: None", to);
const LL_SELF = () => v("self", "&mut Stack", "mut", null, "@main.s");
const LL_N1 = (s = "live") => hp("h1", "Node", "{ val: 1, next: None }", "16 bytes", s);
const LL_N2 = (s = "live") => hp("h2", "Node", "{ val: 2, next: Some(●) }", "16 bytes", s, s === "live" ? "h1" : undefined);

RF.lab({
  id: "linked-list", cat: "smart", title: "A linked list with Box and Option::take",
  q: "In `fn push(&mut self, val: i32)`, why write `let old = self.head.take();` instead of putting `next: self.head` in the new node?",
  opts: ["`take` is faster than a move", "You can't move out of `self.head` through `&mut self`: `take` moves the box out and leaves `None` behind", "`next: self.head` would copy the whole list"],
  ans: 1,
  why: "`self` is only borrowed. Moving `self.head` out would leave a hole in a `Stack` that the caller still owns and will drop, so rustc rejects it (E0507). `Option::take` swaps in `None` and gives you the old value, so `self.head` is valid at every moment.",
  key: "Through `&mut`, you can't move a field out, but you can swap: `Option::take()` is the tool for rewiring `Option<Box<Node>>` links.",
  explain: `<p>Each <code>Node</code> holds a value and an <code>Option&lt;Box&lt;Node&gt;&gt;</code> to the next one. As in Box and recursive types, the <code>Box</code> gives the type a fixed size, and as in the <b>niche</b> lab, <code>Option&lt;Box&lt;Node&gt;&gt;</code> is one pointer: <code>None</code> is the null value. Each node is 16 bytes on the heap: 8 for <code>next</code>, 4 for <code>val</code>, 4 of padding.</p>
<ul><li><code>push</code>: <code>self.head.take()</code> moves the current first box out, leaving <code>None</code>. A new box is allocated whose <code>next</code> is the old head, and it becomes the new head. No node is copied: only pointers change.</li><li><code>pop</code>: <code>take()</code> again, then <code>map</code> over the box. Inside, <code>self.head = n.next</code> moves the second node up to the front, and <code>n.val</code> is returned. The box <code>n</code> is dropped at the end of the closure, freeing that node.</li></ul>
<p>This is the same move as mem::take and mem::replace: <code>Option::take()</code> is <code>mem::replace(&amp;mut self.head, None)</code>. The <b>Broken</b> variant moves <code>self.head</code> directly and gets E0507.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: LL_TYPES + `
impl Stack {
    fn push(&mut self, val: i32) {
        let old = self.head.take();
        self.head = Some(Box::new(Node { val, next: old }));
    }

    fn pop(&mut self) -> Option<i32> {
        self.head.take().map(|n| {
            self.head = n.next;
            n.val
        })
    }
}

fn main() {
    let mut s = Stack { head: None };
    s.push(1);
    s.push(2);
    println!("{:?}", s.pop());
    println!("{:?}", s.pop());
    println!("{:?}", s.pop());
}`,
      steps: [
        S(25, [f("main", [LL_S()])], [],
          { n: "An empty stack is one null pointer on the stack. Nothing on the heap." }),
        S(12, [f("main", [LL_S()]), f("push", [LL_SELF(), v("val", "i32", "val", "1"), v("old", "Option<Box<Node>>", "val", "None")])], [],
          { n: "`take()` on `None` returns `None` and leaves `None`." }),
        S(13, [f("main", [LL_S("h1")]), f("push", [LL_SELF(), v("val", "i32", "val", "1"), v("old", "Option<Box<Node>>", "moved")])], [LL_N1()],
          { n: "A 16-byte node is allocated with `next: None`, and `s.head` now points to it." }),
        S(12, [f("main", [LL_S()]), f("push", [LL_SELF(), v("val", "i32", "val", "2"), v("old", "Option<Box<Node>>", "own", "Some(●)", "h1")])], [LL_N1()],
          { n: "Second push. `take()` moves the box out of `s.head` into `old` and leaves `None` behind. `s` is never left with a hole." }),
        S(13, [f("main", [LL_S("h2")]), f("push", [LL_SELF(), v("val", "i32", "val", "2"), v("old", "Option<Box<Node>>", "moved")])], [LL_N1(), LL_N2()],
          { n: "The new node's `next` takes over `old`. `s.head → node 2 → node 1`. Node 1 never moved on the heap." }),
        S(17, [f("main", [LL_S()]), f("pop", [LL_SELF(), v("n", "Box<Node>", "own", null, "h2")])], [LL_N1(), LL_N2()],
          { n: "`pop` takes the head box. Inside `map`, `n` owns node 2." }),
        S(18, [f("main", [LL_S("h1")]), f("pop", [LL_SELF(), v("n", "Box<Node>", "own", "{ val: 2, next: <moved> }", "h2")])], [LL_N1(), hp("h2", "Node", "{ val: 2, next: <moved> }", "16 bytes")],
          { n: "`self.head = n.next` moves the link to node 1 back into the stack. Moving a field out of a `Box` you own is allowed." }),
        S(28, [f("main", [LL_S("h1")])], [LL_N1(), hp("h2", "Node", "{ val: 2, next: <moved> }", "16 bytes", "freed")],
          { o: "Some(2)", n: "The closure returned `n.val`, then dropped `n`, freeing node 2." }),
        S(18, [f("main", [LL_S()]), f("pop", [LL_SELF(), v("n", "Box<Node>", "own", "{ val: 1, next: <moved> }", "h1")])], [hp("h1", "Node", "{ val: 1, next: <moved> }", "16 bytes")],
          { n: "Node 1's `next` is `None`, so `s.head` becomes `None` again." }),
        S(29, [f("main", [LL_S()])], [hp("h1", "Node", "{ val: 1, next: <moved> }", "16 bytes", "freed")],
          { o: "Some(1)" }),
        S(17, [f("main", [LL_S()]), f("pop", [LL_SELF()])], [],
          { n: "`take()` returns `None`, so `map` never calls the closure and `pop` returns `None`." }),
        S(30, [f("main", [LL_S()])], [],
          { o: "None" }),
        S(31, [f("main", [v("s", "Stack", "dropped")])], [],
          { n: "Nothing left to free. If nodes remained, dropping `s` would free them one after another through the boxes." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: LL_TYPES + `
impl Stack {
    fn push(&mut self, val: i32) {
        self.head = Some(Box::new(Node { val, next: self.head }));
    }
}

fn main() {
    let mut s = Stack { head: None };
    s.push(1);
    s.push(2);
}`,
      err: {
        kind: "compile", lines: [12],
        text: `error[E0507]: cannot move out of \`self.head\` which is behind a mutable reference
  --> src/main.rs:12:53
   |
12 |         self.head = Some(Box::new(Node { val, next: self.head }));
   |                                                     ^^^^^^^^^ move occurs because \`self.head\` has type \`Option<Box<Node>>\`, which does not implement the \`Copy\` trait`,
      },
      steps: [
        S(12, [f("main", [LL_S("h1")]), f("push", [LL_SELF(), v("val", "i32", "val", "2")])], [LL_N1()],
          { n: "Second push. `self` borrows `s`, which owns node 1." }),
        S(12, [f("main", [v("s", "Stack", "bad", "head: <moved>")]), f("push", [LL_SELF(), v("val", "i32", "val", "2")])], [LL_N1()],
          { n: "Hypothetically: `next: self.head` moves the box out first. Until the assignment finishes, `s.head` holds nothing valid, and if anything panicked in between, `s` would be dropped with a hole. rustc forbids moving out through `&mut`. Use `self.head.take()`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ custom-deref */
const cdW = (to, s = "own") => v("w", "Logged<Vec<i32>>", s, "Logged { value: ● }", to);
const cdMain = (to, extra = []) => f("main", [cdW(to), ...extra]);
const cdH1 = (st = "live") => hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3", st);
const cdH2 = (st = "live") => hp("h2", "[i32; 6]", "[1, 2, 3, 4, _, _]", "len 4 · cap 6", st);
const cdH3 = (st = "live") => hp("h3", "[i32; 2]", "[10, 20]", "len 2 · cap 2", st);
const cdDeref = () => f("Deref::deref", [v("self", "&Logged<Vec<i32>>", "ref", null, "@main.w")]);
const cdDerefMut = () => f("DerefMut::deref_mut", [v("self", "&mut Logged<Vec<i32>>", "mut", null, "@main.w")]);
RF.lab({
  id: "custom-deref", cat: "smart", title: "Your own smart pointer: Deref and DerefMut",
  q: "`Logged<T>` is your own struct with no `len` or `push` methods. It implements `Deref` and `DerefMut` with `Target = T`. What happens on `w.len()` and `w.push(4)` when `w` is a `Logged<Vec<i32>>`?",
  opts: ["Both fail: `Logged` has no such methods", "`w.len()` calls your `deref`, `w.push(4)` calls your `deref_mut`, then the `Vec` method runs", "Both call `deref`, because method calls never need `&mut`"],
  ans: 1,
  why: "Method lookup tries `Logged` first. When it finds nothing, it follows `Deref` to `Vec<i32>`. `len` takes `&self`, so `deref` is enough. `push` takes `&mut self`, so the compiler calls `deref_mut` instead. The `[deref]` and `[deref_mut]` lines in the output show each call.",
  key: "`Deref` makes `*w`, method calls and `&w` see the inner value as `&T`. `DerefMut` is the separate opt-in for mutating through it.",
  explain: `<p><code>Box</code>, <code>Rc</code>, <code>String</code> and <code>Vec</code> all act like pointers because they implement <code>Deref</code>. Your own type can do the same. <code>Logged</code> here prints a line every time it is dereferenced, so you can see exactly when the compiler inserts a call:</p>
<ul><li><b>Method calls</b> auto-deref: <code>w.len()</code> becomes <code>(*w).len()</code>, which is <code>Deref::deref(&amp;w).len()</code>.</li><li><b>Explicit <code>*w</code></b>: reading calls <code>deref</code>, assigning (<code>*w = ...</code>) calls <code>deref_mut</code>.</li><li><b>Coercion</b>: <code>total(&amp;w)</code> turns <code>&amp;Logged&lt;Vec&lt;i32&gt;&gt;</code> into <code>&amp;Vec&lt;i32&gt;</code>. The lab <b>Deref coercion</b> covers this in detail.</li></ul>
<p><code>DerefMut</code> requires <code>Deref</code> and reuses its <code>Target</code>. Leave it out, as in the <b>No DerefMut</b> variant, and your type is read-only through <code>*</code>: <code>w.push(4)</code> is E0596 and <code>*w = ...</code> is E0594.</p>
<p>Implement <code>Deref</code> for types that really are a pointer or a thin wrapper around one value. Using it to fake inheritance between unrelated structs makes method lookup hard to follow.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::ops::{Deref, DerefMut};

struct Logged<T> {
    value: T,
}

impl<T> Deref for Logged<T> {
    type Target = T;
    fn deref(&self) -> &T {
        println!("[deref]");
        &self.value
    }
}

impl<T> DerefMut for Logged<T> {
    fn deref_mut(&mut self) -> &mut T {
        println!("[deref_mut]");
        &mut self.value
    }
}

fn total(v: &Vec<i32>) -> i32 {
    v.iter().sum()
}

fn main() {
    let mut w = Logged { value: vec![1, 2, 3] };
    let n = w.len();
    println!("len {n}");
    w.push(4);
    let t = total(&w);
    println!("total {t}");
    *w = vec![10, 20];
    println!("now {:?}", *w);
}`,
      steps: [
        S(27, [cdMain("h1")], [cdH1()],
          { n: "`w` is a plain struct on the stack. Its only field is a `Vec` header that owns a buffer on the heap." }),
        S(10, [cdDeref(), cdMain("h1")], [cdH1()],
          { o: "[deref]", n: "`Logged` has no `len`. The compiler tries `*w`, which has type `Vec<i32>`, and finds `Vec::len(&self)`. So it calls your `deref` to get a `&Vec<i32>`." }),
        S(29, [cdMain("h1", [v("n", "usize", "val", "3")])], [cdH1()],
          { o: "len 3" }),
        S(17, [cdDerefMut(), cdMain("h1", [v("n", "usize", "val", "3")])], [cdH1()],
          { o: "[deref_mut]", n: "`Vec::push` takes `&mut self`, so this time the compiler calls `deref_mut`. It needs `&mut w`, which is why `w` is declared `mut`." }),
        S(30, [cdMain("h2", [v("n", "usize", "val", "3")])], [cdH1("freed"), cdH2()],
          { n: "`push` ran on the inner `Vec`. It was full, so it moved to a bigger buffer. `Logged` didn't need to know." }),
        S(10, [cdDeref(), cdMain("h2", [v("n", "usize", "val", "3")])], [cdH2()],
          { o: "[deref]", n: "`total` wants `&Vec<i32>` and gets `&Logged<Vec<i32>>`. Deref coercion rewrites `&w` to `&*w`, which calls `deref`." }),
        S(23, [f("total", [v("v", "&Vec<i32>", "ref", null, "@main.w")]), cdMain("h2", [v("n", "usize", "val", "3")])], [cdH2()],
          { n: "`total` sees a plain `&Vec<i32>` pointing at the field inside `w`. It can't tell a `Logged` was involved." }),
        S(32, [cdMain("h2", [v("n", "usize", "val", "3"), v("t", "i32", "val", "10")])], [cdH2()],
          { o: "total 10" }),
        S(17, [cdDerefMut(), cdMain("h2", [v("n", "usize", "val", "3"), v("t", "i32", "val", "10")])], [cdH2(), cdH3()],
          { o: "[deref_mut]", n: "`*w = ...` assigns to the target, so it needs `&mut Vec<i32>`: another `deref_mut`. The new `vec![10, 20]` was built first." }),
        S(33, [cdMain("h3", [v("n", "usize", "val", "3"), v("t", "i32", "val", "10")])], [cdH2("freed"), cdH3()],
          { n: "Assigning through the `&mut Vec<i32>` drops the old `Vec` in place, freeing its buffer, and moves the new one into `w.value`." }),
        S(10, [cdDeref(), cdMain("h3", [v("n", "usize", "val", "3"), v("t", "i32", "val", "10")])], [cdH3()],
          { o: "[deref]", n: "Reading `*w` calls `deref`. `println!` then borrows the `Vec<i32>` it returns." }),
        S(34, [cdMain("h3", [v("n", "usize", "val", "3"), v("t", "i32", "val", "10")])], [cdH3()],
          { o: "now [10, 20]" }),
        S(35, [f("main", [cdW(null, "dropped"), v("n", "usize", "val", "3"), v("t", "i32", "val", "10")])], [cdH3("freed")],
          { n: "Dropping `w` drops its field, which frees the buffer. `Deref` plays no part in dropping." }),
      ],
    },
    {
      id: "no-derefmut", name: "No DerefMut",
      code: `use std::ops::Deref;

struct Logged<T> {
    value: T,
}

impl<T> Deref for Logged<T> {
    type Target = T;
    fn deref(&self) -> &T {
        println!("[deref]");
        &self.value
    }
}

fn total(v: &Vec<i32>) -> i32 {
    v.iter().sum()
}

fn main() {
    let mut w = Logged { value: vec![1, 2, 3] };
    let n = w.len();
    println!("len {n}");
    w.push(4);
    let t = total(&w);
    println!("total {t}");
    *w = vec![10, 20];
    println!("now {:?}", *w);
}`,
      err: {
        kind: "compile", lines: [23, 26],
        text: `error[E0596]: cannot borrow data in dereference of \`Logged<Vec<i32>>\` as mutable
  --> src/main.rs:23:5
   |
23 |     w.push(4);
   |     ^ cannot borrow as mutable
   |
   = help: trait \`DerefMut\` is required to modify through a dereference, but it is not implemented for \`Logged<Vec<i32>>\`

error[E0594]: cannot assign to data in dereference of \`Logged<Vec<i32>>\`
  --> src/main.rs:26:5
   |
26 |     *w = vec![10, 20];
   |     ^^ cannot assign`,
      },
      steps: [
        S(20, [cdMain("h1")], [cdH1()]),
        S(10, [cdDeref(), cdMain("h1")], [cdH1()],
          { n: "Reading still works: `w.len()` goes through `deref` as before." }),
        S(23, [f("main", [cdW("h1"), v("n", "usize", "val", "3")])], [cdH1()],
          { n: "`push` needs `&mut Vec<i32>`. The only way from `Logged` to its target is `deref`, which gives `&Vec<i32>`, a shared reference. Without a `DerefMut` impl there is no way to get `&mut`: E0596." }),
        S(26, [f("main", [cdW("h1"), v("n", "usize", "val", "3")])], [cdH1()],
          { n: "Assigning through `*w` needs the same `&mut` access, so it fails too (E0594). `mut` on `w` doesn't help: it lets you change `w` itself, not reach inside through `*`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ callbacks */
const CB_BUS = `struct Bus {
    handlers: Vec<Box<dyn FnMut(&str)>>,
}

impl Bus {
    fn on(&mut self, h: Box<dyn FnMut(&str)>) {
        self.handlers.push(h);
    }
    fn emit(&mut self, event: &str) {
        for h in self.handlers.iter_mut() {
            h(event);
        }
    }
}`;
const CB_VT1 = hp("vt1", "vtable", "closure#1 as FnMut", "static · call_mut, drop, size 4");
const CB_VT2 = hp("vt2", "vtable", "closure#2 as FnMut", "static · call_mut, drop, size 8");
const CB_C1 = (count, st = "live") => hp("c1", "closure#1 env", `{ count: ${count} }`, "4 bytes · a copy of count, moved in", st);
const CB_C2 = (st = "live") => hp("c2", "closure#2 env", "{ sink: ● }", "8 bytes · an Rc moved in", st, "r1");
const CB_HB = (n, st = "live") => hp("hb", "[Box<dyn FnMut(&str)>; 4]", n === 1 ? "[(●, ●), _, _, _]" : "[(●, ●), (●, ●), _, _]", `len ${n} · cap 4 · 16 bytes per fat pointer`, st, n === 1 ? "c1 vt1" : "c1 vt1 c2 vt2");
const CB_R1 = (strong, items, st = "live") => hp("r1", "RcBox<RefCell<Vec<String>>>", items ? `Vec { len ${items} }` : "Vec { len 0 } · no buffer yet", `strong ${strong} · weak 0`, st, items ? "l1" : undefined);
const CB_L1 = (n, st = "live") => hp("l1", "[String; 4]", n === 1 ? "[●, _, _, _]" : "[●, ●, _, _]", `len ${n} · cap 4 · Vec<String> buffer`, st, n === 1 ? "t1" : "t1 t2");
const CB_T1 = (st = "live") => hp("t1", "heap bytes", '"start"', "len 5 · cap 5", st);
const CB_T2 = (st = "live") => hp("t2", "heap bytes", '"stop"', "len 4 · cap 4", st);
const CB_MAIN = (bus, count, sink, extra = []) => f("main", [
  v("log", "Rc<RefCell<Vec<String>>>", "rc", null, "r1"),
  v("bus", "Bus", "own", bus, bus.startsWith("handlers: len 0") ? undefined : "hb"),
  v("count", "i32", "val", count),
  ...(sink ? [v("sink", "Rc<RefCell<Vec<String>>>", sink, null, sink === "rc" ? "r1" : undefined)] : []),
  ...extra,
]);
const CB_FULL = (count, strong, items) => [CB_HB(2), CB_C1(count), CB_VT1, CB_C2(), CB_VT2, CB_R1(strong, items), ...(items ? [CB_L1(items), CB_T1()] : []), ...(items > 1 ? [CB_T2()] : [])];

RF.lab({
  id: "callbacks", cat: "smart", title: "Storing callbacks: Vec<Box<dyn FnMut>>",
  q: "Why does `bus.on(Box::new(|e| log.push(e.to_string())))` fail to compile when `log` is a local `Vec`?",
  opts: ["`Box<dyn FnMut(&str)>` really means `+ 'static`, so the boxed closure may not borrow a local", "Only `Fn` closures can be boxed, not `FnMut` ones", "`log` would need to be declared `static mut`"],
  ans: 0,
  why: "A trait object in a `Box` with no lifetime written defaults to `'static`: `Box<dyn FnMut(&str) + 'static>`. The closure borrows `log` mutably, and that borrow can't last forever because `log` dies at the end of `main`. Moving an `Rc` into the closure instead gives it ownership, which satisfies `'static`.",
  key: "Boxing closures as `Box<dyn FnMut>` puts different closures in one `Vec`. The box is `'static` by default, so the closures must own what they use: `move` plus `Rc<RefCell<..>>` for shared state.",
  explain: `<p>Every closure has its own anonymous type, and its size is the size of what it captures. A closure that captured an <code>i32</code> and one that captured an <code>Rc</code> are two different types of two different sizes, so they can't sit in one <code>Vec</code> directly. <code>Box&lt;dyn FnMut(&amp;str)&gt;</code> fixes both: each captured environment moves to the heap, and every element is the same 16-byte fat pointer (environment + vtable).</p>
<ul><li><code>FnMut</code>, not <code>Fn</code>, because a handler may change its own state (the counter). Calling one needs <code>&amp;mut</code>, so <code>emit</code> takes <code>&amp;mut self</code> and uses <code>iter_mut</code>.</li><li><code>dyn Trait</code> in a <code>Box</code> defaults to <code>+ 'static</code>. A stored callback can't borrow a local, because the bus could outlive it.</li><li>To share state with the outside, <code>move</code> a clone of an <code>Rc&lt;RefCell&lt;T&gt;&gt;</code> into the closure. Both sides own the same value, and <code>borrow_mut</code> checks the borrow at runtime.</li></ul>
<p><b>Fn, FnMut and FnOnce</b> covers which trait a closure gets, and <b>Returning closures</b> covers <code>impl Fn</code> as a return type. Here the point is storage: many different closures in one collection, called later.</p>`,
  variants: [
    {
      id: "works", name: "move + Rc<RefCell>",
      code: `use std::cell::RefCell;
use std::rc::Rc;

${CB_BUS}

fn main() {
    let log = Rc::new(RefCell::new(Vec::new()));
    let mut bus = Bus { handlers: Vec::new() };
    let mut count = 0;
    bus.on(Box::new(move |e| {
        count += 1;
        println!("#{count}: {e}");
    }));
    let sink = Rc::clone(&log);
    bus.on(Box::new(move |e| sink.borrow_mut().push(e.to_string())));
    bus.emit("start");
    bus.emit("stop");
    println!("log = {:?}", log.borrow());
}`,
      steps: [
        S(20, [f("main", [v("log", "Rc<RefCell<Vec<String>>>", "rc", null, "r1")])], [CB_R1(1, 0)],
          { n: "One heap allocation for the `Rc`: counts plus the `RefCell<Vec>`. An empty `Vec` doesn't allocate a buffer yet." }),
        S(22, [CB_MAIN("handlers: len 0", "0")], [CB_R1(1, 0)],
          { n: "`bus.handlers` is empty too. `count` is a plain `i32` in `main`." }),
        S(10, [f("Bus::on", [v("self", "&mut Bus", "mut", null, "@main.bus"), v("h", "Box<dyn FnMut(&str)>", "own", "(env ●, vtable ●)", "c1 vt1")]), CB_MAIN("handlers: len 0", "0")], [CB_C1(0), CB_VT1, CB_R1(1, 0)],
          { n: "`move` copies `count` into the closure. `Box::new` puts that 4-byte environment on the heap, and the coercion to `dyn FnMut` pairs it with a vtable for this closure type." }),
        S(26, [CB_MAIN("handlers: len 1", "0")], [CB_HB(1), CB_C1(0), CB_VT1, CB_R1(1, 0)],
          { n: "The box now sits in the `Vec`. The first push allocates room for 4 handlers. `main`'s own `count` is still 0: the closure has its own copy." }),
        S(27, [CB_MAIN("handlers: len 1", "0", "rc")], [CB_HB(1), CB_C1(0), CB_VT1, CB_R1(2, 0)],
          { n: "`sink` is a second handle to the same log: strong count 2." }),
        S(28, [CB_MAIN("handlers: len 2", "0", "moved")], CB_FULL(0, 2, 0),
          { n: "`sink` moves into the second closure, an 8-byte environment. The two closures have different types and sizes, but the `Vec` only sees two identical fat pointers." }),
        S(25, [f("closure#1", [v("e", "&str", "ref", '"start"')]), f("Bus::emit", [v("self", "&mut Bus", "mut", null, "@main.bus"), v("h", "&mut Box<dyn FnMut>", "mut", "element 0", "hb")]), CB_MAIN("handlers: len 2", "0", "moved")], CB_FULL(1, 2, 0),
          { o: "#1: start", n: "`h(event)` calls through `vt1`. The closure changes `count` inside its own environment: 1. That mutation is why it's `FnMut`." }),
        S(28, [f("closure#2", [v("e", "&str", "ref", '"start"')]), f("Bus::emit", [v("self", "&mut Bus", "mut", null, "@main.bus"), v("h", "&mut Box<dyn FnMut>", "mut", "element 1", "hb")]), CB_MAIN("handlers: len 2", "0", "moved")], CB_FULL(1, 2, 1),
          { n: "The second closure reaches the log through its own `Rc`. `borrow_mut` succeeds because nothing else is borrowing it right now." }),
        S(25, [f("closure#1", [v("e", "&str", "ref", '"stop"')]), f("Bus::emit", [v("self", "&mut Bus", "mut", null, "@main.bus"), v("h", "&mut Box<dyn FnMut>", "mut", "element 0", "hb")]), CB_MAIN("handlers: len 2", "0", "moved")], CB_FULL(2, 2, 1),
          { o: "#2: stop", n: "The counter kept its value between calls, because it lives in the boxed environment." }),
        S(30, [CB_MAIN("handlers: len 2", "0", "moved")], CB_FULL(2, 2, 2)),
        S(31, [CB_MAIN("handlers: len 2", "0", "moved")], CB_FULL(2, 2, 2),
          { o: 'log = ["start", "stop"]', n: "`main` reads the same log the closure wrote to. `main`'s `count` was never touched: still 0." }),
        S(32, [f("main", [v("log", "Rc<RefCell<Vec<String>>>", "dropped"), v("bus", "Bus", "dropped"), v("count", "i32", "dropped"), v("sink", "Rc<RefCell<Vec<String>>>", "moved")])],
          [CB_HB(2, "freed"), CB_C1(2, "freed"), CB_VT1, CB_C2("freed"), CB_VT2, CB_R1(0, 2, "freed"), CB_L1(2, "freed"), CB_T1("freed"), CB_T2("freed")],
          { n: "`bus` drops first: each box runs its vtable's drop, which frees the environment and drops `sink` (strong 2 to 1). Then `log` drops the last handle and the log is freed. The vtables are static." }),
      ],
    },
    {
      id: "broken", name: "Borrowing a local",
      code: `${CB_BUS}

fn main() {
    let mut log: Vec<String> = Vec::new();
    let mut bus = Bus { handlers: Vec::new() };
    bus.on(Box::new(|e| log.push(e.to_string())));
    bus.emit("start");
    println!("log = {log:?}");
}`,
      err: {
        kind: "compile", lines: [19, 21],
        text: `error[E0597]: \`log\` does not live long enough
  --> src/main.rs:19:25
   |
17 |     let mut log: Vec<String> = Vec::new();
   |         ------- binding \`log\` declared here
18 |     let mut bus = Bus { handlers: Vec::new() };
19 |     bus.on(Box::new(|e| log.push(e.to_string())));
   |            -------------^^^---------------------
   |            |        |   |
   |            |        |   borrowed value does not live long enough
   |            |        value captured here
   |            coercion requires that \`log\` is borrowed for \`'static\`
...
22 | }
   | - \`log\` dropped here while still borrowed
   |
   = note: due to object lifetime defaults, \`Box<dyn for<'a> FnMut(&'a str)>\` actually means \`Box<(dyn for<'a> FnMut(&'a str) + 'static)>\`

error[E0502]: cannot borrow \`log\` as immutable because it is also borrowed as mutable
  --> src/main.rs:21:22`,
      },
      steps: [
        S(18, [f("main", [v("log", "Vec<String>", "own", "len 0"), v("bus", "Bus", "own", "handlers: len 0")])], [],
          { n: "This time `log` is a plain local `Vec`, owned by `main`." }),
        S(19, [f("main", [v("log", "Vec<String>", "own", "len 0"), v("bus", "Bus", "own", "handlers: len 1", "hb")])],
          [hp("hb", "[Box<dyn FnMut(&str)>; 1]", "[(●, ●)]", "len 1", "live", "c1 vt1"), hp("c1", "closure env", "{ log: &mut ● }", "8 bytes · a borrow of main's log", "live", "@main.log"), hp("vt1", "vtable", "closure as FnMut", "static")],
          { n: "Without `move`, the closure captures `&mut log`. The box type is really `Box<dyn FnMut(&str) + 'static>`, so that borrow would have to last forever. `log` only lives until the end of `main`: E0597." }),
        S(21, [f("main", [v("log", "Vec<String>", "bad", "still &mut-borrowed"), v("bus", "Bus", "own", "handlers: len 1", "hb")])],
          [hp("hb", "[Box<dyn FnMut(&str)>; 1]", "[(●, ●)]", "len 1", "live", "c1 vt1"), hp("c1", "closure env", "{ log: &mut ● }", "8 bytes · a borrow of main's log", "live", "@main.log"), hp("vt1", "vtable", "closure as FnMut", "static")],
          { n: "And because that `&mut` borrow is treated as `'static`, `main` can't even read `log` afterwards: E0502. The fix is the works variant: `move` an `Rc<RefCell<Vec<String>>>` clone into the closure." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ index-graph */
const igHead = `struct Node {
    name: &'static str,
    parent: Option<usize>,
    children: Vec<usize>,
}

fn add(nodes: &mut Vec<Node>, name: &'static str, parent: Option<usize>) -> usize {
    let id = nodes.len();
    nodes.push(Node { name, parent, children: Vec::new() });
    if let Some(p) = parent {
        nodes[p].children.push(id);
    }
    id
}

fn main() {
    let mut nodes = Vec::with_capacity(3);
    let root = add(&mut nodes, "root", None);
    let a = add(&mut nodes, "a", Some(root));
    let b = add(&mut nodes, "b", Some(root));
    // move b under a
`;
const igLoop = `    for n in &nodes {
        println!("{}: parent {:?}, children {:?}", n.name, n.parent, n.children);
    }
}`;
const igBuf = (val, st = "live", to) => hp("h1", "[Node; 3]", val, "one buffer for every node · cap 3", st, to);
const igKids = (id, list, st = "live") => hp(id, "[usize]", list, `len ${list === "[]" ? 0 : list.split(",").length}`, st);
const igNodes = (to = "h1") => v("nodes", "Vec<Node>", "own", null, to);
const igIds = (n) => [v("root", "usize", "val", "0"), v("a", "usize", "val", "1"), v("b", "usize", "val", "2")].slice(0, n);
const igV3 = "0 root ↑None ↓[1, 2] | 1 a ↑0 ↓[] | 2 b ↑0 ↓[]";
const igV4 = "0 root ↑None ↓[1] | 1 a ↑0 ↓[] | 2 b ↑0 ↓[]";
const igV5 = "0 root ↑None ↓[1] | 1 a ↑0 ↓[2] | 2 b ↑0 ↓[]";
const igV6 = "0 root ↑None ↓[1] | 1 a ↑0 ↓[2] | 2 b ↑1 ↓[]";

RF.lab({
  id: "index-graph", cat: "smart", title: "Graphs without Rc: indices into a Vec",
  q: "Every node lives in one `Vec<Node>`. Each node stores `parent: Option<usize>` and `children: Vec<usize>`. What does a child need in order to point back at its parent?",
  opts: ["A `Weak<RefCell<Node>>`, like in the Rc version", "Nothing special: the parent's index is a plain number", "A raw pointer and an `unsafe` block"],
  ans: 1,
  why: "An index is just a `usize`. It doesn't own or borrow anything, so links can point up, down or in circles without reference counts, `Weak`, or `RefCell`. The `Vec` owns all the nodes, and you reach one with `nodes[i]` whenever you need it.",
  key: "Store nodes in one `Vec` and link them by index. The `Vec` is the only owner, so there are no cycles to leak and no runtime borrow flags. Borrow one node at a time.",
  explain: `<p>Trees with parent links and general graphs are awkward with references: a node would have to be owned by its parent and also pointed at by its children. The <b>Reference cycles and Weak</b> lab solves it with <code>Rc&lt;RefCell&lt;Node&gt;&gt;</code> for children and <code>Weak</code> for parents. That works, but every node is its own heap allocation with two counters, every access goes through <code>borrow()</code>/<code>borrow_mut()</code>, and a wrong <code>Rc</code> leaks.</p>
<p>Here the <code>Vec</code> owns every node in <b>one buffer</b> (see the Memory view: <code>h1</code>), and links are plain indices. Changing a node is <code>nodes[i].field = ...</code>, checked at compile time. Dropping the <code>Vec</code> drops every node, whatever the links look like.</p>
<p>The cost: the compiler can't check an index. A stale or wrong one reads the wrong node or panics out of bounds, and removing a node means fixing the indices that pointed at it. Crates like <code>slotmap</code> and <code>petgraph</code> build on this idea.</p>
<p>Indexing borrows the whole <code>Vec</code>, so you can't hold <code>&amp;mut nodes[a]</code> and read <code>nodes[b]</code> at the same time (the <b>Two borrows</b> variant). Finish one access before starting the next, or use <code>split_at_mut</code> (see <b>split_at_mut: two &amp;mut from one slice</b>) when you really need two nodes at once.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `${igHead}    let old = nodes[b].parent.unwrap();
    nodes[old].children.retain(|&c| c != b);
    let a_node = &mut nodes[a];
    a_node.children.push(b);
    nodes[b].parent = Some(a);
${igLoop}`,
      steps: [
        S(17, [f("main", [igNodes()])], [igBuf("empty")],
          { n: "One allocation with room for 3 nodes. Every node will live in this buffer." }),
        S(9, [f("add", [v("nodes", "&mut Vec<Node>", "mut", null, "@main.nodes"), v("name", "&str", "ref", '"root"'), v("parent", "Option<usize>", "val", "None"), v("id", "usize", "val", "0")]), f("main", [igNodes()], { st: "wait" })], [igBuf("0 root ↑None ↓[]")],
          { n: "`push` writes the node into slot 0. Its id is just its position. `Vec::new()` for `children` doesn't allocate yet." }),
        S(11, [f("add", [v("nodes", "&mut Vec<Node>", "mut", null, "@main.nodes"), v("name", "&str", "ref", '"a"'), v("parent", "Option<usize>", "val", "Some(0)"), v("id", "usize", "val", "1"), v("p", "usize", "val", "0")]), f("main", [igNodes(), ...igIds(1)], { st: "wait" })], [igBuf("0 root ↑None ↓● | 1 a ↑0 ↓[]", "live", "h2"), igKids("h2", "[1]")],
          { n: "`nodes[p].children.push(id)` mutates the parent in place through the `&mut Vec`. The borrow of `nodes[p]` lasts only for this statement. Root's children list allocates its own small buffer." }),
        S(20, [f("main", [igNodes(), ...igIds(3)])], [igBuf("0 root ↑None ↓● | 1 a ↑0 ↓[] | 2 b ↑0 ↓[]", "live", "h2"), igKids("h2", "[1, 2]")],
          { n: "Three nodes, links in both directions, and no `Rc`, `Weak` or `RefCell` anywhere. Root holds `[1, 2]`, and `a` and `b` hold `0` as their parent." }),
        S(22, [f("main", [igNodes(), ...igIds(3), v("old", "usize", "val", "0")])], [igBuf("0 root ↑None ↓● | 1 a ↑0 ↓[] | 2 b ↑0 ↓[]", "live", "h2"), igKids("h2", "[1, 2]")],
          { n: "Now move `b` under `a`. First read `b`'s parent. `old` is a copied number, so the shared borrow of `nodes` ends right away." }),
        S(23, [f("main", [igNodes(), ...igIds(3), v("old", "usize", "val", "0")])], [igBuf(igV4.replace("↓[1]", "↓●"), "live", "h2"), igKids("h2", "[1]")],
          { n: "Remove `2` from the old parent's children. One `&mut` access, finished at the semicolon." }),
        S(24, [f("main", [igNodes(), ...igIds(3), v("old", "usize", "val", "0"), v("a_node", "&mut Node", "mut", "● → nodes[1]", "h1")])], [igBuf(igV4.replace("↓[1]", "↓●"), "live", "h2"), igKids("h2", "[1]")],
          { n: "`a_node` points into slot 1 of the buffer. To get it, `IndexMut` borrows the **whole** `nodes` mutably, so no other access to `nodes` is allowed while `a_node` is in use." }),
        S(25, [f("main", [igNodes(), ...igIds(3), v("old", "usize", "val", "0"), v("a_node", "&mut Node", "mut", "● → nodes[1]", "h1")])], [igBuf(igV5.replace("↓[1] |", "↓● |").replace("↓[2]", "↓●"), "live", "h2 h3"), igKids("h2", "[1]"), igKids("h3", "[2]")],
          { n: "`a` gets its first child, so its children list allocates. This is `a_node`'s last use: the exclusive borrow ends here." }),
        S(26, [f("main", [igNodes(), ...igIds(3), v("old", "usize", "val", "0"), v("a_node", "&mut Node", "end", "borrow over")])], [igBuf(igV6.replace("↓[1] |", "↓● |").replace("↓[2]", "↓●"), "live", "h2 h3"), igKids("h2", "[1]"), igKids("h3", "[2]")],
          { n: "With `a_node` finished, writing `nodes[b]` is fine. `b`'s parent is now 1." }),
        S(28, [f("main", [igNodes(), ...igIds(3), v("old", "usize", "val", "0"), v("n", "&Node", "ref", "● → nodes[0]", "h1")])], [igBuf(igV6.replace("↓[1] |", "↓● |").replace("↓[2]", "↓●"), "live", "h2 h3"), igKids("h2", "[1]"), igKids("h3", "[2]")],
          { o: "root: parent None, children [1]" }),
        S(28, [f("main", [igNodes(), ...igIds(3), v("old", "usize", "val", "0"), v("n", "&Node", "ref", "● → nodes[1]", "h1")])], [igBuf(igV6.replace("↓[1] |", "↓● |").replace("↓[2]", "↓●"), "live", "h2 h3"), igKids("h2", "[1]"), igKids("h3", "[2]")],
          { o: "a: parent Some(0), children [2]" }),
        S(28, [f("main", [igNodes(), ...igIds(3), v("old", "usize", "val", "0"), v("n", "&Node", "ref", "● → nodes[2]", "h1")])], [igBuf(igV6.replace("↓[1] |", "↓● |").replace("↓[2]", "↓●"), "live", "h2 h3"), igKids("h2", "[1]"), igKids("h3", "[2]")],
          { o: "b: parent Some(1), children []", n: "The tree is now root → a → b, and the parent links agree." }),
        S(30, [f("main", [v("nodes", "Vec<Node>", "dropped"), ...igIds(3), v("old", "usize", "val", "0")])], [igBuf(igV6, "freed"), igKids("h2", "[1]", "freed"), igKids("h3", "[2]", "freed")],
          { n: "Dropping `nodes` drops each `Node` (freeing its children list) and then the one buffer. The links are only numbers, so a cycle couldn't keep anything alive." }),
      ],
    },
    {
      id: "broken", name: "Two borrows",
      code: `${igHead}    let a_node = &mut nodes[a];
    let old = nodes[b].parent.unwrap();
    a_node.children.push(b);
    nodes[old].children.retain(|&c| c != b);
    nodes[b].parent = Some(a);
${igLoop}`,
      err: {
        kind: "compile", lines: [23],
        text: `error[E0502]: cannot borrow \`nodes\` as immutable because it is also borrowed as mutable
  --> src/main.rs:23:15
   |
22 |     let a_node = &mut nodes[a];
   |                       ----- mutable borrow occurs here
23 |     let old = nodes[b].parent.unwrap();
   |               ^^^^^ immutable borrow occurs here
24 |     a_node.children.push(b);
   |     --------------- mutable borrow later used here
   |
   = help: use \`.split_at_mut(position)\` to obtain two mutable non-overlapping sub-slices`,
      },
      steps: [
        S(20, [f("main", [igNodes(), ...igIds(3)])], [igBuf(igV3.replace("↓[1, 2]", "↓●"), "live", "h2"), igKids("h2", "[1, 2]")]),
        S(22, [f("main", [igNodes(), ...igIds(3), v("a_node", "&mut Node", "mut", "● → nodes[1]", "h1")])], [igBuf(igV3.replace("↓[1, 2]", "↓●"), "live", "h2"), igKids("h2", "[1, 2]")],
          { n: "`&mut nodes[a]` calls `IndexMut::index_mut(&mut nodes, 1)`. The borrow checker doesn't know which slot you took: it sees an exclusive borrow of all of `nodes`." }),
        S(23, [f("main", [v("nodes", "Vec<Node>", "bad", null, "h1"), ...igIds(3), v("a_node", "&mut Node", "bad", "● → nodes[1]", "h1")])], [igBuf(igV3.replace("↓[1, 2]", "↓●"), "live", "h2"), igKids("h2", "[1, 2]")],
          { n: "Reading `nodes[b]` needs `&nodes` while `a_node` is still live (it's used on line 24). Slots 1 and 2 never overlap, but indices are runtime values, so rustc can't prove that." }),
        S(24, [f("main", [igNodes(), ...igIds(3), v("a_node", "&mut Node", "bad", "● → nodes[1]", "h1")])], [igBuf(igV3.replace("↓[1, 2]", "↓●"), "live", "h2"), igKids("h2", "[1, 2]")],
          { n: "Fix: read `nodes[b]` first and only then take `&mut nodes[a]`, as the Works variant does. If you truly need two nodes at once, `split_at_mut` gives two non-overlapping `&mut` slices." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ clone-box */
const cbSq = (id, side, s = "live") => hp(id, "Square", `side ${side}`, id === "h1" ? "a's shape · vtable: Square as Shape" : "b's shape · new allocation", s);
const cbA = (s = "own") => s === "own" ? v("a", "Holder", "own", "shape: data ptr · vtable ptr", "h1") : v("a", "Holder", s);
const cbB = (s = "own") => s === "own" ? v("b", "Holder", "own", "shape: data ptr · vtable ptr", "h2") : v("b", "Holder", s);
const cbBoxClone = () => f("<Box<dyn Shape> as Clone>::clone", [v("self", "&Box<dyn Shape>", "ref", null, "@main.a")], { l: 26 });
const cbHolderClone = () => f("Holder::clone (derived)", [v("self", "&Holder", "ref", null, "@main.a")], { l: 30 });

RF.lab({
  id: "clone-box", cat: "smart", title: "Cloning a Box<dyn Trait>",
  q: "`Holder` has a field `shape: Box<dyn Shape>`. What happens with `#[derive(Clone)]` on `Holder`?",
  opts: ["It compiles, and `clone()` copies the fat pointer so both share one shape", "A compile error: `Box<dyn Shape>` is only `Clone` if `dyn Shape` is, and it isn't", "It compiles, and `clone()` deep-copies the shape through the vtable"],
  ans: 1,
  why: "The derive generates `shape: self.shape.clone()`. `Box<T>` implements `Clone` only when `T: Clone`, and nothing says `dyn Shape` is `Clone`. You can't just add `Clone` as a supertrait either: `clone()` returns `Self`, so it can't go in a vtable.",
  key: "To clone a `Box<dyn Trait>`, add a `clone_box(&self) -> Box<dyn Trait>` method that each type implements, then `impl Clone for Box<dyn Trait>` by calling it.",
  explain: `<p><code>Clone::clone</code> returns <code>Self</code>, a value of a known size. Behind <code>dyn Shape</code> the compiler doesn't know the concrete type, so it can't write that signature into a vtable. That makes <code>Clone</code> unusable as <code>dyn</code>, and <code>trait Shape: Clone</code> would make <code>Shape</code> unusable as <code>dyn</code> too. The rules are in <b>Which traits can be dyn? (dyn compatibility)</b>.</p>
<p>The fix is to ask for something that <i>can</i> go in a vtable: <code>fn clone_box(&amp;self) -&gt; Box&lt;dyn Shape&gt;</code>. It takes a reference and returns a box, both fixed-size. Each type implements it as <code>Box::new(self.clone())</code>, where the concrete type is known.</p>
<ul><li><code>impl Clone for Box&lt;dyn Shape&gt;</code> calls <code>clone_box()</code>. The orphan rule allows it because <code>dyn Shape</code> is your type.</li>
<li>Now <code>#[derive(Clone)]</code> on <code>Holder</code> works, and <code>Vec&lt;Box&lt;dyn Shape&gt;&gt;</code> is <code>Clone</code> too.</li>
<li>Every clone is a <b>new heap allocation</b>: a deep copy. Changing <code>b</code>'s shape leaves <code>a</code>'s alone. If you want shared, not copied, use <code>Rc&lt;dyn Shape&gt;</code>.</li></ul>
<p>To avoid writing <code>clone_box</code> in every type, crates often use a helper supertrait with a blanket impl: <code>trait ShapeClone { fn clone_box(&amp;self) -&gt; Box&lt;dyn Shape&gt;; }</code> and <code>impl&lt;T: Shape + Clone + 'static&gt; ShapeClone for T</code>, with <code>trait Shape: ShapeClone</code>. The <code>dyn-clone</code> crate packages this.</p>`,
  variants: [
    {
      id: "works", name: "clone_box",
      code: `trait Shape {
    fn area(&self) -> f64;
    fn scale(&mut self, k: f64);
    fn clone_box(&self) -> Box<dyn Shape>;
}

#[derive(Clone)]
struct Square {
    side: f64,
}

impl Shape for Square {
    fn area(&self) -> f64 {
        self.side * self.side
    }
    fn scale(&mut self, k: f64) {
        self.side *= k;
    }
    fn clone_box(&self) -> Box<dyn Shape> {
        Box::new(self.clone())
    }
}

impl Clone for Box<dyn Shape> {
    fn clone(&self) -> Self {
        self.clone_box()
    }
}

#[derive(Clone)]
struct Holder {
    shape: Box<dyn Shape>,
}

fn main() {
    let a = Holder { shape: Box::new(Square { side: 2.0 }) };
    let mut b = a.clone();
    b.shape.scale(2.0);
    println!("a: {}", a.shape.area());
    println!("b: {}", b.shape.area());
}`,
      steps: [
        S(36, [f("main", [cbA()])], [cbSq("h1", "2.0")],
          { n: "One `Square` on the heap. `a.shape` holds its address and the vtable for `Square as Shape`, which now has a `clone_box` entry." }),
        S(30, [cbHolderClone(), f("main", [cbA(), v("b", "Holder", "uninit")], { l: 37 })], [cbSq("h1", "2.0")],
          { n: "`a.clone()` runs the derived `Holder::clone`, which clones each field. For `shape` it needs `Box<dyn Shape>: Clone`, and our impl on line 24 provides it." }),
        S(26, [cbBoxClone(), cbHolderClone(), f("main", [cbA(), v("b", "Holder", "uninit")], { l: 37 })], [cbSq("h1", "2.0")],
          { n: "`self.clone_box()` is a dynamic call: it reads `clone_box` from the vtable and lands in `Square`'s version." }),
        S(20, [f("Square::clone_box", [v("self", "&Square", "ref", null, "h1")]), cbBoxClone(), cbHolderClone(), f("main", [cbA(), v("b", "Holder", "uninit")], { l: 37 })], [cbSq("h1", "2.0"), cbSq("h2", "2.0")],
          { n: "Inside `Square::clone_box` the type is known, so `self.clone()` is the derived `Square::clone`. `Box::new` puts the copy in a new heap allocation and returns it as `Box<dyn Shape>`." }),
        S(37, [f("main", [cbA(), cbB()])], [cbSq("h1", "2.0"), cbSq("h2", "2.0")],
          { n: "Two separate `Square`s. Both fat pointers use the same vtable, but their data pointers differ." }),
        S(38, [f("main", [cbA(), cbB()])], [cbSq("h1", "2.0"), cbSq("h2", "4.0")],
          { n: "`scale` changes `b`'s copy only. A deep copy is independent." }),
        S(39, [f("main", [cbA(), cbB()])], [cbSq("h1", "2.0"), cbSq("h2", "4.0")], { o: "a: 4" }),
        S(40, [f("main", [cbA(), cbB()])], [cbSq("h1", "2.0"), cbSq("h2", "4.0")], { o: "b: 16" }),
        S(41, [f("main", [cbA("dropped"), cbB("dropped")])], [cbSq("h1", "2.0", "freed"), cbSq("h2", "4.0", "freed")],
          { n: "`b` is dropped first, then `a`. Each `Box` frees its own `Square`, through the drop entry in the vtable." }),
      ],
    },
    {
      id: "broken", name: "derive fails",
      code: `trait Shape {
    fn area(&self) -> f64;
}

#[derive(Clone)]
struct Square {
    side: f64,
}

impl Shape for Square {
    fn area(&self) -> f64 {
        self.side * self.side
    }
}

#[derive(Clone)]
struct Holder {
    shape: Box<dyn Shape>,
}

fn main() {
    let a = Holder { shape: Box::new(Square { side: 2.0 }) };
    let b = a.clone();
    println!("{} {}", a.shape.area(), b.shape.area());
}`,
      err: {
        kind: "compile", lines: [16, 18],
        text: `error[E0277]: the trait bound \`dyn Shape: Clone\` is not satisfied
  --> src/main.rs:18:5
   |
16 | #[derive(Clone)]
   |          ----- in this derive macro expansion
17 | struct Holder {
18 |     shape: Box<dyn Shape>,
   |     ^^^^^^^^^^^^^^^^^^^^^ the trait \`Clone\` is not implemented for \`dyn Shape\`
   |
   = note: required for \`Box<dyn Shape>\` to implement \`Clone\``,
      },
      steps: [
        S(22, [f("main", [cbA()])], [cbSq("h1", "2.0")],
          { n: "`a.shape` is a fat pointer: one pointer to the `Square` on the heap, one to the vtable for `Square as Shape`." }),
        S(18, [f("main", [cbA(), v("b", "Holder", "bad", "a.clone()?")], { l: 23 })], [cbSq("h1", "2.0")],
          { n: "The derive expands to `Holder { shape: self.shape.clone() }`. `Box<T>: Clone` needs `T: Clone`. Here `T` is `dyn Shape`, and the vtable has no clone entry to call. The error points at the field, inside the derive." }),
      ],
    },
  ],
});
}
