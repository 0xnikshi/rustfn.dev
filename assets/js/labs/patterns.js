RF.category("patterns", "Enums & errors", "Option, Result and match: absence and failure as values the compiler makes you handle.", "branch");

/* ------------------------------------------------------------------ option match */
RF.lab({
  id: "option-match", cat: "patterns", title: "Matching moves the value",
  q: "After `match name { Some(n) => …, None => … }`, can `main` still print `name`?",
  opts: ["Yes, `match` only looks at the value", "No: `Some(n)` moved the `String` out of `name` into `n`", "Yes, but only if the `None` arm ran"],
  ans: 1,
  why: "Matching on `name` by value means a binding like `n` takes the `String` out of the `Option`. `name` is left partially moved, and the compiler rejects any later use of it. Matching on `&name` binds `n` as a `&String` instead.",
  key: "A pattern binding moves non-`Copy` data out of the matched value. Match on a reference to borrow it instead.",
  explain: `<p><code>Option&lt;String&gt;</code> is a <code>String</code> plus a way to say "nothing here". <code>Some("Ferris")</code> holds a normal <code>String</code> header that owns heap bytes.</p>
<p>In <code>match name { Some(n) =&gt; … }</code>, the binding <code>n</code> is a new owner. The header moves from inside <code>name</code> into <code>n</code>, and <code>n</code> is dropped at the end of its arm, freeing the buffer. <code>name</code> is now <b>partially moved</b>, so reading it is E0382.</p>
<p>Matching on <code>&amp;name</code> (or writing <code>if let Some(n) = &amp;name</code>) makes <code>n</code> a <code>&amp;String</code>. The buffer is only borrowed, and <code>name</code> still owns it after the <code>match</code>.</p>
<ul><li>If you don't need <code>name</code> afterwards, moving out is fine, and it avoids a clone.</li><li><code>name.as_ref()</code> turns <code>&amp;Option&lt;String&gt;</code> into <code>Option&lt;&amp;String&gt;</code>, which is another way to borrow.</li></ul>`,
  variants: [
    {
      id: "works", name: "Works (&name)",
      code: `fn main() {
    let name: Option<String> = Some(String::from("Ferris"));
    match &name {
        Some(n) => println!("hello, {n}"),
        None => println!("no name"),
    }
    println!("{name:?}");
}`,
      steps: [
        S(2, [f("main", [v("name", "Option<String>", "own", "Some(●)", "h1")])], [hp("h1", "heap bytes", '"Ferris"', "len 6 · cap 6")],
          { n: "`name` is `Some`, and the `String` inside it owns 6 bytes on the heap." }),
        S(4, [f("main", [v("name", "Option<String>", "own", "Some(●)", "h1"), v("n", "&String", "ref", null, "@name")])], [hp("h1", "heap bytes", '"Ferris"', "len 6 · cap 6")],
          { o: "hello, Ferris", n: "Matching on `&name` makes `n` a `&String` that points into `name`. Nothing moves." }),
        S(6, [f("main", [v("name", "Option<String>", "own", "Some(●)", "h1"), v("n", "&String", "end")])], [hp("h1", "heap bytes", '"Ferris"', "len 6 · cap 6")],
          { n: "The borrow ends with the arm. `name` still owns the buffer." }),
        S(7, [f("main", [v("name", "Option<String>", "own", "Some(●)", "h1")])], [hp("h1", "heap bytes", '"Ferris"', "len 6 · cap 6")],
          { o: 'Some("Ferris")', n: "`name` is intact, so it can be used again." }),
        S(8, [f("main", [v("name", "Option<String>", "dropped")])], [hp("h1", "heap bytes", '"Ferris"', "len 6 · cap 6", "freed")],
          { n: "`name` is dropped at the end of `main` and frees the buffer." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let name: Option<String> = Some(String::from("Ferris"));
    match name {
        Some(n) => println!("hello, {n}"),
        None => println!("no name"),
    }
    println!("{name:?}");
}`,
      err: {
        kind: "compile", lines: [4, 7],
        text: `error[E0382]: borrow of partially moved value: \`name\`
 --> src/main.rs:7:16
  |
4 |         Some(n) => println!("hello, {n}"),
  |              - value partially moved here
...
7 |     println!("{name:?}");
  |                ^^^^ value borrowed here after partial move
  |
  = note: partial move occurs because value has type \`String\`, which does not implement the \`Copy\` trait
help: borrow this binding in the pattern to avoid moving the value
  |
4 |         Some(ref n) => println!("hello, {n}"),
  |              +++`,
      },
      steps: [
        S(2, [f("main", [v("name", "Option<String>", "own", "Some(●)", "h1")])], [hp("h1", "heap bytes", '"Ferris"', "len 6 · cap 6")],
          { n: "`name` owns the `String`, which owns the heap bytes." }),
        S(4, [f("main", [v("name", "Option<String>", "moved", "Some(moved → n)"), v("n", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"Ferris"', "len 6 · cap 6")],
          { n: "Matching by value: the binding `n` takes the `String` header out of `name`. `n` is the owner now." }),
        S(6, [f("main", [v("name", "Option<String>", "moved", "Some(moved → n)"), v("n", "String", "dropped")])], [hp("h1", "heap bytes", '"Ferris"', "len 6 · cap 6", "freed")],
          { n: "`n` goes out of scope at the end of its arm and frees the buffer." }),
        S(7, [f("main", [v("name", "Option<String>", "bad", "partially moved")])], [hp("h1", "heap bytes", '"Ferris"', "len 6 · cap 6", "freed")],
          { n: "Printing `name` would read a `String` that was moved and freed. rustc rejects it with E0382. Match on `&name` to borrow instead." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ result and ? */
RF.lab({
  id: "result-question", cat: "patterns", title: "Errors as values: Result and ?",
  q: "In `let n = s.parse::<i32>()?;`, what happens when parsing fails?",
  opts: ["The program panics", "`double` returns the `Err` to its caller right away", "`n` is set to 0 and the function continues"],
  ans: 1,
  why: "`?` unwraps an `Ok` and keeps going. On an `Err` it returns that error from the enclosing function immediately. The caller gets an ordinary `Result` value and decides what to do with it.",
  key: "`?` is an early return for errors. It only works in a function whose return type can carry the error, like `Result` or `Option`.",
  explain: `<p>Rust has no exceptions. A function that can fail returns <code>Result&lt;T, E&gt;</code>: either <code>Ok(value)</code> or <code>Err(error)</code>. The caller has to look at it before it can use the value.</p>
<p><code>expr?</code> is short for a <code>match</code>: <code>Ok(v)</code> gives <code>v</code>, and <code>Err(e)</code> becomes <code>return Err(From::from(e))</code>. In the Memory view, the second call to <code>double</code> ends at line 4. Its frame is popped before <code>n</code> is ever assigned, and line 5 never runs.</p>
<ul><li>Because <code>?</code> returns from the function, the function must return <code>Result</code> (or <code>Option</code>). Using it in a function returning <code>()</code> is E0277.</li><li><code>main</code> can return <code>Result&lt;(), E&gt;</code> too, so <code>?</code> works there with that signature.</li></ul>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::num::ParseIntError;

fn double(s: &str) -> Result<i32, ParseIntError> {
    let n = s.parse::<i32>()?;
    Ok(n * 2)
}

fn main() {
    println!("{:?}", double("42"));
    println!("{:?}", double("4x2"));
}`,
      steps: [
        S(4, [f("double", [v("s", "&str", "ref", '"42"'), v("n", "i32", "val", "42")]), f("main", [])], [],
          { n: "`\"42\".parse` returns `Ok(42)`. `?` unwraps it, so `n` is 42." }),
        S(5, [f("double", [v("s", "&str", "ref", '"42"'), v("n", "i32", "val", "42")], { st: "done" }), f("main", [])], [],
          { n: "`double` returns `Ok(84)` and its frame is popped." }),
        S(9, [f("main", [])], [], { o: "Ok(84)" }),
        S(4, [f("double", [v("s", "&str", "ref", '"4x2"'), v("n", "i32", "uninit")]), f("main", [])], [],
          { n: "`\"4x2\".parse` returns `Err(ParseIntError { kind: InvalidDigit })`." }),
        S(4, [f("double", [v("s", "&str", "ref", '"4x2"'), v("n", "i32", "uninit", "never assigned")], { st: "done" }), f("main", [])], [],
          { n: "`?` sees the `Err` and returns it from `double` right here. `n` is never assigned and line 5 never runs." }),
        S(10, [f("main", [])], [], { o: "Err(ParseIntError { kind: InvalidDigit })", n: "The error is an ordinary value. `main` just prints it." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let n = "42".parse::<i32>()?;
    println!("{n}");
}`,
      err: {
        kind: "compile", lines: [2],
        text: `error[E0277]: the \`?\` operator can only be used in a function that returns \`Result\` or \`Option\` (or another type that implements \`FromResidual\`)
 --> src/main.rs:2:32
  |
1 | fn main() {
  | --------- this function should return \`Result\` or \`Option\` to accept \`?\`
2 |     let n = "42".parse::<i32>()?;
  |                                ^ cannot use the \`?\` operator in a function that returns \`()\`
  |
help: consider adding return type
  |
1 ~ fn main() -> Result<(), Box<dyn std::error::Error>> {
2 |     let n = "42".parse::<i32>()?;
3 |     println!("{n}");
4 +     Ok(())
  |`,
      },
      steps: [
        S(2, [f("main", [v("n", "i32", "bad", "? in fn returning ()")])], [],
          { n: "On an `Err`, `?` would have to return it from `main`. But this `main` returns `()`, which can't hold an error. Return `Result<(), ParseIntError>`, or handle the error with `match`." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ unwrap / expect */
RF.lab({
  id: "unwrap-panic", cat: "patterns", title: "unwrap and expect",
  q: "What does `.expect(\"port must be a number\")` do when `parse` returns `Err`?",
  opts: ["It returns a default value", "It panics with your message plus the error, and unwinds the thread", "It's a compile error to call it on an `Err`"],
  ans: 1,
  why: "`unwrap` and `expect` say \"I'm sure this is `Ok`/`Some`\". If it isn't, they panic. `expect` puts your message in the panic, followed by the error's `Debug` output. The compiler can't know which case happens at runtime, so it accepts both.",
  key: "`unwrap`/`expect` turn a handled error into a crash. Use `match`, `unwrap_or` or `?` when failure is a normal outcome.",
  explain: `<p><code>Option</code> and <code>Result</code> make you deal with the missing case, but <code>unwrap()</code> and <code>expect(msg)</code> are an explicit opt-out: they return the value or <b>panic</b>.</p>
<p>A panic in <code>main</code> prints the message and <b>unwinds</b> the stack. Every live value in each frame is dropped on the way out, just as if the function had returned, so <code>greeting</code>'s buffer is still freed. The process then exits with code 101.</p>
<ul><li><code>unwrap_or(default)</code>, <code>unwrap_or_else(f)</code> and <code>unwrap_or_default()</code> replace the failure with a value.</li><li><code>match</code> lets you handle each case, and can read the error.</li><li>Prefer <code>expect</code> over <code>unwrap</code> when you do want to panic: the message says which assumption broke.</li></ul>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let greeting = String::from("hello");
    let input = "abc";
    println!("{greeting}");
    let port: u16 = input.parse().unwrap_or(8080);
    println!("port {port}");
    match input.parse::<u16>() {
        Ok(p) => println!("parsed {p}"),
        Err(e) => println!("bad port: {e}"),
    }
}`,
      steps: [
        S(2, [f("main", [v("greeting", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"hello"', "len 5 · cap 5")]),
        S(3, [f("main", [v("greeting", "String", "own", null, "h1"), v("input", "&str", "ref", '"abc"')])], [hp("h1", "heap bytes", '"hello"', "len 5 · cap 5")]),
        S(4, [f("main", [v("greeting", "String", "own", null, "h1"), v("input", "&str", "ref", '"abc"')])], [hp("h1", "heap bytes", '"hello"', "len 5 · cap 5")], { o: "hello" }),
        S(5, [f("main", [v("greeting", "String", "own", null, "h1"), v("input", "&str", "ref", '"abc"'), v("port", "u16", "val", "8080")])], [hp("h1", "heap bytes", '"hello"', "len 5 · cap 5")],
          { n: "`parse` returns `Err`, so `unwrap_or` uses the default 8080. No panic." }),
        S(6, [f("main", [v("greeting", "String", "own", null, "h1"), v("input", "&str", "ref", '"abc"'), v("port", "u16", "val", "8080")])], [hp("h1", "heap bytes", '"hello"', "len 5 · cap 5")], { o: "port 8080" }),
        S(9, [f("main", [v("greeting", "String", "own", null, "h1"), v("input", "&str", "ref", '"abc"'), v("port", "u16", "val", "8080"), v("e", "ParseIntError", "val", "InvalidDigit")])], [hp("h1", "heap bytes", '"hello"', "len 5 · cap 5")],
          { o: "bad port: invalid digit found in string", n: "`match` handles the `Err` arm and can read the error itself." }),
        S(11, [f("main", [v("greeting", "String", "dropped"), v("input", "&str", "end"), v("port", "u16", "dropped")])], [hp("h1", "heap bytes", '"hello"', "len 5 · cap 5", "freed")],
          { n: "`main` returns normally and `greeting` frees its buffer." }),
      ],
    },
    {
      id: "panic", name: "Panics",
      code: `fn main() {
    let greeting = String::from("hello");
    let input = "abc";
    println!("{greeting}");
    let port: u16 = input.parse().expect("port must be a number");
    println!("port {port}");
}`,
      err: {
        kind: "panic", lines: [5],
        text: `thread 'main' panicked at src/main.rs:5:35:
port must be a number: ParseIntError { kind: InvalidDigit }
note: run with \`RUST_BACKTRACE=1\` environment variable to display a backtrace`,
      },
      steps: [
        S(2, [f("main", [v("greeting", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"hello"', "len 5 · cap 5")]),
        S(4, [f("main", [v("greeting", "String", "own", null, "h1"), v("input", "&str", "ref", '"abc"')])], [hp("h1", "heap bytes", '"hello"', "len 5 · cap 5")], { o: "hello" }),
        S(5, [f("main", [v("greeting", "String", "own", null, "h1"), v("input", "&str", "ref", '"abc"'), v("port", "u16", "bad", "Err(InvalidDigit)")])], [hp("h1", "heap bytes", '"hello"', "len 5 · cap 5")],
          { n: "This compiles: the types are fine. At runtime `parse` returns `Err`, and `expect` panics with its message and the error." }),
        S(5, [f("main", [v("greeting", "String", "dropped"), v("input", "&str", "end"), v("port", "u16", "uninit", "never assigned")], { st: "killed" })], [hp("h1", "heap bytes", '"hello"', "len 5 · cap 5", "freed")],
          { n: "The panic unwinds `main`'s frame. `greeting` is dropped on the way out, so its buffer is freed. Line 6 never runs, and the process exits with code 101." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ exhaustive match */
RF.lab({
  id: "exhaustive-match", cat: "patterns", title: "Exhaustive matching",
  q: "A `match` on `Shape` handles `Circle` and `Square` but not `Triangle`. What happens?",
  opts: ["It compiles, and a `Triangle` panics at runtime", "It compiles, and a `Triangle` returns 0.0", "It doesn't compile: E0004, non-exhaustive patterns"],
  ans: 2,
  why: "A `match` must cover every possible value of its input. rustc knows all the variants of `Shape`, sees that `Triangle` is missing, and names the uncovered pattern in the error.",
  key: "`match` is exhaustive. When you add a variant to an enum, the compiler points at every `match` that needs a new arm.",
  explain: `<p>An enum value is a <b>tag</b> (the discriminant) saying which variant it is, followed by that variant's fields. <code>Shape::Circle { r: 2.0 }</code> sits on the stack with tag 0 and one <code>f64</code>. The enum is as big as its largest variant plus the tag.</p>
<p>Because the set of variants is closed, the compiler can check that a <code>match</code> covers all of them. A missing arm is a compile error, not a runtime surprise.</p>
<ul><li>A wildcard arm <code>_ =&gt; …</code> covers everything else, but it also hides new variants you add later. Listing the variants keeps the check useful.</li><li>Match ergonomics: matching on <code>&amp;Shape</code> binds fields like <code>r</code> as <code>&amp;f64</code>.</li></ul>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `#[derive(Debug)]
enum Shape {
    Circle { r: f64 },
    Square { side: f64 },
    Triangle { base: f64, height: f64 },
}

fn area(s: &Shape) -> f64 {
    match s {
        Shape::Circle { r } => 3.14 * r * r,
        Shape::Square { side } => side * side,
        Shape::Triangle { base, height } => 0.5 * base * height,
    }
}

fn main() {
    let c = Shape::Circle { r: 2.0 };
    let sq = Shape::Square { side: 3.0 };
    let t = Shape::Triangle { base: 4.0, height: 5.0 };
    for s in [&c, &sq, &t] {
        println!("{:?} has area {}", s, area(s));
    }
}`,
      steps: [
        S(17, [f("main", [v("c", "Shape", "val", "Shape::Circle { r: 2.0 } · tag 0")])], [],
          { n: "An enum value lives on the stack: a tag saying which variant it is, then that variant's fields. No heap." }),
        S(19, [f("main", [v("c", "Shape", "val", "Shape::Circle { r: 2.0 } · tag 0"), v("sq", "Shape", "val", "Shape::Square { side: 3.0 } · tag 1"), v("t", "Shape", "val", "Shape::Triangle { base: 4.0, height: 5.0 } · tag 2")])], [],
          { n: "Each value has a different tag. `Shape` is as large as its biggest variant, `Triangle`, plus the tag." }),
        S(10, [f("area", [v("s", "&Shape", "ref", null, "@c"), v("r", "&f64", "ref", null, "@c")]), f("main", [v("c", "Shape", "val", "Shape::Circle { r: 2.0 } · tag 0"), v("sq", "Shape", "val", "Shape::Square { side: 3.0 } · tag 1"), v("t", "Shape", "val", "Shape::Triangle { base: 4.0, height: 5.0 } · tag 2"), v("s", "&Shape", "ref", null, "@c")])], [],
          { n: "`match` reads the tag, picks the `Circle` arm, and binds `r` as a reference to the field." }),
        S(21, [f("main", [v("c", "Shape", "val", "Shape::Circle { r: 2.0 } · tag 0"), v("sq", "Shape", "val", "Shape::Square { side: 3.0 } · tag 1"), v("t", "Shape", "val", "Shape::Triangle { base: 4.0, height: 5.0 } · tag 2"), v("s", "&Shape", "ref", null, "@c")])], [], { o: "Circle { r: 2.0 } has area 12.56" }),
        S(11, [f("area", [v("s", "&Shape", "ref", null, "@sq"), v("side", "&f64", "ref", null, "@sq")]), f("main", [v("c", "Shape", "val", "Shape::Circle { r: 2.0 } · tag 0"), v("sq", "Shape", "val", "Shape::Square { side: 3.0 } · tag 1"), v("t", "Shape", "val", "Shape::Triangle { base: 4.0, height: 5.0 } · tag 2"), v("s", "&Shape", "ref", null, "@sq")])], [],
          { n: "Tag 1 selects the `Square` arm." }),
        S(21, [f("main", [v("c", "Shape", "val", "Shape::Circle { r: 2.0 } · tag 0"), v("sq", "Shape", "val", "Shape::Square { side: 3.0 } · tag 1"), v("t", "Shape", "val", "Shape::Triangle { base: 4.0, height: 5.0 } · tag 2"), v("s", "&Shape", "ref", null, "@sq")])], [], { o: "Square { side: 3.0 } has area 9" }),
        S(12, [f("area", [v("s", "&Shape", "ref", null, "@t"), v("base", "&f64", "ref", null, "@t"), v("height", "&f64", "ref", null, "@t")]), f("main", [v("c", "Shape", "val", "Shape::Circle { r: 2.0 } · tag 0"), v("sq", "Shape", "val", "Shape::Square { side: 3.0 } · tag 1"), v("t", "Shape", "val", "Shape::Triangle { base: 4.0, height: 5.0 } · tag 2"), v("s", "&Shape", "ref", null, "@t")])], [],
          { n: "Tag 2 selects the `Triangle` arm. Every tag has an arm, so `area` always returns a value." }),
        S(21, [f("main", [v("c", "Shape", "val", "Shape::Circle { r: 2.0 } · tag 0"), v("sq", "Shape", "val", "Shape::Square { side: 3.0 } · tag 1"), v("t", "Shape", "val", "Shape::Triangle { base: 4.0, height: 5.0 } · tag 2"), v("s", "&Shape", "ref", null, "@t")])], [], { o: "Triangle { base: 4.0, height: 5.0 } has area 10" }),
        S(23, [f("main", [v("c", "Shape", "dropped"), v("sq", "Shape", "dropped"), v("t", "Shape", "dropped")])], [],
          { n: "`Shape` holds only `f64`s, so dropping it frees nothing." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `#[derive(Debug)]
enum Shape {
    Circle { r: f64 },
    Square { side: f64 },
    Triangle { base: f64, height: f64 },
}

fn area(s: &Shape) -> f64 {
    match s {
        Shape::Circle { r } => 3.14 * r * r,
        Shape::Square { side } => side * side,
    }
}

fn main() {
    let c = Shape::Circle { r: 2.0 };
    let sq = Shape::Square { side: 3.0 };
    let t = Shape::Triangle { base: 4.0, height: 5.0 };
    for s in [&c, &sq, &t] {
        println!("{:?} has area {}", s, area(s));
    }
}`,
      err: {
        kind: "compile", lines: [9],
        text: `error[E0004]: non-exhaustive patterns: \`&Shape::Triangle { .. }\` not covered
 --> src/main.rs:9:11
  |
9 |     match s {
  |           ^ pattern \`&Shape::Triangle { .. }\` not covered
  |
note: \`Shape\` defined here
 --> src/main.rs:2:6
  |
2 | enum Shape {
  |      ^^^^^
...
5 |     Triangle { base: f64, height: f64 },
  |     -------- not covered
  = note: the matched value is of type \`&Shape\`
help: ensure that all possible cases are being handled by adding a match arm with a wildcard pattern or an explicit pattern as shown
   |
11 ~         Shape::Square { side } => side * side,
12 ~         &Shape::Triangle { .. } => todo!(),
   |`,
      },
      steps: [
        S(19, [f("main", [v("c", "Shape", "val", "Shape::Circle { r: 2.0 } · tag 0"), v("sq", "Shape", "val", "Shape::Square { side: 3.0 } · tag 1"), v("t", "Shape", "val", "Shape::Triangle { base: 4.0, height: 5.0 } · tag 2")])], [],
          { n: "`main` builds one value of each variant, including a `Triangle`." }),
        S(9, [f("area", [v("s", "&Shape", "bad", "Triangle not covered", "@t")]), f("main", [v("c", "Shape", "val", "Shape::Circle { r: 2.0 } · tag 0"), v("sq", "Shape", "val", "Shape::Square { side: 3.0 } · tag 1"), v("t", "Shape", "val", "Shape::Triangle { base: 4.0, height: 5.0 } · tag 2"), v("s", "&Shape", "ref", null, "@t")])], [],
          { n: "If `s` were a `Triangle`, no arm would match and `area` would have no value to return. rustc refuses to compile until every variant is handled." }),
      ],
    },
  ],
});


{
const qMain = (s, extra = []) => f("main", [v("s", "&str", "ref", s), ...extra]);
RF.lab({
  id: "question-from", cat: "patterns", title: "How ? converts errors: From",
  q: "`parse_age` returns `Result<i32, AppError>`, but `s.parse::<i32>()` fails with a `ParseIntError`. Why does `?` still compile?",
  opts: ["`?` throws away the error type and returns a generic error", "`?` calls `From::from` on the error, and `impl From<ParseIntError> for AppError` tells it how to convert", "Rust converts between any two error types automatically"],
  ans: 1,
  why: "On an `Err(e)`, `?` returns `Err(From::from(e))`, not `Err(e)`. The compiler looks for an `impl From<ParseIntError> for AppError` to turn the error into the function's error type. Without that impl there's no conversion, and the code doesn't compile.",
  key: "`?` converts the error with `From::from` on the way out. Write one `impl From<TheirError> for YourError` and every `?` on that error type just works.",
  explain: `<p>The <b>Errors as values</b> lab showed that <code>?</code> returns early on an <code>Err</code>. It does one more thing on the way out: it calls <code>From::from</code> on the error. The full expansion of <code>s.parse::&lt;i32&gt;()?</code> is roughly:</p>
<p><code>match s.parse::&lt;i32&gt;() { Ok(v) =&gt; v, Err(e) =&gt; return Err(From::from(e)) }</code></p>
<ul><li>Here <code>e</code> is a <code>ParseIntError</code>, but the function must return an <code>AppError</code>. The compiler picks <code>impl From&lt;ParseIntError&gt; for AppError</code>, so the call runs your <code>from</code>, which wraps the error in <code>AppError::BadNumber</code>. In the Memory view you can see that frame open at line 10.</li><li>Errors that are already an <code>AppError</code>, like <code>Negative</code>, need no conversion. Every type has <code>impl From&lt;T&gt; for T</code>, which returns the value unchanged.</li></ul>
<p>This is how one error enum collects failures from several libraries: one <code>From</code> impl per source error, and plain <code>?</code> everywhere. In the <b>Broken</b> variant the impl is gone, so <code>?</code> has no way to turn a <code>ParseIntError</code> into an <code>AppError</code>: error E0277.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::num::ParseIntError;

enum AppError {
    BadNumber(ParseIntError),
    Negative(i32),
}

impl From<ParseIntError> for AppError {
    fn from(e: ParseIntError) -> Self {
        AppError::BadNumber(e)
    }
}

fn parse_age(s: &str) -> Result<i32, AppError> {
    let n = s.parse::<i32>()?;
    if n < 0 {
        return Err(AppError::Negative(n));
    }
    Ok(n)
}

fn main() {
    for s in ["42", "-5", "4x2"] {
        match parse_age(s) {
            Ok(n) => println!("age {n}"),
            Err(AppError::Negative(n)) => println!("negative: {n}"),
            Err(AppError::BadNumber(e)) => println!("bad number: {e}"),
        }
    }
}`,
      steps: [
        S(23, [qMain('"42"')], [], { n: "Three string literals, one per loop pass. Nothing in this program touches the heap: a `ParseIntError` is a tiny enum on the stack." }),
        S(15, [f("parse_age", [v("s", "&str", "ref", '"42"'), v("n", "i32", "val", "42")]), qMain('"42"')], [],
          { n: "`\"42\".parse` returns `Ok(42)`. `?` unwraps it and no error conversion happens." }),
        S(19, [f("parse_age", [v("s", "&str", "ref", '"42"'), v("n", "i32", "val", "42")], { st: "done" }), qMain('"42"')], [],
          { n: "`parse_age` returns `Ok(42)`." }),
        S(25, [qMain('"42"', [v("n", "i32", "val", "42")])], [], { o: "age 42" }),
        S(17, [f("parse_age", [v("s", "&str", "ref", '"-5"'), v("n", "i32", "val", "-5")]), qMain('"-5"')], [],
          { n: "`\"-5\"` parses fine, so `?` passes `-5` through. Your own check rejects it: `AppError::Negative(-5)` is already an `AppError`, so it is returned as is." }),
        S(26, [qMain('"-5"', [v("n", "i32", "val", "-5")])], [], { o: "negative: -5" }),
        S(15, [f("parse_age", [v("s", "&str", "ref", '"4x2"'), v("n", "i32", "uninit"), v("e", "ParseIntError", "own", "{ kind: InvalidDigit }")]), qMain('"4x2"')], [],
          { n: "`\"4x2\".parse` returns `Err(e)` with `e: ParseIntError`. But `parse_age` must return `Result<i32, AppError>`. A `ParseIntError` is the wrong type to return as is." }),
        S(10, [f("AppError::from", [v("e", "ParseIntError", "own", "{ kind: InvalidDigit }")]), f("parse_age", [v("s", "&str", "ref", '"4x2"'), v("n", "i32", "uninit"), v("e", "ParseIntError", "moved", "moved → from")], { st: "wait" }), qMain('"4x2"')], [],
          { n: "So `?` calls `From::from(e)`. The compiler found `impl From<ParseIntError> for AppError`, so your `from` runs. The `ParseIntError` moves into it and comes back wrapped as `AppError::BadNumber(e)`." }),
        S(15, [f("parse_age", [v("s", "&str", "ref", '"4x2"'), v("n", "i32", "uninit", "never assigned"), v("e", "ParseIntError", "moved", "moved → from"), v("returns", "Result<i32, AppError>", "val", "Err(BadNumber({ kind: InvalidDigit }))")], { st: "done" }), qMain('"4x2"')], [],
          { n: "Now the error has the right type, and `?` returns `Err(AppError::BadNumber(..))` from line 15. Lines 16 to 19 never run." }),
        S(27, [qMain('"4x2"', [v("e", "ParseIntError", "own", "{ kind: InvalidDigit }")])], [],
          { o: "bad number: invalid digit found in string", n: "`main` matches the `BadNumber` variant and gets the original `ParseIntError` back out. Its `Display` text is printed." }),
        S(30, [f("main", [])], [], { n: "The loop is done. All three results were plain values, handled with one `match`." }),
      ],
    },
    {
      id: "broken", name: "No From impl",
      code: `use std::num::ParseIntError;

enum AppError {
    BadNumber(ParseIntError),
    Negative(i32),
}

fn parse_age(s: &str) -> Result<i32, AppError> {
    let n = s.parse::<i32>()?;
    if n < 0 {
        return Err(AppError::Negative(n));
    }
    Ok(n)
}

fn main() {
    for s in ["42", "-5", "4x2"] {
        match parse_age(s) {
            Ok(n) => println!("age {n}"),
            Err(AppError::Negative(n)) => println!("negative: {n}"),
            Err(AppError::BadNumber(e)) => println!("bad number: {e}"),
        }
    }
}`,
      err: {
        kind: "compile", lines: [9],
        text: `error[E0277]: \`?\` couldn't convert the error to \`AppError\`
 --> src/main.rs:9:29
  |
8 | fn parse_age(s: &str) -> Result<i32, AppError> {
  |                          --------------------- expected \`AppError\` because of this
9 |     let n = s.parse::<i32>()?;
  |               --------------^ the trait \`From<ParseIntError>\` is not implemented for \`AppError\`
  |               |
  |               this can't be annotated with \`?\` because it has type \`Result<_, ParseIntError>\`
  |
note: \`AppError\` needs to implement \`From<ParseIntError>\`
 --> src/main.rs:3:1
  |
3 | enum AppError {
  | ^^^^^^^^^^^^^
  = note: the question mark operation (\`?\`) implicitly performs a conversion on the error value using the \`From\` trait`,
      },
      steps: [
        S(9, [f("parse_age", [v("s", "&str", "ref", '"4x2"'), v("n", "i32", "uninit"), v("e", "ParseIntError", "bad", "From::from(e) → AppError?")]), f("main", [v("s", "&str", "ref", '"4x2"')])], [],
          { n: "On an `Err(e)`, `?` would call `From::from(e)` to get an `AppError`. There's no `impl From<ParseIntError> for AppError`, so rustc has nothing to call and rejects the line. Add the impl, or convert by hand with `.map_err(AppError::BadNumber)?`." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ deref coercion */
}
