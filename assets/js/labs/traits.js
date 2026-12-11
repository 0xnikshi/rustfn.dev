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
