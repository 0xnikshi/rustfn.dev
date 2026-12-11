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
          [hp("h1", "heap bytes", '"ann"', "len 3 · cap 3"), hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 18")],
          { n: "`close` takes `self` by value. The struct moves into `close`'s frame, which now owns the `\"ann\"` buffer. `format!` allocates a new string." }),
        S(17, [f("Account::close", [v("self", "Account", "dropped")]), f("main", [v("acc", "Account", "moved", "moved → close"), v("msg", "String", "uninit")])],
          [hp("h1", "heap bytes", '"ann"', "len 3 · cap 3", "freed"), hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 18")],
          { n: "`close` returns the new string and drops `self`, which frees the `owner` buffer." }),
        S(24, [f("main", [v("acc", "Account", "moved", "moved → close"), v("msg", "String", "own", null, "h2")])], [hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 18")],
          { n: "The returned `String` moves into `msg`. `acc` is gone for good." }),
        S(25, [f("main", [v("acc", "Account", "moved", "moved → close"), v("msg", "String", "own", null, "h2")])], [hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 18")], { o: "closed ann with 15" }),
        S(26, [f("main", [v("acc", "Account", "moved", "moved → close"), v("msg", "String", "dropped")])], [hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 18", "freed")],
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
          [hp("h1", "heap bytes", '"ann"', "len 3 · cap 3"), hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 18")],
          { n: "`close(self)` takes ownership. The struct now lives in `close`'s frame." }),
        S(23, [f("main", [v("acc", "Account", "moved", "moved → close"), v("msg", "String", "own", null, "h2")])], [hp("h1", "heap bytes", '"ann"', "len 3 · cap 3", "freed"), hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 18")],
          { n: "`close` dropped `self` when it returned, so the `owner` buffer is already freed." }),
        S(25, [f("main", [v("acc", "Account", "bad", "used after move"), v("msg", "String", "own", null, "h2")])], [hp("h1", "heap bytes", '"ann"', "len 3 · cap 3", "freed"), hp("h2", "heap bytes", '"closed ann with 15"', "len 18 · cap 18")],
          { n: "`acc.balance()` would need `&acc`, but `acc` was moved. That's E0382. Call `balance` before `close`, or make `close` take `&mut self`." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ generics */
RF.lab({
  id: "generics", cat: "traits", title: "Generics and trait bounds",
  q: "`largest` is called with `i32` and with `f64`. How many copies of it end up in the compiled program?",
  opts: ["One, which works for any `T` at runtime", "Two: one for `i32` and one for `f64`", "None: generic functions are inlined as text"],
  ans: 1,
  why: "Rust compiles generics by *monomorphization*: for every concrete type a generic function is used with, the compiler generates a separate copy with `T` replaced. `largest::<i32>` and `largest::<f64>` are two different functions in the binary.",
  key: "Trait bounds say what `T` must be able to do. Monomorphization then makes one specialized copy per type, so generic code costs nothing at runtime.",
  explain: `<p>Inside <code>largest</code>, the compiler knows nothing about <code>T</code> except what the bounds promise:</p>
<ul><li><code>PartialOrd</code> allows <code>x &gt; max</code>.</li><li><code>Copy</code> allows <code>let mut max = xs[0];</code> and <code>for &amp;x in xs</code>, which copy elements out of a borrowed slice.</li></ul>
<p>The body is type-checked <b>once</b>, against the bounds. Then, for each call site, the compiler stamps out a copy with the real type: <code>largest::&lt;i32&gt;</code> uses an integer compare, <code>largest::&lt;f64&gt;</code> a float compare. The frames in the Memory view are named that way.</p>
<p>The cost is binary size, since each instantiation is extra machine code. The Trait objects lab shows the other option: one copy of the code, with the call looked up at runtime.</p>`,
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
          { n: "Deref coercion starts from a reference. `s` is a `String` value, and turning it into `&str` would mean borrowing it, which rustc never does silently. Write `greet(&s)`." }),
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
        S(18, [f("main", [v("c", "Countdown", "val", "{ n: 3 }")])], [],
          { n: "A `Countdown` is just a `u32` on the stack, 4 bytes. It holds where it is, not a list of values." }),
        S(9, [f("Countdown::next", [v("self", "&mut Countdown", "mut", null, "@main.c")]), f("main", [v("c", "Countdown", "val", "{ n: 3 }")])], [],
          { n: "`c.next()` is `Iterator::next(&mut c)`. `self` is a mutable reference back to `c`, because producing a value changes the state." }),
        S(13, [f("Countdown::next", [v("self", "&mut Countdown", "mut", null, "@main.c")]), f("main", [v("c", "Countdown", "val", "{ n: 2 }")])], [],
          { n: "`self.n -= 1` writes through the reference: `c` is now `{ n: 2 }`. It returns `Some(3)`, an `Option<u32>` because `Item = u32`." }),
        S(19, [f("main", [v("c", "Countdown", "val", "{ n: 2 }")])], [], { o: "Some(3)" }),
        S(20, [f("main", [v("c", "Countdown", "moved", "moved → for"), v("(loop)", "Countdown", "val", "{ n: 2 }")])], [],
          { n: "`for x in c` calls `IntoIterator::into_iter(c)`, which for any iterator returns itself. `c` moves into the loop, which picks up where `c` left off." }),
        S(21, [f("main", [v("c", "Countdown", "moved", "moved → for"), v("(loop)", "Countdown", "val", "{ n: 1 }"), v("x", "u32", "val", "2")])], [],
          { o: "2", n: "Each pass calls `next` and matches the result: `Some(2)` binds `x = 2`." }),
        S(21, [f("main", [v("c", "Countdown", "moved", "moved → for"), v("(loop)", "Countdown", "val", "{ n: 0 }"), v("x", "u32", "val", "1")])], [],
          { o: "1" }),
        S(20, [f("main", [v("c", "Countdown", "moved", "moved → for"), v("(loop)", "Countdown", "dropped", "{ n: 0 }")])], [],
          { n: "The next call hits `self.n == 0` and returns `None`, so the loop stops. 3 was already taken by the manual `c.next()`." }),
        S(23, [f("main", [v("c", "Countdown", "moved", "moved → for"), v("(temp)", "Map<Countdown, closure>", "val", "{ iter: { n: 4 }, f }"), v("total", "u32", "uninit")])], [],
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
        S(18, [f("main", [v("c", "Countdown", "val", "{ n: 3 }")])], [],
          { n: "`c` is declared without `mut`, so its value can never change." }),
        S(19, [f("Countdown::next", [v("self", "&mut Countdown", "bad", "needs &mut c", "@main.c")]), f("main", [v("c", "Countdown", "val", "{ n: 3 }")])], [],
          { n: "`next` takes `&mut self`, so `c.next()` needs `&mut c`. That isn't allowed for a binding that isn't `mut`. Write `let mut c`. (A `for` loop doesn't need it: it takes `c` by value, and owns its own copy of the state.)" }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ Fn, FnMut, FnOnce */
}
