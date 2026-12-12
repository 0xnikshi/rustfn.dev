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
        S(5, [f("main", [v("greeting", "String", "own", null, "h1"), v("input", "&str", "ref", '"abc"'), v("port", "u16", "uninit", "not assigned: parse gave Err(InvalidDigit)")])], [hp("h1", "heap bytes", '"hello"', "len 5 · cap 5")],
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
        S(23, [qMain('"42"')], [], { n: "Three string literals, one per loop pass. Nothing in this program touches the heap: a `ParseIntError` is a tiny struct on the stack (it wraps an `IntErrorKind` enum)." }),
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

{
/* ------------------------------------------------------------------ binding modes */
const bmCrab = (s = "live") => hp("h1", "heap bytes", '"crab"', "len 4 · cap 4", s);
const bmCrabs = (s = "live") => hp("h1", "heap bytes", '"crabs"', "len 5 · cap 8", s);
const bmOpt = (extra = []) => f("main", [v("opt", "Option<String>", "own", "Some(●)", "h1"), ...extra]);
RF.lab({
  id: "binding-modes", cat: "patterns", title: "Matching by reference: ref, ref mut and binding modes",
  q: "`opt` is an `Option<String>`. In `match opt { Some(ref s) => … }`, what type is `s`, and can you still use `opt` after the `match`?",
  opts: ["`s` is a `String`, and `opt` is moved", "`s` is a `&String` that points into `opt`, so `opt` is still usable", "`s` is a `&str` copy of the text, and `opt` is moved"],
  ans: 1,
  why: "`ref` in a pattern means \"borrow this part, don't move it\". `s` becomes a `&String` that points at the `String` stored inside `opt`. Nothing leaves `opt`, so it still owns its buffer after the `match`.",
  key: "A plain binding in a pattern moves; `ref`/`ref mut` borrow. Matching on `&x` or `&mut x` makes every binding borrow for you.",
  explain: `<p>Every binding in a pattern has a <b>binding mode</b>: by value (move or copy), by shared reference, or by mutable reference. <code>Some(s)</code> matched against an <code>Option&lt;String&gt;</code> is by value, so <code>s</code> takes the <code>String</code> out (see <b>Matching moves the value</b>).</p>
<ul><li><code>Some(ref s)</code> borrows: <code>s: &amp;String</code>.</li><li><code>Some(ref mut s)</code> borrows mutably: <code>s: &amp;mut String</code>, so you can change the value inside the <code>Option</code> in place.</li></ul>
<p>Since Rust 2018 you rarely write <code>ref</code>. When you match a <b>reference</b> (<code>match &amp;opt</code> or <code>match &amp;mut opt</code>) against a non-reference pattern like <code>Some(s)</code>, the compiler switches the default binding mode to <code>ref</code> or <code>ref mut</code>. That's why <code>s</code> is a <code>&amp;String</code> on line 4. These "match ergonomics" are the usual style; <code>ref</code> is what they do under the hood, and it shows up in compiler hints like the one in the <b>Broken</b> variant.</p>`,
  variants: [
    {
      id: "works", name: "Works (borrowing)",
      code: `fn main() {
    let mut opt: Option<String> = Some(String::from("crab"));
    match &opt {
        Some(s) => println!("borrowed: {s}"),
        None => println!("empty"),
    }
    match opt {
        Some(ref mut s) => s.push_str("s"),
        None => {}
    }
    match opt {
        Some(ref s) => println!("ref: {s}"),
        None => println!("empty"),
    }
    println!("opt: {opt:?}");
}`,
      steps: [
        S(2, [bmOpt()], [bmCrab()],
          { n: "`opt` is `Some`, and the `String` inside it owns 4 bytes on the heap." }),
        S(4, [bmOpt([v("s", "&String", "ref", null, "@opt")])], [bmCrab()],
          { o: "borrowed: crab", n: "Matching on `&opt` with the pattern `Some(s)` switches the default binding mode to `ref`. `s` is a `&String` pointing at the payload inside `opt`, not at a copy." }),
        S(6, [bmOpt([v("s", "&String", "end")])], [bmCrab()],
          { n: "The arm ends and so does the borrow. `opt` was never touched." }),
        S(8, [bmOpt([v("s", "&mut String", "mut", null, "@opt")])], [bmCrabs()],
          { n: "`match opt` is by value, but `ref mut s` asks for a mutable borrow instead of a move. `push_str` writes through `s` into the `String` inside `opt`. The buffer was full (cap 4), so it grows to cap 8." }),
        S(10, [bmOpt([v("s", "&mut String", "end")])], [bmCrabs()],
          { n: "The mutable borrow ends with the arm. `opt` now holds `\"crabs\"`, changed in place." }),
        S(12, [bmOpt([v("s", "&String", "ref", null, "@opt")])], [bmCrabs()],
          { o: "ref: crabs", n: "`ref s` is the explicit spelling of what line 4 did for you: a shared borrow of the payload. Still no move." }),
        S(15, [bmOpt()], [bmCrabs()],
          { o: 'opt: Some("crabs")', n: "All three matches only borrowed, so `opt` still owns the buffer and can be printed." }),
        S(16, [f("main", [v("opt", "Option<String>", "dropped")])], [bmCrabs("freed")],
          { n: "`opt` is dropped at the end of `main` and frees the buffer." }),
      ],
    },
    {
      id: "broken", name: "Broken (moves)",
      code: `fn main() {
    let mut opt: Option<String> = Some(String::from("crab"));
    match &opt {
        Some(s) => println!("borrowed: {s}"),
        None => println!("empty"),
    }
    match opt {
        Some(ref mut s) => s.push_str("s"),
        None => {}
    }
    match opt {
        Some(s) => println!("moved: {s}"),
        None => println!("empty"),
    }
    println!("opt: {opt:?}");
}`,
      err: {
        kind: "compile", lines: [12, 15],
        text: `error[E0382]: borrow of partially moved value: \`opt\`
  --> src/main.rs:15:21
   |
12 |         Some(s) => println!("moved: {s}"),
   |              - value partially moved here
...
15 |     println!("opt: {opt:?}");
   |                     ^^^ value borrowed here after partial move
   |
   = note: partial move occurs because value has type \`String\`, which does not implement the \`Copy\` trait
help: borrow this binding in the pattern to avoid moving the value
   |
12 |         Some(ref s) => println!("moved: {s}"),
   |              +++`,
      },
      steps: [
        S(4, [bmOpt([v("s", "&String", "ref", null, "@opt")])], [bmCrab()],
          { n: "Lines 3 to 10 are the same as before: a borrow through `&opt`, then an in-place change through `ref mut`." }),
        S(10, [bmOpt()], [bmCrabs()],
          { n: "`opt` holds `\"crabs\"` and still owns the buffer." }),
        S(12, [f("main", [v("opt", "Option<String>", "moved", "Some(moved → s)"), v("s", "String", "own", null, "h1")])], [bmCrabs()],
          { n: "This time the pattern is a plain `Some(s)` on `opt` itself, with no `&` and no `ref`. The binding mode is by value: the `String` header moves out of `opt` and `s` owns the heap buffer now." }),
        S(14, [f("main", [v("opt", "Option<String>", "moved", "Some(moved → s)"), v("s", "String", "dropped")])], [bmCrabs("freed")],
          { n: "`s` is dropped at the end of its arm and frees the buffer." }),
        S(15, [f("main", [v("opt", "Option<String>", "bad", "partially moved")])], [bmCrabs("freed")],
          { n: "Printing `opt` would read a `String` that was moved out and freed. rustc rejects it with E0382 and suggests `Some(ref s)`, which is exactly what `match &opt` would have done." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ let-else, @ and guards */
const leIn = '["w=7", "oops", "h=12", "n=x", "z=15"]';
const leMain = (line, extra = []) => f("main", [v("inputs", "[&str; 5]", "val", leIn), v("line", "&str", "ref", line), ...extra]);
const leParse = (line, vars, o) => f("parse", [v("line", "&str", "ref", line), ...vars], o);
RF.lab({
  id: "let-else", cat: "patterns", title: "let-else, @ bindings and guards",
  q: "In `let Some((key, n)) = parse(line) else { … };`, what must the `else` block do?",
  opts: ["Provide a default value for `key` and `n`", "Leave the current scope: `return`, `continue`, `break` or panic", "Nothing special: it runs and then the code after it continues"],
  ans: 1,
  why: "After a `let-else`, `key` and `n` are in scope and must have values. If the pattern doesn't match, there's nothing to put in them, so the `else` block must never reach the next line. Its type has to be `!` (never): a `return`, `continue`, `break` or a panic.",
  key: "`let-else` binds on success and bails out on failure, so the happy path stays flat. `@` names a value while testing it, and `if` guards add a condition to an arm.",
  explain: `<p><code>let PATTERN = expr else { … };</code> (stable since Rust 1.65) is a <code>let</code> whose pattern may fail. If it matches, the bindings live on in the surrounding scope. If not, the <code>else</code> block runs and must <b>diverge</b>. It replaces the nested <code>match</code> or <code>if let</code> you would otherwise need for each step that can fail.</p>
<ul><li><code>parse</code> uses it twice with <code>return None</code>: once for a missing <code>=</code>, once for a bad number.</li><li><code>main</code> uses it with <code>continue</code> to skip a bad line and move on.</li></ul>
<p>Two more pattern tools in the <code>match</code>:</p>
<ul><li><code>d @ 1..=9</code> tests the value against the range and also binds it to <code>d</code>.</li><li><code>x if x % 2 == 0</code> is a <b>guard</b>: the arm only matches if the condition is true. Guards aren't counted for exhaustiveness, so the last arm <code>x =&gt;</code> catches everything left.</li></ul>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn parse(line: &str) -> Option<(&str, u32)> {
    let Some((key, val)) = line.split_once('=') else {
        return None;
    };
    let Ok(n) = val.parse::<u32>() else {
        return None;
    };
    Some((key, n))
}

fn main() {
    let inputs = ["w=7", "oops", "h=12", "n=x", "z=15"];
    for line in inputs {
        let Some((key, n)) = parse(line) else {
            println!("skip {line:?}");
            continue;
        };
        match n {
            d @ 1..=9 => println!("{key}: one digit, {d}"),
            x if x % 2 == 0 => println!("{key}: even, {x}"),
            x => println!("{key}: odd, {x}"),
        }
    }
}`,
      steps: [
        S(12, [f("main", [v("inputs", "[&str; 5]", "val", leIn)])], [],
          { n: "Five string literals. They live in the program's static data, so nothing here touches the heap." }),
        S(8, [leParse('"w=7"', [v("key", "&str", "ref", '"w"'), v("val", "&str", "ref", '"7"'), v("n", "u32", "val", "7")]), leMain('"w=7"')], [],
          { n: "Both `let-else` patterns match: `split_once` gives `Some((\"w\", \"7\"))` and `parse` gives `Ok(7)`. The bindings stay in scope after each `let`, and `parse` returns `Some((\"w\", 7))`." }),
        S(19, [leMain('"w=7"', [v("key", "&str", "ref", '"w"'), v("n", "u32", "val", "7"), v("d", "u32", "val", "7")])], [],
          { o: "w: one digit, 7", n: "`7` is in `1..=9`, so the first arm matches. `d @` binds the matched value to `d` at the same time." }),
        S(3, [leParse('"oops"', [v("key", "&str", "uninit"), v("val", "&str", "uninit")], { st: "done" }), leMain('"oops"')], [],
          { n: "`\"oops\"` has no `=`, so `split_once` returns `None`. The pattern fails, `key` and `val` never get values, and the `else` block returns `None` from `parse`." }),
        S(16, [leMain('"oops"', [v("key", "&str", "uninit"), v("n", "u32", "uninit")])], [],
          { o: 'skip "oops"', n: "Back in `main`, the second `let-else` fails too. Its `else` prints and `continue`s: lines 18 to 22 are skipped, so `key` and `n` are never read without a value." }),
        S(20, [leMain('"h=12"', [v("key", "&str", "ref", '"h"'), v("n", "u32", "val", "12"), v("x", "u32", "val", "12")])], [],
          { o: "h: even, 12", n: "`12` is outside `1..=9`. The next arm binds `x = 12` and checks its guard: `12 % 2 == 0` is true, so this arm runs." }),
        S(6, [leParse('"n=x"', [v("key", "&str", "ref", '"n"'), v("val", "&str", "ref", '"x"'), v("n", "u32", "uninit")], { st: "done" }), leMain('"n=x"')], [],
          { n: "This line has an `=`, so the first `let-else` matches. But `\"x\".parse::<u32>()` is `Err`, so the second one fails and returns `None`." }),
        S(16, [leMain('"n=x"', [v("key", "&str", "uninit"), v("n", "u32", "uninit")])], [],
          { o: 'skip "n=x"', n: "`main` skips it the same way." }),
        S(21, [leMain('"z=15"', [v("key", "&str", "ref", '"z"'), v("n", "u32", "val", "15"), v("x", "u32", "val", "15")])], [],
          { o: "z: odd, 15", n: "`15` fails the range, then fails the guard (`15 % 2` is 1). The last arm has no condition, so it catches it." }),
        S(24, [f("main", [v("inputs", "[&str; 5]", "dropped")])], [],
          { n: "Every input was handled in order, with no nesting: each failure exits early and the happy path reads top to bottom." }),
      ],
    },
    {
      id: "broken", name: "else falls through",
      code: `fn parse(line: &str) -> Option<(&str, u32)> {
    let Some((key, val)) = line.split_once('=') else {
        return None;
    };
    let Ok(n) = val.parse::<u32>() else {
        return None;
    };
    Some((key, n))
}

fn main() {
    let inputs = ["w=7", "oops", "h=12", "n=x", "z=15"];
    for line in inputs {
        let Some((key, n)) = parse(line) else {
            println!("skip {line:?}");
        };
        match n {
            d @ 1..=9 => println!("{key}: one digit, {d}"),
            x if x % 2 == 0 => println!("{key}: even, {x}"),
            x => println!("{key}: odd, {x}"),
        }
    }
}`,
      err: {
        kind: "compile", lines: [14, 15, 16],
        text: `error[E0308]: \`else\` clause of \`let...else\` does not diverge
  --> src/main.rs:14:47
   |
14 |           let Some((key, n)) = parse(line) else {
   |  _______________________________________________^
15 | |             println!("skip {line:?}");
16 | |         };
   | |_________^ expected \`!\`, found \`()\`
   |
   = note:   expected type \`!\`
           found unit type \`()\`
   = help: try adding a diverging expression, such as \`return\` or \`panic!(..)\`
   = help: ...or use \`match\` instead of \`let...else\``,
      },
      steps: [
        S(15, [leMain('"oops"', [v("key", "&str", "bad", "no value"), v("n", "u32", "bad", "no value")])], [],
          { n: "Picture the `\"oops\"` input: `parse` returns `None`, the pattern fails and the `else` block prints. The `continue` is gone, so the block just ends." }),
        S(17, [leMain('"oops"', [v("key", "&str", "bad", "no value"), v("n", "u32", "bad", "no value")])], [],
          { n: "Execution would fall through to line 17 and read `n` and `key`, which were never given values. rustc prevents this: the `else` block has type `()` where `!` (never returns) is required. Add `continue`, `return` or `break`, or use `match` if you want a fallback value." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ Box<dyn Error> */
const bdMain = (s, extra = []) => f("main", [v("s", "&str", "ref", s), ...extra]);
RF.lab({
  id: "box-dyn-error", cat: "patterns", title: "Box<dyn Error>: one error type for many",
  q: "`run` returns `Result<u32, Box<dyn Error>>` and uses `?` on both a `ParseIntError` and your own `TooBig`. What does `?` do with each error?",
  opts: ["It converts both to strings", "It puts each error in a new heap allocation and returns it as a `Box<dyn Error>`", "It only works for the standard library's `ParseIntError`"],
  ans: 1,
  why: "The standard library has `impl<E: Error> From<E> for Box<dyn Error>`. `?` calls `From::from`, which boxes the error: it moves the value onto the heap and returns a fat pointer (data plus vtable). Any type that implements `Error` qualifies, yours included.",
  key: "`Box<dyn Error>` accepts any error type that implements `std::error::Error`. `?` boxes it for you, at the cost of one heap allocation per error.",
  explain: `<p>When a function can fail in several unrelated ways, writing an error enum with a <code>From</code> impl per source (see <b>How ? converts errors: From</b>) is precise but takes code. <code>Box&lt;dyn Error&gt;</code> is the quick alternative: one type that can hold <b>any</b> error.</p>
<ul><li>For your own type to qualify it needs <code>Debug</code>, <code>Display</code> and an <code>impl Error</code>. The <code>Error</code> impl can be empty: all its methods have defaults.</li><li>On <code>Err(e)</code>, <code>?</code> runs <code>Box::new(e)</code>, so each error is moved to the heap. The box is a fat pointer, and the vtable pointer is how <code>{}</code> later finds the right <code>Display</code>.</li></ul>
<p>The caller only sees <code>dyn Error</code>, so it can print the error or pass it on, but it can't <code>match</code> on which kind it was without downcasting. That's the trade-off: easy in applications and in <code>main</code>, less useful in libraries whose callers need to react to specific errors.</p>
<p><code>main</code> can return <code>Result&lt;(), Box&lt;dyn Error&gt;&gt;</code> too. If it returns an <code>Err</code>, Rust prints it with <code>Debug</code> and exits with code 1.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::error::Error;
use std::fmt;

#[derive(Debug)]
struct TooBig(u32);

impl fmt::Display for TooBig {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{} is over the limit of 100", self.0)
    }
}

impl Error for TooBig {}

fn limit(n: u32) -> Result<u32, TooBig> {
    if n > 100 { Err(TooBig(n)) } else { Ok(n) }
}

fn run(s: &str) -> Result<u32, Box<dyn Error>> {
    let n: u32 = s.parse()?;
    let n = limit(n)?;
    Ok(n * 2)
}

fn main() -> Result<(), Box<dyn Error>> {
    for s in ["21", "abc", "500"] {
        match run(s) {
            Ok(n) => println!("ok: {n}"),
            Err(e) => println!("error: {e}"),
        }
    }
    let n = run("50")?;
    println!("main got {n}");
    Ok(())
}`,
      steps: [
        S(22, [f("run", [v("s", "&str", "ref", '"21"'), v("n", "u32", "val", "21")]), bdMain('"21"')], [],
          { n: "`\"21\"` parses, and `limit(21)` is `Ok`. Both `?`s pass the value through. No error, no allocation." }),
        S(28, [bdMain('"21"', [v("n", "u32", "val", "42")])], [], { o: "ok: 42" }),
        S(20, [f("run", [v("s", "&str", "ref", '"abc"'), v("n", "u32", "uninit"), v("e", "Box<dyn Error>", "own", "data ● · vtable ParseIntError", "h1")], { st: "done" }), bdMain('"abc"')], [hp("h1", "ParseIntError", "{ kind: InvalidDigit }", "1 byte · boxed by ?")],
          { n: "`\"abc\".parse()` fails with a `ParseIntError`. `run` must return a `Box<dyn Error>`, so `?` calls `From::from(e)`: the error is moved into a new heap allocation, and `run` returns a fat pointer to it." }),
        S(29, [bdMain('"abc"', [v("e", "Box<dyn Error>", "own", "data ● · vtable ParseIntError", "h1")])], [hp("h1", "ParseIntError", "{ kind: InvalidDigit }", "1 byte · boxed by ?")],
          { o: "error: invalid digit found in string", n: "`main` doesn't know the concrete type. `{e}` calls `Display` through the vtable, which finds `ParseIntError`'s message." }),
        S(30, [bdMain('"abc"', [v("e", "Box<dyn Error>", "dropped")])], [hp("h1", "ParseIntError", "{ kind: InvalidDigit }", "1 byte · boxed by ?", "freed")],
          { n: "The arm ends and `e` is dropped, which frees the box." }),
        S(16, [f("limit", [v("n", "u32", "val", "500")]), f("run", [v("s", "&str", "ref", '"500"'), v("n", "u32", "val", "500")], { st: "wait" }), bdMain('"500"')], [],
          { n: "`\"500\"` parses fine, but `limit` returns `Err(TooBig(500))`. That's a plain 4-byte value on the stack, not boxed yet." }),
        S(21, [f("run", [v("s", "&str", "ref", '"500"'), v("n", "u32", "val", "500"), v("e", "Box<dyn Error>", "own", "data ● · vtable TooBig", "h2")], { st: "done" }), bdMain('"500"')], [hp("h2", "TooBig", "TooBig(500)", "4 bytes · boxed by ?")],
          { n: "The same `?` conversion works for your type, because `TooBig` implements `Error`. It is moved into a box, and this box's vtable points at `TooBig`'s methods." }),
        S(29, [bdMain('"500"', [v("e", "Box<dyn Error>", "own", "data ● · vtable TooBig", "h2")])], [hp("h2", "TooBig", "TooBig(500)", "4 bytes · boxed by ?")],
          { o: "error: 500 is over the limit of 100", n: "Same line, same `{e}`, different vtable: this time it runs your `Display` impl." }),
        S(30, [bdMain('"500"', [v("e", "Box<dyn Error>", "dropped")])], [hp("h2", "TooBig", "TooBig(500)", "4 bytes · boxed by ?", "freed")],
          { n: "Dropping `e` frees the second box." }),
        S(33, [f("main", [v("n", "u32", "val", "100")])], [],
          { o: "main got 100", n: "`main` returns `Result<(), Box<dyn Error>>`, so it can use `?` itself. `run(\"50\")` is `Ok(100)`. Had it failed, `main` would return the error and the program would exit with code 1." }),
        S(35, [f("main", [v("n", "u32", "dropped")])], [],
          { n: "`main` returns `Ok(())`, and the process exits with code 0." }),
      ],
    },
    {
      id: "broken", name: "No Error impl",
      code: `use std::error::Error;
use std::fmt;

#[derive(Debug)]
struct TooBig(u32);

impl fmt::Display for TooBig {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{} is over the limit of 100", self.0)
    }
}

fn limit(n: u32) -> Result<u32, TooBig> {
    if n > 100 { Err(TooBig(n)) } else { Ok(n) }
}

fn run(s: &str) -> Result<u32, Box<dyn Error>> {
    let n: u32 = s.parse()?;
    let n = limit(n)?;
    Ok(n * 2)
}

fn main() -> Result<(), Box<dyn Error>> {
    for s in ["21", "abc", "500"] {
        match run(s) {
            Ok(n) => println!("ok: {n}"),
            Err(e) => println!("error: {e}"),
        }
    }
    let n = run("50")?;
    println!("main got {n}");
    Ok(())
}`,
      err: {
        kind: "compile", lines: [19],
        text: `error[E0277]: \`?\` couldn't convert the error: \`TooBig: std::error::Error\` is not satisfied
  --> src/main.rs:19:21
   |
17 | fn run(s: &str) -> Result<u32, Box<dyn Error>> {
   |                    --------------------------- required \`TooBig: std::error::Error\` because of this
18 |     let n: u32 = s.parse()?;
19 |     let n = limit(n)?;
   |             --------^ the trait \`std::error::Error\` is not implemented for \`TooBig\`
   |             |
   |             this has type \`Result<_, TooBig>\`
   |
note: \`TooBig\` needs to implement \`std::error::Error\`
  --> src/main.rs:5:1
   |
 5 | struct TooBig(u32);
   | ^^^^^^^^^^^^^
   = note: the question mark operation (\`?\`) implicitly performs a conversion on the error value using the \`From\` trait
   = note: required for \`Box<dyn std::error::Error>\` to implement \`From<TooBig>\``,
      },
      steps: [
        S(18, [f("run", [v("s", "&str", "ref", '"500"'), v("n", "u32", "val", "500")]), bdMain('"500"')], [],
          { n: "Line 18 is fine: `ParseIntError` implements `Error`, so `?` can box it." }),
        S(19, [f("run", [v("s", "&str", "ref", '"500"'), v("n", "u32", "val", "500"), v("e", "TooBig", "bad", "From::from(e) → Box<dyn Error>?")]), bdMain('"500"')], [],
          { n: "`TooBig` has `Debug` and `Display`, but no `impl Error`. The conversion `?` relies on is `impl<E: Error> From<E> for Box<dyn Error>`, so it doesn't apply and rustc rejects the line. Add `impl Error for TooBig {}`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ slice patterns */
const spBuf = (s = "live") => hp("h1", "[i32]", "[3, 5, 7]", "len 3 · cap 3", s);
const spMain = () => f("main", [v("v", "Vec<i32>", "own", null, "h1")]);
const spSum = (off, len, more = []) => f("sum", [v("s", "&[i32]", len ? "ref" : "val", `ptr +${off} · len ${len}`, len ? "h1" : undefined), ...more]);
RF.lab({
  id: "slice-patterns", cat: "patterns", title: "Slice patterns: [first, .., last]",
  q: "In `match s { [head, tail @ ..] => ... }` with `s: &[i32]`, what is `tail`?",
  opts: ["A new `Vec<i32>` with the remaining elements", "A `&[i32]` pointing into the same buffer, one element further in", "An iterator over the rest"],
  ans: 1,
  why: "`tail @ ..` binds the part matched by `..` as a sub-slice. It is a fat pointer (address, length) into the same memory, starting right after `head`. Nothing is copied or allocated.",
  key: "Slice patterns match on length and position. `rest @ ..` binds a sub-slice that borrows the same buffer.",
  explain: `<p>A slice has a length only known at runtime, so slice patterns match on <b>shape</b>: <code>[]</code> is length 0, <code>[x]</code> is length 1, <code>[first, .., last]</code> is length 2 or more. <code>..</code> matches any number of elements in the middle, and <code>name @ ..</code> binds them as a sub-slice.</p>
<p>Matching on <code>&amp;[i32]</code> binds elements like <code>first</code> as <code>&amp;i32</code> pointers into the buffer. A rest binding like <code>tail</code> in <code>[head, tail @ ..]</code> (or <code>rest</code> in <code>[first, rest @ ..]</code>) is a <code>&amp;[i32]</code>: in the Memory view, each recursive call's <code>s</code> points at the same buffer with a larger offset and a smaller length.</p>
<p>The compiler checks exhaustiveness for slices too. In the <b>Broken</b> variant, <code>[head, tail @ ..]</code> needs at least one element, so the empty slice is not covered: E0004. The recursion would reach it on every call, because <code>tail</code> eventually has length 0. Compare the lab <i>Exhaustive matching</i> for enums.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn describe(s: &[i32]) -> String {
    match s {
        [] => String::from("empty"),
        [x] => format!("one: {x}"),
        [first, .., last] => format!("{first}..{last}"),
    }
}

fn sum(s: &[i32]) -> i32 {
    match s {
        [] => 0,
        [head, tail @ ..] => head + sum(tail),
    }
}

fn main() {
    let v = vec![3, 5, 7];
    println!("{}", describe(&v));
    println!("{}", describe(&v[..1]));
    println!("{}", describe(&[]));
    println!("sum = {}", sum(&v));
}`,
      steps: [
        S(17, [spMain()], [spBuf()]),
        S(5, [f("describe", [v("s", "&[i32]", "ref", "ptr +0 · len 3", "h1"), v("first", "&i32", "ref", "ptr +0 → 3", "h1"), v("last", "&i32", "ref", "ptr +2 → 7", "h1")]), spMain()], [spBuf()],
          { n: "Length 3: `[]` and `[x]` don't fit, `[first, .., last]` does. `..` skips the 5. `first` and `last` point at elements 0 and 2." }),
        S(18, [spMain()], [spBuf()], { o: "3..7" }),
        S(4, [f("describe", [v("s", "&[i32]", "ref", "ptr +0 · len 1", "h1"), v("x", "&i32", "ref", "ptr +0 → 3", "h1")]), spMain()], [spBuf()],
          { n: "`&v[..1]` is a slice of length 1, so `[x]` matches. `[first, .., last]` needs at least 2." }),
        S(19, [spMain()], [spBuf()], { o: "one: 3" }),
        S(3, [f("describe", [v("s", "&[i32]", "val", "len 0")]), spMain()], [spBuf()],
          { n: "`&[]` is an empty slice that doesn't point into `v` at all. `[]` matches length 0." }),
        S(20, [spMain()], [spBuf()], { o: "empty" }),
        S(12, [spSum(0, 3, [v("head", "&i32", "ref", "→ 3", "h1"), v("tail", "&[i32]", "ref", "ptr +1 · len 2", "h1")]), spMain()], [spBuf()],
          { n: "`[head, tail @ ..]`: `head` is element 0, and `tail` is a sub-slice of the same buffer starting at offset 1. No copy." }),
        S(12, [spSum(1, 2, [v("head", "&i32", "ref", "→ 5", "h1"), v("tail", "&[i32]", "ref", "ptr +2 · len 1", "h1")]), spSum(0, 3, [v("head", "&i32", "ref", "→ 3", "h1")]), spMain()], [spBuf()],
          { n: "The recursive call gets `tail`. Same buffer, offset 1, length 2. It splits again." }),
        S(12, [spSum(2, 1, [v("head", "&i32", "ref", "→ 7", "h1"), v("tail", "&[i32]", "val", "len 0")]), spSum(1, 2, [v("head", "&i32", "ref", "→ 5", "h1")]), spSum(0, 3, [v("head", "&i32", "ref", "→ 3", "h1")]), spMain()], [spBuf()]),
        S(11, [spSum(3, 0), spSum(2, 1, [v("head", "&i32", "ref", "→ 7", "h1")]), spSum(1, 2, [v("head", "&i32", "ref", "→ 5", "h1")]), spSum(0, 3, [v("head", "&i32", "ref", "→ 3", "h1")]), spMain()], [spBuf()],
          { n: "Length 0: the `[]` arm returns 0. The calls unwind: 7 + 0, 5 + 7, 3 + 12." }),
        S(21, [spMain()], [spBuf()], { o: "sum = 15" }),
        S(22, [f("main", [v("v", "Vec<i32>", "dropped")])], [spBuf("freed")]),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn sum(s: &[i32]) -> i32 {
    match s {
        [head, tail @ ..] => head + sum(tail),
    }
}

fn main() {
    let v = vec![3, 5, 7];
    println!("sum = {}", sum(&v));
}`,
      err: {
        kind: "compile", lines: [2],
        text: `error[E0004]: non-exhaustive patterns: \`&[]\` not covered
 --> src/main.rs:2:11
  |
2 |     match s {
  |           ^ pattern \`&[]\` not covered
  |
  = note: the matched value is of type \`&[i32]\`
help: ensure that all possible cases are being handled by adding a match arm with a wildcard pattern or an explicit pattern as shown
  |
3 ~         [head, tail @ ..] => head + sum(tail),
4 ~         &[] => todo!(),
  |`,
      },
      steps: [
        S(8, [spMain()], [spBuf()]),
        S(3, [spSum(0, 3, [v("head", "&i32", "ref", "→ 3", "h1"), v("tail", "&[i32]", "ref", "ptr +1 · len 2", "h1")]), spMain()], [spBuf()],
          { n: "`[head, tail @ ..]` matches any slice with at least one element." }),
        S(2, [f("sum", [v("s", "&[i32]", "bad", "len 0 · no arm")]), spSum(2, 1, [v("head", "&i32", "ref", "→ 7", "h1")]), spSum(1, 2, [v("head", "&i32", "ref", "→ 5", "h1")]), spSum(0, 3, [v("head", "&i32", "ref", "→ 3", "h1")]), spMain()], [spBuf()],
          { n: "Every recursion shortens the slice, so it reaches length 0, and no arm matches `&[]`. rustc sees this from the patterns alone and rejects the `match`: E0004. Add `[] => 0`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ option combinators */
const OC_HEAD = `use std::collections::HashMap;

struct User {
    email: Option<String>,
}
`;
const OC_MAIN = `
fn main() {
    let mut users = HashMap::new();
    users.insert(1, User { email: Some(String::from("ann@example.com")) });
    users.insert(2, User { email: None });
    println!("{}", domain(&users, 1).unwrap_or("none"));
    println!("{}", domain(&users, 2).unwrap_or("none"));
    println!("{:?}", domain(&users, 3).ok_or("no user"));
}`;
const OC_MATCH = OC_HEAD + `
fn domain(users: &HashMap<u32, User>, id: u32) -> Option<&str> {
    match users.get(&id) {
        Some(u) => match &u.email {
            Some(e) => match e.split_once('@') {
                Some((_, d)) => Some(d),
                None => None,
            },
            None => None,
        },
        None => None,
    }
}
` + OC_MAIN;
const OC_COMB = OC_HEAD + `
fn domain(users: &HashMap<u32, User>, id: u32) -> Option<&str> {
    users
        .get(&id)
        .and_then(|u| u.email.as_deref())
        .and_then(|e| e.split_once('@'))
        .map(|(_, d)| d)
}
` + OC_MAIN;
const OC_T1 = "1 → User { email: Some(●) }";
const OC_T2 = OC_T1 + " · 2 → User { email: None }";
const OC_HM = (val, s = "live") => hp("h1", "hash table", val, "HashMap<u32, User>", s, s === "live" ? "h2" : undefined);
const OC_HS = (s = "live") => hp("h2", "str", "\"ann@example.com\"", "15 bytes", s);
const OC_U = () => v("users", "HashMap<u32, User>", "own", null, "h1");
const OC_D = (id, vars) => f("domain", [v("users", "&HashMap", "ref", null, "@main.users"), v("id", "u32", "val", String(id)), ...vars]);
// main steps shared by both working variants; `L` maps main's lines
const OC_STEPS = (L, inside) => [
  S(L.new, [f("main", [v("users", "HashMap<u32, User>", "own", "empty")])], [],
    { n: "`HashMap::new()` doesn't allocate until the first insert." }),
  S(L.new + 1, [f("main", [OC_U()])], [OC_HM(OC_T1), OC_HS()],
    { n: "The table now holds user 1. Its `email` is a `String` header pointing to 15 bytes on the heap." }),
  S(L.new + 2, [f("main", [OC_U()])], [OC_HM(OC_T2), OC_HS()],
    { n: "User 2 has no email: `None`." }),
  ...inside[0],
  S(L.new + 3, [f("main", [OC_U()])], [OC_HM(OC_T2), OC_HS()],
    { o: "example.com", n: "`unwrap_or` takes the `Some` value. The `&str` was a slice of the email, so nothing was copied." }),
  ...inside[1],
  S(L.new + 4, [f("main", [OC_U()])], [OC_HM(OC_T2), OC_HS()],
    { o: "none", n: "`domain` returned `None`, so `unwrap_or` gives the default `\"none\"`." }),
  ...inside[2],
  S(L.new + 5, [f("main", [OC_U()])], [OC_HM(OC_T2), OC_HS()],
    { o: "Err(\"no user\")", n: "`ok_or` turns `Option` into `Result`: `Some(x)` becomes `Ok(x)`, `None` becomes `Err(\"no user\")`. Now `?` could pass it up." }),
  S(L.new + 6, [f("main", [v("users", "HashMap<u32, User>", "dropped")])], [OC_HM(OC_T2, "freed"), OC_HS("freed")],
    { n: "Dropping `users` drops every `User`, which frees the email buffer and then the table." }),
];

RF.lab({
  id: "option-combinators", cat: "patterns", title: "Option and Result combinators: map, and_then, ok_or",
  q: "`user.email` is an `Option<String>`. After `let len = user.email.map(|e| e.len());`, can you still print `user.email`?",
  opts: ["Yes: `map` only reads the value", "No: `map` takes the `Option` by value, so the `String` moved into the closure", "Yes, because `len` is a `usize` and `usize` is `Copy`"],
  ans: 1,
  why: "`Option::map` takes `self`, not `&self`. Calling it on `user.email` moves the `Option<String>` out of the struct, and the closure gets the `String` itself. The buffer is freed when the closure returns. `user.email.as_ref().map(..)` maps over an `Option<&String>` instead and leaves the original alone.",
  key: "`map`, `and_then` and `ok_or` consume the `Option`. Call `as_ref()` or `as_deref()` first when you only want to look inside.",
  explain: `<p>Looking up a user, then their email, then its domain is three steps that can each come back empty. Written with <code>match</code> (the <b>Nested match</b> variant) that's three levels of <code>Some(..) =&gt; .., None =&gt; None</code>. The combinators say the same thing in a chain:</p>
<ul><li><code>map(f)</code>: <code>Some(x)</code> becomes <code>Some(f(x))</code>, <code>None</code> stays <code>None</code>.</li><li><code>and_then(f)</code>: for a step that can itself fail, <code>f</code> returns an <code>Option</code>. Without it you'd get <code>Option&lt;Option&lt;T&gt;&gt;</code>.</li><li><code>unwrap_or(default)</code> ends the chain with a value, and <code>ok_or(err)</code> turns <code>None</code> into <code>Err(err)</code> so <code>?</code> can use it. <code>Result</code> has the same <code>map</code> and <code>and_then</code>, plus <code>map_err</code>.</li></ul>
<p>Each combinator takes <code>self</code> by value, like a <code>match</code> on the value in Matching moves the value. Inside <code>domain</code> that's fine: <code>users.get</code> already returns <code>Option&lt;&amp;User&gt;</code>, and <code>u.email.as_deref()</code> turns <code>&amp;Option&lt;String&gt;</code> into <code>Option&lt;&amp;str&gt;</code>. The result is a slice of the email's heap buffer: watch the arrow from <code>domain</code>'s values into the <code>"ann@example.com"</code> bytes.</p>
<p>The <b>Moves</b> variant calls <code>map</code> directly on <code>user.email</code>. The <code>String</code> moves into the closure and is freed there, so the next line reads a moved value: E0382. Use <code>user.email.as_ref().map(|e| e.len())</code> (gives <code>&amp;String</code>) or <code>as_deref()</code> (gives <code>&amp;str</code>).</p>`,
  variants: [
    {
      id: "match", name: "Nested match",
      code: OC_MATCH,
      steps: OC_STEPS({ new: 21 }, [
        [S(11, [f("main", [OC_U()]), OC_D(1, [v("u", "&User", "ref", null, "h1"), v("e", "&String", "ref", null, "h2"), v("d", "&str", "ref", "\"example.com\"", "h2")])], [OC_HM(OC_T2), OC_HS()],
          { n: "Three nested matches, each binding by reference: `u`, then `e`, then `d`, a slice after the `@`." })],
        [S(14, [f("main", [OC_U()]), OC_D(2, [v("u", "&User", "ref", null, "h1")])], [OC_HM(OC_T2), OC_HS()],
          { n: "User 2 exists but has no email. The middle `None` arm returns `None`." })],
        [S(16, [f("main", [OC_U()]), OC_D(3, [])], [OC_HM(OC_T2), OC_HS()],
          { n: "No user 3: the outer `None` arm." })],
      ]),
    },
    {
      id: "combinators", name: "Combinators",
      code: OC_COMB,
      steps: OC_STEPS({ new: 16 }, [
        [S(9, [f("main", [OC_U()]), OC_D(1, [v("get", "Option<&User>", "ref", "Some(●)", "h1")])], [OC_HM(OC_T2), OC_HS()],
          { n: "`get` returns `Option<&User>`: a reference into the table, not a copy." }),
         S(10, [f("main", [OC_U()]), OC_D(1, [v("email", "Option<&str>", "ref", "Some(●)", "h2")])], [OC_HM(OC_T2), OC_HS()],
          { n: "`as_deref` borrows the email as `Option<&str>`. Without it, `u.email` would be a move out of a borrowed `User`." }),
         S(12, [f("main", [OC_U()]), OC_D(1, [v("d", "Option<&str>", "ref", "Some(\"example.com\")", "h2")])], [OC_HM(OC_T2), OC_HS()],
          { n: "`split_once` gives `Some((\"ann\", \"example.com\"))` and `map` keeps the second half. Still a slice of the same 15 bytes." })],
        [S(10, [f("main", [OC_U()]), OC_D(2, [v("email", "Option<&str>", "val", "None")])], [OC_HM(OC_T2), OC_HS()],
          { n: "User 2's email is `None`. The next `and_then` and `map` don't call their closures, they pass `None` along." })],
        [S(9, [f("main", [OC_U()]), OC_D(3, [v("get", "Option<&User>", "val", "None")])], [OC_HM(OC_T2), OC_HS()],
          { n: "No user 3: `None` from the first step flows through the whole chain." })],
      ]),
    },
    {
      id: "moves", name: "Moves",
      code: `struct User {
    email: Option<String>,
}

fn main() {
    let user = User { email: Some(String::from("ann@example.com")) };
    let len = user.email.map(|e| e.len());
    println!("{len:?}");
    println!("{:?}", user.email);
}`,
      err: {
        kind: "compile", lines: [7, 9],
        text: `error[E0382]: borrow of moved value: \`user.email\`
 --> src/main.rs:9:22
  |
7 |     let len = user.email.map(|e| e.len());
  |                          ---------------- \`user.email\` moved due to this method call
8 |     println!("{len:?}");
9 |     println!("{:?}", user.email);
  |                      ^^^^^^^^^^ value borrowed here after move
  |
note: \`std::option::Option::<T>::map\` takes ownership of the receiver \`self\`, which moves \`user.email\``,
      },
      steps: [
        S(6, [f("main", [v("user", "User", "own", "User { email: Some(●) }", "h1")])], [hp("h1", "str", "\"ann@example.com\"", "15 bytes")],
          { n: "`user.email` owns the 15-byte buffer." }),
        S(7, [f("main", [v("user", "User", "moved", "User { email: <moved> }"), v("len", "Option<usize>", "val", "Some(15)")])], [hp("h1", "str", "\"ann@example.com\"", "15 bytes", "freed")],
          { n: "`map(self, ..)` moves the `Option` out of `user`. The closure owns `e`, returns its length and drops it, freeing the buffer." }),
        S(9, [f("main", [v("user", "User", "bad", "email moved", "h1"), v("len", "Option<usize>", "val", "Some(15)")])], [hp("h1", "str", "\"ann@example.com\"", "15 bytes", "freed")],
          { n: "Printing `user.email` would read a moved, freed value. With `.as_ref()` before `map`, the closure gets a `&String` and nothing moves." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ while let */
RF.lab({
  id: "while-let", cat: "patterns", title: "while let and matches!: looping until the pattern fails",
  q: "`stack` is `vec!['a', '7', 'Z']`. In what order does `while let Some(top) = stack.pop()` visit the items, and when does it stop?",
  opts: ["`a`, `7`, `Z`, then stops at the end of the Vec", "`Z`, `7`, `a`, then stops when `pop` returns `None`", "`Z`, `7`, `a`, then panics on the empty Vec"],
  ans: 1,
  why: "`pop` removes from the end, so the last item comes first. On an empty Vec it returns `None` instead of panicking. `None` doesn't match `Some(top)`, so the loop ends.",
  key: "`while let PAT = expr` re-evaluates `expr` each time and stops the first time it doesn't match. `matches!(x, PAT)` turns a pattern test into a `bool`.",
  explain: `<p><code>while let Some(top) = stack.pop() { … }</code> is short for a <code>loop</code> with a <code>match</code>: run the body when <code>pop</code> gives <code>Some(top)</code>, <code>break</code> on anything else. It is the natural way to drain a stack or a queue, and the Vec is borrowed only for the <code>pop</code> call, so the body could push more items.</p>
<p><code>matches!(value, PATTERN)</code> is a <code>match</code> that returns <code>true</code> or <code>false</code>. It accepts everything a <code>match</code> arm does: ranges like <code>'a'..='z'</code>, alternatives with <code>|</code>, and <code>if</code> guards.</p>
<p>The catch, shown in the <b>Surprise</b> variant: the second argument is a <b>pattern</b>, not a value. A plain lowercase name in a pattern doesn't compare against a variable, it binds a new one, and it matches everything. To compare with a variable, use <code>==</code> or a guard: <code>matches!(top, c if c == wanted)</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let mut stack = vec!['a', '7', 'Z'];
    while let Some(top) = stack.pop() {
        let letter = matches!(top, 'a'..='z' | 'A'..='Z');
        println!("{top}: letter = {letter}");
    }
    println!("stack is empty: {}", stack.is_empty());
}`,
      steps: [
        S(2, [f("main", [v("stack", "Vec<char>", "own", null, "h1")])], [hp("h1", "[char; 3]", "['a', '7', 'Z']", "len 3 · cap 3")],
          { n: "Three `char`s in a heap buffer. `pop` takes from the end." }),
        S(3, [f("main", [v("stack", "Vec<char>", "own", null, "h1"), v("top", "char", "val", "'Z'")])], [hp("h1", "[char; 3]", "['a', '7', _]", "len 2 · cap 3")],
          { n: "`pop` returns `Some('Z')`. It matches `Some(top)`, so `top` is `'Z'` and the body runs." }),
        S(4, [f("main", [v("stack", "Vec<char>", "own", null, "h1"), v("top", "char", "val", "'Z'"), v("letter", "bool", "val", "true")])], [hp("h1", "[char; 3]", "['a', '7', _]", "len 2 · cap 3")],
          { n: "`'Z'` is in `'A'..='Z'`, so `matches!` returns `true`." }),
        S(5, [f("main", [v("stack", "Vec<char>", "own", null, "h1"), v("top", "char", "val", "'Z'"), v("letter", "bool", "val", "true")])], [hp("h1", "[char; 3]", "['a', '7', _]", "len 2 · cap 3")],
          { o: "Z: letter = true" }),
        S(4, [f("main", [v("stack", "Vec<char>", "own", null, "h1"), v("top", "char", "val", "'7'"), v("letter", "bool", "val", "false")])], [hp("h1", "[char; 3]", "['a', _, _]", "len 1 · cap 3")],
          { n: "Next pass: `pop` gives `Some('7')`. A digit is in neither range, so `letter` is `false`." }),
        S(5, [f("main", [v("stack", "Vec<char>", "own", null, "h1"), v("top", "char", "val", "'7'"), v("letter", "bool", "val", "false")])], [hp("h1", "[char; 3]", "['a', _, _]", "len 1 · cap 3")],
          { o: "7: letter = false" }),
        S(5, [f("main", [v("stack", "Vec<char>", "own", null, "h1"), v("top", "char", "val", "'a'"), v("letter", "bool", "val", "true")])], [hp("h1", "[char; 3]", "[_, _, _]", "len 0 · cap 3")],
          { o: "a: letter = true", n: "Third pass: `'a'`. The Vec is now empty, but its buffer is kept: cap is still 3." }),
        S(3, [f("main", [v("stack", "Vec<char>", "own", null, "h1"), v("top", "char", "end", "no match")])], [hp("h1", "[char; 3]", "[_, _, _]", "len 0 · cap 3")],
          { n: "`pop` on an empty Vec returns `None`. `None` doesn't match `Some(top)`, so the loop ends. No panic, no index to get wrong." }),
        S(7, [f("main", [v("stack", "Vec<char>", "own", null, "h1")])], [hp("h1", "[char; 3]", "[_, _, _]", "len 0 · cap 3")],
          { o: "stack is empty: true" }),
        S(8, [f("main", [v("stack", "Vec<char>", "dropped")])], [hp("h1", "[char; 3]", "[_, _, _]", "len 0 · cap 3", "freed")]),
      ],
    },
    {
      id: "surprise", name: "Surprise",
      code: `fn main() {
    let wanted = '7';
    let mut stack = vec!['a', '7', 'Z'];
    while let Some(top) = stack.pop() {
        let hit = matches!(top, wanted);
        println!("{top}: hit = {hit}");
    }
}`,
      err: {
        kind: "warn", lines: [2, 5],
        text: `warning: unused variable: \`wanted\`
 --> src/main.rs:2:9
  |
2 |     let wanted = '7';
  |         ^^^^^^ help: if this is intentional, prefix it with an underscore: \`_wanted\`

warning: unused variable: \`wanted\`
 --> src/main.rs:5:33
  |
5 |         let hit = matches!(top, wanted);
  |                                 ^^^^^^ help: if this is intentional, prefix it with an underscore: \`_wanted\``,
      },
      steps: [
        S(3, [f("main", [v("wanted", "char", "val", "'7'"), v("stack", "Vec<char>", "own", null, "h1")])], [hp("h1", "[char; 3]", "['a', '7', 'Z']", "len 3 · cap 3")],
          { n: "The intent: report `hit = true` only for `'7'`." }),
        S(5, [f("main", [v("wanted", "char", "val", "'7'"), v("stack", "Vec<char>", "own", null, "h1"), v("top", "char", "val", "'Z'"), v("hit", "bool", "bad", "true")])], [hp("h1", "[char; 3]", "['a', '7', _]", "len 2 · cap 3")],
          { n: "`wanted` in a pattern is not the variable from line 2. It is a fresh binding that matches any `char`, so `hit` is `true` for `'Z'` too." }),
        S(6, [f("main", [v("wanted", "char", "val", "'7'"), v("stack", "Vec<char>", "own", null, "h1"), v("top", "char", "val", "'Z'"), v("hit", "bool", "bad", "true")])], [hp("h1", "[char; 3]", "['a', '7', _]", "len 2 · cap 3")],
          { o: "Z: hit = true" }),
        S(6, [f("main", [v("wanted", "char", "val", "'7'"), v("stack", "Vec<char>", "own", null, "h1"), v("top", "char", "val", "'7'"), v("hit", "bool", "val", "true")])], [hp("h1", "[char; 3]", "['a', _, _]", "len 1 · cap 3")],
          { o: "7: hit = true", n: "This one is right, but only by accident." }),
        S(6, [f("main", [v("wanted", "char", "val", "'7'"), v("stack", "Vec<char>", "own", null, "h1"), v("top", "char", "val", "'a'"), v("hit", "bool", "bad", "true")])], [hp("h1", "[char; 3]", "[_, _, _]", "len 0 · cap 3")],
          { o: "a: hit = true", n: "Every item is a hit. rustc warns that both `wanted`s are unused, which is the clue. Fix: `top == wanted` or `matches!(top, c if c == wanted)`." }),
        S(8, [f("main", [v("wanted", "char", "val", "'7'"), v("stack", "Vec<char>", "dropped")])], [hp("h1", "[char; 3]", "[_, _, _]", "len 0 · cap 3", "freed")]),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ enum-state-machine */
const ESM_TYPES = `#[derive(Debug)]
enum Door {
    Open,
    Closed,
    Locked { code: u32 },
}

enum Action {
    Open,
    Close,
    Lock(u32),
    Unlock(u32),
}

impl Door {
    fn next(self, action: Action) -> Door {
        match (self, action) {
            (Door::Open, Action::Close) => Door::Closed,
            (Door::Closed, Action::Open) => Door::Open,
            (Door::Closed, Action::Lock(code)) => Door::Locked { code },
            (Door::Locked { code }, Action::Unlock(guess)) if guess == code => Door::Closed,
            (state, _) => state,
        }
    }
}
`;
const ESM_L = "Locked { code: 42 }";
const esmMain = (door) => f("main", [v("door", "Door", "val", door)]);
const esmCall = (self, action) => [
  f("main", [v("door", "Door", "moved", "moved into next")]),
  f("Door::next", [v("self", "Door", "val", self), v("action", "Action", "val", action)]),
];

RF.lab({
  id: "enum-state-machine", cat: "patterns", title: "Enums as state machines: transitions that consume self",
  q: "`next(self, action)` takes the door by value. After `let locked = closed.next(...)`, can you still print `closed`?",
  opts: ["Yes, `next` only reads it", "No: `closed` was moved into `next`, and a new `Door` came back", "Yes, because `Door` is an enum"],
  ans: 1,
  why: "A `self` receiver (no `&`) takes ownership. The old state moves into `next`, the match takes it apart, and a new state is returned. `Door` isn't `Copy`, so the old binding can't be used afterwards. That's the point: nobody can keep acting on a stale state.",
  key: "Model states as enum variants and transitions as `fn next(self, ..) -> Self`. Matching on `(self, action)` lists every legal transition in one place.",
  explain: `<p>Each variant of <code>Door</code> is one state, and a variant can carry data only that state needs: only <code>Locked</code> has a <code>code</code>. <code>next</code> matches on the pair <code>(self, action)</code>, so each arm reads like a row of a transition table: "from <code>Closed</code>, on <code>Lock(code)</code>, go to <code>Locked { code }</code>".</p>
<p>Because <code>next</code> takes <code>self</code> by value, the caller gives up the old state and gets a new one back. <code>let door = door.next(...)</code> shadows the old name, so there is only ever one live door. The <b>Use old state</b> variant shows E0382 when you try to keep the old one.</p>
<p>The last arm <code>(state, _) =&gt; state</code> is a design choice: any move that isn't listed, like a wrong code, leaves the state unchanged. Watch the <code>Unlock(7)</code> step. If invalid moves should be errors, return <code>Result&lt;Door, Door&gt;</code> instead. For states checked at compile time with one type per state, see <i>PhantomData and typestate</i>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: ESM_TYPES + `
fn main() {
    let door = Door::Open;
    let door = door.next(Action::Close);
    let door = door.next(Action::Lock(42));
    println!("{door:?}");
    let door = door.next(Action::Unlock(7));
    println!("{door:?}");
    let door = door.next(Action::Unlock(42));
    let door = door.next(Action::Open);
    println!("{door:?}");
}`,
      steps: [
        S(28, [esmMain("Open")], [], { n: "The door starts `Open`. A `Door` is a small stack value: a tag, plus room for `code`." }),
        S(18, esmCall("Open", "Close"), [],
          { n: "`self` takes ownership: `main`'s `door` moves into `next`. The pair `(Open, Close)` matches the first arm." }),
        S(29, [esmMain("Closed")], [],
          { n: "A brand new `Closed` comes back. `let door = ...` shadows the old name, so only the new state is reachable." }),
        S(20, esmCall("Closed", "Lock(42)"), [],
          { n: "`(Closed, Lock(code))` matches and binds `code = 42`, which goes into the new variant." }),
        S(30, [esmMain(ESM_L)], []),
        S(31, [esmMain(ESM_L)], [], { o: ESM_L }),
        S(21, esmCall(ESM_L, "Unlock(7)"), [],
          { n: "The pattern fits, but the guard `7 == 42` is false, so this arm is skipped." }),
        S(22, esmCall(ESM_L, "Unlock(7)"), [],
          { n: "The catch-all arm binds the whole old state as `state` and hands it back unchanged." }),
        S(32, [esmMain(ESM_L)], [], { n: "Still locked. Same value, moved in and moved back out." }),
        S(33, [esmMain(ESM_L)], [], { o: ESM_L }),
        S(34, [esmMain("Closed")], [], { n: "`Unlock(42)`: the guard passes, back to `Closed`." }),
        S(35, [esmMain("Open")], [], { n: "`(Closed, Open)` matches the second arm." }),
        S(36, [esmMain("Open")], [], { o: "Open" }),
        S(37, [f("main", [v("door", "Door", "dropped")])], []),
      ],
    },
    {
      id: "broken", name: "Use old state",
      code: ESM_TYPES + `
fn main() {
    let closed = Door::Closed;
    let locked = closed.next(Action::Lock(42));
    println!("{closed:?} -> {locked:?}");
}`,
      err: {
        kind: "compile", lines: [30],
        text: `error[E0382]: borrow of moved value: \`closed\`
  --> src/main.rs:30:16
   |
28 |     let closed = Door::Closed;
   |         ------ move occurs because \`closed\` has type \`Door\`, which does not implement the \`Copy\` trait
29 |     let locked = closed.next(Action::Lock(42));
   |                         ---------------------- \`closed\` moved due to this method call
30 |     println!("{closed:?} -> {locked:?}");
   |                ^^^^^^ value borrowed here after move`,
      },
      steps: [
        S(28, [f("main", [v("closed", "Door", "val", "Closed")])], []),
        S(20, [f("main", [v("closed", "Door", "moved", "moved into next")]), f("Door::next", [v("self", "Door", "val", "Closed"), v("action", "Action", "val", "Lock(42)")])], [],
          { n: "`next(self, ..)` takes the door by value. `closed` is moved in." }),
        S(29, [f("main", [v("closed", "Door", "moved", "moved into next"), v("locked", "Door", "val", ESM_L)])], [],
          { n: "The returned state lands in `locked`. `closed` is still moved-from: `next` consumed it." }),
        S(30, [f("main", [v("closed", "Door", "bad", "used after move"), v("locked", "Door", "val", ESM_L)])], [],
          { n: "Printing `closed` would read a state that no longer exists. Error E0382. Use the returned value, or shadow: `let door = door.next(..)`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ main-result */
const MR_CODE = (second) => `use std::num::ParseIntError;

fn parse_port(s: &str) -> Result<u16, ParseIntError> {
    let port: u16 = s.trim().parse()?;
    Ok(port)
}

fn main() -> Result<(), ParseIntError> {
    let port = parse_port(" 8080 ")?;
    println!("port = {port}");
    let next = parse_port("${second}")?;
    println!("next = {next}");
    Ok(())
}`;
const MR_ERR = "Err(ParseIntError { kind: InvalidDigit })";

RF.lab({
  id: "main-result", cat: "patterns", title: "main can return Result: ? all the way up",
  q: "`main` is declared `fn main() -> Result<(), ParseIntError>`. If it returns `Err(e)`, what happens?",
  opts: ["It panics: exit code 101 and the usual `thread 'main' panicked` message", "It prints `Error: ` plus `e`'s **Debug** form to stderr and exits with code 1", "It prints `e`'s **Display** message to stdout and exits with code 0"],
  ans: 1,
  why: "`main` may return any type that implements the `Termination` trait. For `Result<(), E: Debug>`, `Ok(())` means exit code 0, and `Err(e)` is reported as `Error: {e:?}` on stderr with exit code 1. It's a normal return, not a panic, so there is no panic message and no 101.",
  key: "`fn main() -> Result<(), E>` lets `?` reach the top: an `Err` prints `Error: ` + Debug to stderr and exits with 1.",
  explain: `<p>Normally <code>?</code> can't be used in <code>main</code>, because <code>main</code> returns <code>()</code> and <code>?</code> needs a function that returns a <code>Result</code>. Give <code>main</code> a return type of <code>Result&lt;(), E&gt;</code> and <code>?</code> works there too: the first error ends <code>main</code> by returning it.</p>
<ul><li>The runtime code that calls <code>main</code> passes its return value to <code>Termination::report</code>.</li><li><code>Ok(())</code> becomes exit code 0. <code>Err(e)</code> prints <code>Error: </code> followed by <code>e</code>'s <b>Debug</b> output to stderr, then exits with code 1.</li><li>That is why <code>E</code> must implement <code>Debug</code>, not <code>Display</code>. <code>Box&lt;dyn Error&gt;</code> (see <b>Box&lt;dyn Error&gt;</b>) works too.</li></ul>
<p>Debug output is meant for programmers: you get <code>ParseIntError { kind: InvalidDigit }</code>, not the friendlier Display text <code>invalid digit found in string</code>. For user-facing messages, handle the error yourself with <code>match</code> or <code>if let Err(e)</code>, print it with <code>{e}</code>, and call <code>std::process::exit</code> or return <code>std::process::ExitCode::FAILURE</code> (which also implements <code>Termination</code>).</p>`,
  variants: [
    {
      id: "works", name: "Both parse",
      code: MR_CODE("8081"),
      steps: [
        S(9, [f("main", [v("port", "u16", "uninit")])], [],
          { n: "`main` returns `Result<(), ParseIntError>`, so `?` is allowed inside it, just like in `parse_port`." }),
        S(4, [f("parse_port", [v("s", "&str", "ref", '" 8080 "'), v("port", "u16", "uninit")]), f("main", [v("port", "u16", "uninit")])], [],
          { n: "`trim` gives `\"8080\"`, `parse` gives `Ok(8080)`, and `?` unwraps it." }),
        S(5, [f("parse_port", [v("s", "&str", "ref", '" 8080 "'), v("port", "u16", "val", "8080")]), f("main", [v("port", "u16", "uninit")])], []),
        S(10, [f("main", [v("port", "u16", "val", "8080")])], [],
          { o: "port = 8080", n: "Back in `main`, the `?` on line 9 unwrapped `Ok(8080)`." }),
        S(12, [f("main", [v("port", "u16", "val", "8080"), v("next", "u16", "val", "8081")])], [],
          { o: "next = 8081" }),
        S(13, [f("main", [v("port", "u16", "val", "8080"), v("next", "u16", "val", "8081")]), f("std runtime", [v("result", "Result<(), ParseIntError>", "val", "Ok(())")])], [],
          { n: "`main` returns `Ok(())` to the runtime code that called it. `Termination::report` turns `Ok(())` into exit code 0." }),
      ],
    },
    {
      id: "err", name: "Second parse fails",
      code: MR_CODE("80x1"),
      err: {
        kind: "note", status: "EXITED 1 · main returned Err", lines: [11],
        text: `stderr: Error: ParseIntError { kind: InvalidDigit }
exit status: 1
note: no panic. main returned Err(..), and the runtime printed it with {:?}, not {}.`,
      },
      steps: [
        S(9, [f("main", [v("port", "u16", "uninit")])], []),
        S(10, [f("main", [v("port", "u16", "val", "8080")])], [],
          { o: "port = 8080", n: "The first parse works exactly as before." }),
        S(4, [f("parse_port", [v("s", "&str", "ref", '"80x1"'), v("port", "u16", "uninit")]), f("main", [v("port", "u16", "val", "8080")])], [],
          { n: "`parse` stops at `x` and returns `" + MR_ERR + "`. The `?` returns that `Err` from `parse_port` right away: line 5 never runs." }),
        S(11, [f("main", [v("port", "u16", "val", "8080"), v("next", "u16", "uninit")])], [],
          { n: "The `?` in `main` sees the `Err` and returns it from `main` itself. `next` is never assigned, and line 12 never prints." }),
        S(14, [f("main", [v("port", "u16", "dropped")], { st: "done" }), f("std runtime", [v("result", "Result<(), ParseIntError>", "val", MR_ERR)])], [],
          { n: "`Termination::report` gets the `Err`. It writes `Error: ParseIntError { kind: InvalidDigit }` to **stderr** using Debug, then the process exits with code 1. Stdout only has the first line. Shell scripts and CI see the failure through the exit code." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ error-source */
const esHead = `use std::error::Error;
use std::fmt;
use std::num::ParseIntError;

#[derive(Debug)]
enum ConfigError {
    BadPort(ParseIntError),
}

impl fmt::Display for ConfigError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ConfigError::BadPort(_) => write!(f, "bad port in config"),
        }
    }
}
`;
const esTail = `
fn read_port(s: &str) -> Result<u16, ConfigError> {
    s.parse().map_err(ConfigError::BadPort)
}

fn main() {
    let err = read_port("80x").unwrap_err();
    println!("error: {err}");
    let mut cur: &dyn Error = &err;
    while let Some(e) = cur.source() {
        println!("caused by: {e}");
        cur = e;
    }
}`;
const esErr = (s = "own") => v("err", "ConfigError", s, "BadPort(ParseIntError { kind: InvalidDigit })");
const esCur = (val, s = "ref") => v("cur", "&dyn Error", s, val, "@err");
const esE = (s = "ref") => v("e", "&dyn Error", s, "● → err.0 · vtable ParseIntError", "@err");
const esRead = (main) => [f("read_port", [v("s", "&str", "ref", '"80x"')]), f("main", main, { st: "wait" })];

RF.lab({
  id: "error-source", cat: "patterns", title: "Error chains: wrapping an error and source()",
  q: "`ConfigError::BadPort` wraps a `ParseIntError`. Its `Display` prints only `bad port in config`. How can the caller still print the inner message, `invalid digit found in string`?",
  opts: ["It can't: once wrapped, the inner error is gone", "Through `Error::source()`, which returns a reference to the wrapped error", "`Display` automatically appends the inner error after a colon"],
  ans: 1,
  why: "Wrapping moves the `ParseIntError` into the enum variant, where it stays. `source()` hands out a `&dyn Error` pointing at that field, and the caller can ask that error for *its* source, and so on. Each layer's `Display` describes only itself.",
  key: "Wrap the cause inside your error and return it from `source()`. Callers walk the chain with `while let Some(e) = cur.source()`.",
  explain: `<p>An error usually has a cause: the config is bad <i>because</i> the port isn't a number. Rust keeps the two apart. Your error owns the cause (here inside <code>ConfigError::BadPort</code>), its <code>Display</code> says what went wrong at <b>this</b> level, and <code>Error::source()</code> returns <code>Some(&amp;inner)</code> so the next level can be found.</p>
<ul><li>No heap is involved. The <code>ParseIntError</code> is moved into the enum, which sits on <code>main</code>'s stack. <code>source()</code> only borrows it.</li><li><code>source()</code> returns <code>Option&lt;&amp;(dyn Error + 'static)&gt;</code>. Writing <code>Some(inner)</code> coerces <code>&amp;ParseIntError</code> into that fat pointer.</li><li>The walk stops when some error returns <code>None</code>. <code>ParseIntError</code> has no cause, so the chain is two links long.</li></ul>
<p>Convention: don't print the cause in <code>Display</code> as well, or reports that walk the chain show it twice. This complements <b>How ? converts errors: From</b> (getting into the wrapper) and <b>Box&lt;dyn Error&gt;: one error type for many</b> (erasing the type).</p>
<p>The <b>No source()</b> variant leaves <code>impl Error</code> empty. It still compiles, because <code>source()</code> has a default that returns <code>None</code>. The cause is still stored, but nobody can reach it through <code>dyn Error</code>, and the report loses it.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `${esHead}
impl Error for ConfigError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        match self {
            ConfigError::BadPort(inner) => Some(inner),
        }
    }
}
${esTail}`,
      steps: [
        S(27, esRead([v("err", "ConfigError", "uninit")]), [],
          { n: "`\"80x\".parse::<u16>()` fails with a `ParseIntError`, a 1-byte value. `map_err(ConfigError::BadPort)` moves it into the `BadPort` variant. Nothing is boxed: the enum has a fixed size and simply contains the inner error." }),
        S(31, [f("main", [esErr()])], [],
          { n: "`unwrap_err` takes the `ConfigError` out of the `Err`. `err` owns it, and so it owns the `ParseIntError` inside it too." }),
        S(32, [f("main", [esErr()])], [],
          { o: "error: bad port in config", n: "`Display` describes only the top layer. It ignores the field (`BadPort(_)`) on purpose: the cause is reported separately." }),
        S(33, [f("main", [esErr(), esCur("● → err · vtable ConfigError")])], [],
          { n: "`cur` is a `&dyn Error`: a fat pointer to `err` plus the vtable for `ConfigError`'s `Error` methods." }),
        S(34, [f("main", [esErr(), esCur("● → err · vtable ConfigError"), esE()])], [],
          { n: "`cur.source()` runs your `source()`. It returns `Some(inner)`: a reference to the field inside `err`, with `ParseIntError`'s vtable. The error is borrowed, not moved, and `err` still owns it." }),
        S(35, [f("main", [esErr(), esCur("● → err · vtable ConfigError"), esE()])], [],
          { o: "caused by: invalid digit found in string", n: "`{e}` calls `ParseIntError`'s `Display` through the vtable." }),
        S(36, [f("main", [esErr(), esCur("● → err.0 · vtable ParseIntError"), esE("end")])], [],
          { n: "Step down one link: `cur` now points at the inner error." }),
        S(34, [f("main", [esErr(), esCur("● → err.0 · vtable ParseIntError")])], [],
          { n: "`ParseIntError` doesn't override `source()`, so it returns `None`. `while let` stops: the chain had two links." }),
        S(38, [f("main", [esErr("dropped"), esCur("● → err.0", "end")])], [],
          { n: "`err` is dropped, and the `ParseIntError` inside it goes with it. The references ended earlier, so nothing points at freed data." }),
      ],
    },
    {
      id: "no-source", name: "No source()",
      code: `${esHead}
impl Error for ConfigError {}
${esTail}`,
      err: {
        kind: "note", lines: [18],
        text: `warning: field \`0\` is never read
 --> src/main.rs:7:13
  |
7 |     BadPort(ParseIntError),
  |     ------- ^^^^^^^^^^^^^
  |     |
  |     field in this variant

note: it compiles and runs, but prints only "error: bad port in config".
The default source() returns None, so "invalid digit found in string" never reaches the report.`,
      },
      steps: [
        S(21, esRead([v("err", "ConfigError", "uninit")]), [],
          { n: "Same as before: the `ParseIntError` is moved into `BadPort`." }),
        S(25, [f("main", [esErr()])], [],
          { n: "`err` still contains the cause. The data isn't lost yet." }),
        S(26, [f("main", [esErr()])], [],
          { o: "error: bad port in config" }),
        S(27, [f("main", [esErr(), esCur("● → err · vtable ConfigError")])], []),
        S(28, [f("main", [esErr(), esCur("● → err · vtable ConfigError")])], [],
          { n: "`impl Error for ConfigError {}` uses the default `source()`, which returns `None`. The loop body never runs. The inner error sits in `err`, but `dyn Error` offers no way to reach it." }),
        S(32, [f("main", [esErr("dropped"), esCur("● → err", "end")])], [],
          { n: "The report ends after one line, and the useful detail (the digit was invalid) is dropped unseen. rustc's only hint is the warning that field `0` is never read." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ transpose */
const TP_ORT = "Option<Result<u16, ParseIntError>>";
const tpMain = (vars = []) => f("main", vars);
const tpPort = (raw, vars = []) => f("port", [v("raw", "Option<&str>", "val", raw), ...vars]);
const tpA = v("a", "Result<Option<u16>, _>", "val", "Ok(Some(8080))");
const tpB = v("b", "Result<Option<u16>, _>", "val", "Ok(None)");
const tpN = v("nested", "Option<Option<u16>>", "val", "Some(None)");
const tpBoth = v("both", "Option<Option<u16>>", "val", "Some(Some(443))");

RF.lab({
  id: "transpose", cat: "patterns", title: "Option<Result> and Result<Option>: transpose and flatten",
  q: "`raw.map(str::parse::<u16>)` gives an `Option<Result<u16, ParseIntError>>`. Inside a function that returns `Result<Option<u16>, ParseIntError>`, what does `.transpose()?` do with `raw = None`?",
  opts: ["It returns early with an error, because there is no number", "It gives `None`: `transpose` turns `None` into `Ok(None)`, and `?` unwraps the `Ok`", "It panics, because `?` can't handle a missing value"],
  ans: 1,
  why: "`transpose` swaps the two layers: `None` becomes `Ok(None)`, `Some(Ok(x))` becomes `Ok(Some(x))` and `Some(Err(e))` becomes `Err(e)`. Now the outer type is a `Result`, so `?` works: it returns early only for the `Err` case and hands back the `Option` otherwise.",
  key: "`transpose` swaps `Option<Result<T, E>>` and `Result<Option<T>, E>`, so `?` can deal with the error while the `Option` stays. `flatten` turns `Option<Option<T>>` into `Option<T>`.",
  explain: `<p>An optional setting that has to be parsed gives you two layers at once: the setting may be missing (<code>Option</code>) and, if it is there, the parse may fail (<code>Result</code>). <code>raw.map(str::parse::&lt;u16&gt;)</code> produces <code>Option&lt;Result&lt;u16, ParseIntError&gt;&gt;</code>, and <code>?</code> can't see through the outer <code>Option</code> to the error inside.</p>
<p><code>transpose()</code> swaps the layers without losing anything:</p>
<ul><li><code>None</code> becomes <code>Ok(None)</code>: missing is fine.</li><li><code>Some(Ok(8080))</code> becomes <code>Ok(Some(8080))</code>.</li><li><code>Some(Err(e))</code> becomes <code>Err(e)</code>: a bad value is an error.</li></ul>
<p>After that, <code>?</code> returns the error early and leaves you an <code>Option&lt;u16&gt;</code>. <code>Result::transpose</code> goes the other way. For two <code>Option</code> layers, <code>flatten()</code> merges them: <code>Some(Some(x))</code> is <code>Some(x)</code>, and both <code>Some(None)</code> and <code>None</code> are <code>None</code>. (For chaining single-layer steps, see Option and Result combinators.)</p>
<p>The <b>? on Option</b> variant tries <code>?</code> straight on the <code>Option&lt;Result&lt;..&gt;&gt;</code>. In a function that returns <code>Result</code>, <code>?</code> only accepts a <code>Result</code>, so rustc stops with E0277.</p>`,
  variants: [
    {
      id: "works", name: "transpose",
      code: `use std::num::ParseIntError;

fn port(raw: Option<&str>) -> Result<Option<u16>, ParseIntError> {
    let parsed = raw.map(str::parse::<u16>);
    let port = parsed.transpose()?;
    Ok(port)
}

fn main() {
    let a = port(Some("8080"));
    println!("Some(\\"8080\\") -> {a:?}");
    let b = port(None);
    println!("None -> {b:?}");
    match port(Some("http")) {
        Ok(p) => println!("port {p:?}"),
        Err(e) => println!("Some(\\"http\\") -> error: {e}"),
    }
    let nested: Option<Option<u16>> = Some(None);
    println!("Some(None).flatten() = {:?}", nested.flatten());
    let both: Option<Option<u16>> = Some(Some(443));
    println!("Some(Some(443)).flatten() = {:?}", both.flatten());
}`,
      steps: [
        S(10, [tpMain(), tpPort("Some(\"8080\")")], [],
          { n: "First call: the setting is there and is a valid number." }),
        S(4, [tpMain(), tpPort("Some(\"8080\")", [v("parsed", TP_ORT, "val", "Some(Ok(8080))")])], [],
          { n: "`map` runs the parse inside the `Some`. Two layers now: `Option` outside, `Result` inside. A `?` here would see the `Option`, not the error." }),
        S(5, [tpMain(), tpPort("Some(\"8080\")", [v("parsed", TP_ORT, "moved", "moved into transpose"), v("port", "Option<u16>", "val", "Some(8080)")])], [],
          { n: "`transpose` swaps the layers: `Some(Ok(8080))` becomes `Ok(Some(8080))`. `?` takes the `Ok` off and leaves `Some(8080)`." }),
        S(11, [tpMain([tpA])], [], { o: "Some(\"8080\") -> Ok(Some(8080))" }),
        S(4, [tpMain([tpA]), tpPort("None", [v("parsed", TP_ORT, "val", "None")])], [],
          { n: "Second call: no setting. `map` on `None` doesn't call the parser, so `parsed` is plain `None`." }),
        S(5, [tpMain([tpA]), tpPort("None", [v("parsed", TP_ORT, "moved", "moved into transpose"), v("port", "Option<u16>", "val", "None")])], [],
          { n: "`None` becomes `Ok(None)`. Missing is not an error, so `?` passes and `port` is `None`." }),
        S(13, [tpMain([tpA, tpB])], [], { o: "None -> Ok(None)" }),
        S(4, [tpMain([tpA, tpB]), tpPort("Some(\"http\")", [v("parsed", TP_ORT, "val", "Some(Err(InvalidDigit))")])], [],
          { n: "Third call: the setting is there but `\"http\"` isn't a number. The error sits inside the `Some`." }),
        S(5, [tpMain([tpA, tpB]), tpPort("Some(\"http\")", [v("parsed", TP_ORT, "moved", "moved into transpose"), v("port", "Option<u16>", "uninit", "never assigned")])], [],
          { n: "`Some(Err(e))` becomes `Err(e)`. `?` returns it from `port` right away: line 6 never runs." }),
        S(16, [tpMain([tpA, tpB, v("e", "ParseIntError", "own", "InvalidDigit")])], [],
          { o: "Some(\"http\") -> error: invalid digit found in string", n: "The caller gets the parse error, not a silent `None`." }),
        S(18, [tpMain([tpA, tpB, tpN])], [],
          { n: "Two `Option` layers. The outer one says \"there is an entry\", the inner one says \"but it has no value\"." }),
        S(19, [tpMain([tpA, tpB, tpN])], [],
          { o: "Some(None).flatten() = None", n: "`flatten` keeps a value only when both layers are `Some`. `Some(None)` collapses to `None`. `Option<Option<u16>>` is `Copy`, so `flatten` took a copy and `nested` is still usable." }),
        S(20, [tpMain([tpA, tpB, tpN, tpBoth])], []),
        S(21, [tpMain([tpA, tpB, tpN, tpBoth])], [],
          { o: "Some(Some(443)).flatten() = Some(443)" }),
        S(22, [tpMain([v("a", "Result<Option<u16>, _>", "dropped"), v("b", "Result<Option<u16>, _>", "dropped"), v("nested", "Option<Option<u16>>", "dropped"), v("both", "Option<Option<u16>>", "dropped")])], []),
      ],
    },
    {
      id: "question", name: "? on Option",
      code: `use std::num::ParseIntError;

fn port(raw: Option<&str>) -> Result<Option<u16>, ParseIntError> {
    let port = raw.map(str::parse::<u16>)?;
    Ok(port)
}

fn main() {
    println!("{:?}", port(Some("8080")));
}`,
      err: {
        kind: "compile", lines: [4, 5],
        text: `error[E0277]: the \`?\` operator can only be used on \`Result\`s, not \`Option\`s, in a function that returns \`Result\`
 --> src/main.rs:4:42
  |
3 | fn port(raw: Option<&str>) -> Result<Option<u16>, ParseIntError> {
  | ---------------------------------------------------------------- this function returns a \`Result\`
4 |     let port = raw.map(str::parse::<u16>)?;
  |                                          ^ use \`.ok_or(...)?\` to provide an error compatible with \`Result<Option<u16>, ParseIntError>\`

error[E0308]: mismatched types
 --> src/main.rs:5:8
  |
5 |     Ok(port)
  |     -- ^^^^ expected \`Option<u16>\`, found \`Result<u16, ParseIntError>\`
  |     |
  |     arguments to this enum variant are incorrect`,
      },
      steps: [
        S(4, [f("main", []), tpPort("Some(\"8080\")", [v("port", "?", "bad", "? on Option<Result<u16, _>>")])], [],
          { n: "`?` looks at the outer type, `Option`. In a function returning `Result`, `?` on an `Option` has no error to return: E0277. rustc suggests `ok_or`, but that would turn a missing setting into an error. Here `.transpose()?` is what you want." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ expr-tree */
const etCode = (body) => `enum Expr {
    Num(i64),
    Add(Box<Expr>, Box<Expr>),
    Mul(Box<Expr>, Box<Expr>),
    Neg(Box<Expr>),
}

use Expr::*;

fn eval(e: &Expr) -> i64 {
${body}
}

fn main() {
    // (2 + 3) * -4
    let e = Mul(
        Box::new(Add(Box::new(Num(2)), Box::new(Num(3)))),
        Box::new(Neg(Box::new(Num(4)))),
    );
    println!("result = {}", eval(&e));
}`;
const etHeap = (s = "live") => [
  hp("h1", "Box<Expr>", "Num(2)", "leaf", s),
  hp("h2", "Box<Expr>", "Num(3)", "leaf", s),
  hp("h3", "Box<Expr>", "Add(·, ·)", "two boxes", s, "h1 h2"),
  hp("h4", "Box<Expr>", "Num(4)", "leaf", s),
  hp("h5", "Box<Expr>", "Neg(·)", "one box", s, "h4"),
];
const etE = (s = "own") => v("e", "Expr", s, "Mul(·, ·) · tag + 2 box pointers", s === "own" ? "h3 h5" : undefined);
const etMain = (l) => f("main", [etE()], { l });
const etEv = (to, extra = [], l) => f("eval", [v("e", "&Expr", "ref", null, to), ...extra], l ? { l } : {});
const etMulV = [v("a", "&Box<Expr>", "ref", null, "h3"), v("b", "&Box<Expr>", "ref", null, "h5")];
const etAddV = [v("a", "&Box<Expr>", "ref", null, "h1"), v("b", "&Box<Expr>", "ref", null, "h2")];
const etNegV = [v("a", "&Box<Expr>", "ref", null, "h4")];

RF.lab({
  id: "expr-tree", cat: "patterns", title: "A recursive enum: evaluating an expression tree",
  q: "`eval` matches on `&Expr` and calls itself for each child. While it evaluates the `Num(4)` inside `(2 + 3) * -4`, how many `eval` frames are on the stack?",
  opts: ["1: each call returns before the next starts", "3: one per level of the tree, from the root `Mul` down to `Num(4)`", "5: one per node in the tree"],
  ans: 1,
  why: "Each `eval` call waits for the calls on its children. Evaluating `Num(4)` happens inside `eval(Neg)`, which is inside `eval(Mul)`. That's 3 frames: one per level on the path from the root. The `Add` subtree's frames already returned, so the stack depth follows the tree's depth, not its size.",
  key: "Recursive data, recursive function: one `match` arm per variant, one call per child. Matching on `&Expr` borrows the children, so the tree is never taken apart.",
  explain: `<p>An expression like <code>(2 + 3) * -4</code> is a tree. Each operator node owns its children through a <code>Box</code>, because an <code>Expr</code> can't contain another <code>Expr</code> directly (see <b>Box and recursive types</b>). In the Memory view, <code>e</code> on the stack is the root <code>Mul</code>, and the other five nodes are heap boxes.</p>
<p><code>eval</code> mirrors the type: one arm per variant, and one recursive call per child. Because <code>e</code> is a <code>&amp;Expr</code>, match ergonomics bind <code>a</code> and <code>b</code> as <code>&amp;Box&lt;Expr&gt;</code>. Passing <code>a</code> to <code>eval</code>, which wants <code>&amp;Expr</code>, works by deref coercion: the compiler writes <code>&amp;**a</code> for you (one <code>*</code> through the reference, one through the <code>Box</code>).</p>
<p>Watch the call stack: it grows to 4 frames (<code>main</code> plus 3 <code>eval</code>s) at the deepest leaves, then shrinks as results flow back up. A very deep tree can overflow the stack this way; a balanced tree with a million nodes is only about 20 levels deep.</p>
<p>The <b>Broken</b> variant writes <code>match *e</code>. Now the patterns bind by value, which would move the <code>Box</code>es out of a tree that <code>eval</code> only borrows: error E0507. Matching on <code>e</code> (the reference) is the fix.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: etCode(`    match e {
        Num(n) => *n,
        Add(a, b) => eval(a) + eval(b),
        Mul(a, b) => eval(a) * eval(b),
        Neg(a) => -eval(a),
    }`),
      steps: [
        S(22, [f("main", [v("e", "Expr", "uninit", "being built")])], etHeap().slice(0, 3),
          { n: "Arguments are built first, innermost out: `Num(2)` and `Num(3)` are boxed, then the `Add` node that owns both boxes." }),
        S(23, [f("main", [v("e", "Expr", "uninit", "being built")])], etHeap(),
          { n: "Then `Num(4)` and the `Neg` node that owns it." }),
        S(21, [f("main", [etE()])], etHeap(),
          { n: "The root `Mul` lives in `e` on the stack: a tag plus two box pointers. `e` owns the whole tree." }),
        S(14, [etEv("@main.e", etMulV), etMain(25)], etHeap(),
          { n: "`eval(&e)`: `e` is a reference, so `Mul(a, b)` binds `a` and `b` as `&Box<Expr>`. Nothing moves. `eval(a)` turns `&Box<Expr>` into `&Expr` by deref coercion (`&**a`)." }),
        S(13, [etEv("h3", etAddV), etEv("@main.e", etMulV, 14), etMain(25)], etHeap(),
          { n: "A new `eval` frame for the `Add` node. The `Mul` frame waits at line 14 for its left result." }),
        S(12, [etEv("h1", [v("n", "&i64", "ref", null, "h1")]), etEv("h3", etAddV, 13), etEv("@main.e", etMulV, 14), etMain(25)], etHeap(),
          { n: "A leaf: `Num(n)` with `n: &i64`, so `*n` copies out 2. No more recursion: this frame returns 2." }),
        S(12, [etEv("h2", [v("n", "&i64", "ref", null, "h2")]), etEv("h3", etAddV, 13), etEv("@main.e", etMulV, 14), etMain(25)], etHeap(),
          { n: "The first leaf's frame is gone. Now `eval(b)` for `Num(3)` reuses the same depth and returns 3." }),
        S(13, [etEv("h3", etAddV), etEv("@main.e", etMulV, 14), etMain(25)], etHeap(),
          { n: "Back in the `Add` frame: 2 + 3 = 5. It returns 5 to the `Mul` frame." }),
        S(15, [etEv("h5", etNegV), etEv("@main.e", etMulV, 14), etMain(25)], etHeap(),
          { n: "The `Mul` frame now evaluates its right child, the `Neg` node." }),
        S(12, [etEv("h4", [v("n", "&i64", "ref", null, "h4")]), etEv("h5", etNegV, 15), etEv("@main.e", etMulV, 14), etMain(25)], etHeap(),
          { n: "Deepest point: `main` plus 3 `eval` frames, one per level from the root to this leaf. Returns 4." }),
        S(15, [etEv("h5", etNegV), etEv("@main.e", etMulV, 14), etMain(25)], etHeap(),
          { n: "`-eval(a)` = -4." }),
        S(14, [etEv("@main.e", etMulV), etMain(25)], etHeap(),
          { n: "Both children are done: 5 * -4 = -20. The tree was only borrowed, so it's unchanged." }),
        S(25, [etMain()], etHeap(), { o: "result = -20" }),
        S(26, [f("main", [etE("dropped")])], etHeap("freed"),
          { n: "Dropping `e` drops each `Box` field, and each box drops its own children before freeing itself. All five allocations are freed." }),
      ],
    },
    {
      id: "broken", name: "Broken: match *e",
      code: etCode(`    match *e {
        Num(n) => n,
        Add(a, b) => eval(&a) + eval(&b),
        Mul(a, b) => eval(&a) * eval(&b),
        Neg(a) => -eval(&a),
    }`),
      err: {
        kind: "compile", lines: [11, 13],
        text: `error[E0507]: cannot move out of \`e\` as enum variant \`Add\` which is behind a shared reference
  --> src/main.rs:11:11
   |
11 |     match *e {
   |           ^^
12 |         Num(n) => n,
13 |         Add(a, b) => eval(&a) + eval(&b),
   |             -  - ...and here
   |             |
   |             data moved here
14 |         Mul(a, b) => eval(&a) * eval(&b),
   |             -  - ...and here
   |             |
   |             ...and here
15 |         Neg(a) => -eval(&a),
   |             - ...and here
   |
   = note: move occurs because these variables have types that don't implement the \`Copy\` trait
help: consider removing the dereference here
   |
11 -     match *e {
11 +     match e {
   |`,
      },
      steps: [
        S(11, [etEv("@main.e"), etMain(25)], etHeap(),
          { n: "`*e` is the `Expr` itself, a place behind a shared reference. Matching on it with plain patterns makes the bindings by-value." }),
        S(12, [etEv("@main.e"), etMain(25)], etHeap(),
          { n: "`Num(n)` is fine: `i64` is `Copy`, so `n` is a copy." }),
        S(14, [etEv("@main.e", [v("a", "Box<Expr>", "bad", "moved out of *e?", "h3"), v("b", "Box<Expr>", "bad", "moved out of *e?", "h5")]), f("main", [v("e", "Expr", "bad", "boxes taken by eval?", "h3 h5")], { l: 25 })], etHeap(),
          { n: "For `Mul(a, b)`, `a` and `b` would be `Box<Expr>`: they'd *move* the boxes out of `main`'s `e`. `eval` only borrows `e`, so it may not take anything out of it. rustc reports E0507 once, listing every binding that would move." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ refutable vs irrefutable patterns */
const rpMain = (extra = []) => f("main", [v("a", "i32", "val", "3"), v("b", "i32", "val", "4"), ...extra]);
RF.lab({
  id: "refutable-patterns", cat: "patterns", title: "Refutable vs irrefutable patterns: where each one is allowed",
  q: "`opt` is an `Option<i32>`. Does `let Some(x) = opt;` compile?",
  opts: ["Yes, and it panics at runtime if `opt` is `None`", "No: a plain `let` needs a pattern that always matches, and `Some(x)` can fail", "Yes, and `x` is left uninitialized when `opt` is `None`"],
  ans: 1,
  why: "`Some(x)` is a refutable pattern: it fails for `None`. A plain `let` has nowhere to go when the pattern fails, so rustc rejects it with E0005 instead of inserting a hidden panic. Use `if let`, `match` or `let ... else`, which all say what happens on `None`.",
  key: "`let` and function parameters take only patterns that can't fail. `if let`, `while let`, `match` and `let ... else` take patterns that can, because each has a place to go when they don't match.",
  explain: `<p>A pattern is <b>irrefutable</b> if it matches every value of its type: a name like <code>x</code>, <code>_</code>, a tuple <code>(a, b)</code>, or a struct with all its fields bound. It is <b>refutable</b> if some value fails it: <code>Some(x)</code> fails on <code>None</code>, <code>Ok(n)</code> on <code>Err</code>, <code>1..=9</code> on <code>10</code>.</p>
<ul><li><b>Irrefutable only:</b> <code>let x = …;</code>, function and closure parameters, <code>for</code> loop variables. There is no "else" path, so a failed match would leave the names with no value.</li><li><b>Refutable allowed:</b> <code>if let</code>, <code>while let</code>, <code>match</code> arms and <code>let … else</code>. Each one says what happens when the pattern fails: the <code>else</code> branch, the loop ends, the next arm, or the diverging <code>else</code> block.</li></ul>
<p>The rule also works the other way, more gently: <code>if let x = 5 { … }</code> compiles, but the <code>irrefutable_let_patterns</code> lint warns, because a pattern that can't fail makes the <code>if</code> pointless.</p>
<p>For more on <code>let … else</code>, <code>@</code> and <code>if</code> guards, see <b>let-else, @ bindings and guards</b>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn first_even(v: &[i32]) -> Option<i32> {
    v.iter().copied().find(|n| n % 2 == 0)
}

fn sum((a, b): (i32, i32)) -> i32 {
    a + b
}

fn main() {
    let (a, b) = (3, 4);
    println!("sum {}", sum((a, b)));

    if let Some(x) = first_even(&[3, 5, 9]) {
        println!("if let: {x}");
    } else {
        println!("if let: no even number");
    }

    let Some(x) = first_even(&[3, 5, 8, 9]) else {
        return;
    };
    println!("let-else: {x}");
}`,
      steps: [
        S(10, [rpMain()], [],
          { n: "`(a, b)` is irrefutable: every `(i32, i32)` is a pair, so it always matches. That's why a plain `let` accepts it." }),
        S(6, [f("sum", [v("a", "i32", "val", "3"), v("b", "i32", "val", "4")]), rpMain()], [],
          { n: "Parameters are patterns too. `(a, b): (i32, i32)` can't fail, so it's allowed in a function signature." }),
        S(11, [rpMain()], [], { o: "sum 7" }),
        S(16, [rpMain()], [],
          { o: "if let: no even number", n: "`first_even(&[3, 5, 9])` is `None`. `Some(x)` is refutable and fails here, but `if let` has an `else` branch to go to, so nothing is ever left without a value." }),
        S(22, [rpMain([v("x", "i32", "val", "8")])], [],
          { o: "let-else: 8", n: "This time the result is `Some(8)`, so `Some(x)` matches and `x = 8` stays in scope after the `let`. Had it been `None`, the `else` block would have returned from `main`." }),
        S(23, [f("main", [v("a", "i32", "dropped"), v("b", "i32", "dropped"), v("x", "i32", "dropped")])], [],
          { n: "Every refutable pattern sat in a form that says what to do on failure. The irrefutable ones used plain `let` and a parameter." }),
      ],
    },
    {
      id: "broken", name: "let Some(x) = …;",
      code: `fn first_even(v: &[i32]) -> Option<i32> {
    v.iter().copied().find(|n| n % 2 == 0)
}

fn sum((a, b): (i32, i32)) -> i32 {
    a + b
}

fn main() {
    let (a, b) = (3, 4);
    println!("sum {}", sum((a, b)));

    if let Some(x) = first_even(&[3, 5, 9]) {
        println!("if let: {x}");
    } else {
        println!("if let: no even number");
    }

    let Some(x) = first_even(&[3, 5, 8, 9]);
    println!("found {x}");
}`,
      err: {
        kind: "compile", lines: [19],
        text: `error[E0005]: refutable pattern in local binding
  --> src/main.rs:19:9
   |
19 |     let Some(x) = first_even(&[3, 5, 8, 9]);
   |         ^^^^^^^ pattern \`None\` not covered
   |
   = note: \`let\` bindings require an "irrefutable pattern", like a \`struct\` or an \`enum\` with only one variant
   = note: the matched value is of type \`Option<i32>\`
help: you might want to use \`let...else\` to handle the variant that isn't matched
   |
19 |     let Some(x) = first_even(&[3, 5, 8, 9]) else { todo!() };
   |                                             ++++++++++++++++`,
      },
      steps: [
        S(19, [rpMain([v("x", "i32", "bad", "None → no value?")])], [],
          { n: "Here this input gives `Some(8)`, but rustc checks the type, not the value: `first_even` returns `Option<i32>`, and `None` doesn't fit `Some(x)`." }),
        S(20, [rpMain([v("x", "i32", "bad", "no value")])], [],
          { n: "On `None`, line 20 would read an `x` that was never set, and a plain `let` has no other path to take. So rustc rejects it with E0005. Its help suggests `let ... else`; `if let` or `match` work too." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ the never type */
const nvIn = '["4", "x", "10", "-", "6"]';
const nvMain = (s, total, count, extra = []) => f("main", [v("inputs", "[&str; 5]", "val", nvIn), v("total", "u32", "val", total), v("count", "u32", "val", count), v("s", "&str", "ref", s), ...extra]);
RF.lab({
  id: "never-type", cat: "patterns", title: "The never type !: why continue fits in a match arm",
  q: "In `let n: u32 = match s.parse() { Ok(n) => n, Err(_) => continue };`, what type does the `Err` arm have?",
  opts: ["`u32`, because `continue` produces a default value", "`()`, and rustc ignores it", "`!` (never), which coerces to `u32`"],
  ans: 2,
  why: "`continue` never finishes, so it never produces a value. Its type is `!`, and a `!` expression can stand in for any type. The `Ok` arm is `u32`, the `Err` arm is `!`, and the whole `match` is `u32`.",
  key: "`continue`, `break`, `return`, `panic!` and `loop {}` without `break` have type `!`. It coerces to any type, so they fit in any arm. A `fn f() -> !` must never return.",
  explain: `<p>Every <code>match</code> arm must have the same type. So how does <code>Err(_) =&gt; continue</code> sit next to <code>Ok(n) =&gt; n</code>? Because <code>continue</code> has the <b>never type</b>, written <code>!</code>. An expression of type <code>!</code> never produces a value: control jumps somewhere else. Since no value ever arrives, rustc lets <code>!</code> coerce to whatever type is expected.</p>
<ul><li><code>continue</code>, <code>break</code>, <code>return</code>, <code>panic!(…)</code>, <code>std::process::exit(1)</code> and <code>todo!()</code> all have type <code>!</code>.</li><li><code>loop { … }</code> with no <code>break</code> inside has type <code>!</code> too. With a <code>break value</code> it has the type of the value.</li><li>A function can promise it never returns: <code>fn fail(msg: &amp;str) -&gt; !</code>. A call to it is then a <code>!</code> expression, so it fits in an <code>else</code> that needs a <code>u32</code>.</li></ul>
<p>The same rule is why the <code>else</code> block of a <code>let … else</code> must diverge (see <b>let-else, @ bindings and guards</b>).</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn fail(msg: &str) -> ! {
    panic!("fatal: {msg}");
}

fn main() {
    let inputs = ["4", "x", "10", "-", "6"];
    let mut total: u32 = 0;
    let mut count: u32 = 0;
    for s in inputs {
        let n: u32 = match s.parse() {
            Ok(n) => n,
            Err(_) => continue,
        };
        total += n;
        count += 1;
        println!("{s} -> total {total}");
    }
    let avg = if count > 0 { total / count } else { fail("nothing parsed") };
    println!("avg {avg}");
}`,
      steps: [
        S(11, [nvMain('"4"', "0", "0", [v("n", "u32", "val", "4")])], [],
          { n: "`\"4\"` parses. The `Ok(n)` arm has type `u32` and gives `4`, which is what the `let n: u32` asked for." }),
        S(16, [nvMain('"4"', "4", "1", [v("n", "u32", "val", "4")])], [], { o: "4 -> total 4" }),
        S(12, [nvMain('"x"', "4", "1", [v("n", "u32", "uninit")])], [],
          { n: "`\"x\"` fails to parse. The `Err(_)` arm is `continue`, of type `!`: it jumps to the next iteration, so `n` is never assigned. Because `!` coerces to `u32`, the two arms agree and the `match` type-checks." }),
        S(16, [nvMain('"10"', "14", "2", [v("n", "u32", "val", "10")])], [], { o: "10 -> total 14" }),
        S(12, [nvMain('"-"', "14", "2", [v("n", "u32", "uninit")])], [],
          { n: "`\"-\"` is not a number either. `continue` again: lines 14 to 16 are skipped." }),
        S(16, [nvMain('"6"', "20", "3", [v("n", "u32", "val", "6")])], [], { o: "6 -> total 20" }),
        S(18, [f("main", [v("inputs", "[&str; 5]", "val", nvIn), v("total", "u32", "val", "20"), v("count", "u32", "val", "3"), v("avg", "u32", "val", "6")])], [],
          { n: "The `if` branch is `u32` (`20 / 3` is `6`). The `else` branch calls `fail`, declared `-> !`, so that call has type `!` and coerces to `u32` too. It isn't called here, since `count` is 3." }),
        S(19, [f("main", [v("inputs", "[&str; 5]", "val", nvIn), v("total", "u32", "val", "20"), v("count", "u32", "val", "3"), v("avg", "u32", "val", "6")])], [], { o: "avg 6" }),
        S(20, [f("main", [v("inputs", "[&str; 5]", "dropped"), v("total", "u32", "dropped"), v("count", "u32", "dropped"), v("avg", "u32", "dropped")])], [],
          { n: "Done. Two inputs were skipped by `continue`, and no arm needed a made-up fallback value." }),
      ],
    },
    {
      id: "returns", name: "-> ! that returns",
      code: `fn fail(msg: &str) -> ! {
    println!("fatal: {msg}");
}

fn main() {
    let inputs = ["4", "x", "10", "-", "6"];
    let mut total: u32 = 0;
    let mut count: u32 = 0;
    for s in inputs {
        let n: u32 = match s.parse() {
            Ok(n) => n,
            Err(_) => continue,
        };
        total += n;
        count += 1;
        println!("{s} -> total {total}");
    }
    let avg = if count > 0 { total / count } else { fail("nothing parsed") };
    println!("avg {avg}");
}`,
      err: {
        kind: "compile", lines: [1, 2, 3],
        text: `error[E0308]: mismatched types
 --> src/main.rs:1:23
  |
1 | fn fail(msg: &str) -> ! {
  |    ----               ^ expected \`!\`, found \`()\`
  |    |
  |    implicitly returns \`()\` as its body has no tail or \`return\` expression
  |
  = note:   expected type \`!\`
          found unit type \`()\``,
      },
      steps: [
        S(2, [f("fail", [v("msg", "&str", "ref", '"nothing parsed"')]), f("main", [v("total", "u32", "val", "0"), v("count", "u32", "val", "0")], { st: "wait" })], [],
          { n: "Picture every input failing, so `count` is 0 and `fail` runs. It prints, and then its body just ends." }),
        S(3, [f("fail", [v("msg", "&str", "ref", '"nothing parsed"'), v("return", "!", "bad", "() ?")]), f("main", [v("avg", "u32", "bad", "no value"), v("total", "u32", "val", "0"), v("count", "u32", "val", "0")], { st: "wait" })], [],
          { n: "A body that ends normally has type `()`, but the signature promised `!`. If this were allowed, line 18 would get back to `main` with no `u32` for `avg`. rustc rejects it with E0308: end the body with `panic!`, `std::process::exit` or a `loop` with no `break`." }),
      ],
    },
  ],
});
}
