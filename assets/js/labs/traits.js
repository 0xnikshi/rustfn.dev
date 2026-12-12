RF.category("traits", "Structs & traits", "Methods take `self` by value or by reference, and traits pick code at compile time or through a vtable.", "puzzle");

/* ------------------------------------------------------------------ methods */
RF.lab({
  id: "methods-self", cat: "traits", title: "self, &self and &mut self",
  q: "After `let msg = acc.close();`, can `main` still call `acc.balance()`?",
  opts: ["Yes: methods always borrow the struct they're called on", "No: `close` takes `self`, so `acc` moved into the method", "Yes, but only because `balance` takes `&self`"],
  ans: 1,
  why: "The receiver works like any other parameter. `&self` lends the value, `&mut self` lends it for mutation, and `self` takes ownership. `acc.close()` moves `acc` into `close`, which drops whatever it doesn't return.",
  key: "The receiver type decides ownership: `&self` reads, `&mut self` writes, `self` consumes.",
  explain: `<p>A method is a function whose first parameter is called <code>self</code>. Its type is written in shorthand:</p>
<ul><li><code>&amp;self</code> is <code>self: &amp;Account</code>. The method gets a shared reference and the caller keeps ownership.</li><li><code>&amp;mut self</code> is <code>self: &amp;mut Account</code>. The method can change fields, and the caller's variable must be declared <code>mut</code>.</li><li><code>self</code> is <code>self: Account</code>. The value moves into the method's frame, just like passing a <code>String</code> to a function.</li></ul>
<p>The method-call syntax <code>acc.deposit(5)</code> inserts the <code>&amp;mut</code> for you. It's sugar for <code>Account::deposit(&amp;mut acc, 5)</code>, so the borrow is still there, just not written out.</p>
<p>In the Memory view, the <code>&amp;self</code> and <code>&amp;mut self</code> frames hold an arrow back to <code>main.acc</code>, while the <code>close</code> frame owns the struct and its <code>String</code> outright.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `struct Account {
    owner: String,
    balance: i64,
}

impl Account {
    fn balance(&self) -> i64 {
        self.balance
    }

    fn deposit(&mut self, amount: i64) {
        self.balance += amount;
    }

    fn close(self) -> String {
        format!("closed {} with {}", self.owner, self.balance)
    }
}

fn main() {
    let mut acc = Account { owner: String::from("ann"), balance: 10 };
    acc.deposit(5);
    println!("balance {}", acc.balance());
    let msg = acc.close();
    println!("{msg}");
}`,
      steps: [
        S(21, [f("main", [v("acc", "Account", "own", "{ owner: ●, balance: 10 }", "h1")])], [hp("h1", "heap bytes", '"ann"', "len 3 · cap 3")],
          { n: "`acc` is a struct on `main`'s stack. Its `owner` field is a `String` that owns 3 bytes on the heap." }),
        S(12, [f("Account::deposit", [v("self", "&mut Account", "mut", null, "@main.acc"), v("amount", "i64", "val", "5")]), f("main", [v("acc", "Account", "own", "{ owner: ●, balance: 15 }", "h1")])], [hp("h1", "heap bytes", '"ann"', "len 3 · cap 3")],
          { n: "`acc.deposit(5)` is `Account::deposit(&mut acc, 5)`. The new frame holds a mutable reference, so writing `self.balance` changes `main`'s `acc`." }),
        S(8, [f("Account::balance", [v("self", "&Account", "ref", null, "@main.acc")]), f("main", [v("acc", "Account", "own", "{ owner: ●, balance: 15 }", "h1")])], [hp("h1", "heap bytes", '"ann"', "len 3 · cap 3")],
          { n: "`balance` only needs to read, so it takes `&self`. When it returns, the borrow ends and `acc` is untouched." }),
        S(23, [f("main", [v("acc", "Account", "own", "{ owner: ●, balance: 15 }", "h1")])], [hp("h1", "heap bytes", '"ann"', "len 3 · cap 3")], { o: "balance 15" }),
        S(16, [f("Account::close", [v("self", "Account", "own", "{ owner: ●, balance: 15 }", "h1")]), f("main", [v("acc", "Account", "moved", "moved → close"), v("msg", "String", "uninit")])],
          [hp("h1", "heap bytes", '"ann"', "len 3 · cap 3"), hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 26")],
          { n: "`close` takes `self` by value. The struct moves into `close`'s frame, which now owns the `\"ann\"` buffer. `format!` allocates a new string. It guesses the size up front (twice the 13 bytes of fixed text), so the capacity is 26 for 18 bytes of text." }),
        S(17, [f("Account::close", [v("self", "Account", "dropped")]), f("main", [v("acc", "Account", "moved", "moved → close"), v("msg", "String", "uninit")])],
          [hp("h1", "heap bytes", '"ann"', "len 3 · cap 3", "freed"), hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 26")],
          { n: "`close` returns the new string and drops `self`, which frees the `owner` buffer." }),
        S(24, [f("main", [v("acc", "Account", "moved", "moved → close"), v("msg", "String", "own", null, "h2")])], [hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 26")],
          { n: "The returned `String` moves into `msg`. `acc` is gone for good." }),
        S(25, [f("main", [v("acc", "Account", "moved", "moved → close"), v("msg", "String", "own", null, "h2")])], [hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 26")], { o: "closed ann with 15" }),
        S(26, [f("main", [v("acc", "Account", "moved", "moved → close"), v("msg", "String", "dropped")])], [hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 26", "freed")],
          { n: "Only `msg` is dropped here. `acc` was moved, so no drop code runs for it." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `struct Account {
    owner: String,
    balance: i64,
}

impl Account {
    fn balance(&self) -> i64 {
        self.balance
    }

    fn deposit(&mut self, amount: i64) {
        self.balance += amount;
    }

    fn close(self) -> String {
        format!("closed {} with {}", self.owner, self.balance)
    }
}

fn main() {
    let mut acc = Account { owner: String::from("ann"), balance: 10 };
    acc.deposit(5);
    let msg = acc.close();
    println!("{msg}");
    println!("balance {}", acc.balance());
}`,
      err: {
        kind: "compile", lines: [25],
        text: `error[E0382]: borrow of moved value: \`acc\`
  --> src/main.rs:25:28
   |
21 |     let mut acc = Account { owner: String::from("ann"), balance: 10 };
   |         ------- move occurs because \`acc\` has type \`Account\`, which does not implement the \`Copy\` trait
22 |     acc.deposit(5);
23 |     let msg = acc.close();
   |                   ------- \`acc\` moved due to this method call
24 |     println!("{msg}");
25 |     println!("balance {}", acc.balance());
   |                            ^^^ value borrowed here after move
   |
note: \`Account::close\` takes ownership of the receiver \`self\`, which moves \`acc\`
  --> src/main.rs:15:14
   |
15 |     fn close(self) -> String {
   |              ^^^^`,
      },
      steps: [
        S(22, [f("main", [v("acc", "Account", "own", "{ owner: ●, balance: 15 }", "h1")])], [hp("h1", "heap bytes", '"ann"', "len 3 · cap 3")],
          { n: "`deposit` borrows `acc` mutably and gives it back." }),
        S(16, [f("Account::close", [v("self", "Account", "own", "{ owner: ●, balance: 15 }", "h1")]), f("main", [v("acc", "Account", "moved", "moved → close"), v("msg", "String", "uninit")])],
          [hp("h1", "heap bytes", '"ann"', "len 3 · cap 3"), hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 26")],
          { n: "`close(self)` takes ownership. The struct now lives in `close`'s frame." }),
        S(23, [f("main", [v("acc", "Account", "moved", "moved → close"), v("msg", "String", "own", null, "h2")])], [hp("h1", "heap bytes", '"ann"', "len 3 · cap 3", "freed"), hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 26")],
          { n: "`close` dropped `self` when it returned, so the `owner` buffer is already freed." }),
        S(25, [f("main", [v("acc", "Account", "bad", "used after move"), v("msg", "String", "own", null, "h2")])], [hp("h1", "heap bytes", '"ann"', "len 3 · cap 3", "freed"), hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 26")],
          { n: "`acc.balance()` would need `&acc`, but `acc` was moved. That's E0382. Call `balance` before `close`, or make `close` take `&mut self`." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ generics */
RF.lab({
  id: "generics", cat: "traits", title: "Generics and trait bounds",
  q: "In the Broken variant, `largest<T: Copy>` uses `x > max`. Both `i32` and `f64` support `>`. Does it compile?",
  opts: ["Yes: rustc checks the body with each real type it's called with", "No: the body is checked once against the bounds, and `Copy` doesn't promise `>`", "No: generic functions can't use operators at all"],
  ans: 1,
  why: "A generic body is type-checked once, against its bounds alone, not against the types you happen to call it with. `Copy` says nothing about comparing, so `x > max` means nothing for an arbitrary `T`: E0369. Adding `PartialOrd` to the bound makes the promise, and from then on every caller has to keep it.",
  key: "Inside a generic function, `T` can only do what its bounds promise. The body is checked once against the bounds, and each call is checked against them too.",
  explain: `<p>Inside <code>largest</code>, the compiler knows nothing about <code>T</code> except what the bounds promise:</p>
<ul><li><code>PartialOrd</code> allows <code>x &gt; max</code>.</li><li><code>Copy</code> allows <code>let mut max = xs[0];</code> and <code>for &amp;x in xs</code>, which copy elements out of a borrowed slice.</li></ul>
<p>The bounds are a contract with two sides. The <b>body</b> may use only what they promise: drop <code>PartialOrd</code> and <code>&gt;</code> is rejected (the Broken variant), even if every caller passes numbers. The <b>caller</b> must supply a type that keeps the promise: call <code>largest</code> on a slice of a struct without <code>PartialOrd</code> and the error (E0277) points at the call, not at the body.</p>
<p>That's what makes generic code safe to change: if it compiles against its bounds, it works for every type that meets them. How it's compiled, one copy per type, is the subject of <b>Generics are copied, dyn is looked up</b>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn largest<T: PartialOrd + Copy>(xs: &[T]) -> T {
    let mut max = xs[0];
    for &x in xs {
        if x > max {
            max = x;
        }
    }
    max
}

fn main() {
    let ints = [3, 9, 4];
    let floats = [1.5, 0.5];
    println!("{}", largest(&ints));
    println!("{}", largest(&floats));
}`,
      steps: [
        S(12, [f("main", [v("ints", "[i32; 3]", "val", "[3, 9, 4]")])], [], { n: "A fixed-size array lives entirely on the stack. Nothing here touches the heap." }),
        S(13, [f("main", [v("ints", "[i32; 3]", "val", "[3, 9, 4]"), v("floats", "[f64; 2]", "val", "[1.5, 0.5]")])], []),
        S(2, [f("largest::<i32>", [v("xs", "&[i32]", "ref", null, "@main.ints"), v("max", "i32", "val", "3")]), f("main", [v("ints", "[i32; 3]", "val", "[3, 9, 4]"), v("floats", "[f64; 2]", "val", "[1.5, 0.5]")])], [],
          { n: "`T` is inferred as `i32`, so this calls `largest::<i32>`, a copy the compiler generated with every `T` replaced by `i32`. `xs` borrows the array and `max` is a copy of the first element." }),
        S(5, [f("largest::<i32>", [v("xs", "&[i32]", "ref", null, "@main.ints"), v("max", "i32", "val", "9"), v("x", "i32", "val", "9")]), f("main", [v("ints", "[i32; 3]", "val", "[3, 9, 4]"), v("floats", "[f64; 2]", "val", "[1.5, 0.5]")])], [],
          { n: "`9 > 3`, so `max` becomes 9. In this copy, `>` is a plain integer comparison." }),
        S(8, [f("largest::<i32>", [v("xs", "&[i32]", "ref", null, "@main.ints"), v("max", "i32", "val", "9")]), f("main", [v("ints", "[i32; 3]", "val", "[3, 9, 4]"), v("floats", "[f64; 2]", "val", "[1.5, 0.5]")])], [],
          { n: "`4` isn't larger, so the loop ends with 9. `max` is returned by copy." }),
        S(14, [f("main", [v("ints", "[i32; 3]", "val", "[3, 9, 4]"), v("floats", "[f64; 2]", "val", "[1.5, 0.5]")])], [], { o: "9" }),
        S(2, [f("largest::<f64>", [v("xs", "&[f64]", "ref", null, "@main.floats"), v("max", "f64", "val", "1.5")]), f("main", [v("ints", "[i32; 3]", "val", "[3, 9, 4]"), v("floats", "[f64; 2]", "val", "[1.5, 0.5]")])], [],
          { n: "A different function: `largest::<f64>`. Same source, but compiled separately for 8-byte floats." }),
        S(8, [f("largest::<f64>", [v("xs", "&[f64]", "ref", null, "@main.floats"), v("max", "f64", "val", "1.5")]), f("main", [v("ints", "[i32; 3]", "val", "[3, 9, 4]"), v("floats", "[f64; 2]", "val", "[1.5, 0.5]")])], [],
          { n: "`0.5 > 1.5` is false, so `max` stays 1.5." }),
        S(15, [f("main", [v("ints", "[i32; 3]", "val", "[3, 9, 4]"), v("floats", "[f64; 2]", "val", "[1.5, 0.5]")])], [], { o: "1.5" }),
        S(16, [f("main", [v("ints", "[i32; 3]", "dropped"), v("floats", "[f64; 2]", "dropped")])], [], { n: "Both arrays are popped off the stack. There's nothing to free." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn largest<T: Copy>(xs: &[T]) -> T {
    let mut max = xs[0];
    for &x in xs {
        if x > max {
            max = x;
        }
    }
    max
}

fn main() {
    let ints = [3, 9, 4];
    println!("{}", largest(&ints));
}`,
      err: {
        kind: "compile", lines: [1, 4],
        text: `error[E0369]: binary operation \`>\` cannot be applied to type \`T\`
 --> src/main.rs:4:14
  |
4 |         if x > max {
  |            - ^ --- T
  |            |
  |            T
  |
help: consider further restricting type parameter \`T\` with trait \`PartialOrd\`
  |
1 | fn largest<T: Copy + std::cmp::PartialOrd>(xs: &[T]) -> T {
  |                    ++++++++++++++++++++++`,
      },
      steps: [],
    },
  ],
});

/* ------------------------------------------------------------------ trait objects */
RF.lab({
  id: "trait-objects", cat: "traits", title: "Trait objects: Box<dyn Trait>",
  q: "How does `s.area()` know whether to run `Circle::area` or `Square::area`?",
  opts: ["The compiler picks one at compile time, like with generics", "Each `Box<dyn Shape>` also carries a pointer to a vtable, and the call looks up `area` there at runtime", "Rust stores the type name and matches on it at runtime"],
  ans: 1,
  why: "A `Box<dyn Shape>` is a *fat pointer*: one pointer to the value and one to a vtable for that value's concrete type. The vtable holds the address of that type's `area`, so `s.area()` is an indirect call through it.",
  key: "`dyn Trait` trades compile-time dispatch for flexibility: different types behind one pointer type, with each call looked up through a vtable.",
  explain: `<p>A <code>Vec</code> stores elements of one size and one type. <code>Circle</code> and <code>Square</code> are different types, so they can't sit in a <code>Vec</code> side by side. Boxing them as <code>Box&lt;dyn Shape&gt;</code> gives every element the same type and the same size: two pointers, 16 bytes.</p>
<ul><li>The <b>data pointer</b> points to the <code>Circle</code> or <code>Square</code> on the heap.</li><li>The <b>vtable pointer</b> points to a table the compiler built for that type. It holds the size, alignment, drop function and <code>area</code>. Vtables live in static memory, not on the heap, and are never freed.</li></ul>
<p>Calling <code>s.area()</code> reads the function address out of the vtable and calls it with the data pointer as <code>&amp;self</code>. That's <b>dynamic dispatch</b>. Generics use static dispatch: one copy per type, no lookup.</p>
<p>Not every trait can be used as <code>dyn</code>. A method that returns <code>Self</code> or has its own type parameters can't be put in a vtable.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `trait Shape {
    fn area(&self) -> f64;
}

struct Circle {
    r: f64,
}

struct Square {
    side: f64,
}

impl Shape for Circle {
    fn area(&self) -> f64 {
        3.14 * self.r * self.r
    }
}

impl Shape for Square {
    fn area(&self) -> f64 {
        self.side * self.side
    }
}

fn main() {
    let shapes: Vec<Box<dyn Shape>> = vec![
        Box::new(Circle { r: 1.0 }),
        Box::new(Square { side: 2.0 }),
    ];
    for s in &shapes {
        println!("{}", s.area());
    }
}`,
      steps: [
        S(26, [f("main", [v("shapes", "Vec<Box<dyn Shape>>", "own", "len 2 · cap 2", "h1")])],
          [hp("h1", "[Box<dyn Shape>; 2]", "[(●, ●), (●, ●)]", "2 fat pointers · 32 bytes", "live", "h2 vt1 h3 vt2"), hp("h2", "Circle", "Circle { r: 1.0 }", "8 bytes"), hp("vt1", "vtable", "Circle::area", "static · drop, size 8, align 8"), hp("h3", "Square", "Square { side: 2.0 }", "8 bytes"), hp("vt2", "vtable", "Square::area", "static · drop, size 8, align 8")],
          { n: "Three heap allocations: the `Vec` buffer and one per `Box`. Each element is a fat pointer: one arrow to the shape's data and one to its type's vtable." }),
        S(30, [f("main", [v("shapes", "Vec<Box<dyn Shape>>", "own", "len 2 · cap 2", "h1"), v("s", "&Box<dyn Shape>", "ref", "element 0", "h1")])],
          [hp("h1", "[Box<dyn Shape>; 2]", "[(●, ●), (●, ●)]", "2 fat pointers · 32 bytes", "live", "h2 vt1 h3 vt2"), hp("h2", "Circle", "Circle { r: 1.0 }", "8 bytes"), hp("vt1", "vtable", "Circle::area", "static · drop, size 8, align 8"), hp("h3", "Square", "Square { side: 2.0 }", "8 bytes"), hp("vt2", "vtable", "Square::area", "static · drop, size 8, align 8")],
          { n: "Iterating over `&shapes` borrows each element in turn. `s` is a reference to the first box." }),
        S(15, [f("Circle::area", [v("self", "&Circle", "ref", null, "h2")]), f("main", [v("shapes", "Vec<Box<dyn Shape>>", "own", "len 2 · cap 2", "h1"), v("s", "&Box<dyn Shape>", "ref", "element 0", "h1")])],
          [hp("h1", "[Box<dyn Shape>; 2]", "[(●, ●), (●, ●)]", "2 fat pointers · 32 bytes", "live", "h2 vt1 h3 vt2"), hp("h2", "Circle", "Circle { r: 1.0 }", "8 bytes"), hp("vt1", "vtable", "Circle::area", "static · drop, size 8, align 8"), hp("h3", "Square", "Square { side: 2.0 }", "8 bytes"), hp("vt2", "vtable", "Square::area", "static · drop, size 8, align 8")],
          { n: "`s.area()` reads the `area` slot from `vt1`, finds `Circle::area`, and calls it with the data pointer as `self`." }),
        S(31, [f("main", [v("shapes", "Vec<Box<dyn Shape>>", "own", "len 2 · cap 2", "h1"), v("s", "&Box<dyn Shape>", "ref", "element 0", "h1")])],
          [hp("h1", "[Box<dyn Shape>; 2]", "[(●, ●), (●, ●)]", "2 fat pointers · 32 bytes", "live", "h2 vt1 h3 vt2"), hp("h2", "Circle", "Circle { r: 1.0 }", "8 bytes"), hp("vt1", "vtable", "Circle::area", "static · drop, size 8, align 8"), hp("h3", "Square", "Square { side: 2.0 }", "8 bytes"), hp("vt2", "vtable", "Square::area", "static · drop, size 8, align 8")],
          { o: "3.14" }),
        S(21, [f("Square::area", [v("self", "&Square", "ref", null, "h3")]), f("main", [v("shapes", "Vec<Box<dyn Shape>>", "own", "len 2 · cap 2", "h1"), v("s", "&Box<dyn Shape>", "ref", "element 1", "h1")])],
          [hp("h1", "[Box<dyn Shape>; 2]", "[(●, ●), (●, ●)]", "2 fat pointers · 32 bytes", "live", "h2 vt1 h3 vt2"), hp("h2", "Circle", "Circle { r: 1.0 }", "8 bytes"), hp("vt1", "vtable", "Circle::area", "static · drop, size 8, align 8"), hp("h3", "Square", "Square { side: 2.0 }", "8 bytes"), hp("vt2", "vtable", "Square::area", "static · drop, size 8, align 8")],
          { n: "Same line of source, different target: the second element's vtable is `vt2`, so this call lands in `Square::area`." }),
        S(31, [f("main", [v("shapes", "Vec<Box<dyn Shape>>", "own", "len 2 · cap 2", "h1"), v("s", "&Box<dyn Shape>", "ref", "element 1", "h1")])],
          [hp("h1", "[Box<dyn Shape>; 2]", "[(●, ●), (●, ●)]", "2 fat pointers · 32 bytes", "live", "h2 vt1 h3 vt2"), hp("h2", "Circle", "Circle { r: 1.0 }", "8 bytes"), hp("vt1", "vtable", "Circle::area", "static · drop, size 8, align 8"), hp("h3", "Square", "Square { side: 2.0 }", "8 bytes"), hp("vt2", "vtable", "Square::area", "static · drop, size 8, align 8")],
          { o: "4" }),
        S(33, [f("main", [v("shapes", "Vec<Box<dyn Shape>>", "dropped")])],
          [hp("h1", "[Box<dyn Shape>; 2]", "[(●, ●), (●, ●)]", "2 fat pointers · 32 bytes", "freed"), hp("h2", "Circle", "Circle { r: 1.0 }", "8 bytes", "freed"), hp("vt1", "vtable", "Circle::area", "static · drop, size 8, align 8"), hp("h3", "Square", "Square { side: 2.0 }", "8 bytes", "freed"), hp("vt2", "vtable", "Square::area", "static · drop, size 8, align 8")],
          { n: "Dropping `shapes` drops each box. A box uses its vtable's drop function and size to free its value, then the `Vec` buffer is freed. The vtables are static and stay." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `trait Shape {
    fn area(&self) -> f64;
}

struct Circle {
    r: f64,
}

struct Square {
    side: f64,
}

impl Shape for Circle {
    fn area(&self) -> f64 {
        3.14 * self.r * self.r
    }
}

impl Shape for Square {
    fn area(&self) -> f64 {
        self.side * self.side
    }
}

fn main() {
    let shapes = vec![
        Circle { r: 1.0 },
        Square { side: 2.0 },
    ];
    for s in &shapes {
        println!("{}", s.area());
    }
}`,
      err: {
        kind: "compile", lines: [28],
        text: `error[E0308]: mismatched types
  --> src/main.rs:28:9
   |
28 |         Square { side: 2.0 },
   |         ^^^^^^^^^^^^^^^^^^^^ expected \`Circle\`, found \`Square\``,
      },
      steps: [],
    },
  ],
});


{
const dHeap = (st = "live") => [
  hp("h1", "heap bytes", '"ann"', "len 3 · cap 3", st),
  hp("h2", "String", "{ ptr ●, len 3, cap 3 }", "Box contents · 24 bytes", st, "h3"),
  hp("h3", "heap bytes", '"bob"', "len 3 · cap 3", st),
  hp("h4", "heap bytes", '"cy"', "len 2 · cap 2", st),
];
const dMain = () => f("main", [v("s", "String", "own", null, "h1"), v("b", "Box<String>", "own", null, "h2"), v("n", "Name", "own", "Name(●)", "h4")]);
RF.lab({
  id: "deref-coercion", cat: "traits", title: "Deref coercion: why &String works as &str",
  q: "`greet` takes `&str`. Which of `greet(&s)` (a `String`), `greet(&b)` (a `Box<String>`) and `greet(&n)` (your own `Name` with `impl Deref<Target = str>`) compile?",
  opts: ["Only `greet(&s)`: the others need `.as_str()`", "All three: the compiler inserts `*` derefs until the type is `&str`", "None: you must always write `s.as_str()`"],
  ans: 1,
  why: "When a reference has the wrong type, the compiler tries dereferencing it through `Deref` impls until it matches. `&String` becomes `&str` in one step, `&Box<String>` in two, and `&Name` through your own `deref`. This is *deref coercion*, and it only happens on references.",
  key: "If `T: Deref<Target = U>`, a `&T` coerces to `&U` wherever a `&U` is expected. The compiler chains as many steps as needed.",
  explain: `<p><code>String</code> implements <code>Deref&lt;Target = str&gt;</code>, and <code>Box&lt;T&gt;</code> implements <code>Deref&lt;Target = T&gt;</code>. When an argument is a reference of the wrong type, the compiler keeps adding a <code>*</code> through these impls until the types match:</p>
<ul><li><code>&amp;s</code>: <code>&amp;String</code> → <code>&amp;str</code>. Written out, <code>&amp;*s</code>.</li><li><code>&amp;b</code>: <code>&amp;Box&lt;String&gt;</code> → <code>&amp;String</code> → <code>&amp;str</code>. Written out, <code>&amp;**b</code>. In the Memory view, follow the arrows <code>b</code> → box → <code>"bob"</code>: <code>name</code> ends up pointing straight at the last one.</li><li><code>&amp;n</code>: <code>&amp;Name</code> → <code>&amp;str</code> through your <code>Name::deref</code>, which you can see run at line 8.</li></ul>
<p>It all happens at compile time and costs a pointer load per step at most. The same rule is why you can call <code>str</code> methods like <code>len</code> on a <code>String</code> or a <code>Box&lt;String&gt;</code>.</p>
<p>Coercion turns references into other references. It never borrows for you: in the <b>Broken</b> variant, <code>greet(s)</code> passes a <code>String</code> by value, so you get E0308 and must write <code>&amp;s</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::ops::Deref;

struct Name(String);

impl Deref for Name {
    type Target = str;
    fn deref(&self) -> &str {
        &self.0
    }
}

fn greet(name: &str) {
    println!("hi {name} ({} bytes)", name.len());
}

fn main() {
    let s = String::from("ann");
    let b = Box::new(String::from("bob"));
    let n = Name(String::from("cy"));
    greet(&s);
    greet(&b);
    greet(&n);
}`,
      steps: [
        S(17, [f("main", [v("s", "String", "own", null, "h1")])], [dHeap()[0]],
          { n: "`s` is a `String` header on the stack (pointer, length, capacity) that owns 3 bytes on the heap." }),
        S(18, [f("main", [v("s", "String", "own", null, "h1"), v("b", "Box<String>", "own", null, "h2")])], dHeap().slice(0, 3),
          { n: "`Box::new` moves the `String` header itself onto the heap. So `b` is two hops from its text: `b` → box (the header) → `\"bob\"`." }),
        S(19, [dMain()], dHeap(),
          { n: "`Name` is a tuple struct around a `String`. It implements `Deref<Target = str>`, so the compiler knows how to get a `&str` out of a `&Name`." }),
        S(13, [f("greet", [v("name", "&str", "ref", "ptr · len 3", "h1")]), dMain()], dHeap(),
          { o: "hi ann (3 bytes)", n: "`&s` is a `&String`, but `greet` wants `&str`. `String: Deref<Target = str>`, so the compiler rewrites the argument to `&*s`. `name` is a pointer and a length that point straight at the bytes." }),
        S(13, [f("greet", [v("name", "&str", "ref", "ptr · len 3", "h3")]), dMain()], dHeap(),
          { o: "hi bob (3 bytes)", n: "`&b` is a `&Box<String>`. One deref gives `&String`, still wrong. A second gives `&str`. The compiler writes `&**b`, following `b` → box → bytes, and `name` skips both hops." }),
        S(8, [f("Name::deref", [v("self", "&Name", "ref", null, "@main.n")]), dMain()], dHeap(),
          { n: "For `&n` the compiler calls your `deref`. `&self.0` is a `&String`, and it coerces to the declared `&str` return type the same way as `&s` did." }),
        S(13, [f("greet", [v("name", "&str", "ref", "ptr · len 2", "h4")]), dMain()], dHeap(),
          { o: "hi cy (2 bytes)", n: "`greet` can't tell the three callers apart. All it ever gets is a `&str`." }),
        S(23, [f("main", [v("s", "String", "dropped"), v("b", "Box<String>", "dropped"), v("n", "Name", "dropped")])], dHeap("freed"),
          { n: "Dropping `b` frees the bytes and then the box. All four allocations are freed." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn greet(name: &str) {
    println!("hi {name} ({} bytes)", name.len());
}

fn main() {
    let s = String::from("ann");
    greet(s);
}`,
      err: {
        kind: "compile", lines: [7],
        text: `error[E0308]: mismatched types
 --> src/main.rs:7:11
  |
7 |     greet(s);
  |     ----- ^ expected \`&str\`, found \`String\`
  |     |
  |     arguments to this function are incorrect
  |
note: function defined here
 --> src/main.rs:1:4
  |
1 | fn greet(name: &str) {
  |    ^^^^^ ----------
help: consider borrowing here
  |
7 |     greet(&s);
  |           +`,
      },
      steps: [
        S(6, [f("main", [v("s", "String", "own", null, "h1")])], [dHeap()[0]]),
        S(7, [f("greet", [v("name", "&str", "bad", "got String")]), f("main", [v("s", "String", "own", null, "h1")])], [dHeap()[0]],
          { n: "Deref coercion starts from a reference. `s` is a `String` value, and turning it into `&str` would mean borrowing it, and rustc never borrows a function argument silently. Write `greet(&s)`." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ implementing Iterator */

RF.lab({
  id: "impl-iterator", cat: "traits", title: "Implementing Iterator",
  q: "`Countdown` only implements `next`. Can you call `.map(..)` and `.sum()` on it?",
  opts: ["No: you have to implement each adapter yourself", "Yes: `map`, `sum` and dozens more are default methods of `Iterator`, built on `next`", "Only after converting it with `.iter()`"],
  ans: 1,
  why: "`Iterator` has one required method, `next`, and about 70 provided ones. Every provided method is written in terms of `next`, so as soon as you implement `next`, `map`, `filter`, `sum`, `collect` and the rest work on your type.",
  key: "Implement `next` and set `type Item`. Every other iterator method, and `for` loops, come for free.",
  explain: `<p>The trait looks like this, with the provided methods left out:</p>
<p><code>trait Iterator { type Item; fn next(&amp;mut self) -&gt; Option&lt;Self::Item&gt;; }</code></p>
<ul><li><code>type Item</code> is an <b>associated type</b>. Each implementing type picks it once, here <code>u32</code>. Unlike a generic parameter, a type can implement <code>Iterator</code> only one way, so <code>c.next()</code> never needs a type annotation.</li><li><code>next</code> takes <code>&amp;mut self</code> because it advances the state. Watch <code>c</code> in the Memory view go from <code>{ n: 3 }</code> to <code>{ n: 2 }</code> after one call. Calling it needs <code>let mut c</code>: the <b>Broken</b> variant forgets that, error E0596.</li><li><code>for x in c</code> works because every <code>Iterator</code> also implements <code>IntoIterator</code>. The loop moves <code>c</code> in and calls <code>next</code> until it gets <code>None</code>.</li></ul>
<p>The struct is 4 bytes on the stack. There's no collection behind it: each value is computed when <code>next</code> is called, the same laziness you saw in the Iterators are lazy lab.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `struct Countdown {
    n: u32,
}

impl Iterator for Countdown {
    type Item = u32;

    fn next(&mut self) -> Option<u32> {
        if self.n == 0 {
            return None;
        }
        self.n -= 1;
        Some(self.n + 1)
    }
}

fn main() {
    let mut c = Countdown { n: 3 };
    println!("{:?}", c.next());
    for x in c {
        println!("{x}");
    }
    let total: u32 = Countdown { n: 4 }.map(|x| x * 10).sum();
    println!("total {total}");
}`,
      steps: [
        S(18, [f("main", [v("c", "Countdown", "own", "{ n: 3 }")])], [],
          { n: "A `Countdown` is just a `u32` on the stack, 4 bytes. It holds where it is, not a list of values." }),
        S(9, [f("Countdown::next", [v("self", "&mut Countdown", "mut", null, "@main.c")]), f("main", [v("c", "Countdown", "own", "{ n: 3 }")])], [],
          { n: "`c.next()` is `Iterator::next(&mut c)`. `self` is a mutable reference back to `c`, because producing a value changes the state." }),
        S(13, [f("Countdown::next", [v("self", "&mut Countdown", "mut", null, "@main.c")]), f("main", [v("c", "Countdown", "own", "{ n: 2 }")])], [],
          { n: "`self.n -= 1` writes through the reference: `c` is now `{ n: 2 }`. It returns `Some(3)`, an `Option<u32>` because `Item = u32`." }),
        S(19, [f("main", [v("c", "Countdown", "own", "{ n: 2 }")])], [], { o: "Some(3)" }),
        S(20, [f("main", [v("c", "Countdown", "moved", "moved → for"), v("(loop)", "Countdown", "own", "{ n: 2 }")])], [],
          { n: "`for x in c` calls `IntoIterator::into_iter(c)`, which for any iterator returns itself. `c` moves into the loop, which picks up where `c` left off." }),
        S(21, [f("main", [v("c", "Countdown", "moved", "moved → for"), v("(loop)", "Countdown", "own", "{ n: 1 }"), v("x", "u32", "val", "2")])], [],
          { o: "2", n: "Each pass calls `next` and matches the result: `Some(2)` binds `x = 2`." }),
        S(21, [f("main", [v("c", "Countdown", "moved", "moved → for"), v("(loop)", "Countdown", "own", "{ n: 0 }"), v("x", "u32", "val", "1")])], [],
          { o: "1" }),
        S(20, [f("main", [v("c", "Countdown", "moved", "moved → for"), v("(loop)", "Countdown", "dropped", "{ n: 0 }")])], [],
          { n: "The next call hits `self.n == 0` and returns `None`, so the loop stops. 3 was already taken by the manual `c.next()`." }),
        S(23, [f("main", [v("c", "Countdown", "moved", "moved → for"), v("(temp)", "Map<Countdown, closure>", "own", "{ iter: { n: 4 }, f }"), v("total", "u32", "uninit")])], [],
          { n: "You never wrote `map`. It's a provided method of `Iterator`, so it exists for `Countdown`. It wraps the countdown and the closure in a `Map` struct, still on the stack, and runs nothing yet." }),
        S(23, [f("main", [v("c", "Countdown", "moved", "moved → for"), v("total", "u32", "val", "100")])], [],
          { n: "`sum` is also provided. It calls `next` on the `Map` until `None`, and each call runs your `next` then the closure: 40 + 30 + 20 + 10 = 100." }),
        S(24, [f("main", [v("c", "Countdown", "moved", "moved → for"), v("total", "u32", "val", "100")])], [], { o: "total 100" }),
        S(25, [f("main", [v("c", "Countdown", "moved", "moved → for"), v("total", "u32", "dropped")])], [],
          { n: "Nothing to free: no step of this program allocated." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `struct Countdown {
    n: u32,
}

impl Iterator for Countdown {
    type Item = u32;

    fn next(&mut self) -> Option<u32> {
        if self.n == 0 {
            return None;
        }
        self.n -= 1;
        Some(self.n + 1)
    }
}

fn main() {
    let c = Countdown { n: 3 };
    println!("{:?}", c.next());
}`,
      err: {
        kind: "compile", lines: [19],
        text: `error[E0596]: cannot borrow \`c\` as mutable, as it is not declared as mutable
  --> src/main.rs:19:22
   |
19 |     println!("{:?}", c.next());
   |                      ^ cannot borrow as mutable
   |
help: consider changing this to be mutable
   |
18 |     let mut c = Countdown { n: 3 };
   |         +++`,
      },
      steps: [
        S(18, [f("main", [v("c", "Countdown", "own", "{ n: 3 }")])], [],
          { n: "`c` is declared without `mut`, so its value can never change." }),
        S(19, [f("Countdown::next", [v("self", "&mut Countdown", "bad", "needs &mut c", "@main.c")]), f("main", [v("c", "Countdown", "own", "{ n: 3 }")])], [],
          { n: "`next` takes `&mut self`, so `c.next()` needs `&mut c`. That isn't allowed for a binding that isn't `mut`. Write `let mut c`. (A `for` loop doesn't need it: it takes `c` by value, so it owns the state.)" }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ Fn, FnMut, FnOnce */
}

{
/* ------------------------------------------------------------------ associated types */
const AT_TOP = `trait Container {
    type Item;
    fn get(&self, i: usize) -> Option<&Self::Item>;
}

trait Convert<T> {
    fn convert(&self) -> T;
}

struct Words {
    list: Vec<String>,
}

impl Container for Words {
    type Item = String;
    fn get(&self, i: usize) -> Option<&String> {
        self.list.get(i)
    }
}
`;
const AT_CONVERT = `
impl Convert<i32> for Words {
    fn convert(&self) -> i32 {
        self.list.len() as i32
    }
}

impl Convert<String> for Words {
    fn convert(&self) -> String {
        self.list.join(" ")
    }
}
`;
const atHeap = (st = "live") => [
  hp("h1", "[String; 2]", "[●, ●]", "Vec buffer · len 2 · cap 2", st, "h2 h3"),
  hp("h2", "heap bytes", '"hi"', "len 2 · cap 2", st),
  hp("h3", "heap bytes", '"there"', "len 5 · cap 5", st),
];
const atW = (s = "own") => v("w", "Words", s, "{ list: ● }", s === "own" ? "h1" : undefined);
RF.lab({
  id: "assoc-types", cat: "traits", title: "Associated types vs generic parameters",
  q: "`Words` implements both `Convert<i32>` and `Convert<String>`. Can it also implement `Container` twice, once with `type Item = String` and once with `type Item = char`?",
  opts: ["Yes: it works the same way as `Convert`", "No: `Container` has no type parameter, so `Words` gets one impl and picks `Item` once. A second impl conflicts (E0119)", "Yes, but then every call to `w.get(1)` needs a type annotation"],
  ans: 1,
  why: "`Convert<i32>` and `Convert<String>` are two different traits as far as impls go: the parameter is part of the trait's name. `Container` is just `Container`, and a type can implement a trait only once. Its associated type `Item` is an output of that single impl, not an input you can vary.",
  key: "Generic parameter: many impls per type, the caller picks one. Associated type: one impl per type, and the impl picks the type.",
  explain: `<p>Both traits mention a type that the implementer fills in. The difference is <b>who chooses</b>:</p>
<ul><li><code>trait Convert&lt;T&gt;</code>: <code>T</code> is an input. <code>Convert&lt;i32&gt;</code> and <code>Convert&lt;String&gt;</code> are separate traits, so <code>Words</code> can implement both. The cost is at the call site: <code>w.convert()</code> could mean either, so you write <code>let n: i32 = w.convert();</code> to pick. Leave the annotation off and you get E0283, "type annotations needed".</li><li><code>trait Container { type Item; }</code>: <code>Item</code> is an output. There is one <code>impl Container for Words</code>, and it sets <code>Item = String</code>. So <code>w.get(1)</code> needs no annotation: the compiler looks up the one impl and knows it returns <code>Option&lt;&amp;String&gt;</code>. Writing a second impl is E0119, "conflicting implementations".</li></ul>
<p>Use an associated type when each implementer has exactly one natural answer. <code>Iterator::Item</code> is the classic example (see the Implementing Iterator lab). Use a type parameter when one type should support several versions, like <code>From&lt;T&gt;</code> or <code>Add&lt;Rhs&gt;</code>.</p>
<p>None of this exists at runtime. The Memory view is just a <code>Vec&lt;String&gt;</code>: traits only decide which function each call goes to.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `${AT_TOP}${AT_CONVERT}
fn main() {
    let w = Words { list: vec![String::from("hi"), String::from("there")] };
    println!("{:?}", w.get(1));
    let n: i32 = w.convert();
    let s: String = w.convert();
    println!("{n} words: {s}");
}`,
      steps: [
        S(34, [f("main", [atW()])], atHeap(),
          { n: "`w` is a `Words`: one `Vec<String>` header on the stack, a buffer of two `String` headers on the heap, and one allocation per string." }),
        S(17, [f("<Words as Container>::get", [v("self", "&Words", "ref", null, "@main.w"), v("i", "usize", "val", "1")]), f("main", [atW()])], atHeap(),
          { n: "`w.get(1)` needs no annotation. `Words` has exactly one `Container` impl, and it says `Item = String`, so the compiler knows this returns `Option<&String>`." }),
        S(35, [f("main", [atW()])], atHeap(), { o: 'Some("there")' }),
        S(23, [f("<Words as Convert<i32>>::convert", [v("self", "&Words", "ref", null, "@main.w")]), f("main", [atW(), v("n", "i32", "uninit")])], atHeap(),
          { n: "`Words` has two `convert` methods, one from each `Convert<T>` impl. The annotation `n: i32` is what picks this one." }),
        S(36, [f("main", [atW(), v("n", "i32", "val", "2")])], atHeap()),
        S(29, [f("<Words as Convert<String>>::convert", [v("self", "&Words", "ref", null, "@main.w")]), f("main", [atW(), v("n", "i32", "val", "2"), v("s", "String", "uninit")])], atHeap(),
          { n: "Same method name, different impl: `s: String` selects `Convert<String>`. `join` allocates a new 8-byte string." }),
        S(37, [f("main", [atW(), v("n", "i32", "val", "2"), v("s", "String", "own", null, "h4")])], [...atHeap(), hp("h4", "heap bytes", '"hi there"', "len 8 · cap 8")]),
        S(38, [f("main", [atW(), v("n", "i32", "val", "2"), v("s", "String", "own", null, "h4")])], [...atHeap(), hp("h4", "heap bytes", '"hi there"', "len 8 · cap 8")],
          { o: "2 words: hi there" }),
        S(39, [f("main", [atW("dropped"), v("n", "i32", "dropped"), v("s", "String", "dropped")])], [...atHeap("freed"), hp("h4", "heap bytes", '"hi there"', "len 8 · cap 8", "freed")],
          { n: "`s` and `w` are dropped and all four allocations are freed. The traits left nothing behind at runtime." }),
      ],
    },
    {
      id: "two-impls", name: "Container twice",
      code: `${AT_TOP}
impl Container for Words {
    type Item = char;
    fn get(&self, _i: usize) -> Option<&char> {
        None
    }
}

fn main() {
    let w = Words { list: vec![String::from("hi"), String::from("there")] };
    println!("{:?}", w.get(1));
}`,
      err: {
        kind: "compile", lines: [14, 21],
        text: `error[E0119]: conflicting implementations of trait \`Container\` for type \`Words\`
  --> src/main.rs:21:1
   |
14 | impl Container for Words {
   | ------------------------ first implementation here
...
21 | impl Container for Words {
   | ^^^^^^^^^^^^^^^^^^^^^^^^ conflicting implementation for \`Words\``,
      },
      steps: [],
    },
    {
      id: "no-annotation", name: "No annotation",
      code: `${AT_TOP}${AT_CONVERT}
fn main() {
    let w = Words { list: vec![String::from("hi"), String::from("there")] };
    println!("{:?}", w.get(1));
    let n = w.convert();
    println!("{n}");
}`,
      err: {
        kind: "compile", lines: [36],
        text: `error[E0283]: type annotations needed
  --> src/main.rs:36:9
   |
36 |     let n = w.convert();
   |         ^     ------- type must be known at this point
   |
note: multiple \`impl\`s satisfying \`Words: Convert<_>\` found
  --> src/main.rs:21:1
   |
21 | impl Convert<i32> for Words {
   | ^^^^^^^^^^^^^^^^^^^^^^^^^^^
...
27 | impl Convert<String> for Words {
   | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
help: consider giving \`n\` an explicit type
   |
36 |     let n: /* Type */ = w.convert();
   |          ++++++++++++`,
      },
      steps: [
        S(35, [f("main", [atW()])], atHeap(),
          { n: "`w.get(1)` is fine without an annotation: one `Container` impl, one `Item`." }),
        S(36, [f("main", [atW(), v("n", "?", "bad", "i32 or String?")])], atHeap(),
          { n: "`w.convert()` matches both `Convert<i32>` and `Convert<String>`, and nothing about `n` says which. That's E0283. Write `let n: i32 = w.convert();`, or the fully qualified `<Words as Convert<i32>>::convert(&w)`." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ PhantomData typestate */
const PT_TOP = `use std::marker::PhantomData;

enum Open {}
enum Closed {}

struct Door<S> {
    name: String,
    _state: PhantomData<S>,
}

impl Door<Closed> {
    fn new(name: &str) -> Door<Closed> {
        Door { name: String::from(name), _state: PhantomData }
    }

    fn open(self) -> Door<Open> {
        println!("opening {}", self.name);
        Door { name: self.name, _state: PhantomData }
    }
}

impl Door<Open> {
    fn walk_through(&self) {
        println!("walked through {}", self.name);
    }
}
`;
const ptBuf = (st = "live") => hp("h1", "heap bytes", '"front"', "len 5 · cap 5", st);
RF.lab({
  id: "phantom-typestate", cat: "traits", title: "PhantomData and typestate: states the compiler checks",
  q: "`Door<S>` holds a `String` and a `PhantomData<S>`. How big is a `Door<Open>` on a 64-bit machine?",
  opts: ["24 bytes: exactly the size of the `String`", "32 bytes: the marker takes another 8-byte word", "25 bytes: one extra byte records whether it's open"],
  ans: 0,
  why: "`PhantomData<S>` is zero-sized, and `Open` and `Closed` are empty enums that can never hold a value. The state lives only in the type, so a `Door<Open>` is the `String` header and nothing else: pointer, length, capacity, 24 bytes.",
  key: "Put the state in a type parameter and a wrong-state call becomes a compile error, at zero runtime cost.",
  explain: `<p><b>Typestate</b> means encoding which state a value is in as part of its type. <code>Door&lt;Closed&gt;</code> and <code>Door&lt;Open&gt;</code> are different types, so each can have its own methods:</p>
<ul><li><code>impl Door&lt;Closed&gt;</code> has <code>new</code> and <code>open</code>. <code>impl Door&lt;Open&gt;</code> has <code>walk_through</code>. Calling <code>walk_through</code> on a closed door is not a runtime check that fails: the method doesn't exist for that type, error E0599.</li><li><code>open(self)</code> takes the closed door by value and returns an open one. The old variable is moved, so you can't keep using a stale <code>Door&lt;Closed&gt;</code>. The <code>String</code> moves across without copying its bytes.</li><li>A struct must use every type parameter in a field. <code>PhantomData&lt;S&gt;</code> is that field: it tells the compiler "this type is tied to <code>S</code>" and takes 0 bytes.</li></ul>
<p><code>Open</code> and <code>Closed</code> are empty enums. No value of them can ever exist, which is fine because none is ever needed: they are only names for the type parameter.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `${PT_TOP}
fn main() {
    println!("String: {} bytes", std::mem::size_of::<String>());
    println!("Door<Open>: {} bytes", std::mem::size_of::<Door<Open>>());
    println!("PhantomData: {} bytes", std::mem::size_of::<PhantomData<Open>>());
    let d = Door::new("front");
    let d2 = d.open();
    d2.walk_through();
}`,
      steps: [
        S(29, [f("main", [])], [],
          { o: "String: 24 bytes", n: "A `String` header is three 8-byte words: pointer, length, capacity." }),
        S(30, [f("main", [])], [],
          { o: "Door<Open>: 24 bytes", n: "A `Door<Open>` is exactly as big as its `String`. The state adds nothing to the value." }),
        S(31, [f("main", [])], [],
          { o: "PhantomData: 0 bytes", n: "`PhantomData<S>` is a zero-sized marker. It exists so the struct uses `S`, without storing anything." }),
        S(13, [f("Door::<Closed>::new", [v("name", "&str", "ref", '"front" · static')]), f("main", [v("d", "Door<Closed>", "uninit")])], [ptBuf()],
          { n: "`new` lives in `impl Door<Closed>`, so `Door::new(..)` can only make a closed door. `String::from` copies the 5 bytes onto the heap." }),
        S(32, [f("main", [v("d", "Door<Closed>", "own", "{ name: ●, _state }", "h1")])], [ptBuf()],
          { n: "In memory `d` is just a `String` header. `Closed` is written only in its type." }),
        S(17, [f("Door::<Closed>::open", [v("self", "Door<Closed>", "own", "{ name: ●, _state }", "h1")]), f("main", [v("d", "Door<Closed>", "moved", "moved → open"), v("d2", "Door<Open>", "uninit")])], [ptBuf()],
          { o: "opening front", n: "`open(self)` takes the door by value, so `d` moves into it. From here on, `main` can't use the closed door." }),
        S(18, [f("Door::<Closed>::open", [v("self", "Door<Closed>", "moved", "name moved out")]), f("main", [v("d", "Door<Closed>", "moved", "moved → open"), v("d2", "Door<Open>", "uninit")])], [ptBuf()],
          { n: "The new `Door<Open>` takes `self.name`. The header moves; the heap bytes stay where they are." }),
        S(33, [f("main", [v("d", "Door<Closed>", "moved", "moved → open"), v("d2", "Door<Open>", "own", "{ name: ●, _state }", "h1")])], [ptBuf()],
          { n: "Same buffer, new type. Nothing was checked or stored at runtime: the state change happened in the type system." }),
        S(24, [f("Door::<Open>::walk_through", [v("self", "&Door<Open>", "ref", null, "@main.d2")]), f("main", [v("d", "Door<Closed>", "moved", "moved → open"), v("d2", "Door<Open>", "own", "{ name: ●, _state }", "h1")])], [ptBuf()],
          { o: "walked through front", n: "`walk_through` exists because `d2` is a `Door<Open>`." }),
        S(35, [f("main", [v("d", "Door<Closed>", "moved", "moved → open"), v("d2", "Door<Open>", "dropped")])], [ptBuf("freed")],
          { n: "Dropping `d2` frees the name. `d` was moved, so there is nothing for it to drop." }),
      ],
    },
    {
      id: "broken", name: "Closed door",
      code: `${PT_TOP}
fn main() {
    let d = Door::new("front");
    d.walk_through();
}`,
      err: {
        kind: "compile", lines: [30],
        text: `error[E0599]: no method named \`walk_through\` found for struct \`Door<Closed>\` in the current scope
  --> src/main.rs:30:7
   |
 6 | struct Door<S> {
   | -------------- method \`walk_through\` not found for this struct
...
30 |     d.walk_through();
   |       ^^^^^^^^^^^^ method not found in \`Door<Closed>\`
   |
   = note: the method was found for
           - \`Door<Open>\``,
      },
      steps: [
        S(29, [f("main", [v("d", "Door<Closed>", "own", "{ name: ●, _state }", "h1")])], [ptBuf()],
          { n: "`Door::new` returns a `Door<Closed>`." }),
        S(30, [f("main", [v("d", "Door<Closed>", "bad", "no walk_through", "h1")])], [ptBuf()],
          { n: "`walk_through` is only defined in `impl Door<Open>`. For a `Door<Closed>` it doesn't exist, so this is E0599, found before the program ever runs. Call `d.open()` first." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ dyn compatibility */
const DC_REST = `
struct Square {
    side: f64,
}

impl Shape for Square {
    fn area(&self) -> f64 {
        self.side * self.side
    }

    fn unit() -> Self {
        Square { side: 1.0 }
    }
}

fn describe(s: &dyn Shape) {
    println!("area {}", s.area());
}
`;
const dcSmall = () => v("small", "Square", "own", "{ side: 1.0 }");
const dcBig = () => v("big", "Square", "own", "{ side: 3.0 }");
const dcMain = () => f("main", [dcSmall(), dcBig()]);
const dcS = (who) => v("s", "&dyn Shape", "ref", "(data ●, vtable ●)", `@main.${who}`);
RF.lab({
  id: "dyn-compat", cat: "traits", title: "Which traits can be dyn? (dyn compatibility)",
  q: "`Shape` has `fn unit() -> Self` and a generic method `fn scaled<T: Into<f64>>(&self, k: T)`. Can a function take `&dyn Shape`?",
  opts: ["Yes: any trait can be used as `dyn`", "Not as written. Add `where Self: Sized` to those two and it can: they're left out of the vtable, and `area` still works through `&dyn Shape`", "No: you'd have to delete both methods from the trait"],
  ans: 1,
  why: "A `&dyn Shape` call goes through a vtable: one function pointer per method. `unit` has no `self` to find a vtable through and returns a `Self` of unknown size, and `scaled` would need a separate compiled copy for every `T`. Neither fits in a table. `where Self: Sized` says \"only callable on a concrete type\", so the compiler leaves them out and the trait is dyn compatible again.",
  key: "A trait is dyn compatible if every method can go in a vtable. Put `where Self: Sized` on the ones that can't.",
  explain: `<p>The <b>Trait objects</b> lab showed that <code>dyn Trait</code> calls go through a vtable. A trait can only be used as <code>dyn</code> if the compiler can build that table. Two common things break it:</p>
<ul><li><b>No receiver, or returning <code>Self</code></b>: <code>fn unit() -&gt; Self</code>. Through a <code>&amp;dyn Shape</code> you don't know the concrete type, so there's no way to say which <code>unit</code> to call, or how many bytes its result needs.</li><li><b>Generic methods</b>: <code>fn scaled&lt;T&gt;(..)</code>. Generics are compiled once per <code>T</code> (see Generics and trait bounds). A vtable has a fixed number of slots, so it can't hold one for every possible <code>T</code>.</li></ul>
<p>The fix keeps the methods: <code>where Self: Sized</code> limits them to concrete types. <code>dyn Shape</code> is not <code>Sized</code>, so they simply don't exist on it and get no vtable slot. You can still write <code>Square::unit()</code> and <code>big.scaled(2)</code>, and <code>describe</code> can still call <code>s.area()</code>. Calling <code>s.scaled(2)</code> inside <code>describe</code> would be an error.</p>
<p>Older compilers called this "object safety" and said a trait "cannot be made into an object". It's the same rule and the same error code, E0038.</p>`,
  variants: [
    {
      id: "works", name: "where Self: Sized",
      code: `trait Shape {
    fn area(&self) -> f64;

    fn unit() -> Self
    where
        Self: Sized;

    fn scaled<T: Into<f64>>(&self, k: T) -> f64
    where
        Self: Sized,
    {
        self.area() * k.into()
    }
}
${DC_REST}
fn main() {
    let small = Square::unit();
    let big = Square { side: 3.0 };
    describe(&small);
    describe(&big);
    println!("scaled {}", big.scaled(2));
    println!("&dyn Shape: {} bytes", std::mem::size_of::<&dyn Shape>());
}`,
      steps: [
        S(26, [f("Square::unit", []), f("main", [v("small", "Square", "uninit")])], [],
          { n: "`Square::unit()` names the type, so the compiler knows exactly which `unit` to call. `Square: Sized`, so the `where` clause is satisfied." }),
        S(35, [f("main", [dcSmall()])], [], { n: "A `Square` is one `f64` on the stack, 8 bytes. This program never touches the heap." }),
        S(36, [dcMain()], []),
        S(31, [f("describe", [dcS("small")]), dcMain()], [],
          { n: "`&small` becomes a `&dyn Shape`: a pointer to `small` plus a pointer to Square's vtable for `Shape`. That vtable holds drop, size 8, align 8 and `area`. There's no slot for `unit` or `scaled`: `where Self: Sized` left them out." }),
        S(22, [f("Square::area", [v("self", "&Square", "ref", null, "@main.small")]), f("describe", [dcS("small")]), dcMain()], [],
          { n: "`s.area()` reads the `area` slot and calls `Square::area` with the data pointer as `self`." }),
        S(37, [dcMain()], [], { o: "area 1" }),
        S(31, [f("describe", [dcS("big")]), dcMain()], [],
          { n: "Same vtable, different data pointer." }),
        S(38, [dcMain()], [], { o: "area 9" }),
        S(12, [f("<Square as Shape>::scaled::<i32>", [v("self", "&Square", "ref", null, "@main.big"), v("k", "i32", "val", "2")]), dcMain()], [],
          { n: "On a concrete `Square`, the generic method is fine. The compiler writes a copy for `T = i32` and calls it directly, no vtable involved." }),
        S(39, [dcMain()], [], { o: "scaled 18" }),
        S(40, [dcMain()], [],
          { o: "&dyn Shape: 16 bytes", n: "Two 8-byte pointers: one to the data, one to the vtable." }),
        S(41, [f("main", [v("small", "Square", "dropped"), v("big", "Square", "dropped")])], [],
          { n: "Both squares are popped off the stack. Vtables are static data and are never freed." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `trait Shape {
    fn area(&self) -> f64;

    fn unit() -> Self;

    fn scaled<T: Into<f64>>(&self, k: T) -> f64 {
        self.area() * k.into()
    }
}
${DC_REST}
fn main() {
    let small = Square::unit();
    let big = Square { side: 3.0 };
    describe(&small);
    describe(&big);
    println!("scaled {}", big.scaled(2));
}`,
      err: {
        kind: "compile", lines: [4, 6, 25],
        text: `error[E0038]: the trait \`Shape\` is not dyn compatible
  --> src/main.rs:25:17
   |
25 | fn describe(s: &dyn Shape) {
   |                 ^^^^^^^^^ \`Shape\` is not dyn compatible
   |
note: for a trait to be dyn compatible it needs to allow building a vtable
      for more information, visit <https://doc.rust-lang.org/reference/items/traits.html#dyn-compatibility>
  --> src/main.rs:4:8
   |
 1 | trait Shape {
   |       ----- this trait is not dyn compatible...
...
 4 |     fn unit() -> Self;
   |        ^^^^ ...because associated function \`unit\` has no \`self\` parameter
 5 |
 6 |     fn scaled<T: Into<f64>>(&self, k: T) -> f64 {
   |        ^^^^^^ ...because method \`scaled\` has generic type parameters
   = help: consider moving \`scaled\` to another trait
   = help: only type \`Square\` implements \`Shape\`; consider using it directly instead.
help: consider turning \`unit\` into a method by giving it a \`&self\` argument
   |
 4 |     fn unit(&self) -> Self;
   |             +++++
help: alternatively, consider constraining \`unit\` so it does not apply to trait objects
   |
 4 |     fn unit() -> Self where Self: Sized;
   |                       +++++++++++++++++`,
      },
      steps: [
        S(25, [f("describe", [v("s", "&dyn Shape", "bad", "no vtable possible")])], [],
          { n: "To build Square's vtable for `Shape`, the compiler needs one function pointer per method. `unit` has no `self` and returns `Self`, and `scaled` would need a copy per `T`. Neither fits, so `dyn Shape` is rejected with E0038. Add `where Self: Sized` to both." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ OPERATOR OVERLOADING */
const opPt = (n, val) => v(n, "Point", "val", val);
const opM = (n, val, to, s = "own") => v(n, "Money", s, val, to);
const opBuf = (id, s = "live") => hp(id, "String buf", '"EUR"', "len 3 · cap 3", s);

RF.lab({
  id: "operator-overloading", cat: "traits", title: "Operator overloading: impl Add",
  q: "`Money` holds a `String` and has `impl Add for Money`. After `let total = m1 + m2;`, can you still use `m1`?",
  opts: ["Yes: `+` only reads its operands", "No: `m1 + m2` is `Add::add(m1, m2)`, which takes both by value, so both are moved", "Only `m2` is moved, `m1` is borrowed as `self`"],
  ans: 1,
  why: "Operators are trait method calls. `a + b` becomes `Add::add(a, b)`, and `add` takes `self` and `other` by value. For a `Copy` type like `Point` that's a copy and nothing changes. For `Money`, both values move into `add`, so `m1` can't be used afterwards. Implement `Add` for `&Money` instead and write `&m1 + &m2` to borrow.",
  key: "`a + b` is `Add::add(a, b)`: both sides by value. Fine for `Copy` types. For owning types, implement `Add` on references so `&a + &b` borrows.",
  explain: `<p>Rust has no special operator syntax to declare. Each operator maps to a trait in <code>std::ops</code>: <code>+</code> is <code>Add</code>, <code>+=</code> is <code>AddAssign</code>, <code>==</code> is <code>PartialEq</code>, <code>[i]</code> is <code>Index</code>. Implement the trait and the operator works for your type. <code>type Output</code> says what <code>a + b</code> evaluates to.</p>
<p><code>Add::add</code> takes <code>self</code> by value, so the operands are passed the same way as any other by-value argument (see <b>Ownership and functions</b>). <code>Point</code> is <code>Copy</code>: <code>a + b</code> copies 8 bytes each and <code>a</code> stays usable. <code>Money</code> owns a heap buffer, so in the <b>By value</b> variant <code>m1 + m2</code> moves both. That's E0382 on the next use of <code>m1</code>.</p>
<ul><li><b>Borrow instead</b>: <code>impl Add&lt;&amp;Money&gt; for &amp;Money</code> makes <code>self</code> a <code>&amp;Money</code>. Now <code>&amp;m1 + &amp;m2</code> reads both and builds a new <code>Money</code>. The cost is one clone of the currency string.</li><li><b><code>+=</code></b> is <code>AddAssign::add_assign(&amp;mut total, &amp;m2)</code>. It changes <code>total</code> in place: no new value, no new allocation.</li></ul>
<p>The standard library does the same for <code>String</code>: <code>s1 + &amp;s2</code> moves <code>s1</code> (and reuses its buffer) but only borrows <code>s2</code>.</p>`,
  variants: [
    {
      id: "works", name: "Borrowing +",
      code: `use std::ops::{Add, AddAssign};

#[derive(Debug, Clone, Copy)]
struct Point { x: i32, y: i32 }

impl Add for Point {
    type Output = Point;
    fn add(self, other: Point) -> Point {
        Point { x: self.x + other.x, y: self.y + other.y }
    }
}

struct Money { cents: i64, currency: String }

impl Add<&Money> for &Money {
    type Output = Money;
    fn add(self, other: &Money) -> Money {
        Money { cents: self.cents + other.cents, currency: self.currency.clone() }
    }
}

impl AddAssign<&Money> for Money {
    fn add_assign(&mut self, other: &Money) {
        self.cents += other.cents;
    }
}

fn main() {
    let a = Point { x: 1, y: 2 };
    let b = Point { x: 10, y: 20 };
    let c = a + b;
    println!("{c:?}, a is still {a:?}");
    let m1 = Money { cents: 250, currency: String::from("EUR") };
    let m2 = Money { cents: 100, currency: String::from("EUR") };
    let mut total = &m1 + &m2;
    total += &m2;
    println!("total {} {}", total.cents, total.currency);
    println!("m1 is still {} {}", m1.cents, m1.currency);
}`,
      steps: [
        S(29, [f("main", [opPt("a", "(1, 2)")])], [],
          { n: "A `Point` is two `i32`s on the stack, 8 bytes. It derives `Copy`." }),
        S(30, [f("main", [opPt("a", "(1, 2)"), opPt("b", "(10, 20)")])], []),
        S(9, [f("<Point as Add>::add", [opPt("self", "(1, 2)"), opPt("other", "(10, 20)")]), f("main", [opPt("a", "(1, 2)"), opPt("b", "(10, 20)"), v("c", "Point", "uninit")])], [],
          { n: "`a + b` is just `Add::add(a, b)`. Both parameters are by value, so `self` and `other` get **copies** of `a` and `b`. Because `Point` is `Copy`, the originals stay valid." }),
        S(31, [f("main", [opPt("a", "(1, 2)"), opPt("b", "(10, 20)"), opPt("c", "(11, 22)")])], [],
          { n: "`type Output = Point`, so `a + b` evaluates to a new `Point`." }),
        S(32, [f("main", [opPt("a", "(1, 2)"), opPt("b", "(10, 20)"), opPt("c", "(11, 22)")])], [],
          { o: "Point { x: 11, y: 22 }, a is still Point { x: 1, y: 2 }" }),
        S(33, [f("main", [opPt("a", "(1, 2)"), opPt("b", "(10, 20)"), opPt("c", "(11, 22)"), opM("m1", "250, currency", "h1")])], [opBuf("h1")],
          { n: "`Money` is not `Copy`: its `currency` owns a heap buffer. Copying the struct bit by bit would give two owners of one buffer." }),
        S(34, [f("main", [opPt("a", "(1, 2)"), opPt("b", "(10, 20)"), opPt("c", "(11, 22)"), opM("m1", "250, currency", "h1"), opM("m2", "100, currency", "h2")])], [opBuf("h1"), opBuf("h2")]),
        S(18, [f("<&Money as Add>::add", [v("self", "&Money", "ref", null, "@main.m1"), v("other", "&Money", "ref", null, "@main.m2")]), f("main", [opPt("a", "(1, 2)"), opPt("b", "(10, 20)"), opPt("c", "(11, 22)"), opM("m1", "250, currency", "h1"), opM("m2", "100, currency", "h2"), v("total", "Money", "uninit")])], [opBuf("h1"), opBuf("h2"), opBuf("h3")],
          { n: "Here `Add` is implemented for `&Money`, so `&m1 + &m2` passes two references. Nothing moves. The new `Money` needs its own string, so `clone()` allocates a third buffer." }),
        S(35, [f("main", [opPt("a", "(1, 2)"), opPt("b", "(10, 20)"), opPt("c", "(11, 22)"), opM("m1", "250, currency", "h1"), opM("m2", "100, currency", "h2"), opM("total", "350, currency", "h3")])], [opBuf("h1"), opBuf("h2"), opBuf("h3")],
          { n: "`total` owns the new buffer. `m1` and `m2` still own theirs." }),
        S(24, [f("<Money as AddAssign>::add_assign", [v("self", "&mut Money", "mut", null, "@main.total"), v("other", "&Money", "ref", null, "@main.m2")]), f("main", [opPt("a", "(1, 2)"), opPt("b", "(10, 20)"), opPt("c", "(11, 22)"), opM("m1", "250, currency", "h1"), opM("m2", "100, currency", "h2"), opM("total", "450, currency", "h3")])], [opBuf("h1"), opBuf("h2"), opBuf("h3")],
          { n: "`total += &m2` is `AddAssign::add_assign(&mut total, &m2)`. It changes `total` in place: 350 + 100 = 450. No new `Money`, no new buffer." }),
        S(37, [f("main", [opPt("a", "(1, 2)"), opPt("b", "(10, 20)"), opPt("c", "(11, 22)"), opM("m1", "250, currency", "h1"), opM("m2", "100, currency", "h2"), opM("total", "450, currency", "h3")])], [opBuf("h1"), opBuf("h2"), opBuf("h3")],
          { o: "total 450 EUR" }),
        S(38, [f("main", [opPt("a", "(1, 2)"), opPt("b", "(10, 20)"), opPt("c", "(11, 22)"), opM("m1", "250, currency", "h1"), opM("m2", "100, currency", "h2"), opM("total", "450, currency", "h3")])], [opBuf("h1"), opBuf("h2"), opBuf("h3")],
          { o: "m1 is still 250 EUR", n: "`m1` was only borrowed by `+`, so it's still whole." }),
        S(39, [f("main", [v("a", "Point", "dropped"), v("b", "Point", "dropped"), v("c", "Point", "dropped"), v("m1", "Money", "dropped"), v("m2", "Money", "dropped"), v("total", "Money", "dropped")])], [opBuf("h1", "freed"), opBuf("h2", "freed"), opBuf("h3", "freed")],
          { n: "`total`, `m2`, then `m1` drop, in reverse order. Three buffers, three owners, three frees." }),
      ],
    },
    {
      id: "broken", name: "By value",
      code: `use std::ops::Add;

#[derive(Debug, Clone, Copy)]
struct Point { x: i32, y: i32 }

impl Add for Point {
    type Output = Point;
    fn add(self, other: Point) -> Point {
        Point { x: self.x + other.x, y: self.y + other.y }
    }
}

struct Money { cents: i64, currency: String }

impl Add for Money {
    type Output = Money;
    fn add(self, other: Money) -> Money {
        Money { cents: self.cents + other.cents, currency: self.currency }
    }
}

fn main() {
    let a = Point { x: 1, y: 2 };
    let b = Point { x: 10, y: 20 };
    let c = a + b;
    println!("{c:?}, a is still {a:?}");
    let m1 = Money { cents: 250, currency: String::from("EUR") };
    let m2 = Money { cents: 100, currency: String::from("EUR") };
    let total = m1 + m2;
    println!("total {} {}", total.cents, total.currency);
    println!("m1 is still {} {}", m1.cents, m1.currency);
}`,
      err: {
        kind: "compile", lines: [29, 31],
        text: `error[E0382]: borrow of moved value: \`m1\`
  --> src/main.rs:31:45
   |
27 |     let m1 = Money { cents: 250, currency: String::from("EUR") };
   |         -- move occurs because \`m1\` has type \`Money\`, which does not implement the \`Copy\` trait
28 |     let m2 = Money { cents: 100, currency: String::from("EUR") };
29 |     let total = m1 + m2;
   |                 ------- \`m1\` moved due to usage in operator
30 |     println!("total {} {}", total.cents, total.currency);
31 |     println!("m1 is still {} {}", m1.cents, m1.currency);
   |                                             ^^^^^^^^^^^ value borrowed here after move`,
      },
      steps: [
        S(25, [f("main", [opPt("a", "(1, 2)"), opPt("b", "(10, 20)"), opPt("c", "(11, 22)")])], [],
          { n: "Same as before: `a + b` copies both `Point`s into `add`. `a` is still fine on the next line." }),
        S(28, [f("main", [opPt("a", "(1, 2)"), opPt("b", "(10, 20)"), opPt("c", "(11, 22)"), opM("m1", "250, currency", "h1"), opM("m2", "100, currency", "h2")])], [opBuf("h1"), opBuf("h2")]),
        S(18, [f("<Money as Add>::add", [opM("self", "250, currency", "h1"), opM("other", "100, currency", "h2")]), f("main", [opM("m1", null, null, "moved"), opM("m2", null, null, "moved"), v("total", "Money", "uninit")])], [opBuf("h1"), opBuf("h2")],
          { n: "Now `Add` is implemented for `Money` itself. `m1 + m2` is `Add::add(m1, m2)` with both by value, and `Money` isn't `Copy`, so both **move** into `add`. `self` and `other` own the buffers now." }),
        S(29, [f("main", [opM("m1", null, null, "moved"), opM("m2", null, null, "moved"), opM("total", "350, currency", "h1")])], [opBuf("h1"), opBuf("h2", "freed")],
          { n: "`self.currency` moved into the result, so `total` reuses `m1`'s old buffer. `other` was dropped at the end of `add`, which freed `m2`'s buffer." }),
        S(31, [f("main", [opM("m1", "moved: can't use", null, "bad"), opM("m2", null, null, "moved"), opM("total", "350, currency", "h1")])], [opBuf("h1"), opBuf("h2", "freed")],
          { n: "`m1` was moved on line 29, and its buffer now belongs to `total`. Reading `m1.currency` is E0382. Fix it by implementing `Add` for `&Money` and writing `&m1 + &m2`, as in **Borrowing +**." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ derive traits */
const dtPt = "{ x: 1, y: 2 }";
const dtMap = (st = "live") => hp("dt1", "HashMap table", '{ Point { x: 1, y: 2 } → "home" }', "1 entry · bucket chosen by the key's hash", st);
const dtMain = (extra = []) => f("main", [v("a", "Point", "val", dtPt), v("b", "Point", "val", dtPt), ...extra]);
RF.lab({
  id: "derive-traits", cat: "traits", title: "derive: Debug, Clone, PartialEq, Eq, Hash",
  q: "Which derives does `Point` need before `places.insert(a, \"home\")` compiles on a `HashMap<Point, &str>`?",
  opts: ["Just `PartialEq`, so the map can compare keys", "`PartialEq`, `Eq` and `Hash`: the map hashes the key to pick a bucket, then compares keys with `==`", "None: any struct can be a `HashMap` key"],
  ans: 1,
  why: "`HashMap` puts its `insert` and `get` methods in an `impl` block that requires `K: Eq + Hash`. `Hash` turns the key into a number that picks a bucket. `==` (from `PartialEq`) checks that the key in that bucket really is the one you asked for, and `Eq` promises that check is a full equality. Without both, the methods don't exist for your map: error E0599.",
  key: "`#[derive(...)]` writes the boring trait impls for you, field by field. A `HashMap` key needs `Eq` and `Hash`, and `Copy` is only allowed when every field is `Copy`.",
  explain: `<p><code>#[derive(Trait)]</code> asks the compiler to write an <code>impl</code> that applies the trait to each field in turn. <code>Debug</code> prints every field, <code>PartialEq</code> compares every field with <code>==</code>, <code>Hash</code> feeds every field to the hasher, and <code>Clone</code> clones every field. It only works if every field already implements the trait.</p>
<ul><li><b><code>Clone</code></b> is an explicit copy: you call <code>.clone()</code>, and for a <code>String</code> field that means a new heap buffer with the same bytes. In the Memory view, <code>u</code> gets its own <code>"red"</code>.</li><li><b><code>Copy</code></b> is implicit: <code>let b = a</code> copies the bytes and <code>a</code> stays usable. It's only allowed if a bit-for-bit copy is a correct copy, so every field must be <code>Copy</code>. A <code>String</code> field would give two owners of one buffer. That's the <b>Copy a String?</b> variant, error E0204.</li></ul>
<p><code>PartialEq</code> gives you <code>==</code>. <code>Eq</code> adds no methods: it's a promise that <code>a == a</code> is always true. <code>f64</code> can't make that promise, because <code>NaN != NaN</code>, so it's only <code>PartialEq</code>. That's why a struct with an <code>f64</code> field can't derive <code>Eq</code> or be a <code>HashMap</code> key.</p>
<p>The <b>No Hash</b> variant shows the error when a key type is missing <code>Eq</code> and <code>Hash</code>. The <code>impl</code> block holding <code>insert</code> only applies when <code>K: Eq + Hash</code>, so rustc says the method exists but its trait bounds aren't satisfied.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::collections::HashMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
struct Point {
    x: i32,
    y: i32,
}

#[derive(Debug, Clone)]
struct Tag {
    name: String,
}

fn main() {
    let a = Point { x: 1, y: 2 };
    let b = a;
    println!("{:?} == {:?}: {}", a, b, a == b);
    let mut places: HashMap<Point, &str> = HashMap::new();
    places.insert(a, "home");
    println!("{:?}", places.get(&Point { x: 1, y: 2 }));
    let t = Tag { name: String::from("red") };
    let u = t.clone();
    println!("{:?} {:?}", t, u);
    println!("same buffer: {}", t.name.as_ptr() == u.name.as_ptr());
}`,
      steps: [
        S(15, [f("main", [v("a", "Point", "val", dtPt)])], [],
          { n: "`Point` is two `i32`s, 8 bytes on the stack. It derives six traits on line 3, and the compiler writes all six impls." }),
        S(16, [dtMain()], [],
          { n: "`Point` is `Copy`, so `let b = a` copies the 8 bytes. `a` is not moved and stays usable. No `.clone()` needed." }),
        S(17, [dtMain()], [],
          { o: "Point { x: 1, y: 2 } == Point { x: 1, y: 2 }: true", n: "Derived `Debug` prints the struct name and every field. Derived `PartialEq` compares `x` with `x` and `y` with `y`." }),
        S(18, [dtMain([v("places", "HashMap<Point, &str>", "own", "empty · no allocation yet")])], [],
          { n: "`HashMap::new()` doesn't allocate. The table appears on the first insert." }),
        S(19, [dtMain([v("places", "HashMap<Point, &str>", "own", "len 1", "dt1")])], [dtMap()],
          { n: "`insert` runs the derived `Hash`: it feeds `x` and then `y` to the hasher, and the result picks a bucket. `a` is copied into the table, since `Point` is `Copy`. `\"home\"` is a `&'static str`: only the pointer and length are stored." }),
        S(20, [dtMain([v("places", "HashMap<Point, &str>", "own", "len 1", "dt1")])], [dtMap()],
          { o: "Some(\"home\")", n: "A brand new `Point { x: 1, y: 2 }` hashes to the same number, so `get` looks in the same bucket. Then derived `PartialEq::eq` checks that the stored key really equals it. `Eq` has no methods of its own: it only promises that `==` is a full equality." }),
        S(21, [dtMain([v("places", "HashMap<Point, &str>", "own", "len 1", "dt1"), v("t", "Tag", "own", "{ name: ● }", "dt2")])],
          [dtMap(), hp("dt2", "heap bytes", '"red"', "len 3 · cap 3")],
          { n: "`Tag` holds a `String`, so it owns a heap buffer. It derives `Clone` but can't derive `Copy`." }),
        S(22, [dtMain([v("places", "HashMap<Point, &str>", "own", "len 1", "dt1"), v("t", "Tag", "own", "{ name: ● }", "dt2"), v("u", "Tag", "own", "{ name: ● }", "dt3")])],
          [dtMap(), hp("dt2", "heap bytes", '"red"', "len 3 · cap 3"), hp("dt3", "heap bytes", '"red"', "len 3 · cap 3")],
          { n: "Derived `Clone` calls `String::clone` on `name`, which allocates a new buffer and copies the 3 bytes. Two owners, two buffers. You had to ask for it with `.clone()`." }),
        S(23, [dtMain([v("places", "HashMap<Point, &str>", "own", "len 1", "dt1"), v("t", "Tag", "own", "{ name: ● }", "dt2"), v("u", "Tag", "own", "{ name: ● }", "dt3")])],
          [dtMap(), hp("dt2", "heap bytes", '"red"', "len 3 · cap 3"), hp("dt3", "heap bytes", '"red"', "len 3 · cap 3")],
          { o: "Tag { name: \"red\" } Tag { name: \"red\" }" }),
        S(24, [dtMain([v("places", "HashMap<Point, &str>", "own", "len 1", "dt1"), v("t", "Tag", "own", "{ name: ● }", "dt2"), v("u", "Tag", "own", "{ name: ● }", "dt3")])],
          [dtMap(), hp("dt2", "heap bytes", '"red"', "len 3 · cap 3"), hp("dt3", "heap bytes", '"red"', "len 3 · cap 3")],
          { o: "same buffer: false", n: "Same text, different buffers: two live allocations never share an address. Changing one `Tag` can't affect the other." }),
        S(25, [f("main", [v("a", "Point", "dropped"), v("b", "Point", "dropped"), v("places", "HashMap<Point, &str>", "dropped"), v("t", "Tag", "dropped"), v("u", "Tag", "dropped")])],
          [dtMap("freed"), hp("dt2", "heap bytes", '"red"', "len 3 · cap 3", "freed"), hp("dt3", "heap bytes", '"red"', "len 3 · cap 3", "freed")],
          { n: "`u`, `t` and `places` each free their own allocation. The `Point`s are plain stack bytes: nothing to free." }),
      ],
    },
    {
      id: "no-hash", name: "No Hash",
      code: `use std::collections::HashMap;

#[derive(Debug, Clone, Copy, PartialEq)]
struct Point {
    x: i32,
    y: i32,
}

fn main() {
    let a = Point { x: 1, y: 2 };
    let mut places: HashMap<Point, &str> = HashMap::new();
    places.insert(a, "home");
    println!("{:?}", places.get(&a));
}`,
      err: {
        kind: "compile", lines: [3, 12],
        text: `error[E0599]: the method \`insert\` exists for struct \`HashMap<Point, &str>\`, but its trait bounds were not satisfied
  --> src/main.rs:12:12
   |
 4 | struct Point {
   | ------------ doesn't satisfy \`Point: Eq\` or \`Point: Hash\`
...
12 |     places.insert(a, "home");
   |            ^^^^^^
   |
   = note: the following trait bounds were not satisfied:
           \`Point: Eq\`
           \`Point: Hash\``,
      },
      steps: [
        S(10, [f("main", [v("a", "Point", "val", dtPt)])], [],
          { n: "`Point` derives `PartialEq`, so `==` works. But it has no `Hash`, and no `Eq` promise." }),
        S(11, [f("main", [v("a", "Point", "val", dtPt), v("places", "HashMap<Point, &str>", "own", "empty · no allocation yet")])], [],
          { n: "Creating the map is fine: `HashMap::new` puts no bounds on the key type." }),
        S(12, [f("main", [v("a", "Point", "val", dtPt), v("places", "HashMap<Point, &str>", "bad", "no insert for this K")])], [],
          { n: "`insert` lives in `impl<K: Eq + Hash, V> HashMap<K, V>`. `Point` meets neither bound, so the method isn't available. Adding `Eq, Hash` to the derive on line 3 fixes it." }),
      ],
    },
    {
      id: "copy-string", name: "Copy a String?",
      code: `#[derive(Debug, Clone, Copy)]
struct Tag {
    name: String,
}

fn main() {
    let t = Tag { name: String::from("red") };
    let u = t;
    println!("{:?} {:?}", t, u);
}`,
      err: {
        kind: "compile", lines: [1, 3],
        text: `error[E0204]: the trait \`Copy\` cannot be implemented for this type
 --> src/main.rs:2:8
  |
1 | #[derive(Debug, Clone, Copy)]
  |                        ---- in this derive macro expansion
2 | struct Tag {
  |        ^^^
3 |     name: String,
  |     ------------ this field does not implement \`Copy\``,
      },
      steps: [
        S(7, [f("main", [v("t", "Tag", "own", "{ name: ● }", "dt1")])], [hp("dt1", "heap bytes", '"red"', "len 3 · cap 3")],
          { n: "`t` owns a 3-byte buffer through its `String`." }),
        S(8, [f("main", [v("t", "Tag", "own", "{ name: ● }", "dt1"), v("u", "Tag", "own", "{ name: ● }", "dt1")])], [hp("dt1", "heap bytes", '"red"', "len 3 · cap 3")],
          { n: "Hypothetically: a `Copy` copies the 24-byte `String` header bit for bit, pointer included. Now two owners point at one buffer." }),
        S(10, [f("main", [v("t", "Tag", "bad", "double free"), v("u", "Tag", "dropped")])], [hp("dt1", "heap bytes", '"red"', "freed twice", "freed")],
          { n: "At the end both would free the same buffer: a double free. So `Copy` is only allowed when every field is `Copy`. Use `Clone` here and call `.clone()`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ From, Into and TryFrom */
const tfMain = (extra = []) => f("main", [v("f", "Fahrenheit", "own", "Fahrenheit(212.0)"), ...extra]);
const tfBad = (st = "live") => hp("tf1", "String", '"150 is out of range"', "len 19 · the error message", st);
RF.lab({
  id: "tryfrom", cat: "traits", title: "From, Into and TryFrom",
  q: "`Percent` implements `TryFrom<i32>` and rejects values above 100. What do `Percent::try_from(150)` and `300i32 as u8` give?",
  opts: ["Both panic at runtime", "`Err(..)` for the first, and `44` for the second: `as` keeps the low 8 bits without telling you", "`Err(..)` for the first, and a compile error for the second"],
  ans: 1,
  why: "`try_from` returns a `Result`, so a bad value comes back as `Err` for you to handle. `as` between integer types never fails: it truncates. 300 is `0x12C`, and the low byte `0x2C` is 44. `u8::try_from(300i32)` is the checked version and returns `Err`.",
  key: "`From` is for conversions that can't fail, and gives you `.into()` for free. `TryFrom` is for ones that can, and returns a `Result`. Prefer either over `as` for integers.",
  explain: `<p><code>From&lt;T&gt; for U</code> says "any <code>T</code> can become a <code>U</code>, always". Implement it once and the standard library's blanket <code>impl&lt;T, U: From&lt;T&gt;&gt; Into&lt;U&gt; for T</code> gives you <code>t.into()</code> as well. So you implement <code>From</code> and call whichever reads better. <code>.into()</code> needs the target type written somewhere, like <code>let f: Fahrenheit</code>.</p>
<p><code>TryFrom&lt;T&gt; for U</code> is for conversions that can fail. You pick an <code>Error</code> type and return <code>Result&lt;U, Self::Error&gt;</code>. It's how you build types that can only hold valid values: the only way to get a <code>Percent</code> is through a check.</p>
<ul><li>The standard library implements <code>TryFrom</code> between all integer types. <code>u8::try_from(300i32)</code> returns an <code>Err</code> holding a <code>TryFromIntError</code>.</li><li><code>300i32 as u8</code> compiles and quietly gives 44. Use <code>as</code> only when you want truncation.</li></ul>
<p>Implementing <code>TryFrom</code> doesn't give you <code>From</code> or <code>Into</code>: in the <b>Broken</b> variant, <code>150.into()</code> is error E0277. <code>From</code> also shows up in error handling: the <b>How ? converts errors: From</b> lab shows <code>?</code> calling <code>From::from</code> on the error.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `struct Celsius(f64);

struct Fahrenheit(f64);

impl From<Celsius> for Fahrenheit {
    fn from(c: Celsius) -> Self {
        Fahrenheit(c.0 * 9.0 / 5.0 + 32.0)
    }
}

struct Percent(u8);

impl TryFrom<i32> for Percent {
    type Error = String;
    fn try_from(n: i32) -> Result<Self, Self::Error> {
        if (0..=100).contains(&n) {
            Ok(Percent(n as u8))
        } else {
            Err(format!("{n} is out of range"))
        }
    }
}

fn main() {
    let f: Fahrenheit = Celsius(100.0).into();
    println!("100C = {}F", f.0);
    let ok = Percent::try_from(42).map(|p| p.0);
    let bad = Percent::try_from(150).map(|p| p.0);
    println!("{:?} {:?}", ok, bad);
    println!("u8::try_from(300) is Err: {}", u8::try_from(300i32).is_err());
    println!("300 as u8: {}", 300i32 as u8);
}`,
      steps: [
        S(7, [f("Fahrenheit::from", [v("c", "Celsius", "own", "Celsius(100.0)")]), f("main", [v("f", "Fahrenheit", "uninit")])], [],
          { n: "You never wrote an `into` method. `.into()` comes from std's blanket impl: `Into<U>` for any `T` where `U: From<T>`. It just calls your `from`. `Celsius` isn't `Copy`, so the temporary moves into `c`." }),
        S(25, [tfMain()], [],
          { n: "100 × 9 / 5 + 32 = 212. The `let f: Fahrenheit` annotation is what tells `.into()` which `From` impl to use." }),
        S(26, [tfMain()], [], { o: "100C = 212F" }),
        S(17, [f("Percent::try_from", [v("n", "i32", "val", "42")]), tfMain()], [],
          { n: "42 is in `0..=100`, so `try_from` returns `Ok(Percent(42))`. Casting with `as u8` is safe here: the range check came first." }),
        S(27, [tfMain([v("ok", "Result<u8, String>", "own", "Ok(42)")])], [],
          { n: "`.map(|p| p.0)` reaches into the `Ok` and keeps the inner `u8`." }),
        S(19, [f("Percent::try_from", [v("n", "i32", "val", "150")]), tfMain([v("ok", "Result<u8, String>", "own", "Ok(42)")])], [tfBad()],
          { n: "150 is out of range. No `Percent` is ever built. `format!` allocates the error message on the heap." }),
        S(28, [tfMain([v("ok", "Result<u8, String>", "own", "Ok(42)"), v("bad", "Result<u8, String>", "own", "Err(●)", "tf1")])], [tfBad()],
          { n: "`map` skips an `Err`, so `bad` holds the message. The caller decides what to do with it." }),
        S(29, [tfMain([v("ok", "Result<u8, String>", "own", "Ok(42)"), v("bad", "Result<u8, String>", "own", "Err(●)", "tf1")])], [tfBad()],
          { o: "Ok(42) Err(\"150 is out of range\")" }),
        S(30, [tfMain([v("ok", "Result<u8, String>", "own", "Ok(42)"), v("bad", "Result<u8, String>", "own", "Err(●)", "tf1")])], [tfBad()],
          { o: "u8::try_from(300) is Err: true", n: "std implements `TryFrom` between every pair of integer types. 300 doesn't fit in 0..=255, so you get an `Err` holding a `TryFromIntError`." }),
        S(31, [tfMain([v("ok", "Result<u8, String>", "own", "Ok(42)"), v("bad", "Result<u8, String>", "own", "Err(●)", "tf1")])], [tfBad()],
          { o: "300 as u8: 44", n: "`as` never fails. 300 is `0x12C`. It keeps the low byte `0x2C`, which is 44, and drops the rest without a warning." }),
        S(32, [f("main", [v("f", "Fahrenheit", "dropped"), v("ok", "Result<u8, String>", "dropped"), v("bad", "Result<u8, String>", "dropped")])], [tfBad("freed")],
          { n: "Dropping `bad` frees the error message." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `struct Percent(u8);

impl TryFrom<i32> for Percent {
    type Error = String;
    fn try_from(n: i32) -> Result<Self, Self::Error> {
        if (0..=100).contains(&n) {
            Ok(Percent(n as u8))
        } else {
            Err(format!("{n} is out of range"))
        }
    }
}

fn main() {
    let p: Percent = 150.into();
    println!("{}", p.0);
}`,
      err: {
        kind: "compile", lines: [15],
        text: `error[E0277]: the trait bound \`Percent: From<{integer}>\` is not satisfied
  --> src/main.rs:15:26
   |
15 |     let p: Percent = 150.into();
   |                          ^^^^ unsatisfied trait bound
   |
   = note: required for \`{integer}\` to implement \`Into<Percent>\``,
      },
      steps: [
        S(15, [f("main", [v("p", "Percent", "bad", "no conversion")])], [],
          { n: "`.into()` only exists through `From`, and `Percent` only implements `TryFrom`. That's on purpose: an infallible `into` would have nothing to return for 150. Write `Percent::try_from(150)` and handle the `Err`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ asref-borrow */
const abTable = (s = "live") => hp("h1", "HashMap table", '{ "alice" → 30 }', "1 entry · the key is a String header", s, "h2");
const abKey = (s = "live") => hp("h2", "heap bytes", '"alice"', "len 5 · cap 5 · owned by the key", s);
const abMap = () => v("ages", "HashMap<String, u32>", "own", "1 entry", "h1");
const abA = () => v("a", "Option<&u32>", "ref", "Some(&30)", "h1");
const abB = () => v("b", "Option<&u32>", "ref", "Some(&30)", "h1");
// under NLL a borrow ends at its last use: `a` after line 12, `b` after line 14
const abAEnd = () => v("a", "Option<&u32>", "end");
const abBEnd = () => v("b", "Option<&u32>", "end");
RF.lab({
  id: "asref-borrow", cat: "traits", title: "AsRef, Borrow and looking up String keys with &str",
  q: "`ages` is a `HashMap<String, u32>`. Does `ages.get(\"alice\")` compile, and does it allocate a `String` for the lookup?",
  opts: ["It doesn't compile: the key type is `String`, so you must pass `&String`", "It compiles and allocates a temporary `String` behind the scenes", "It compiles and allocates nothing: `String: Borrow<str>`, so the map can compare a `&str` with its `String` keys"],
  ans: 2,
  why: "`HashMap::get` takes `&Q` for any `Q` where the key type implements `Borrow<Q>`. `String: Borrow<str>`, so `Q = str` and `get` takes a plain `&str`. It hashes and compares the bytes directly. Writing `get(&\"alice\".to_string())` also works, but builds a `String` on the heap just to throw it away.",
  key: "`Borrow` lets a map keyed by an owned type be searched with its borrowed form (`&str` for `String`). `AsRef<str>` lets a function accept `&str` and `String` alike.",
  explain: `<p><code>HashMap&lt;K, V&gt;::get</code> is declared as <code>fn get&lt;Q: ?Sized&gt;(&amp;self, k: &amp;Q)</code> where <code>K: Borrow&lt;Q&gt;</code>. <code>String</code> implements <code>Borrow&lt;str&gt;</code>, so a <code>&amp;str</code> is a valid key. <code>Borrow</code> also promises that the borrowed form hashes and compares the same as the owned one, which is why the lookup finds <code>"alice"</code>. In the Memory view, line 11 adds nothing to the heap. Line 13 allocates a second <code>"alice"</code> and frees it at the end of the statement.</p>
<p><code>AsRef&lt;str&gt;</code> is the looser cousin: "I can give you a <code>&amp;str</code> cheaply". <code>greet&lt;S: AsRef&lt;str&gt;&gt;</code> accepts <code>"bob"</code> and <code>String::from("cy")</code>. With a <code>String</code> it takes ownership, so the string is freed when <code>greet</code> returns.</p>
<p>In the <b>Broken</b> variant, <code>shout</code> takes <code>&amp;String</code>. A literal is a <code>&amp;str</code>, and there is no conversion from <code>&amp;str</code> to <code>&amp;String</code>: that would need a heap allocation. Deref coercion only goes the other way, <code>&amp;String</code> to <code>&amp;str</code> (see the <b>Deref coercion</b> lab). The fix is to take <code>s: &amp;str</code>, which accepts both.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::collections::HashMap;

fn greet<S: AsRef<str>>(name: S) {
    let s: &str = name.as_ref();
    println!("hi {s} ({} bytes)", s.len());
}

fn main() {
    let mut ages: HashMap<String, u32> = HashMap::new();
    ages.insert(String::from("alice"), 30);
    let a = ages.get("alice");
    println!("borrowed key: {:?}", a);
    let b = ages.get(&"alice".to_string());
    println!("owned key: {:?}", b);
    greet("bob");
    greet(String::from("cy"));
}`,
      steps: [
        S(9, [f("main", [v("ages", "HashMap<String, u32>", "own", "empty · no allocation")])], [],
          { n: "An empty `HashMap` doesn't allocate. The key type is `String`: the map will own its keys." }),
        S(10, [f("main", [abMap()])], [abTable(), abKey()],
          { n: "`insert` moves the `String` into the map. The table holds the 24-byte `String` header, which still owns its 5 bytes `\"alice\"`." }),
        S(11, [f("main", [abMap(), abA()])], [abTable(), abKey()],
          { n: "`\"alice\"` is a `&str` pointing into the program binary. `get` accepts it because `String: Borrow<str>`. It hashes the 5 bytes, finds the entry and compares bytes. The heap is unchanged: no key was built." }),
        S(12, [f("main", [abMap(), abA()])], [abTable(), abKey()],
          { o: "borrowed key: Some(30)", n: "`a` is a reference to the value inside the table." }),
        S(13, [f("main", [abMap(), abAEnd(), v("(temp)", "String", "own", null, "h3")])], [abTable(), abKey(), hp("h3", "heap bytes", '"alice"', "len 5 · cap 5 · temporary")],
          { n: "`\"alice\".to_string()` allocates a new `String` on the heap only so that we can pass `&String`. The lookup uses it once." }),
        S(14, [f("main", [abMap(), abAEnd(), v("(temp)", "String", "dropped"), abB()])], [abTable(), abKey(), hp("h3", "heap bytes", '"alice"', "len 5 · cap 5 · temporary", "freed")],
          { o: "owned key: Some(30)", n: "Same answer, but it cost an allocation and a free. The temporary died at the end of line 13. Prefer `get(\"alice\")`." }),
        S(4, [f("greet::<&str>", [v("name", "&str", "ref", '"bob"'), v("s", "&str", "ref", '"bob"')]), f("main", [abMap(), abAEnd(), abBEnd()])], [abTable(), abKey()],
          { n: "`S = &str`. `as_ref()` on a `&str` just returns it. The literal lives in the binary, so no heap is involved." }),
        S(5, [f("greet::<&str>", [v("name", "&str", "ref", '"bob"'), v("s", "&str", "ref", '"bob"')]), f("main", [abMap(), abAEnd(), abBEnd()])], [abTable(), abKey()],
          { o: "hi bob (3 bytes)" }),
        S(4, [f("greet::<String>", [v("name", "String", "own", null, "h4"), v("s", "&str", "ref", "ptr · len 2", "h4")]), f("main", [abMap(), abAEnd(), abBEnd()])], [abTable(), abKey(), hp("h4", "heap bytes", '"cy"', "len 2 · cap 2")],
          { n: "A second copy of `greet`, with `S = String`. `name` owns the `String`, and `as_ref()` borrows a `&str` from it." }),
        S(5, [f("greet::<String>", [v("name", "String", "own", null, "h4"), v("s", "&str", "ref", "ptr · len 2", "h4")]), f("main", [abMap(), abAEnd(), abBEnd()])], [abTable(), abKey(), hp("h4", "heap bytes", '"cy"', "len 2 · cap 2")],
          { o: "hi cy (2 bytes)" }),
        S(6, [f("greet::<String>", [v("name", "String", "dropped"), v("s", "&str", "end")]), f("main", [abMap(), abAEnd(), abBEnd()])], [abTable(), abKey(), hp("h4", "heap bytes", '"cy"', "len 2 · cap 2", "freed")],
          { n: "`greet` owned the `String`, so it frees `\"cy\"` when it returns." }),
        S(17, [f("main", [v("ages", "HashMap<String, u32>", "dropped"), v("a", "Option<&u32>", "end"), v("b", "Option<&u32>", "end")])], [abTable("freed"), abKey("freed")],
          { n: "Dropping the map drops its keys first, freeing `\"alice\"`, then the table." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn shout(s: &String) {
    println!("{}!", s.to_uppercase());
}

fn main() {
    let owned = String::from("hi");
    shout(&owned);
    shout("hey");
}`,
      err: {
        kind: "compile", lines: [8],
        text: `error[E0308]: mismatched types
 --> src/main.rs:8:11
  |
8 |     shout("hey");
  |     ----- ^^^^^ expected \`&String\`, found \`&str\`
  |     |
  |     arguments to this function are incorrect
  |
  = note: expected reference \`&String\`
             found reference \`&'static str\``,
      },
      steps: [
        S(6, [f("main", [v("owned", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")]),
        S(7, [f("shout", [v("s", "&String", "ref", null, "@main.owned")]), f("main", [v("owned", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")],
          { n: "`&owned` is a `&String`, exactly what `shout` asks for." }),
        S(8, [f("main", [v("owned", "String", "own", null, "h1"), v("(arg)", "&str", "bad", '"hey" in the binary, not a String')])], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")],
          { n: "`\"hey\"` is a `&str`. A `&String` must point at a `String` header (pointer, length, capacity), and there is none: the bytes sit in the binary. Coercion can't invent one, so rustc stops. Taking `s: &str` fixes it, and `shout(&owned)` still works through deref coercion." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ orphan-rule */
const orS = (s = "own") => v("s", "Scores", s, s === "own" ? "Scores(Vec { ptr ●, len 3, cap 3 })" : undefined, s === "own" ? "h1" : undefined);
const orBuf = (s = "live") => hp("h1", "[i32; 3]", "[3, 5, 9]", "len 3 · cap 3 · owned through Scores.0", s);
RF.lab({
  id: "orphan-rule", cat: "traits", title: "The orphan rule: whose trait, whose type?",
  q: "Can you write `impl std::fmt::Display for Vec<i32>` in your own crate?",
  opts: ["Yes, any trait can be implemented for any type", "No: both `Display` and `Vec` come from another crate, so at least one of them must be yours", "Only if you add `#[derive(Display)]`"],
  ans: 1,
  why: "The orphan rule says an `impl Trait for Type` must live in the crate that defines the trait or the crate that defines the type. `Display` and `Vec` both belong to `std`, so your crate may not do it (E0117). Wrap the `Vec` in your own type and implement `Display` for that.",
  key: "Your trait for any type, or any trait for your type: fine. A foreign trait for a foreign type: wrap it in a newtype.",
  explain: `<p>Coherence means there is at most one <code>impl Display for Vec&lt;i32&gt;</code> in the whole program. If any crate could write one, two of your dependencies could both do it and the compiler couldn't choose. The orphan rule prevents that by requiring the trait or the type to be local:</p>
<ul><li><b>Your trait, foreign type</b>: <code>impl&lt;T: Display&gt; Shout for T</code> is a blanket impl that gives <code>Shout</code> to every <code>Display</code> type, including <code>String</code>.</li><li><b>Foreign trait, your type</b>: <code>impl Display for Scores</code>.</li><li><b>Foreign trait, foreign type</b>: <code>impl Display for Vec&lt;i32&gt;</code> is E0117, as the <b>Broken</b> variant shows.</li></ul>
<p>The fix is the <b>newtype</b> pattern: <code>struct Scores(Vec&lt;i32&gt;)</code>. It costs nothing: a one-field struct has the same layout as its field, and the program prints that both are 24 bytes. The buffer stays on the heap, owned through <code>Scores.0</code>. Reach the inner <code>Vec</code> with <code>.0</code>, or implement <code>Deref</code> if you want its methods.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::fmt;

trait Shout {
    fn shout(&self);
}

impl<T: fmt::Display> Shout for T {
    fn shout(&self) {
        println!("{self}!");
    }
}

struct Scores(Vec<i32>);

impl fmt::Display for Scores {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let total: i32 = self.0.iter().sum();
        write!(f, "{} scores, total {}", self.0.len(), total)
    }
}

fn main() {
    let s = Scores(vec![3, 5, 9]);
    println!("{s}");
    s.shout();
    String::from("hi").shout();
    let a = std::mem::size_of::<Scores>();
    let b = std::mem::size_of::<Vec<i32>>();
    println!("Scores: {a} bytes, Vec<i32>: {b} bytes");
}`,
      steps: [
        S(23, [f("main", [orS()])], [orBuf()],
          { n: "`Scores` is your type wrapping a `Vec<i32>`. On the stack it is just the `Vec` header. The three numbers live in one heap buffer that `s` owns through its field `.0`." }),
        S(18, [f("<Scores as Display>::fmt", [v("self", "&Scores", "ref", null, "@main.s"), v("total", "i32", "val", "17")]), f("main", [orS()])], [orBuf()],
          { n: "`{s}` calls your `fmt`. This impl is allowed: `Display` is foreign, but `Scores` is local. `self.0` reaches the inner `Vec`." }),
        S(24, [f("main", [orS()])], [orBuf()],
          { o: "3 scores, total 17" }),
        S(9, [f("<Scores as Shout>::shout", [v("self", "&Scores", "ref", null, "@main.s")]), f("main", [orS()])], [orBuf()],
          { o: "3 scores, total 17!", n: "`Shout` is your trait. The blanket impl `impl<T: Display> Shout for T` covers every type that implements `Display`, so `Scores` got `shout` for free." }),
        S(9, [f("<String as Shout>::shout", [v("self", "&String", "ref", null, "h2")]), f("main", [orS()])], [orBuf(), hp("h2", "heap bytes", '"hi"', "len 2 · cap 2 · temporary")],
          { o: "hi!", n: "`String` is foreign, but `Shout` is yours, so the blanket impl may cover it too. The temporary `String` lives until the end of line 26." }),
        S(29, [f("main", [orS(), v("a", "usize", "val", "24"), v("b", "usize", "val", "24")])], [orBuf(), hp("h2", "heap bytes", '"hi"', "len 2 · cap 2 · temporary", "freed")],
          { o: "Scores: 24 bytes, Vec<i32>: 24 bytes", n: "The wrapper adds no bytes: `Scores` is exactly its `Vec` header (pointer, length, capacity). The newtype exists only at compile time." }),
        S(30, [f("main", [orS("dropped"), v("a", "usize", "val", "24"), v("b", "usize", "val", "24")])], [orBuf("freed"), hp("h2", "heap bytes", '"hi"', "len 2 · cap 2 · temporary", "freed")],
          { n: "Dropping `s` drops its field, and the `Vec` frees the buffer." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `use std::fmt;

impl fmt::Display for Vec<i32> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{} scores", self.len())
    }
}

fn main() {
    let v = vec![3, 5, 9];
    println!("{v}");
}`,
      err: {
        kind: "compile", lines: [3],
        text: `error[E0117]: only traits defined in the current crate can be implemented for types defined outside of the crate
 --> src/main.rs:3:1
  |
3 | impl fmt::Display for Vec<i32> {
  | ^^^^^^^^^^^^^^^^^^^^^^--------
  |                       |
  |                       \`Vec\` is not defined in the current crate
  |
  = note: impl doesn't have any local type before any uncovered type parameters
  = note: define and implement a trait or new type instead`,
      },
      steps: [],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ any-downcast */
const adVt = [
  hp("vt1", "vtable", "i32 as Any", "static · type_id, drop, size 4, align 4"),
  hp("vt2", "vtable", "String as Any", "static · type_id, drop, size 24, align 8"),
  hp("vt3", "vtable", "&str as Any", "static · type_id, drop, size 16, align 8"),
];
const adI = (s = "live") => hp("h2", "i32", "7", "4 bytes", s);
const adS = (s = "live", m = "String header · 24 bytes") => hp("h3", "String", "{ ptr ●, len 3, cap 3 }", m, s, "h4");
const adB = (s = "live") => hp("h4", "heap bytes", '"ann"', "len 3 · cap 3", s);
const adR = (s = "live") => hp("h5", "&'static str", '"bob" (ptr · len 3)', "16 bytes · points into the binary", s);
const adVec = (val, m, to, s = "live") => hp("h1", "[Box<dyn Any>; 3]", val, m, s, to);
const adFull = () => [adVec("[(●, ●), (●, ●), (●, ●)]", "len 3 · 3 fat pointers · 48 bytes", "h2 vt1 h3 vt2 h5 vt3"), adI(), ...adVt.slice(0, 1), adS(), adB(), adVt[1], adR(), adVt[2]];
const adItems = (val) => v("items", "Vec<Box<dyn Any>>", "own", val, "h1");
RF.lab({
  id: "any-downcast", cat: "traits", title: "dyn Any: checking a type at runtime",
  q: "`items` is a `Vec<Box<dyn Any>>` holding an `i32`, a `String` and a `&str`. How does `item.downcast_ref::<String>()` know which one is the `String`?",
  opts: ["It can't: `dyn Any` erases the type completely", "Each box's vtable has a `type_id` entry. `downcast_ref` compares it with `TypeId::of::<String>()` and returns `Some` only on a match", "It tries to parse the value as a `String` and returns `None` if that fails"],
  ans: 1,
  why: "`Any` has one method, `type_id`, so every `dyn Any` vtable can report the concrete type's `TypeId`. `downcast_ref::<T>()` calls it, compares with `TypeId::of::<T>()`, and on a match casts the data pointer to `&T`. Otherwise it returns `None`.",
  key: "`dyn Any` keeps a runtime type tag. `downcast_ref` borrows the value as a concrete type, `downcast` takes the box back by value. Only `'static` types can be `Any`.",
  explain: `<p><code>Box&lt;dyn Any&gt;</code> is a trait object like any other (see <b>Trait objects</b>): a data pointer and a vtable pointer. The <code>Any</code> vtable includes <code>type_id</code>, which returns a unique <code>TypeId</code> for the concrete type. That's the only runtime type information Rust keeps, and only for values you put behind <code>dyn Any</code>.</p>
<ul><li><code>downcast_ref::&lt;T&gt;()</code> on <code>&amp;dyn Any</code> gives <code>Option&lt;&amp;T&gt;</code>: a borrow.</li><li><code>Box&lt;dyn Any&gt;::downcast::&lt;T&gt;()</code> gives <code>Result&lt;Box&lt;T&gt;, Box&lt;dyn Any&gt;&gt;</code>. On success you own the value again, in the same allocation. On failure you get your box back unchanged.</li></ul>
<p><code>Any</code> requires <code>'static</code>. A <code>TypeId</code> can't tell lifetimes apart, so a downcast could turn a short borrow into a long one. That's why the <b>Broken</b> variant, which boxes a <code>&amp;s</code> to a local, fails with E0597. <code>&amp;'static str</code> is fine.</p>
<p>The standard library uses this for panics: a panic payload is a <code>Box&lt;dyn Any + Send&gt;</code>, and code that catches a panic (<code>catch_unwind</code>, or <code>join()</code> on a thread) downcasts it to <code>&amp;str</code> or <code>String</code> to read the message. See the <b>A panic still runs Drop</b> lab. For your own code, an <code>enum</code> or a trait is usually clearer than <code>Any</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      // audit: `n`/`s` are derived from `item`, and the loop keeps `items` borrowed for the whole body
      audit: { skip: ["borrow-after-last-use"] },
      code: `use std::any::Any;

fn main() {
    let mut items: Vec<Box<dyn Any>> = vec![
        Box::new(7_i32),
        Box::new(String::from("ann")),
        Box::new("bob"),
    ];
    for item in &items {
        if let Some(n) = item.downcast_ref::<i32>() {
            println!("i32: {n}");
        } else if let Some(s) = item.downcast_ref::<String>() {
            println!("String: {s}");
        } else {
            println!("something else");
        }
    }
    let last = items.pop().unwrap();
    match last.downcast::<String>() {
        Ok(s) => println!("a String: {s}"),
        Err(_) => println!("not a String, box handed back"),
    }
    let mid = items.pop().unwrap();
    let s: Box<String> = mid.downcast::<String>().unwrap();
    println!("owned again: {s}");
}`,
      steps: [
        S(8, [f("main", [adItems("len 3 · cap 3")])], adFull(),
          { n: "Four heap allocations: the `Vec` buffer and one box per value. Each element is a fat pointer to the value and to its type's `Any` vtable. The `&str` box holds a 16-byte pointer and length; `\"bob\"` itself is in the binary." }),
        S(10, [f("main", [adItems("len 3 · cap 3"), v("item", "&Box<dyn Any>", "ref", "element 0", "h1"), v("n", "&i32", "ref", null, "h2")])], adFull(),
          { n: "`downcast_ref::<i32>()` calls `type_id` through `vt1`, gets the `TypeId` of `i32`, and compares it with `TypeId::of::<i32>()`. Equal, so it returns `Some(&i32)` pointing into the box." }),
        S(11, [f("main", [adItems("len 3 · cap 3"), v("item", "&Box<dyn Any>", "ref", "element 0", "h1"), v("n", "&i32", "ref", null, "h2")])], adFull(),
          { o: "i32: 7" }),
        S(12, [f("main", [adItems("len 3 · cap 3"), v("item", "&Box<dyn Any>", "ref", "element 1", "h1"), v("s", "&String", "ref", null, "h3")])], adFull(),
          { n: "Element 1: `vt2` reports `String`, so the `i32` check returns `None` and the `String` check returns `Some`." }),
        S(13, [f("main", [adItems("len 3 · cap 3"), v("item", "&Box<dyn Any>", "ref", "element 1", "h1"), v("s", "&String", "ref", null, "h3")])], adFull(),
          { o: "String: ann" }),
        S(15, [f("main", [adItems("len 3 · cap 3"), v("item", "&Box<dyn Any>", "ref", "element 2", "h1")])], adFull(),
          { o: "something else", n: "Element 2 is a `&'static str`. That's neither `i32` nor `String`: a `TypeId` matches one exact type, with no conversions." }),
        S(18, [f("main", [adItems("len 2 · cap 3"), v("last", "Box<dyn Any>", "own", null, "h5 vt3")])],
          [adVec("[(●, ●), (●, ●), _]", "len 2 · cap 3", "h2 vt1 h3 vt2"), adI(), adVt[0], adS(), adB(), adVt[1], adR(), adVt[2]],
          { n: "`pop` moves the last fat pointer out of the `Vec` into `last`. The box on the heap doesn't move." }),
        S(21, [f("main", [adItems("len 2 · cap 3"), v("last", "Box<dyn Any>", "moved", "into downcast")])],
          [adVec("[(●, ●), (●, ●), _]", "len 2 · cap 3", "h2 vt1 h3 vt2"), adI(), adVt[0], adS(), adB(), adVt[1], adR("freed"), adVt[2]],
          { o: "not a String, box handed back", n: "`downcast` takes the box by value. The type check fails, so it returns `Err` with the same `Box<dyn Any>`. The `_` pattern ignores it, and it is dropped at the end of the `match`." }),
        S(24, [f("main", [adItems("len 1 · cap 3"), v("last", "Box<dyn Any>", "moved"), v("mid", "Box<dyn Any>", "moved", "into downcast"), v("s", "Box<String>", "own", null, "h3")])],
          [adVec("[(●, ●), _, _]", "len 1 · cap 3", "h2 vt1"), adI(), adVt[0], adS("live", "same allocation, now a thin Box<String>"), adB(), adVt[1], adR("freed"), adVt[2]],
          { n: "This time the check passes. `Ok` holds a `Box<String>` pointing at the same allocation: no copy. `s` is a plain one-pointer box again, and you own the `String`." }),
        S(25, [f("main", [adItems("len 1 · cap 3"), v("last", "Box<dyn Any>", "moved"), v("mid", "Box<dyn Any>", "moved"), v("s", "Box<String>", "own", null, "h3")])],
          [adVec("[(●, ●), _, _]", "len 1 · cap 3", "h2 vt1"), adI(), adVt[0], adS("live", "same allocation, now a thin Box<String>"), adB(), adVt[1], adR("freed"), adVt[2]],
          { o: "owned again: ann" }),
        S(26, [f("main", [v("items", "Vec<Box<dyn Any>>", "dropped"), v("last", "Box<dyn Any>", "moved"), v("mid", "Box<dyn Any>", "moved"), v("s", "Box<String>", "dropped")])],
          [adVec("[(●, ●), _, _]", "len 1 · cap 3", undefined, "freed"), adI("freed"), adVt[0], adS("freed", "same allocation, now a thin Box<String>"), adB("freed"), adVt[1], adR("freed"), adVt[2]],
          { n: "`s` frees `\"ann\"` and its box. `items` frees the `i32` box using the size and align in `vt1`. An `i32` needs no drop code, so no drop function runs. Then it frees its buffer. The vtables are static and stay." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `use std::any::Any;

fn main() {
    let s = String::from("x");
    let b: Box<dyn Any> = Box::new(&s);
    println!("{}", b.is::<String>());
}`,
      err: {
        kind: "compile", lines: [5],
        text: `error[E0597]: \`s\` does not live long enough
 --> src/main.rs:5:36
  |
4 |     let s = String::from("x");
  |         - binding \`s\` declared here
5 |     let b: Box<dyn Any> = Box::new(&s);
  |                           ---------^^-
  |                           |        |
  |                           |        borrowed value does not live long enough
  |                           coercion requires that \`s\` is borrowed for \`'static\`
6 |     println!("{}", b.is::<String>());
7 | }
  | - \`s\` dropped here while still borrowed
  |
  = note: due to object lifetime defaults, \`Box<dyn Any>\` actually means \`Box<(dyn Any + 'static)>\``,
      },
      steps: [
        S(4, [f("main", [v("s", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"x"', "len 1 · cap 1")]),
        S(5, [f("main", [v("s", "String", "own", null, "h1"), v("b", "Box<dyn Any>", "bad", "needs 'static", "h2 vt1")])],
          [hp("h1", "heap bytes", '"x"', "len 1 · cap 1"), hp("h2", "&String", "●", "8 bytes · points at main.s", "live", "@main.s"), hp("vt1", "vtable", "&String as Any", "static · type_id, drop, size 8, align 8")],
          { n: "Hypothetically: the box holds `&s`, a borrow of a local. `Box<dyn Any>` means `Box<dyn Any + 'static>`, so the borrow would have to last forever. `s` is dropped at the end of `main`, so rustc rejects it." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ default methods and supertraits */
const dsMain = (a = "val", b = "val") => f("main", [v("rex", "Dog", a, a === "dropped" ? null : 'Dog("Rex")'), v("bot", "Bot", b, b === "dropped" ? null : "Bot(7)")]);
RF.lab({
  id: "default-supertraits", cat: "traits", title: "Default methods and supertraits",
  q: "`trait Describe: fmt::Display` has a default `describe` that formats `{self}`. `Dog` implements only `kind`. Does `rex.describe()` work?",
  opts: ["No: every method must be written in each impl", "Yes: `Dog` gets the default body, and `{self}` works because every `Describe` type must also implement `Display`", "Yes, but only if `describe` is marked `pub`"],
  ans: 1,
  why: "A trait method with a body is a default: impls that don't write it get that body. Inside it, `self` can use anything the trait guarantees, which includes its supertraits. `Describe: Display` means no type can implement `Describe` without also implementing `Display`.",
  key: "Default methods are written once in the trait and built on the required ones. A supertrait (`trait A: B`) lets them use `B`'s methods too, and makes `B` mandatory for implementors.",
  explain: `<p><code>Describe</code> has one <b>required</b> method, <code>kind</code>, and one <b>default</b> method, <code>describe</code>. An impl must write the required ones and may skip the defaults. <code>Dog</code> skips <code>describe</code>, so at line 39 the trait's body at line 6 runs, with <code>self</code> as <code>&amp;Dog</code>. It calls <code>self.kind()</code>, which lands in <code>Dog</code>'s own code. This is how <code>Iterator</code> works: you write <code>next</code>, and <code>map</code>, <code>filter</code>, <code>fold</code> and dozens more are defaults built on it.</p>
<p>A default body can only use what the trait promises about <code>Self</code>. Formatting <code>{self}</code> needs <code>Display</code>, so the trait declares it as a <b>supertrait</b>: <code>trait Describe: fmt::Display</code>. That's the same as <code>trait Describe where Self: fmt::Display</code>.</p>
<p><code>Bot</code> <b>overrides</b> <code>describe</code> with its own body. Its impl replaces the default for <code>Bot</code> only. <code>Dog</code> still uses the default.</p>
<p>In the <b>Broken</b> variant <code>Dog</code> implements <code>Describe</code> but not <code>Display</code>. The supertrait is a requirement, so the <code>impl</code> line itself is rejected with E0277.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::fmt;

trait Describe: fmt::Display {
    fn kind(&self) -> &'static str;
    fn describe(&self) -> String {
        format!("{self} is a {}", self.kind())
    }
}

struct Dog(&'static str);
struct Bot(u32);

impl fmt::Display for Dog {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl fmt::Display for Bot {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "unit-{}", self.0)
    }
}

impl Describe for Dog {
    fn kind(&self) -> &'static str { "dog" }
}

impl Describe for Bot {
    fn kind(&self) -> &'static str { "robot" }
    fn describe(&self) -> String {
        format!("{self}: beep, I am a {}", self.kind())
    }
}

fn main() {
    let rex = Dog("Rex");
    let bot = Bot(7);
    println!("{}", rex.describe());
    println!("{}", bot.describe());
}`,
      steps: [
        S(37, [f("main", [v("rex", "Dog", "val", 'Dog("Rex")')])], [],
          { n: "`Dog` wraps a `&'static str`, so `rex` lives on the stack and its text is static. Nothing is on the heap yet." }),
        S(38, [dsMain()], []),
        S(6, [f("<Dog as Describe>::describe", [v("self", "&Dog", "ref", null, "@main.rex")]), dsMain()], [],
          { n: "`Dog`'s impl has no `describe`, so this call runs the trait's default body, with `self` as `&Dog`. The compiler makes a copy of this body for `Dog`." }),
        S(26, [f("<Dog as Describe>::kind", [v("self", "&Dog", "ref", null, "@main.rex")]), f("<Dog as Describe>::describe", [v("self", "&Dog", "ref", null, "@main.rex")]), dsMain()], [],
          { n: "The default calls the required method. `self.kind()` lands in `Dog`'s own `kind`, which returns `\"dog\"`." }),
        S(15, [f("<Dog as Display>::fmt", [v("self", "&Dog", "ref", null, "@main.rex"), v("f", "&mut Formatter", "mut", "String being built", "h1")]), f("<Dog as Describe>::describe", [v("self", "&Dog", "ref", null, "@main.rex")]), dsMain()], [hp("h1", "String", '"Rex"', "format! buffer")],
          { n: "`{self}` calls `Dog`'s `Display::fmt`. The default body may do this only because the supertrait `Describe: fmt::Display` guarantees every `Describe` type has it." }),
        S(6, [f("<Dog as Describe>::describe", [v("self", "&Dog", "ref", null, "@main.rex")]), dsMain()], [hp("h1", "String", '"Rex is a dog"', "returned String")],
          { n: "`format!` finishes the `String` on the heap and `describe` returns it." }),
        S(39, [dsMain()], [hp("h1", "String", '"Rex is a dog"', "temporary", "freed")],
          { o: "Rex is a dog", n: "The returned `String` is a temporary. It's freed at the end of the `println!` statement." }),
        S(32, [f("<Bot as Describe>::describe", [v("self", "&Bot", "ref", null, "@main.bot")]), dsMain()], [],
          { n: "`Bot` wrote its own `describe`, so this body runs instead of the default. It still uses `{self}` (Bot's `Display`) and `self.kind()` (Bot's `kind`)." }),
        S(32, [f("<Bot as Describe>::describe", [v("self", "&Bot", "ref", null, "@main.bot")]), dsMain()], [hp("h2", "String", '"unit-7: beep, I am a robot"', "returned String")]),
        S(40, [dsMain()], [hp("h2", "String", '"unit-7: beep, I am a robot"', "temporary", "freed")],
          { o: "unit-7: beep, I am a robot" }),
        S(41, [dsMain("dropped", "dropped")], []),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `use std::fmt;

trait Describe: fmt::Display {
    fn kind(&self) -> &'static str;
    fn describe(&self) -> String {
        format!("{self} is a {}", self.kind())
    }
}

struct Dog(&'static str);

impl Describe for Dog {
    fn kind(&self) -> &'static str { "dog" }
}

fn main() {
    let rex = Dog("Rex");
    println!("{}", rex.describe());
}`,
      err: {
        kind: "compile", lines: [12, 18],
        text: `error[E0277]: \`Dog\` doesn't implement \`std::fmt::Display\`
  --> src/main.rs:12:19
   |
12 | impl Describe for Dog {
   |                   ^^^ unsatisfied trait bound`,
      },
      steps: [
        S(12, [], [],
          { n: "`impl Describe for Dog` checks the supertrait first: is `Dog: Display`? No impl exists, so the impl is rejected. Without it, the default `describe` would have no way to format `{self}`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ blanket impls */
const biMain = (name = "own") => f("main", [v("n", "i32", "val", "42"), v("name", "String", name, null, name === "dropped" ? undefined : "h1")]);
const biName = (st = "live") => hp("h1", "heap bytes", '"ann"', "len 3 · cap 3", st);
RF.lab({
  id: "blanket-impl", cat: "traits", title: "Blanket impls: impl<T: Display> Trait for T",
  q: "There is one `impl<T: Display> Shout for T` and no other impl. Which of `n.shout()` (`i32`), `name.shout()` (`String`), `\"hey\".shout()` and `'x'.shout()` compile?",
  opts: ["Only the ones with their own `impl Shout for ...`, so none", "All four: each type implements `Display`, so the one generic impl covers it", "Only `String` and `&str`, because `shout` builds a `String`"],
  ans: 1,
  why: "A blanket impl implements the trait for every type `T` that meets the bound. `i32`, `String`, `&str` and `char` all implement `Display`, so each one gets `shout` from the same impl. The compiler makes one copy of `shout` per type you call it on.",
  key: "`impl<T: Bound> Trait for T` gives the trait to every type that meets the bound, now and in the future. In exchange, no other impl may overlap it.",
  explain: `<p>Line 7 says: for <b>any</b> type <code>T</code> that implements <code>Display</code>, here is <code>Shout</code>. You never write <code>impl Shout for i32</code>. The call <code>n.shout()</code> finds the blanket impl, checks <code>i32: Display</code>, and uses it with <code>T = i32</code>. The same happens for <code>String</code>, <code>&amp;str</code> and <code>char</code>. A type that doesn't implement <code>Display</code>, like a struct without a <code>Display</code> impl, gets no <code>shout</code>.</p>
<p>The standard library does this a lot. The <code>self.to_string()</code> on line 9 itself comes from a blanket impl: <code>impl&lt;T: Display + ?Sized&gt; ToString for T</code>. That is why every type you give <code>Display</code> also gets <code>to_string</code> for free.</p>
<p>The cost is coherence. Rust allows at most one impl of a trait for any given type. In the <b>Broken</b> variant, adding <code>impl Shout for i32</code> gives <code>i32</code> two candidates (the blanket one and the specific one), and rustc rejects it with E0119. Stable Rust has no "more specific impl wins" rule. If <code>i32</code> needs different behaviour, drop the blanket impl and write impls per type, or put the special case in a different trait.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::fmt::Display;

trait Shout {
    fn shout(&self) -> String;
}

impl<T: Display> Shout for T {
    fn shout(&self) -> String {
        format!("{}!", self.to_string().to_uppercase())
    }
}

fn main() {
    let n: i32 = 42;
    let name = String::from("ann");
    println!("{}", n.shout());
    println!("{}", name.shout());
    println!("{}", "hey".shout());
    println!("{}", 'x'.shout());
}`,
      steps: [
        S(14, [f("main", [v("n", "i32", "val", "42")])], []),
        S(15, [biMain()], [biName()],
          { n: "`name` is a `String` that owns 3 bytes on the heap." }),
        S(9, [f("<i32 as Shout>::shout", [v("self", "&i32", "ref", null, "@main.n")]), biMain()], [biName(), hp("h2", "String", '"42!"', "returned String")],
          { n: "There is no `impl Shout for i32`. The compiler finds the blanket impl, checks `i32: Display` (yes), and uses it with `T = i32`. `to_string` and `to_uppercase` make short-lived Strings, and `format!` builds the result." }),
        S(16, [biMain()], [biName(), hp("h2", "String", '"42!"', "temporary", "freed")],
          { o: "42!" }),
        S(9, [f("<String as Shout>::shout", [v("self", "&String", "ref", null, "@main.name")]), biMain()], [biName(), hp("h3", "String", '"ANN!"', "returned String")],
          { n: "Same impl, now with `T = String`. This is a separate compiled copy of `shout`, made for `String`." }),
        S(17, [biMain()], [biName(), hp("h3", "String", '"ANN!"', "temporary", "freed")],
          { o: "ANN!", n: "`shout` only borrowed `name`, so it's still usable." }),
        S(9, [f("<&str as Shout>::shout", [v("self", "&&str", "ref", '"hey"')]), biMain()], [biName(), hp("h4", "String", '"HEY!"', "returned String")],
          { n: "For a string literal, `T = &str` and `self` is a `&&str`. `&str` implements `Display`, so it qualifies." }),
        S(18, [biMain()], [biName(), hp("h4", "String", '"HEY!"', "temporary", "freed")],
          { o: "HEY!" }),
        S(19, [biMain()], [biName()],
          { o: "X!", n: "`char` implements `Display` too. Four types, one impl, zero impls written per type." }),
        S(20, [biMain("dropped")], [biName("freed")]),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `use std::fmt::Display;

trait Shout {
    fn shout(&self) -> String;
}

impl<T: Display> Shout for T {
    fn shout(&self) -> String {
        format!("{}!", self.to_string().to_uppercase())
    }
}

impl Shout for i32 {
    fn shout(&self) -> String {
        format!("NUMBER {self}!")
    }
}

fn main() {
    let n: i32 = 42;
    println!("{}", n.shout());
}`,
      err: {
        kind: "compile", lines: [13],
        text: `error[E0119]: conflicting implementations of trait \`Shout\` for type \`i32\`
  --> src/main.rs:13:1
   |
 7 | impl<T: Display> Shout for T {
   | ---------------------------- first implementation here
...
13 | impl Shout for i32 {
   | ^^^^^^^^^^^^^^^^^^ conflicting implementation for \`i32\``,
      },
      steps: [
        S(7, [], [],
          { n: "The blanket impl already covers every `T: Display`, and `i32` is one of them." }),
        S(13, [], [],
          { n: "This impl would be a second `Shout` impl for `i32`. Rust needs exactly one impl per type to pick from, and has no rule that the more specific one wins, so the two overlap and the program is rejected." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ display-impl */
const DI_P = "Point { x: 3, y: -1 }";

RF.lab({
  id: "display-impl", cat: "traits", title: "Display vs Debug: implementing fmt::Display",
  q: "`Point` has `#[derive(Debug)]`. Does `println!(\"{p}\")` compile?",
  opts: ["Yes, `{}` falls back to `Debug`", "No: `{}` needs `Display`, and `Display` can't be derived", "Yes, but it prints the type name"],
  ans: 1,
  why: "`{}` calls `Display::fmt` and `{:?}` calls `Debug::fmt`. They are two separate traits. `derive(Debug)` writes the second one for you, but std offers no derive for `Display`: you decide how your type looks to users, so you write `impl fmt::Display` by hand.",
  key: "`{:?}` is for programmers and can be derived. `{}` is for users and needs a hand-written `impl fmt::Display`, which also gives you `to_string()` for free.",
  explain: `<p><code>Debug</code> output is meant for you while debugging, so the compiler can generate it: <code>${DI_P}</code>. <code>Display</code> output is meant for users, and only you know what it should look like, so you implement <code>fmt::Display</code> yourself. The method receives <code>&amp;self</code> and a <code>Formatter</code>, and you write text into it with <code>write!(f, ...)</code>.</p>
<p>Once <code>Display</code> exists, <code>to_string()</code> comes for free: std has a blanket <code>impl&lt;T: Display&gt; ToString for T</code>. It creates a <code>String</code> on the heap and runs your <code>fmt</code> with a <code>Formatter</code> that writes into it.</p>
<p>The <b>Padding ignored</b> variant shows a catch: <code>write!(f, ...)</code> ignores the width in <code>{:&gt;10}</code>. To honour it, format into a string first and call <code>f.pad(&amp;s)</code>, or forward to a field's own <code>fmt</code>, which reads the same <code>Formatter</code> settings.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::fmt;

#[derive(Debug)]
struct Point {
    x: i32,
    y: i32,
}

impl fmt::Display for Point {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "({}, {})", self.x, self.y)
    }
}

fn main() {
    let p = Point { x: 3, y: -1 };
    println!("{p:?}");
    println!("{p}");
    let s = p.to_string();
    println!("{s} has {} bytes", s.len());
}`,
      steps: [
        S(16, [f("main", [v("p", "Point", "val", DI_P)])], [],
          { n: "`p` is two `i32`s on the stack, 8 bytes. Nothing on the heap." }),
        S(17, [f("main", [v("p", "Point", "val", DI_P)])], [],
          { o: DI_P, n: "`{:?}` calls `Debug::fmt`. `#[derive(Debug)]` wrote that impl: type name, then each field by name." }),
        S(11, [f("main", [v("p", "Point", "val", DI_P)]), f("<Point as Display>::fmt", [v("self", "&Point", "ref", null, "@main.p"), v("f", "&mut Formatter", "mut", "writes to stdout")])], [],
          { n: "`{}` calls your `Display::fmt`. `self` borrows `p`, and `write!` sends the text into `f`." }),
        S(18, [f("main", [v("p", "Point", "val", DI_P)])], [],
          { o: "(3, -1)", n: "Your format, not the derived one." }),
        S(11, [f("main", [v("p", "Point", "val", DI_P), v("s", "String", "uninit")]), f("<Point as Display>::fmt", [v("self", "&Point", "ref", null, "@main.p"), v("f", "&mut Formatter", "mut", "writes into a String", "h1")])], [hp("h1", "String buffer", '"(3, -1)"', "len 7")],
          { n: "`to_string()` comes from std's blanket `impl<T: Display> ToString for T`. It makes a `String` and runs the same `fmt`, with a `Formatter` that writes into that buffer." }),
        S(19, [f("main", [v("p", "Point", "val", DI_P), v("s", "String", "own", null, "h1")])], [hp("h1", "String buffer", '"(3, -1)"', "len 7")],
          { n: "`s` owns the 7 bytes `(3, -1)`. `p` was only borrowed, so it is still usable." }),
        S(20, [f("main", [v("p", "Point", "val", DI_P), v("s", "String", "own", null, "h1")])], [hp("h1", "String buffer", '"(3, -1)"', "len 7")],
          { o: "(3, -1) has 7 bytes" }),
        S(21, [f("main", [v("p", "Point", "dropped"), v("s", "String", "dropped")])], [hp("h1", "String buffer", '"(3, -1)"', "len 7", "freed")],
          { n: "`s` frees its buffer. `p` needs no cleanup." }),
      ],
    },
    {
      id: "broken", name: "Only Debug",
      code: `#[derive(Debug)]
struct Point {
    x: i32,
    y: i32,
}

fn main() {
    let p = Point { x: 3, y: -1 };
    println!("{p:?}");
    println!("{p}");
}`,
      err: {
        kind: "compile", lines: [10],
        text: `error[E0277]: \`Point\` doesn't implement \`std::fmt::Display\`
  --> src/main.rs:10:15
   |
10 |     println!("{p}");
   |               ^^^ \`Point\` cannot be formatted with the default formatter`,
      },
      steps: [
        S(8, [f("main", [v("p", "Point", "val", DI_P)])], []),
        S(9, [f("main", [v("p", "Point", "val", DI_P)])], [],
          { n: "`{:?}` is fine: the derive provides `Debug`." }),
        S(10, [f("main", [v("p", "Point", "bad", "no Display impl")])], [],
          { n: "`{}` needs `Point: Display`. Nothing provides it, and there is no fallback to `Debug`. Error E0277." }),
      ],
    },
    {
      id: "padding", name: "Padding ignored",
      code: `use std::fmt;

struct Point {
    x: i32,
    y: i32,
}

impl fmt::Display for Point {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "({}, {})", self.x, self.y)
    }
}

fn main() {
    let p = Point { x: 3, y: -1 };
    println!("[{p:>10}]");
    println!("[{:>10}]", p.to_string());
}`,
      err: {
        kind: "note", lines: [16],
        text: `note: "[(3, -1)]" has no padding, even though {:>10} asked for width 10.
      write!(f, ...) builds new format arguments and never reads f.width().
      fix: let s = format!("({}, {})", self.x, self.y); f.pad(&s)`,
      },
      steps: [
        S(15, [f("main", [v("p", "Point", "val", "Point { x: 3, y: -1 }")])], []),
        S(10, [f("main", [v("p", "Point", "val", "Point { x: 3, y: -1 }")]), f("<Point as Display>::fmt", [v("self", "&Point", "ref", null, "@main.p"), v("f", "&mut Formatter", "mut", "width 10, align right")])], [],
          { n: "`f` carries the width and alignment from `{:>10}`. It is up to `fmt` to read them, and `write!` doesn't." }),
        S(16, [f("main", [v("p", "Point", "val", "Point { x: 3, y: -1 }")])], [],
          { o: "[(3, -1)]", n: "7 characters, no padding. The `>10` was silently ignored." }),
        S(17, [f("main", [v("p", "Point", "val", "Point { x: 3, y: -1 }")])], [],
          { o: "[   (3, -1)]", n: "A `String` does honour the width: 3 spaces + 7 characters = 10. `f.pad(&s)` inside `fmt` gets the same result." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ ord-floats */
const OF_V0 = "[2.5, -1.0, 10.0, 0.5]";
const OF_V1 = "[-1.0, 0.5, 2.5, 10.0]";

RF.lab({
  id: "ord-floats", cat: "traits", title: "Sorting floats: PartialOrd vs Ord",
  q: "Does `v.sort()` compile when `v` is a `Vec<f64>`?",
  opts: ["Yes, floats can be compared with `<`", "No: `sort` needs `Ord`, and `f64` only implements `PartialOrd`", "Yes, but it panics if there is a NaN"],
  ans: 1,
  why: "`sort` requires `T: Ord`, a *total* order where any two values compare. `f64` has NaN, which is not less than, equal to or greater than anything, not even itself. So `f64` only implements `PartialOrd`, whose `partial_cmp` returns `Option<Ordering>`.",
  key: "Floats are `PartialOrd`, not `Ord`, because of NaN. Sort them with `sort_by(|a, b| a.total_cmp(b))`.",
  explain: `<p><code>&lt;</code> works on floats through <code>PartialOrd</code>. But <code>partial_cmp</code> returns <code>Option&lt;Ordering&gt;</code>, and for NaN it returns <code>None</code>. A sort can't work with "no answer", so <code>sort</code>, <code>BTreeMap</code> keys and <code>max()</code> all require <code>Ord</code>, which <code>f64</code> doesn't have. Same story for <code>Eq</code>: <code>NaN == NaN</code> is <code>false</code>.</p>
<p>Two fixes:</p>
<ul><li><code>sort_by(|a, b| a.total_cmp(b))</code>: <code>total_cmp</code> gives every bit pattern a place (negative NaN first, then -inf ... -0.0, 0.0 ... +inf, then positive NaN). Never panics.</li>
<li><code>sort_by(|a, b| a.partial_cmp(b).unwrap())</code>: fine if you know there is no NaN, but the <b>NaN panics</b> variant shows what happens if there is one.</li></ul>
<p>For a whole struct keyed by a float, wrap the float in a newtype that implements <code>Ord</code> via <code>total_cmp</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let mut v: Vec<f64> = vec![2.5, -1.0, 10.0, 0.5];
    v.sort_by(|a, b| a.total_cmp(b));
    println!("{v:?}");
    let nan = f64::NAN;
    println!("{}", nan == nan);
    println!("{:?}", 1.0_f64.partial_cmp(&nan));
}`,
      steps: [
        S(2, [f("main", [v("v", "Vec<f64>", "own", null, "h1")])], [hp("h1", "[f64; 4]", OF_V0, "len 4 · cap 4")]),
        S(3, [f("main", [v("v", "Vec<f64>", "own", null, "h1")])], [hp("h1", "[f64; 4]", OF_V1, "len 4 · cap 4")],
          { n: "`sort_by` takes a closure that returns an `Ordering`. `total_cmp` always returns one, so the sort is well defined. It sorts in place: same buffer." }),
        S(4, [f("main", [v("v", "Vec<f64>", "own", null, "h1")])], [hp("h1", "[f64; 4]", OF_V1, "len 4 · cap 4")],
          { o: OF_V1 }),
        S(5, [f("main", [v("v", "Vec<f64>", "own", null, "h1"), v("nan", "f64", "val", "NaN")])], [hp("h1", "[f64; 4]", OF_V1, "len 4 · cap 4")]),
        S(6, [f("main", [v("v", "Vec<f64>", "own", null, "h1"), v("nan", "f64", "val", "NaN")])], [hp("h1", "[f64; 4]", OF_V1, "len 4 · cap 4")],
          { o: "false", n: "NaN isn't even equal to itself. That breaks `Eq`, which promises `a == a`." }),
        S(7, [f("main", [v("v", "Vec<f64>", "own", null, "h1"), v("nan", "f64", "val", "NaN")])], [hp("h1", "[f64; 4]", OF_V1, "len 4 · cap 4")],
          { o: "None", n: "And `partial_cmp` has no answer for it. That `None` is why `f64` can't be `Ord`." }),
        S(8, [f("main", [v("v", "Vec<f64>", "dropped"), v("nan", "f64", "dropped")])], [hp("h1", "[f64; 4]", OF_V1, "len 4 · cap 4", "freed")]),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let mut v: Vec<f64> = vec![2.5, -1.0, 10.0, 0.5];
    v.sort();
    println!("{v:?}");
}`,
      err: {
        kind: "compile", lines: [3],
        text: `error[E0277]: the trait bound \`f64: Ord\` is not satisfied
   --> src/main.rs:3:7
    |
  3 |     v.sort();
    |       ^^^^ the trait \`Ord\` is not implemented for \`f64\``,
      },
      steps: [
        S(2, [f("main", [v("v", "Vec<f64>", "own", null, "h1")])], [hp("h1", "[f64; 4]", OF_V0, "len 4 · cap 4")]),
        S(3, [f("main", [v("v", "Vec<f64>", "bad", "f64: Ord?", "h1")])], [hp("h1", "[f64; 4]", OF_V0, "len 4 · cap 4")],
          { n: "`sort` is declared with `where T: Ord`. `f64` only implements `PartialOrd`, so rustc rejects the call, even though this Vec holds no NaN. It checks types, not values." }),
      ],
    },
    {
      id: "nan-panic", name: "NaN panics",
      code: `fn main() {
    let mut v: Vec<f64> = vec![2.5, -1.0, f64::NAN, 0.5];
    println!("sorting {} readings", v.len());
    v.sort_by(|a, b| a.partial_cmp(b).unwrap());
    println!("{v:?}");
}`,
      err: {
        kind: "panic", lines: [4],
        text: `thread 'main' panicked at src/main.rs:4:39:
called \`Option::unwrap()\` on a \`None\` value
note: run with \`RUST_BACKTRACE=1\` environment variable to display a backtrace`,
      },
      steps: [
        S(2, [f("main", [v("v", "Vec<f64>", "own", null, "h1")])], [hp("h1", "[f64; 4]", "[2.5, -1.0, NaN, 0.5]", "len 4 · cap 4")],
          { n: "One reading is NaN, as happens after `0.0 / 0.0` or a failed parse upstream." }),
        S(3, [f("main", [v("v", "Vec<f64>", "own", null, "h1")])], [hp("h1", "[f64; 4]", "[2.5, -1.0, NaN, 0.5]", "len 4 · cap 4")],
          { o: "sorting 4 readings" }),
        S(4, [f("main", [v("v", "Vec<f64>", "mut", null, "h1")]), f("closure", [v("a", "&f64", "ref", "NaN", "h1"), v("b", "&f64", "ref", null, "h1")])], [hp("h1", "[f64; 4]", "[?, ?, NaN, ?]", "mid-sort")],
          { n: "The sort must compare NaN with something. `partial_cmp` returns `None`, and `unwrap()` panics. This compiles fine: the problem only shows up at run time, with the data." }),
        S(4, [f("main", [v("v", "Vec<f64>", "dropped")], { st: "killed" })], [hp("h1", "[f64; 4]", "[?, ?, NaN, ?]", "dropped while unwinding", "freed")],
          { n: "Unwinding drops `v` and frees its buffer. Line 5 never runs. `total_cmp` would have sorted it without panicking." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ impl-trait-arg */
RF.lab({
  id: "impl-trait-arg", cat: "traits", title: "impl Trait in arguments vs generic parameters",
  q: "`fn show(x: impl Display)` is called as `show::<u8>(200)`. What happens?",
  opts: ["It works: `impl Display` is a generic, so the turbofish picks `u8`", "rustc rejects it: an `impl Trait` argument has no name, so you can't pass it a type with `::<>`", "It compiles, but `200` is still treated as `i32`"],
  ans: 1,
  why: "`impl Display` in argument position is an anonymous generic parameter. The compiler still makes one copy of `show` per type, but the parameter has no name, so the caller can't fill it in with a turbofish. rustc reports E0107: the function takes 0 generic arguments.",
  key: "`x: impl Trait` is shorthand for `<T: Trait>(x: T)` with a hidden `T`. Use a named `T` when callers need to pick the type, or when two arguments must share it.",
  explain: `<p>These two functions compile to the same machine code:</p>
<p><code>fn show(x: impl Display)</code> and <code>fn show_gen&lt;T: Display&gt;(x: T)</code></p>
<p>Both are generic. Each call with a new type creates a new copy, like <code>show::&lt;i32&gt;</code>. The frame names in the Memory view show which copy runs. Nothing is boxed and there is no vtable. The difference is only what the <b>caller</b> can write:</p>
<ul><li><b>Naming the type.</b> <code>show_gen::&lt;u8&gt;(200)</code> works and makes the literal a <code>u8</code>. The same turbofish on <code>show</code> is error E0107, because its parameter has no name (<b>Turbofish</b> variant).</li><li><b>Tying arguments together.</b> Each <code>impl Display</code> is its own hidden parameter, so <code>either(3, "three")</code> accepts two different types. <code>pair&lt;T&gt;(a: T, b: T)</code> forces both to be the same <code>T</code>, so <code>pair(3, "three")</code> is E0308 (<b>Mismatch</b> variant).</li></ul>
<p>Use <code>impl Trait</code> for short signatures where nobody needs to name the type. Use a named parameter when the type matters to the caller or links several arguments.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::fmt::Display;

fn show(x: impl Display) {
    println!("show: {x}");
}

fn show_gen<T: Display>(x: T) {
    println!("show_gen: {x}");
}

fn pair<T: Display>(a: T, b: T) {
    println!("pair: {a} and {b}");
}

fn either(a: impl Display, b: impl Display) {
    println!("either: {a} and {b}");
}

fn main() {
    show(7);
    show_gen::<u8>(200);
    pair(1.5, 2.0);
    either(3, "three");
}`,
      steps: [
        S(4, [f("show::<i32>", [v("x", "i32", "val", "7")]), f("main", [])], [],
          { o: "show: 7", n: "The call fills the hidden parameter from the argument: `7` defaults to `i32`, so the compiler makes a copy of `show` for `i32`." }),
        S(8, [f("show_gen::<u8>", [v("x", "u8", "val", "200")]), f("main", [])], [],
          { o: "show_gen: 200", n: "Here you name `T` yourself. The turbofish makes `200` a `u8`, one byte. Without it the literal would default to `i32`." }),
        S(12, [f("pair::<f64>", [v("a", "f64", "val", "1.5"), v("b", "f64", "val", "2.0")]), f("main", [])], [],
          { o: "pair: 1.5 and 2", n: "`a` and `b` share one `T`, so both are `f64`. `Display` prints `2.0` as `2`." }),
        S(16, [f("either::<i32, &str>", [v("a", "i32", "val", "3"), v("b", "&str", "ref", '"three" (static)')]), f("main", [])], [],
          { o: "either: 3 and three", n: "Two `impl Display` arguments are two separate hidden parameters, so an `i32` and a `&str` are both accepted." }),
        S(24, [f("main", [])], [],
          { n: "Four calls, four monomorphized copies. No heap and no dynamic dispatch anywhere." }),
      ],
    },
    {
      id: "turbofish", name: "Turbofish",
      code: `use std::fmt::Display;

fn show(x: impl Display) {
    println!("show: {x}");
}

fn main() {
    show::<u8>(200);
}`,
      err: {
        kind: "compile", lines: [8],
        text: `error[E0107]: function takes 0 generic arguments but 1 generic argument was supplied
 --> src/main.rs:8:5
  |
8 |     show::<u8>(200);
  |     ^^^^------ help: remove the unnecessary generics
  |     |
  |     expected 0 generic arguments
  |
  = note: \`impl Trait\` cannot be explicitly specified as a generic argument`,
      },
      steps: [],
    },
    {
      id: "mismatch", name: "Mismatch",
      code: `use std::fmt::Display;

fn pair<T: Display>(a: T, b: T) {
    println!("pair: {a} and {b}");
}

fn main() {
    pair(3, "three");
}`,
      err: {
        kind: "compile", lines: [8],
        text: `error[E0308]: mismatched types
 --> src/main.rs:8:13
  |
8 |     pair(3, "three");
  |             ^^^^^^^ expected integer, found \`&str\``,
      },
      steps: [],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ into-iterator */
// taken: how many Strings the by-value iterator has already moved out of the buffer
const itSongs = (s1 = "live", s2 = "live", buf = "live", taken = 0) => [
  hp("h1", "[String; 2]", ["[Intro, Outro]", "[(moved out), Outro]", "[(moved out), (moved out)]"][taken], "len 2 · cap 2", buf,
    buf === "live" ? ["h2 h3", "h3", undefined][taken] : undefined),
  hp("h2", "heap bytes", '"Intro"', "len 5 · cap 5", s1),
  hp("h3", "heap bytes", '"Outro"', "len 5 · cap 5", s2),
];

RF.lab({
  id: "into-iterator", cat: "traits", title: "IntoIterator: making your type work in a for loop",
  q: "`Playlist` wraps a `Vec<String>` and implements no traits. Does `for s in &playlist { .. }` compile?",
  opts: ["Yes: the loop sees the `Vec` inside", "No: `for` calls `IntoIterator::into_iter(&playlist)`, and `&Playlist` doesn't implement it", "Only if `Playlist` derives `Clone`"],
  ans: 1,
  why: "A `for` loop is sugar for `IntoIterator::into_iter(expr)` followed by `next()` calls. The compiler doesn't look inside your struct. Until you write `impl IntoIterator for &Playlist`, there's nothing to call, and rustc reports E0277: `&Playlist` is not an iterator.",
  key: "`for x in e` works for any `e` whose type implements `IntoIterator`. Implement it for `&T` to loop by reference, and for `T` to loop by value.",
  explain: `<p>The compiler rewrites <code>for s in &amp;list { body }</code> roughly as:</p>
<p><code>let mut it = IntoIterator::into_iter(&amp;list); while let Some(s) = it.next() { body }</code></p>
<ul><li><b>By reference.</b> <code>impl&lt;'a&gt; IntoIterator for &amp;'a Playlist</code> sets <code>Item = &amp;'a String</code> and returns the <code>Vec</code>'s own <code>std::slice::Iter</code>. You don't write <code>next</code>: you hand back an iterator that already exists. <code>'a</code> ties each <code>&amp;String</code> to the borrow of the playlist.</li><li><b>By value.</b> <code>impl IntoIterator for Playlist</code> returns <code>std::vec::IntoIter&lt;String&gt;</code>. The loop takes the playlist, each <code>s</code> is an owned <code>String</code>, and <code>list</code> can't be used afterwards. Watch the strings get freed one per pass in the Memory view.</li></ul>
<p>This is why <code>for x in &amp;v</code>, <code>for x in &amp;mut v</code> and <code>for x in v</code> all work on a <code>Vec</code>: std has three impls. The error in the <b>Broken</b> variant mentions <code>Iterator</code> because the only impl rustc could try is the blanket one, "every <code>Iterator</code> is <code>IntoIterator</code>". Writing <code>next</code> yourself is the Implementing Iterator lab.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `struct Playlist {
    songs: Vec<String>,
}

impl<'a> IntoIterator for &'a Playlist {
    type Item = &'a String;
    type IntoIter = std::slice::Iter<'a, String>;

    fn into_iter(self) -> Self::IntoIter {
        self.songs.iter()
    }
}

impl IntoIterator for Playlist {
    type Item = String;
    type IntoIter = std::vec::IntoIter<String>;

    fn into_iter(self) -> Self::IntoIter {
        self.songs.into_iter()
    }
}

fn main() {
    let list = Playlist {
        songs: vec![String::from("Intro"), String::from("Outro")],
    };
    for s in &list {
        println!("play {s}");
    }
    for s in list {
        println!("take {s}");
    }
}`,
      steps: [
        S(24, [f("main", [v("list.songs", "Vec<String>", "own", null, "h1")])], itSongs(),
          { n: "A `Playlist` is just its `Vec`: 24 bytes on the stack, pointing to a buffer of two `String`s, each with its own bytes." }),
        S(10, [f("<&Playlist as IntoIterator>::into_iter", [v("self", "&Playlist", "ref", null, "@main.list.songs")]), f("main", [v("list.songs", "Vec<String>", "own", null, "h1")])], itSongs(),
          { n: "`for s in &list` calls your `into_iter(&list)`. It just returns `self.songs.iter()`, the slice iterator `Vec` already has." }),
        S(28, [f("main", [v("list.songs", "Vec<String>", "own", null, "h1"), v("(iter)", "slice::Iter<String>", "ref", "at 1 of 2", "h1"), v("s", "&String", "ref", null, "h2")])], itSongs(),
          { o: "play Intro", n: "`next()` yields `Some(&list.songs[0])`. `s` is a `&String`, matching `Item = &'a String`." }),
        S(28, [f("main", [v("list.songs", "Vec<String>", "own", null, "h1"), v("(iter)", "slice::Iter<String>", "ref", "at 2 of 2", "h1"), v("s", "&String", "ref", null, "h3")])], itSongs(),
          { o: "play Outro" }),
        S(30, [f("<Playlist as IntoIterator>::into_iter", [v("self", "Playlist", "own", null, "h1")]), f("main", [v("list.songs", "Vec<String>", "moved", "moved → into_iter")])], itSongs(),
          { n: "The first loop ended and its borrow with it. `for s in list` picks the by-value impl: `list` moves into `into_iter`, which turns the `Vec` into `vec::IntoIter`." }),
        S(31, [f("main", [v("list.songs", "Vec<String>", "moved", "moved → into_iter"), v("(iter)", "vec::IntoIter<String>", "own", "at 1 of 2", "h1"), v("s", "String", "own", null, "h2")])], itSongs("live", "live", "live", 1),
          { o: "take Intro", n: "Now `s` owns the `String`. It was moved out of the buffer, not copied." }),
        S(32, [f("main", [v("list.songs", "Vec<String>", "moved", "moved → into_iter"), v("(iter)", "vec::IntoIter<String>", "own", "at 1 of 2", "h1"), v("s", "String", "dropped")])], itSongs("freed", "live", "live", 1),
          { n: "End of the pass: `s` goes out of scope and frees `\"Intro\"`." }),
        S(31, [f("main", [v("list.songs", "Vec<String>", "moved", "moved → into_iter"), v("(iter)", "vec::IntoIter<String>", "own", "at 2 of 2", "h1"), v("s", "String", "own", null, "h3")])], itSongs("freed", "live", "live", 2),
          { o: "take Outro" }),
        S(32, [f("main", [v("list.songs", "Vec<String>", "moved", "moved → into_iter"), v("(iter)", "vec::IntoIter<String>", "dropped"), v("s", "String", "dropped")])], itSongs("freed", "freed", "freed"),
          { n: "`next()` returns `None`. The iterator drops and frees the empty buffer. `list` is gone: using it after this loop would be E0382." }),
        S(33, [f("main", [v("list.songs", "Vec<String>", "moved", "moved → into_iter")])], [],
          { n: "Nothing left to free." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `struct Playlist {
    songs: Vec<String>,
}

fn main() {
    let list = Playlist {
        songs: vec![String::from("Intro"), String::from("Outro")],
    };
    for s in &list {
        println!("play {s}");
    }
}`,
      err: {
        kind: "compile", lines: [9],
        text: `error[E0277]: \`&Playlist\` is not an iterator
 --> src/main.rs:9:14
  |
9 |     for s in &list {
  |              ^^^^^ \`&Playlist\` is not an iterator
  |
  = help: the trait \`Iterator\` is not implemented for \`&Playlist\`
  = note: required for \`&Playlist\` to implement \`IntoIterator\``,
      },
      steps: [
        S(6, [f("main", [v("list.songs", "Vec<String>", "own", null, "h1")])], itSongs(),
          { n: "The data is all there: a `Vec` of two `String`s." }),
        S(9, [f("main", [v("list.songs", "Vec<String>", "own", null, "h1"), v("(iter)", "?", "bad", "IntoIterator::into_iter(&list)?")])], itSongs(),
          { n: "The loop needs `IntoIterator::into_iter(&list)`. rustc searches for an impl for `&Playlist`, finds none, and doesn't look inside the struct for the `Vec`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ sized */
const SZ_CODE = (bound) => `use std::fmt::Debug;
use std::mem::size_of;

fn describe<T: ${bound}>(x: &T) {
    println!("{x:?} (the &T is {} bytes)", size_of::<&T>());
}

fn main() {
    let owned = String::from("hi");
    let s: &str = "hi";
    let nums = [1, 2, 3];
    describe(&owned);
    describe(s);
    describe(&nums[..]);
}`;
const SZ_HEAP = (st = "live") => [
  hp("h1", "heap bytes", '"hi"', "len 2 · cap 2 · owned's buffer", st),
  hp("s1", "static str", '"hi"', "static memory · string literal · 2 bytes"),
];
const SZ_MAIN = (st = "own") => f("main", [
  v("owned", "String", st, st === "own" ? "{ ptr, len 2, cap 2 } · 24 bytes" : null, st === "own" ? "h1" : undefined),
  v("s", "&str", st === "own" ? "ref" : st, st === "own" ? "{ ptr, len 2 } · 16 bytes" : null, st === "own" ? "s1" : undefined),
  v("nums", "[i32; 3]", st === "own" ? "val" : st, st === "own" ? "[1, 2, 3] · 12 bytes" : null),
]);

RF.lab({
  id: "sized", cat: "traits", title: "Sized and ?Sized: why fn f<T>(x: &T) rejects str",
  q: "`fn describe<T: Debug>(x: &T)` takes a reference. Why does `describe(s)` with `s: &str` fail to compile?",
  opts: ["`str` doesn't implement `Debug`", "Every type parameter has a hidden `T: Sized` bound, and here `T = str`, whose size isn't known at compile time", "A generic function can't take a `&'static str`, only a `&String`"],
  ans: 1,
  why: "Matching `&str` against `&T` makes `T = str`. Every type parameter gets an implicit `T: Sized` bound, and `str` is not `Sized`: a `str` can be any number of bytes. Writing `T: Debug + ?Sized` removes the implicit bound, which is fine here because `x` is only used behind a reference.",
  key: "Type parameters are `Sized` by default. Add `?Sized` when `T` only appears behind a pointer and you want to accept `str`, `[T]` or `dyn Trait`.",
  explain: `<p>A type is <b>Sized</b> when its size is known at compile time: <code>u16</code>, <code>String</code> (always 24 bytes), <code>[i32; 3]</code>. A few types are not: <code>str</code> and <code>[i32]</code> are &quot;some number of bytes/elements&quot;, and <code>dyn Trait</code> is &quot;some type&quot;. You can't put one in a local variable, because the compiler has to know how much stack space to reserve.</p>
<p>You can still use them behind a pointer. <code>&amp;str</code> and <code>&amp;[i32]</code> are <b>fat pointers</b>: an address plus a length, 16 bytes. <code>&amp;String</code> is a plain 8-byte address, because the length lives inside the <code>String</code>. (See <b>Fat pointers</b>.)</p>
<ul><li>Every generic parameter <code>T</code> secretly means <code>T: Sized</code>, because most generic code stores or returns a <code>T</code> by value.</li><li><code>T: ?Sized</code> says &quot;<code>T</code> may or may not be sized&quot;. In return, the function may only use <code>T</code> behind a pointer: <code>&amp;T</code>, <code>Box&lt;T&gt;</code>, <code>Rc&lt;T&gt;</code>.</li><li>The standard library does this a lot: <code>Box&lt;T: ?Sized&gt;</code> is why <code>Box&lt;str&gt;</code> and <code>Box&lt;dyn Trait&gt;</code> exist.</li></ul>`,
  variants: [
    {
      id: "works", name: "With ?Sized",
      code: SZ_CODE("Debug + ?Sized"),
      steps: [
        S(9, [f("main", [v("owned", "String", "own", "{ ptr, len 2, cap 2 } · 24 bytes", "h1")])], [SZ_HEAP()[0]],
          { n: "A `String` is a fixed 24 bytes on the stack: pointer, length, capacity. The text itself is on the heap." }),
        S(10, [f("main", [v("owned", "String", "own", "{ ptr, len 2, cap 2 } · 24 bytes", "h1"), v("s", "&str", "ref", "{ ptr, len 2 } · 16 bytes", "s1")])], SZ_HEAP(),
          { n: "`s` points at a `str` in static memory. The `str` is just bytes, with no length stored next to them, so the length travels in the reference: 16 bytes." }),
        S(11, [SZ_MAIN()], SZ_HEAP()),
        S(5, [f("describe::<String>", [v("x", "&String", "ref", "ptr · 8 bytes", "@main.owned")]), SZ_MAIN()], SZ_HEAP(),
          { o: '"hi" (the &T is 8 bytes)', n: "`T = String`. A `String` has a known size, so `&String` is a thin pointer: 8 bytes." }),
        S(5, [f("describe::<str>", [v("x", "&str", "ref", "{ ptr, len 2 } · 16 bytes", "s1")]), SZ_MAIN()], SZ_HEAP(),
          { o: '"hi" (the &T is 16 bytes)', n: "`T = str`. Allowed only because of `?Sized`. `&T` becomes a fat pointer, twice the size of `&String`." }),
        S(5, [f("describe::<[i32]>", [v("x", "&[i32]", "ref", "{ ptr, len 3 } · 16 bytes", "@main.nums")]), SZ_MAIN()], SZ_HEAP(),
          { o: "[1, 2, 3] (the &T is 16 bytes)", n: "`T = [i32]`, a slice of unknown length. Again a fat pointer, this time into `nums` on the stack." }),
        S(15, [SZ_MAIN("dropped")], SZ_HEAP("freed"),
          { n: "`owned` frees its buffer. The literal stays in static memory, and `nums` was only ever on the stack." }),
      ],
    },
    {
      id: "broken", name: "Without ?Sized",
      code: SZ_CODE("Debug"),
      err: {
        kind: "compile", lines: [13, 14],
        text: `error[E0277]: the size for values of type \`str\` cannot be known at compilation time
  --> src/main.rs:13:14
   |
13 |     describe(s);
   |     -------- ^ doesn't have a size known at compile-time
   |     |
   |     required by a bound introduced by this call
   |
   = help: the trait \`Sized\` is not implemented for \`str\`
help: consider relaxing the implicit \`Sized\` restriction
   |
 4 | fn describe<T: Debug + ?Sized>(x: &T) {
   |                      ++++++++

error[E0277]: the size for values of type \`[{integer}]\` cannot be known at compilation time
  --> src/main.rs:14:14`,
      },
      steps: [
        S(12, [f("describe::<String>", [v("x", "&String", "ref", "ptr · 8 bytes", "@main.owned")]), SZ_MAIN()], SZ_HEAP(),
          { n: "`T = String` satisfies the hidden `T: Sized` bound. This call is fine." }),
        S(13, [f("main", [v("owned", "String", "own", "{ ptr, len 2, cap 2 } · 24 bytes", "h1"), v("s", "&str", "bad", "&T with T = str?", "s1"), v("nums", "[i32; 3]", "val", "[1, 2, 3] · 12 bytes")])], SZ_HEAP(),
          { n: "`&str` matches `&T` only with `T = str`, and `str` is not `Sized`. The parameter is a reference, but the bound is on `T` itself, so rustc rejects the call." }),
        S(14, [f("main", [v("owned", "String", "own", "{ ptr, len 2, cap 2 } · 24 bytes", "h1"), v("s", "&str", "ref", "{ ptr, len 2 } · 16 bytes", "s1"), v("nums", "[i32; 3]", "bad", "&T with T = [i32]?")])], SZ_HEAP(),
          { n: "Same error for `[i32]`. Adding `+ ?Sized` to `T` fixes both calls, as rustc's help suggests." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ builder */
const BD_TYPES = (derive) => `#[derive(${derive})]
struct RequestBuilder {
    url: String,
    retries: u32,
}

struct Request {
    url: String,
    retries: u32,
}
`;
const BD_MUT_IMPL = `
impl RequestBuilder {
    fn url(&mut self, url: &str) -> &mut Self {
        self.url = url.to_string();
        self
    }
    fn retries(&mut self, n: u32) -> &mut Self {
        self.retries = n;
        self
    }
    fn build(&self) -> Request {
        Request { url: self.url.clone(), retries: self.retries }
    }
}
`;
const BD_LIT = hp("s1", "static str", '"/users"', "static memory · string literal");
const BD_URL = (st = "live") => hp("h1", "heap bytes", '"/users"', "len 6 · cap 6 · the url", st);
const BD_EMPTY = '{ url: "", retries: 0 }';
const BD_SET = '{ url: "/users", retries: 0 }';
const BD_DONE = '{ url: "/users", retries: 3 }';

RF.lab({
  id: "builder", cat: "traits", title: "The builder pattern: self by value vs &mut self",
  q: "With setters `fn url(&mut self, ..) -> &mut Self`, does `let b = RequestBuilder::default().url(\"/users\");` followed by `b.retries(3);` compile?",
  opts: ["Yes, `b` is a `&mut RequestBuilder` and can be used", "No: the builder is a temporary that is dropped at the end of the `let`, so `b` would point at freed stack memory (E0716)", "No: you can't call a `&mut self` method on a value you don't own (E0596)"],
  ans: 1,
  why: "`RequestBuilder::default()` creates a temporary with no name. `.url(..)` borrows it and returns that borrow, but the temporary is dropped at the `;`. Using `b` on the next line would be a dangling reference, so rustc reports E0716. Binding the builder to a variable first fixes it.",
  key: "Setters that take `mut self` and return `Self` chain from a temporary and finish with `build(self)`. Setters that take `&mut self` need the builder in a variable when you split the chain across statements.",
  explain: `<p>A builder collects optional settings step by step, then produces the real value. <code>#[derive(Default)]</code> gives the starting state for free: <code>String::new()</code> (no heap allocation) and <code>0</code>.</p>
<ul><li><b>By value</b> (<code>mut self</code> → <code>Self</code>): each setter takes the builder, changes it and hands it back. It's a move, so only the builder's stack bytes are copied. The <code>"/users"</code> buffer on the heap is allocated once and ends up inside the <code>Request</code>. <code>build(self)</code> can move fields out with no <code>clone</code>.</li><li><b>By reference</b> (<code>&amp;mut self</code> → <code>&amp;mut Self</code>): setters return a borrow of the builder. Handy in loops and <code>if</code>s, but the builder must live somewhere, and <code>build(&amp;self)</code> has to clone what it keeps.</li></ul>
<p>A temporary lives until the end of its statement. So <code>RequestBuilder::default().url("/users").retries(3).build()</code> in one expression works with both styles. It's only storing the returned <code>&amp;mut</code> in a <code>let</code> that breaks.</p>`,
  variants: [
    {
      id: "works", name: "By value",
      code: BD_TYPES("Default") + `
impl RequestBuilder {
    fn url(mut self, url: &str) -> Self {
        self.url = url.to_string();
        self
    }
    fn retries(mut self, n: u32) -> Self {
        self.retries = n;
        self
    }
    fn build(self) -> Request {
        Request { url: self.url, retries: self.retries }
    }
}

fn main() {
    let req = RequestBuilder::default()
        .url("/users")
        .retries(3)
        .build();
    println!("{} (retries: {})", req.url, req.retries);
}`,
      steps: [
        S(27, [f("main", [v("(temp)", "RequestBuilder", "own", BD_EMPTY), v("req", "Request", "uninit")])], [],
          { n: "`default()` fills every field with its own default: an empty `String` (no heap buffer yet) and `0`. The builder is a temporary with no name." }),
        S(14, [f("RequestBuilder::url", [v("self", "RequestBuilder", "own", BD_SET, "h1"), v("url", "&str", "ref", null, "s1")]), f("main", [v("(temp)", "RequestBuilder", "moved", "moved → url"), v("req", "Request", "uninit")])], [BD_LIT, BD_URL()],
          { n: "The builder moved into `url` as `self`. `to_string()` allocates the one and only `\"/users\"` buffer on the heap." }),
        S(15, [f("RequestBuilder::url", [v("self", "RequestBuilder", "own", BD_SET, "h1"), v("url", "&str", "ref", null, "s1")]), f("main", [v("(temp)", "RequestBuilder", "moved", "moved → url"), v("req", "Request", "uninit")])], [BD_LIT, BD_URL()],
          { n: "Returning `self` moves it back out. Only the builder's stack bytes (the `String`'s pointer, length, capacity and the `u32`) are copied. The heap buffer stays where it is." }),
        S(18, [f("RequestBuilder::retries", [v("self", "RequestBuilder", "own", BD_DONE, "h1"), v("n", "u32", "val", "3")]), f("main", [v("(temp)", "RequestBuilder", "moved", "moved → retries"), v("req", "Request", "uninit")])], [BD_LIT, BD_URL()],
          { n: "Same builder, moved into `retries`. The arrow still points at the same buffer: nothing was cloned." }),
        S(22, [f("RequestBuilder::build", [v("self", "RequestBuilder", "moved", "fields moved into Request")]), f("main", [v("(temp)", "RequestBuilder", "moved", "moved → build"), v("req", "Request", "uninit")])], [BD_LIT, BD_URL()],
          { n: "`build(self)` owns the builder, so it can move `self.url` straight into the `Request` it returns. No `clone` needed. The builder is used up. `req` is bound only when the whole `let` finishes." }),
        S(31, [f("main", [v("req", "Request", "own", BD_DONE, "h1")])], [BD_LIT, BD_URL()],
          { o: "/users (retries: 3)", n: "One heap allocation from start to finish, now owned by `req`." }),
        S(32, [f("main", [v("req", "Request", "dropped")])], [BD_LIT, BD_URL("freed")],
          { n: "`req` drops and frees the buffer. The literal stays in static memory." }),
      ],
    },
    {
      id: "broken", name: "&mut self, temporary",
      code: BD_TYPES("Default") + BD_MUT_IMPL + `
fn main() {
    let b = RequestBuilder::default().url("/users");
    b.retries(3);
    let req = b.build();
    println!("{} (retries: {})", req.url, req.retries);
}`,
      err: {
        kind: "compile", lines: [27, 28],
        text: `error[E0716]: temporary value dropped while borrowed
  --> src/main.rs:27:13
   |
27 |     let b = RequestBuilder::default().url("/users");
   |             ^^^^^^^^^^^^^^^^^^^^^^^^^              - temporary value is freed at the end of this statement
   |             |
   |             creates a temporary value which is freed while still in use
28 |     b.retries(3);
   |     - borrow later used here`,
      },
      steps: [
        S(14, [f("RequestBuilder::url", [v("self", "&mut RequestBuilder", "mut", null, "@main.(temp)"), v("url", "&str", "ref", null, "s1")]), f("main", [v("(temp)", "RequestBuilder", "own", BD_SET, "h1")])], [BD_LIT, BD_URL()],
          { n: "`default()` makes a temporary in `main`'s frame. `url(&mut self)` borrows it in place: no move this time." }),
        S(27, [f("main", [v("(temp)", "RequestBuilder", "own", BD_SET, "h1"), v("b", "&mut RequestBuilder", "mut", null, "@(temp)")])], [BD_LIT, BD_URL()],
          { n: "`url` returns that same `&mut`, and it's stored in `b`. But the temporary has no name, so it lives only until the `;` of this `let`." }),
        S(28, [f("main", [v("(temp)", "RequestBuilder", "dropped"), v("b", "&mut RequestBuilder", "bad", "dangling", "@(temp)")])], [BD_LIT, BD_URL("freed")],
          { n: "Hypothetically: the builder was dropped at the end of line 27 (freeing `\"/users\"`), and `b` points at it. rustc rejects the program with E0716 and suggests a `let` binding." }),
      ],
    },
    {
      id: "fix", name: "&mut self, bound first",
      code: BD_TYPES("Default") + BD_MUT_IMPL + `
fn main() {
    let mut b = RequestBuilder::default();
    b.url("/users").retries(3);
    let req = b.build();
    println!("{} (retries: {})", req.url, req.retries);
}`,
      steps: [
        S(27, [f("main", [v("b", "RequestBuilder", "own", BD_EMPTY)])], [],
          { n: "Now the builder has a name, so it lives until the end of `main`." }),
        S(14, [f("RequestBuilder::url", [v("self", "&mut RequestBuilder", "mut", null, "@main.b"), v("url", "&str", "ref", null, "s1")]), f("main", [v("b", "RequestBuilder", "own", BD_SET, "h1")])], [BD_LIT, BD_URL()],
          { n: "`b.url(..)` borrows `b` and writes the url into it." }),
        S(18, [f("RequestBuilder::retries", [v("self", "&mut RequestBuilder", "mut", null, "@main.b"), v("n", "u32", "val", "3")]), f("main", [v("b", "RequestBuilder", "own", BD_DONE, "h1")])], [BD_LIT, BD_URL()],
          { n: "`.retries(3)` is called on the `&mut` that `url` returned: still the same `b`. The chain ends at the `;`, and so does the borrow." }),
        S(22, [f("RequestBuilder::build", [v("self", "&RequestBuilder", "ref", null, "@main.b")]), f("main", [v("b", "RequestBuilder", "own", BD_DONE, "h1"), v("req", "Request", "own", BD_DONE, "h2")])], [BD_LIT, BD_URL(), hp("h2", "heap bytes", '"/users"', "len 6 · cap 6 · the clone")],
          { n: "`build(&self)` only borrows, so it can't move the `String` out. It clones it: a second heap allocation, owned by `req`." }),
        S(30, [f("main", [v("b", "RequestBuilder", "own", BD_DONE, "h1"), v("req", "Request", "own", BD_DONE, "h2")])], [BD_LIT, BD_URL(), hp("h2", "heap bytes", '"/users"', "len 6 · cap 6 · the clone")],
          { o: "/users (retries: 3)", n: "Same output as the by-value builder. `b` is still usable here: you could change a setting and build again." }),
        S(31, [f("main", [v("b", "RequestBuilder", "dropped"), v("req", "Request", "dropped")])], [BD_LIT, BD_URL("freed"), hp("h2", "heap bytes", '"/users"', "len 6 · cap 6 · the clone", "freed")],
          { n: "Two values, two buffers to free: `req` drops first, then `b`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ derive-ord */
const DO_CODE = (fields) => `#[derive(PartialEq, Eq, PartialOrd, Ord)]
struct Task {
${fields}
}

fn main() {
    let mut tasks = vec![
        Task { priority: 2, name: String::from("write") },
        Task { priority: 1, name: String::from("test") },
        Task { priority: 2, name: String::from("deploy") },
    ];
    println!("test vs deploy: {:?}", tasks[1].cmp(&tasks[2]));
    println!("write vs deploy: {:?}", tasks[0].cmp(&tasks[2]));
    tasks.sort();
    for t in &tasks {
        println!("{} {}", t.priority, t.name);
    }
}`;
const DO_HEAP = (order, st = "live") => [
  hp("h0", "[Task; 3]", order, "len 3 · cap 3 · the Vec buffer", st, "h1 h2 h3"),
  hp("h1", "heap bytes", '"write"', "len 5", st),
  hp("h2", "heap bytes", '"test"', "len 4", st),
  hp("h3", "heap bytes", '"deploy"', "len 6", st),
];
const DO_BEFORE = "[write, test, deploy]";
const DO_TASKS = () => v("tasks", "Vec<Task>", "own", "len 3 · cap 3", "h0");
const DO_CMP = (a, b, field, verdict) => f("<Task as Ord>::cmp", [
  v("self", "&Task", "ref", a, "h0"),
  v("other", "&Task", "ref", b, "h0"),
  v(field, "compare", "val", verdict),
]);

RF.lab({
  id: "derive-ord", cat: "traits", title: "derive(PartialOrd, Ord): fields compare in order",
  q: "`Task { priority: u8, name: String }` derives `Ord`. How does `tasks.sort()` order `(2, \"write\")`, `(1, \"test\")`, `(2, \"deploy\")`?",
  opts: ["By `name` only: deploy, test, write", "By `priority`, then by `name` for ties: test, deploy, write", "Derived `Ord` compares the whole struct as bytes, so the order isn't specified"],
  ans: 1,
  why: "Derived `Ord` is lexicographic in declaration order. It compares `priority` first. Only when the priorities are equal does it go on to `name`. So `1 test` comes first, and the two priority-2 tasks are ordered by name: `deploy` before `write`.",
  key: "Derived `Ord` compares fields top to bottom and stops at the first difference. For enums, earlier variants are smaller. The order you write things in is the sort order.",
  explain: `<p><code>#[derive(PartialOrd, Ord)]</code> writes a <code>cmp</code> that works like comparing words in a dictionary: compare the first field; if it differs, that's the answer; if it's equal, move on to the next field. Two tasks are <code>Equal</code> only if every field is equal. <code>Ord</code> needs <code>Eq</code> and <code>PartialOrd</code>, and <code>Eq</code> needs <code>PartialEq</code>, hence the four derives.</p>
<p>Field order in the struct is normally just layout and style. With a derived <code>Ord</code>, it becomes the sort key. In <b>Fields swapped</b>, putting <code>name</code> first compiles cleanly and silently sorts by name instead.</p>
<ul><li>Enums compare by variant order first: in <code>enum Level { High, Low }</code>, <code>High &lt; Low</code> because it is declared first, so sorting puts <code>High</code> first. Fields inside a variant are compared only when the variants match.</li><li>If you want a different order without moving fields, implement <code>Ord</code> by hand, or use <code>sort_by_key</code> (see <b>sort_by_key and borrowed keys</b>).</li></ul>`,
  variants: [
    {
      id: "works", name: "priority first",
      code: DO_CODE("    priority: u8,\n    name: String,"),
      steps: [
        S(8, [f("main", [DO_TASKS()])], DO_HEAP(DO_BEFORE),
          { n: "Three tasks in a heap buffer. Each `Task` holds its `u8` and a `String` whose bytes have their own allocation." }),
        S(13, [DO_CMP('(1, "test")', '(2, "deploy")', "priority", "1 vs 2 → Less"), f("main", [DO_TASKS()])], DO_HEAP(DO_BEFORE),
          { n: "`cmp` starts with the first field, `priority`. `1 < 2`, so the answer is `Less` and `name` is never looked at." }),
        S(13, [f("main", [DO_TASKS()])], DO_HEAP(DO_BEFORE),
          { o: "test vs deploy: Less" }),
        S(14, [DO_CMP('(2, "write")', '(2, "deploy")', "priority, name", "2 = 2, then \"write\" vs \"deploy\" → Greater"), f("main", [DO_TASKS()])], DO_HEAP(DO_BEFORE),
          { n: "Priorities tie at 2, so `cmp` moves to the next field. Strings compare byte by byte: `'w' > 'd'`, so `Greater`." }),
        S(14, [f("main", [DO_TASKS()])], DO_HEAP(DO_BEFORE),
          { o: "write vs deploy: Greater" }),
        S(15, [f("main", [DO_TASKS()])], DO_HEAP("[test, deploy, write]"),
          { n: "`sort` calls `cmp` on pairs and moves the `Task` structs around inside the buffer. The name bytes don't move: each `String` still points at its own allocation." }),
        S(17, [f("main", [DO_TASKS(), v("t", "&Task", "ref", null, "h0")])], DO_HEAP("[test, deploy, write]"),
          { o: "1 test\n2 deploy\n2 write", n: "Priority 1 first, then the two priority-2 tasks by name." }),
        S(19, [f("main", [v("tasks", "Vec<Task>", "dropped")])], DO_HEAP("[test, deploy, write]", "freed")),
      ],
    },
    {
      id: "swapped", name: "Fields swapped",
      code: DO_CODE("    name: String,\n    priority: u8,"),
      err: {
        kind: "note", lines: [3, 4],
        text: `note: the only change is the order of the two fields, and the program still compiles.
      Derived Ord now compares name first, so priority only breaks ties between equal names.
      The output is sorted alphabetically: deploy, test, write.`,
      },
      steps: [
        S(8, [f("main", [DO_TASKS()])], DO_HEAP(DO_BEFORE),
          { n: "Same tasks, same literals. Only the struct definition changed: `name` is now declared before `priority`." }),
        S(13, [DO_CMP('("test", 1)', '("deploy", 2)', "name", "\"test\" vs \"deploy\" → Greater"), f("main", [DO_TASKS()])], DO_HEAP(DO_BEFORE),
          { n: "`cmp` now starts with `name`. `'t' > 'd'`, so `Greater`, even though `test` has the more urgent priority. `priority` is never compared." }),
        S(13, [f("main", [DO_TASKS()])], DO_HEAP(DO_BEFORE),
          { o: "test vs deploy: Greater" }),
        S(14, [DO_CMP('("write", 2)', '("deploy", 2)', "name", "\"write\" vs \"deploy\" → Greater"), f("main", [DO_TASKS()])], DO_HEAP(DO_BEFORE),
          { n: "Decided by the names again. Same answer as before, but for a different reason." }),
        S(14, [f("main", [DO_TASKS()])], DO_HEAP(DO_BEFORE),
          { o: "write vs deploy: Greater" }),
        S(15, [f("main", [DO_TASKS()])], DO_HEAP("[deploy, test, write]"),
          { n: "The sort is alphabetical now. `priority` would only matter for two tasks with the same name." }),
        S(17, [f("main", [DO_TASKS(), v("t", "&Task", "ref", null, "h0")])], DO_HEAP("[deploy, test, write]"),
          { o: "2 deploy\n1 test\n2 write", n: "The priority-1 task is no longer first. No warning, no error: just a different order." }),
        S(19, [f("main", [v("tasks", "Vec<Task>", "dropped")])], DO_HEAP("[deploy, test, write]", "freed")),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ struct kinds */
const skCode = (call) => `struct User {
    name: String,
    age: u32,
}

struct Meters(f64);
struct Feet(f64);
struct Marker;

impl Meters {
    fn new(m: f64) -> Self {
        Meters(m)
    }
    fn km(&self) -> f64 {
        self.0 / 1000.0
    }
}

fn run(distance: Meters) {
    println!("ran {} m", distance.0);
}

fn main() {
    let u = User { name: String::from("Ana"), age: 30 };
    println!("{} is {}", u.name, u.age);
    let d = Meters::new(1500.0);
    let ft = Feet(3.0);
    let _tag = Marker;
    println!("{} m = {} km, {} ft", d.0, d.km(), ft.0);
    println!("{} {}", std::mem::size_of::<Meters>(), std::mem::size_of::<f64>());
    ${call};
}`;
const skName = (s = "live") => hp("h1", "heap bytes", '"Ana"', "len 3 · cap 3 · u.name's buffer", s);
const skU = (s = "own") => v("u", "User", s, s === "dropped" ? null : "{ name: (ptr, len 3, cap 3), age: 30 } · 32 bytes", s === "dropped" ? undefined : "h1");
const skD = (s = "own") => v("d", "Meters", s, s === "moved" ? "moved into run" : "Meters(1500.0) · .0 = 1500.0 · 8 bytes");
const skFt = (s = "own") => v("ft", "Feet", s, "Feet(3.0) · .0 = 3.0 · 8 bytes");
const skTag = (s = "own") => v("_tag", "Marker", s, "Marker · no fields");

RF.lab({
  id: "struct-kinds", cat: "traits", title: "Named, tuple and unit structs, and newtypes",
  q: "`Meters(f64)` and `Feet(f64)` both wrap one `f64` and are both 8 bytes. What happens if you pass a `Feet` to `fn run(distance: Meters)`?",
  opts: ["It compiles: same size and same field type means the types are interchangeable", "It compiles, but rustc warns that the units differ", "It doesn't compile: `Meters` and `Feet` are different types, so rustc reports mismatched types"],
  ans: 2,
  why: "Rust types are nominal: each `struct` declaration makes a new type, whatever is inside it. `Feet` and `Meters` have the same layout as an `f64`, but the type checker compares names, not layouts, so `run(ft)` is `error[E0308]: mismatched types`.",
  key: "A newtype like `struct Meters(f64)` costs nothing at runtime but is a distinct type, so the compiler stops you mixing up values that share a representation.",
  explain: `<p>Rust has three shapes of struct. A <b>named-field</b> struct like <code>User { name, age }</code> gives each field a name. A <b>tuple struct</b> like <code>Meters(f64)</code> numbers its fields, and you read them with <code>.0</code>, <code>.1</code>. A <b>unit struct</b> like <code>Marker</code> has no fields at all; it is a type with exactly one value (see <b>Zero-sized types: (), empty structs and PhantomData</b>).</p>
<p>An <code>impl</code> block adds functions to a type. <code>fn new(m: f64) -&gt; Self</code> has no <code>self</code> parameter, so it is an <b>associated function</b>, called on the type: <code>Meters::new(1500.0)</code>. <code>fn km(&amp;self)</code> takes <code>self</code>, so it is a <b>method</b>, called on a value: <code>d.km()</code>. <code>new</code> is only a convention, not a keyword.</p>
<p>A tuple struct with one field is called a <b>newtype</b>. <code>Meters</code> is 8 bytes, the same as the <code>f64</code> inside it, and <code>d.0</code> compiles to a plain load. Yet <code>Meters</code> and <code>Feet</code> are different types, so a function that takes <code>Meters</code> refuses a <code>Feet</code>. A bare <code>f64</code> parameter would accept both and the unit mix-up would only show up as a wrong answer.</p>
<p>Rust doesn't promise that the default layout of a one-field struct matches its field in every respect (it does in practice for the size). If other code relies on it, for example to cast between <code>Meters</code> and <code>f64</code>, add <code>#[repr(transparent)]</code>, which makes it a guarantee. Newtypes are also the usual way round the orphan rule: see <b>The orphan rule: whose trait, whose type?</b></p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: skCode("run(d)"),
      steps: [
        S(24, [f("main", [skU()])], [skName()],
          { n: "`u` lives on the stack: the `String` part is a pointer, length and capacity (24 bytes), plus 4 for `age`, padded to 32. The characters `Ana` live in a heap buffer that `u.name` points to." }),
        S(25, [f("main", [skU()])], [skName()],
          { o: "Ana is 30", n: "Named fields are read by name: `u.name`, `u.age`." }),
        S(12, [f("Meters::new", [v("m", "f64", "val", "1500.0")]), f("main", [skU()])], [skName()],
          { n: "`Meters::new` is an associated function: no `self`, called on the type with `::`. It returns `Self`, which here means `Meters`." }),
        S(26, [f("main", [skU(), skD()])], [skName()],
          { n: "`d` is a tuple struct with one field. It is 8 bytes on the stack, exactly the `f64` it wraps. No heap, no header." }),
        S(27, [f("main", [skU(), skD(), skFt()])], [skName()],
          { n: "`Feet(3.0)` builds a tuple struct directly. Same bytes as `Meters`, different type." }),
        S(28, [f("main", [skU(), skD(), skFt(), skTag()])], [skName()],
          { n: "A unit struct has no fields. Writing its name is the whole value." }),
        S(15, [f("Meters::km", [v("self", "&Meters", "ref", null, "@main.d")]), f("main", [skU(), skD(), skFt(), skTag()])], [skName()],
          { n: "`d.km()` is a method call: Rust passes `&d` as `self`, and `self.0` reads the `f64` inside." }),
        S(29, [f("main", [skU(), skD(), skFt(), skTag()])], [skName()],
          { o: "1500 m = 1.5 km, 3 ft", n: "`.0` reads a tuple struct's first field." }),
        S(30, [f("main", [skU(), skD(), skFt(), skTag()])], [skName()],
          { o: "8 8", n: "`Meters` is 8 bytes, the same as `f64`. The newtype costs nothing at runtime." }),
        S(20, [f("run", [v("distance", "Meters", "own", "Meters(1500.0) · .0 = 1500.0 · 8 bytes")]), f("main", [skU(), skD("moved"), skFt(), skTag()])], [skName()],
          { o: "ran 1500 m", n: "`run` asks for `Meters` and gets one. `Meters` isn't `Copy`, so `d` moves into `distance`." }),
        S(32, [f("main", [skU("dropped"), skD("moved"), skFt("dropped"), skTag("dropped")])], [skName("freed")],
          { n: "`main` ends. Dropping `u` frees the `Ana` buffer. The other structs were only stack bytes, so there is nothing to free." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: skCode("run(ft)"),
      err: {
        kind: "compile", lines: [31],
        text: `error[E0308]: mismatched types
  --> src/main.rs:31:9
   |
31 |     run(ft);
   |     --- ^^ expected \`Meters\`, found \`Feet\`
   |     |
   |     arguments to this function are incorrect`,
      },
      steps: [
        S(29, [f("main", [skU(), skD(), skFt(), skTag()])], [skName()],
          { n: "Up to here nothing has changed. `d` and `ft` are both 8 bytes holding one `f64`." }),
        S(31, [f("main", [skU(), skD(), skFt("bad"), skTag()])], [skName()],
          { n: "`run` wants a `Meters`. `ft` is a `Feet`. The type checker compares the type names, not the bytes inside, so the call is rejected before the program ever runs." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ qualified-syntax */
const qsR = v("r", "Robot", "val", "Robot  · 0 bytes");
const qsMain = (l, vars = [qsR]) => f("main", vars, { l });
const qsSelf = v("self", "&Robot", "ref", null, "@main.r");
const qsCode = (inherent, last) => `trait Painter {
    fn draw(&self) -> &'static str;
    fn title() -> &'static str;
}

trait Duelist {
    fn draw(&self) -> &'static str;
}

struct Robot;

impl Robot {
${inherent ? `    fn draw(&self) -> &'static str { "plots a graph" }\n` : ""}    fn title() -> &'static str { "Robot" }
}

impl Painter for Robot {
    fn draw(&self) -> &'static str { "paints a portrait" }
    fn title() -> &'static str { "Painter" }
}

impl Duelist for Robot {
    fn draw(&self) -> &'static str { "pulls a sword" }
}

fn main() {
    let r = Robot;
    println!("{}", r.draw());
    println!("{}", Painter::draw(&r));
    println!("{}", <Robot as Duelist>::draw(&r));
    println!("{}", Robot::title());
    println!("{}", ${last});
}`;
RF.lab({
  id: "qualified-syntax", cat: "traits", title: "Fully qualified syntax: <Type as Trait>::name",
  q: "`Robot` has its own `draw(&self)`, and also implements two traits that each have a `draw(&self)`. What does `r.draw()` do?",
  opts: ["It fails to compile: the name is ambiguous", "It calls `Robot`'s own (inherent) `draw`", "It calls the trait method from the trait implemented first"],
  ans: 1,
  why: "Method lookup tries inherent methods before trait methods. `Robot` has its own `draw`, so `r.draw()` picks it and never looks at the traits. Only when there is no inherent `draw` do the two trait methods compete, and then rustc stops with E0034.",
  key: "`x.m()` prefers the type's own method. Pick a trait method with `Trait::m(&x)`; for functions without `self`, write `<Type as Trait>::f()`.",
  explain: `<p>Several methods can share one name: one in the type's own <code>impl</code> block, and one in each trait it implements. Rust doesn't forbid that, but a call has to resolve to exactly one of them.</p>
<ul><li><code>r.draw()</code>: inherent methods win. If there is none and two traits match, it's ambiguous (E0034).</li>
<li><code>Painter::draw(&amp;r)</code>: names the trait. The type comes from the argument, so this is enough for methods with <code>self</code>.</li>
<li><code>&lt;Robot as Duelist&gt;::draw(&amp;r)</code>: names both. This is the fully qualified form, and it always works.</li></ul>
<p>Associated functions without <code>self</code>, like <code>fn title() -&gt; &amp;'static str</code>, have no argument to read the type from. <code>Robot::title()</code> picks the inherent one, and <code>Painter::title()</code> can't know which type's <code>title</code> you mean, even when only one type implements <code>Painter</code> (E0790). You must write <code>&lt;Robot as Painter&gt;::title()</code>. The same form appears for constructors like <code>&lt;T as Default&gt;::default()</code>.</p>
<p>Traits only add methods when they're in scope, so name clashes like this often appear after a new <code>use</code>. See <b>Default methods and supertraits</b> for traits that build on each other.</p>`,
  variants: [
    {
      id: "works", name: "Three ways to call",
      code: qsCode(true, "<Robot as Painter>::title()"),
      steps: [
        S(27, [qsMain(27)], [], { n: "`Robot` is a unit struct: 0 bytes, no fields. All the interest is in which function each call reaches." }),
        S(13, [qsMain(28), f("Robot::draw", [qsSelf], { l: 13 })], [],
          { o: "plots a graph", n: "`r.draw()` looks for an inherent method first. `impl Robot` has one, so the two trait `draw`s are never considered." }),
        S(18, [qsMain(29), f("<Robot as Painter>::draw", [qsSelf], { l: 18 })], [],
          { o: "paints a portrait", n: "`Painter::draw(&r)` names the trait. The type is read from the argument `&r`, so this means `<Robot as Painter>::draw`." }),
        S(23, [qsMain(30), f("<Robot as Duelist>::draw", [qsSelf], { l: 23 })], [],
          { o: "pulls a sword", n: "The fully qualified form spells out both the type and the trait. It's longer, but never ambiguous." }),
        S(14, [qsMain(31), f("Robot::title", [], { l: 14 })], [],
          { o: "Robot", n: "`title` takes no `self`. `Robot::title()` resolves like `r.draw()`: the inherent function wins." }),
        S(19, [qsMain(32), f("<Robot as Painter>::title", [], { l: 19 })], [],
          { o: "Painter", n: "To reach `Painter`'s `title`, there's no argument to carry the type, so you name it: `<Robot as Painter>::title()`." }),
        S(33, [qsMain(33)], [], { n: "`r` goes out of scope. It has no fields and no `Drop`, so nothing happens." }),
      ],
    },
    {
      id: "ambiguous", name: "No inherent draw",
      code: qsCode(false, "<Robot as Painter>::title()"),
      err: {
        kind: "compile", lines: [27],
        text: `error[E0034]: multiple applicable items in scope
  --> src/main.rs:27:22
   |
27 |     println!("{}", r.draw());
   |                      ^^^^ multiple \`draw\` found
   |
note: candidate #1 is defined in an impl of the trait \`Duelist\` for the type \`Robot\`
  --> src/main.rs:22:5
   |
22 |     fn draw(&self) -> &'static str { "pulls a sword" }
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
note: candidate #2 is defined in an impl of the trait \`Painter\` for the type \`Robot\`
  --> src/main.rs:17:5
   |
17 |     fn draw(&self) -> &'static str { "paints a portrait" }
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^`,
      },
      steps: [
        S(26, [qsMain(26)], [], { n: "Same program, but `impl Robot` no longer has a `draw` method." }),
        S(27, [qsMain(27, [v("r", "Robot", "bad", "draw: Painter or Duelist?")])], [],
          { n: "With no inherent `draw`, lookup moves on to traits in scope. Both `Painter` and `Duelist` give `Robot` a `draw(&self)`, and rustc won't guess (E0034). Lines 28 and 29 are fine: they already name a trait." }),
      ],
    },
    {
      id: "no-type", name: "Trait::title()",
      code: qsCode(true, "Painter::title()"),
      err: {
        kind: "compile", lines: [32],
        text: `error[E0790]: cannot call associated function on trait without specifying the corresponding \`impl\` type
  --> src/main.rs:32:20
   |
 3 |     fn title() -> &'static str;
   |     --------------------------- \`Painter::title\` defined here
...
32 |     println!("{}", Painter::title());
   |                    ^^^^^^^^^^^^^^^^ cannot call associated function of trait
   |
help: use the fully-qualified path to the only available implementation
   |
32 |     println!("{}", <Robot as Painter>::title());
   |                    +++++++++        +`,
      },
      steps: [
        S(29, [qsMain(29)], [], { n: "`Painter::draw(&r)` is fine: the `&r` argument tells rustc the type is `Robot`." }),
        S(32, [qsMain(32)], [],
          { n: "`Painter::title()` has no arguments, so nothing says which type's `title` to call. Any type could implement `Painter`, so rustc asks for `<Robot as Painter>::title()` (E0790), even though `Robot` is the only one here." }),
      ],
    },
  ],
});
}
