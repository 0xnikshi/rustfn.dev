RF.category("borrowing", "Borrowing & lifetimes", "Lend a value without giving it away, and see why the compiler checks how long each loan lasts.", "link");

/* ------------------------------------------------------------------ shared borrows */
RF.lab({
  id: "shared-borrows", cat: "borrowing", title: "Shared borrows",
  q: "How many `&s` references can exist at the same time?",
  opts: ["Only one", "Any number, as long as no `&mut s` is active", "At most three"],
  ans: 1,
  why: "Shared references are read-only, so any number of them can coexist. The rule is *many readers or one writer*, never both at once.",
  key: "At any moment a value can have many `&T` or exactly one `&mut T`.",
  explain: `<p>A borrow is a pointer with a compile-time contract. While <code>r1</code>, <code>r2</code> and <code>r3</code> exist, nobody may mutate <code>s</code>, so all three can read it safely.</p>
<p>The owner, <code>s</code>, can still be read during the borrows. Reading doesn't conflict with other readers.</p>
<p>The <b>Broken</b> variant takes <code>&amp;mut s</code> while <code>r1</code> is still used later. That's two kinds of access overlapping, which is error E0502.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let s = String::from("borrow");
    let r1 = &s;
    let r2 = &s;
    let r3 = &s;
    println!("{r1} {r2} {r3}");
    println!("{s}");
}`,
      steps: [
        S(2, [f("main", [v("s", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"borrow"', "len 6 · cap 6")]),
        S(3, [f("main", [v("s", "String", "own", null, "h1"), v("r1", "&String", "ref", null, "@s")])], [hp("h1", "heap bytes", '"borrow"', "len 6 · cap 6")],
          { n: "`r1` points to `s`, the stack header, not directly to the heap bytes." }),
        S(4, [f("main", [v("s", "String", "own", null, "h1"), v("r1", "&String", "ref", null, "@s"), v("r2", "&String", "ref", null, "@s")])], [hp("h1", "heap bytes", '"borrow"', "len 6 · cap 6")]),
        S(5, [f("main", [v("s", "String", "own", null, "h1"), v("r1", "&String", "ref", null, "@s"), v("r2", "&String", "ref", null, "@s"), v("r3", "&String", "ref", null, "@s")])], [hp("h1", "heap bytes", '"borrow"', "len 6 · cap 6")],
          { n: "Three readers at once is fine because none of them can mutate." }),
        S(6, [f("main", [v("s", "String", "own", null, "h1"), v("r1", "&String", "ref", null, "@s"), v("r2", "&String", "ref", null, "@s"), v("r3", "&String", "ref", null, "@s")])], [hp("h1", "heap bytes", '"borrow"', "len 6 · cap 6")],
          { o: "borrow borrow borrow", n: "This is the last use of all three references, so their borrows end here." }),
        S(7, [f("main", [v("s", "String", "own", null, "h1"), v("r1", "&String", "end", "borrow over"), v("r2", "&String", "end", "borrow over"), v("r3", "&String", "end", "borrow over")])], [hp("h1", "heap bytes", '"borrow"', "len 6 · cap 6")],
          { o: "borrow" }),
        S(8, [f("main", [v("s", "String", "dropped")])], [hp("h1", "heap bytes", '"borrow"', "len 6 · cap 6", "freed")]),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let mut s = String::from("borrow");
    let r1 = &s;
    let m = &mut s;
    m.push('!');
    println!("{r1}");
}`,
      err: {
        kind: "compile", lines: [4],
        text: `error[E0502]: cannot borrow \`s\` as mutable because it is also borrowed as immutable
 --> src/main.rs:4:13
  |
3 |     let r1 = &s;
  |              -- immutable borrow occurs here
4 |     let m = &mut s;
  |             ^^^^^^ mutable borrow occurs here
5 |     m.push('!');
6 |     println!("{r1}");
  |               ---- immutable borrow later used here`,
      },
      steps: [
        S(3, [f("main", [v("s", "String", "own", null, "h1"), v("r1", "&String", "ref", null, "@s")])], [hp("h1", "heap bytes", '"borrow"', "len 6 · cap 6")]),
        S(4, [f("main", [v("s", "String", "own", null, "h1"), v("r1", "&String", "bad", null, "@s"), v("m", "&mut String", "bad", null, "@s")])], [hp("h1", "heap bytes", '"borrow"', "len 6 · cap 6")],
          { n: "`r1` is still used on line 6, so its borrow is still active. A `&mut` can't overlap it." }),
        S(5, [f("main", [v("s", "String", "own", null, "h1"), v("r1", "&String", "bad", null, "@s"), v("m", "&mut String", "bad", null, "@s")])], [hp("h1", "heap bytes", '"borrow"', "len 7 · cap 12")],
          { n: "`push` could reallocate the buffer while `r1` expects it unchanged. That's the data race the rule prevents." }),
        S(6, [f("main", [v("s", "String", "own", null, "h1"), v("r1", "&String", "bad", null, "@s"), v("m", "&mut String", "end")])], [hp("h1", "heap bytes", '"borrow"', "len 7 · cap 12")],
          { n: "Fix: move `println!(\"{r1}\")` above `let m = &mut s;`." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ vec push */
RF.lab({
  id: "vec-push", cat: "borrowing", title: "Borrowing into a Vec",
  q: "Can you `push` to a `Vec` while a reference to one of its elements is used later?",
  opts: ["Yes, `push` only appends", "No: `push` may reallocate and leave the reference dangling", "Yes, as long as the Vec has spare capacity"],
  ans: 1,
  why: "When `len == cap`, `push` allocates a bigger buffer, copies the elements over and frees the old one. A reference into the old buffer would dangle, so the borrow checker forbids the overlap. It reasons about types, not capacity.",
  key: "`&v[0]` points into the heap buffer. Any `&mut` access, like `push`, could move that buffer.",
  explain: `<p>This is the classic example of iterator invalidation, and it causes real memory bugs in C++. Watch the <b>Memory</b> tab in the Works variant at line 5: the <code>Vec</code> grows from capacity 3 to 6, so it moves to a <b>new allocation</b> and the old one is freed.</p>
<p>In the <b>Broken</b> variant, <code>first</code> still points to that old buffer, shown as a red dashed arrow. Rust rejects the program at compile time because <code>v.push</code> needs <code>&amp;mut v</code> while <code>first</code>, a <code>&amp;</code> borrow of <code>v</code>, is still live.</p>
<p>Fixes: use <code>first</code> before pushing, copy the value out (<code>let first = v[0];</code>), or store an index instead of a reference.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let mut v = vec![1, 2, 3];
    let first = &v[0];
    println!("{first}");
    v.push(4);
    println!("{v:?}");
}`,
      steps: [
        S(2, [f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3 (full)")],
          { n: "The buffer is exactly full: len 3, cap 3." }),
        S(3, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("first", "&i32", "ref", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3 (full)")],
          { n: "`first` points into the heap buffer itself." }),
        S(4, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("first", "&i32", "ref", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3 (full)")],
          { o: "1", n: "This is the last use of `first`, so the borrow ends here." }),
        S(5, [f("main", [v("v", "Vec<i32>", "own", null, "h2"), v("first", "&i32", "end", "borrow over")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "old buffer", "freed"), hp("h2", "[i32; 6]", "[1, 2, 3, 4, _, _]", "len 4 · cap 6")],
          { n: "`push` needs more room: allocate 6, copy 3, free the old buffer. Nothing points to the old one, so this is safe." }),
        S(6, [f("main", [v("v", "Vec<i32>", "own", null, "h2"), v("first", "&i32", "end", "borrow over")])], [hp("h2", "[i32; 6]", "[1, 2, 3, 4, _, _]", "len 4 · cap 6")],
          { o: "[1, 2, 3, 4]" }),
        S(7, [f("main", [v("v", "Vec<i32>", "dropped")])], [hp("h2", "[i32; 6]", "[1, 2, 3, 4, _, _]", "len 4 · cap 6", "freed")]),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let mut v = vec![1, 2, 3];
    let first = &v[0];
    v.push(4);
    println!("{first}");
}`,
      err: {
        kind: "compile", lines: [4],
        text: `error[E0502]: cannot borrow \`v\` as mutable because it is also borrowed as immutable
 --> src/main.rs:4:5
  |
3 |     let first = &v[0];
  |                  - immutable borrow occurs here
4 |     v.push(4);
  |     ^^^^^^^^^ mutable borrow occurs here
5 |     println!("{first}");
  |               ------- immutable borrow later used here`,
      },
      steps: [
        S(2, [f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3 (full)")]),
        S(3, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("first", "&i32", "ref", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3 (full)")]),
        S(4, [f("main", [v("v", "Vec<i32>", "own", null, "h2"), v("first", "&i32", "bad", "dangling", "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "old buffer", "freed"), hp("h2", "[i32; 6]", "[1, 2, 3, 4, _, _]", "len 4 · cap 6")],
          { n: "Hypothetically: `push` moves the data, and `first` still points to the freed buffer." }),
        S(5, [f("main", [v("v", "Vec<i32>", "own", null, "h2"), v("first", "&i32", "bad", "dangling", "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "old buffer", "freed"), hp("h2", "[i32; 6]", "[1, 2, 3, 4, _, _]", "len 4 · cap 6")],
          { n: "Reading it would be a use after free. rustc catches it before the program runs." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ NLL */
RF.lab({
  id: "nll", cat: "borrowing", title: "When does a borrow end?",
  q: "Does a borrow last until the end of its scope?",
  opts: ["Yes, until the closing `}`", "No, only until its last use", "Until the next semicolon"],
  ans: 1,
  why: "Since Rust 2018, borrows are *non-lexical*: a reference is live from its creation to its last use. Once `r` is no longer used, `&mut score` is allowed.",
  key: "Borrow lifetimes end at the last use, not at the closing brace. This is called non-lexical lifetimes (NLL).",
  explain: `<p>Open the <b>Timeline</b> tab. Each reference gets a lane: <code>r</code> (blue, shared) stops after line 4, and <code>m</code> (purple, exclusive) starts at line 5. The two lanes never overlap, so the program compiles.</p>
<p>In the <b>Broken</b> variant, <code>r</code> is used again on line 7, which stretches its lane across <code>m</code>'s. That overlap is exactly what error E0502 reports.</p>
<p>A borrow's lifetime is a span of program points that the compiler computes. It isn't a runtime timer, and nothing is freed when a borrow ends.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let mut score = 10;
    let r = &score;
    println!("read {r}");
    let m = &mut score;
    *m += 5;
    println!("now {score}");
}`,
      steps: [
        S(2, [f("main", [v("score", "i32", "val", "10")])], []),
        S(3, [f("main", [v("score", "i32", "val", "10"), v("r", "&i32", "ref", null, "@score")])], []),
        S(4, [f("main", [v("score", "i32", "val", "10"), v("r", "&i32", "ref", null, "@score")])], [], { o: "read 10", n: "This is the last use of `r`. Its borrow ends here, not at `}`." }),
        S(5, [f("main", [v("score", "i32", "val", "10"), v("r", "&i32", "end", "borrow over"), v("m", "&mut i32", "mut", null, "@score")])], [],
          { n: "No live `&` borrows remain, so an exclusive `&mut` is allowed." }),
        S(6, [f("main", [v("score", "i32", "val", "15"), v("r", "&i32", "end", "borrow over"), v("m", "&mut i32", "mut", null, "@score")])], [],
          { n: "Write through `m`: `score` becomes 15. This is `m`'s last use." }),
        S(7, [f("main", [v("score", "i32", "val", "15"), v("r", "&i32", "end", "borrow over"), v("m", "&mut i32", "end", "borrow over")])], [],
          { o: "now 15", n: "With `m` finished, `score` can be read directly again." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let mut score = 10;
    let r = &score;
    println!("read {r}");
    let m = &mut score;
    *m += 5;
    println!("again {r}");
}`,
      err: {
        kind: "compile", lines: [5],
        text: `error[E0502]: cannot borrow \`score\` as mutable because it is also borrowed as immutable
 --> src/main.rs:5:13
  |
3 |     let r = &score;
  |             ------ immutable borrow occurs here
4 |     println!("read {r}");
5 |     let m = &mut score;
  |             ^^^^^^^^^^ mutable borrow occurs here
6 |     *m += 5;
7 |     println!("again {r}");
  |                     --- immutable borrow later used here`,
      },
      steps: [
        S(3, [f("main", [v("score", "i32", "val", "10"), v("r", "&i32", "ref", null, "@score")])], []),
        S(4, [f("main", [v("score", "i32", "val", "10"), v("r", "&i32", "ref", null, "@score")])], [], { n: "`r` is used again on line 7, so its borrow stays live." }),
        S(5, [f("main", [v("score", "i32", "val", "10"), v("r", "&i32", "bad", null, "@score"), v("m", "&mut i32", "bad", null, "@score")])], [],
          { n: "Shared and exclusive borrows overlap. Check the red cells in the Timeline." }),
        S(6, [f("main", [v("score", "i32", "val", "15"), v("r", "&i32", "bad", null, "@score"), v("m", "&mut i32", "bad", null, "@score")])], [],
          { n: "`r` would see `score` change under it, which is exactly what `&` promises can't happen." }),
        S(7, [f("main", [v("score", "i32", "val", "15"), v("r", "&i32", "bad", null, "@score"), v("m", "&mut i32", "end")])], []),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ dangling */
RF.lab({
  id: "dangling", cat: "borrowing", title: "Dangling references",
  q: "Can `make()` return `&s`, where `s` is its own local `String`?",
  opts: ["Yes, the string data lives on the heap", "No: `s` is dropped when `make` returns, so the reference would dangle", "Yes, if you write `&'static String`"],
  ans: 1,
  why: "`s` owns the buffer and is dropped at the end of `make`, which frees it. A returned reference would point to freed memory. Return the `String` itself to move ownership out to the caller.",
  key: "A reference can't outlive the value it points to. To hand something back from a function, return it by value.",
  explain: `<p>In the <b>Works</b> variant, <code>make</code> returns <code>s</code> by value. The 24-byte header moves into <code>main</code>'s <code>owned</code>, and the heap buffer is never copied.</p>
<p>In the <b>Broken</b> variant, rustc first complains about a missing lifetime: a returned <code>&amp;String</code> must borrow from <i>something</i>, and <code>make</code> takes no parameters. Writing <code>&amp;'static String</code> as the compiler hints would only move the error. Then it reports <code>cannot return reference to local variable</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn make() -> String {
    let s = String::from("fresh");
    s
}

fn main() {
    let owned = make();
    println!("{owned}");
}`,
      steps: [
        S(2, [f("make", [v("s", "String", "own", null, "h1")]), f("main", [v("owned", "String", "uninit")])], [hp("h1", "heap bytes", '"fresh"', "len 5 · cap 5")]),
        S(3, [f("make", [v("s", "String", "moved", "moved → caller")]), f("main", [v("owned", "String", "uninit")])], [hp("h1", "heap bytes", '"fresh"', "len 5 · cap 5")],
          { n: "Returning `s` moves it out. `make` no longer owns anything to drop." }),
        S(7, [f("main", [v("owned", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"fresh"', "len 5 · cap 5")],
          { n: "`make`'s frame is gone, but the buffer survives because `owned` now owns it." }),
        S(8, [f("main", [v("owned", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"fresh"', "len 5 · cap 5")], { o: "fresh" }),
        S(9, [f("main", [v("owned", "String", "dropped")])], [hp("h1", "heap bytes", '"fresh"', "len 5 · cap 5", "freed")]),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn make() -> &String {
    let s = String::from("fresh");
    &s
}

fn main() {
    let r = make();
    println!("{r}");
}`,
      err: {
        kind: "compile", lines: [1],
        text: `error[E0106]: missing lifetime specifier
 --> src/main.rs:1:14
  |
1 | fn make() -> &String {
  |              ^ expected named lifetime parameter
  |
  = help: this function's return type contains a borrowed value, but there is no value for it to be borrowed from
help: consider using the \`'static\` lifetime, but this is likely not what you want
  |
1 | fn make() -> &'static String {
  |               +++++++
help: instead, you are more likely to want to return an owned value
  |
1 - fn make() -> &String {
1 + fn make() -> String {
  |`,
      },
      steps: [
        S(2, [f("make", [v("s", "String", "own", null, "h1")]), f("main", [v("r", "&String", "uninit")])], [hp("h1", "heap bytes", '"fresh"', "len 5 · cap 5")]),
        S(3, [f("make", [v("s", "String", "own", null, "h1"), v("&s", "&String", "ref", null, "@s")]), f("main", [v("r", "&String", "uninit")])], [hp("h1", "heap bytes", '"fresh"', "len 5 · cap 5")],
          { n: "The reference points to `s`, which lives in `make`'s frame." }),
        S(7, [f("main", [v("r", "&String", "bad", "dangling")])], [hp("h1", "heap bytes", '"fresh"', "len 5 · cap 5", "freed")],
          { n: "`make` returns: `s` is dropped, the buffer is freed and the frame is popped. `r` would point to nothing." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ lifetimes */
RF.lab({
  id: "lifetimes", cat: "borrowing", title: "Lifetime parameters",
  q: "`longest` returns a reference to `a` here. Can `result` be used after `b` is dropped?",
  opts: ["Yes, it points to `a`, which is still alive", "No: `'a` is the shorter of the two input lifetimes, decided at compile time", "Only in release builds"],
  ans: 1,
  why: "The signature says the result lives as long as *both* inputs. The compiler doesn't know which branch runs, so it uses the shorter scope, `b`'s, for `result`.",
  key: "Lifetime annotations don't change how long values live. They tell the compiler how input and output borrows relate.",
  explain: `<p><code>fn longest&lt;'a&gt;(x: &amp;'a str, y: &amp;'a str) -&gt; &amp;'a str</code> means "the returned reference is valid for a region where both <code>x</code> and <code>y</code> are valid".</p>
<p>At the call site, <code>'a</code> becomes the <b>intersection</b> of <code>a</code>'s and <code>b</code>'s scopes, which is the inner block. The borrow checker only looks at the signature, never at the function body, so it can't know that <code>x</code> happened to win at runtime.</p>
<p>In the Memory view, the <code>&amp;str</code> arrows point straight at the heap bytes, because a <code>&amp;str</code> is a pointer plus a length.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn longest<'a>(x: &'a str, y: &'a str) -> &'a str {
    if x.len() >= y.len() { x } else { y }
}

fn main() {
    let a = String::from("long string");
    let result;
    {
        let b = String::from("xyz");
        result = longest(&a, &b);
        println!("{result}");
    }
}`,
      steps: [
        S(6, [f("main", [v("a", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"long string"', "len 11 · cap 11")]),
        S(7, [f("main", [v("a", "String", "own", null, "h1"), v("result", "&str", "uninit")])], [hp("h1", "heap bytes", '"long string"', "len 11 · cap 11")],
          { n: "`result` is declared in the outer scope but not initialized yet." }),
        S(9, [f("main", [v("a", "String", "own", null, "h1"), v("result", "&str", "uninit"), v("b", "String", "own", null, "h2")])], [hp("h1", "heap bytes", '"long string"', "len 11 · cap 11"), hp("h2", "heap bytes", '"xyz"', "len 3 · cap 3")]),
        S(2, [f("longest", [v("x", "&'a str", "ref", null, "h1"), v("y", "&'a str", "ref", null, "h2")]), f("main", [v("a", "String", "own", null, "h1"), v("result", "&str", "uninit"), v("b", "String", "own", null, "h2")])], [hp("h1", "heap bytes", '"long string"', "len 11 · cap 11"), hp("h2", "heap bytes", '"xyz"', "len 3 · cap 3")],
          { n: "Both inputs share `'a`, so the output is only trusted while both borrows are valid." }),
        S(10, [f("main", [v("a", "String", "own", null, "h1"), v("result", "&str", "ref", null, "h1"), v("b", "String", "own", null, "h2")])], [hp("h1", "heap bytes", '"long string"', "len 11 · cap 11"), hp("h2", "heap bytes", '"xyz"', "len 3 · cap 3")],
          { n: "At runtime `x` was longer, so `result` points into `a`'s buffer." }),
        S(11, [f("main", [v("a", "String", "own", null, "h1"), v("result", "&str", "ref", null, "h1"), v("b", "String", "own", null, "h2")])], [hp("h1", "heap bytes", '"long string"', "len 11 · cap 11"), hp("h2", "heap bytes", '"xyz"', "len 3 · cap 3")],
          { o: "long string", n: "This is the last use of `result`, still inside `b`'s scope. OK." }),
        S(12, [f("main", [v("a", "String", "own", null, "h1"), v("result", "&str", "end", "borrow over"), v("b", "String", "dropped")])], [hp("h1", "heap bytes", '"long string"', "len 11 · cap 11"), hp("h2", "heap bytes", '"xyz"', "len 3 · cap 3", "freed")]),
        S(13, [f("main", [v("a", "String", "dropped"), v("result", "&str", "end", "borrow over")])], [hp("h1", "heap bytes", '"long string"', "len 11 · cap 11", "freed")]),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn longest<'a>(x: &'a str, y: &'a str) -> &'a str {
    if x.len() >= y.len() { x } else { y }
}

fn main() {
    let a = String::from("long string");
    let result;
    {
        let b = String::from("xyz");
        result = longest(&a, &b);
    }
    println!("{result}");
}`,
      err: {
        kind: "compile", lines: [10],
        text: `error[E0597]: \`b\` does not live long enough
  --> src/main.rs:10:30
   |
9  |         let b = String::from("xyz");
   |             - binding \`b\` declared here
10 |         result = longest(&a, &b);
   |                              ^^ borrowed value does not live long enough
11 |     }
   |     - \`b\` dropped here while still borrowed
12 |     println!("{result}");
   |               -------- borrow later used here`,
      },
      steps: [
        S(9, [f("main", [v("a", "String", "own", null, "h1"), v("result", "&str", "uninit"), v("b", "String", "own", null, "h2")])], [hp("h1", "heap bytes", '"long string"', "len 11 · cap 11"), hp("h2", "heap bytes", '"xyz"', "len 3 · cap 3")]),
        S(10, [f("main", [v("a", "String", "own", null, "h1"), v("result", "&str", "ref", null, "h1"), v("b", "String", "own", null, "h2")])], [hp("h1", "heap bytes", '"long string"', "len 11 · cap 11"), hp("h2", "heap bytes", '"xyz"', "len 3 · cap 3")],
          { n: "As far as the compiler knows, `result` could point to `a` or to `b`." }),
        S(11, [f("main", [v("a", "String", "own", null, "h1"), v("result", "&str", "bad", "may dangle", "h1"), v("b", "String", "dropped")])], [hp("h1", "heap bytes", '"long string"', "len 11 · cap 11"), hp("h2", "heap bytes", '"xyz"', "len 3 · cap 3", "freed")],
          { n: "`b` is dropped while `'a` must still be alive for line 12, which is error E0597." }),
        S(12, [f("main", [v("a", "String", "own", null, "h1"), v("result", "&str", "bad", "may dangle", "h1")])], [hp("h1", "heap bytes", '"long string"', "len 11 · cap 11")],
          { n: "Fix: keep the `println!` inside the block, or give `b` a longer scope." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ slices */
RF.lab({
  id: "slices", cat: "borrowing", title: "Slices: &str and &[T]",
  q: "What does `let hello = &s[0..5];` store on the stack?",
  opts: ["A copy of the first 5 bytes", "A pointer into `s`'s heap buffer plus a length of 5", "A pointer to `s` plus the range `0..5`"],
  ans: 1,
  why: "A slice is a *fat pointer*: the address of the first element and a length, two words in total. It copies nothing and borrows the buffer it points into, so the owner can't change that buffer while the slice is in use.",
  key: "`&str` and `&[T]` are (pointer, length) views into memory someone else owns. They follow the normal borrow rules.",
  explain: `<p><code>&amp;s[0..5]</code> borrows <code>s</code> and produces a <code>&amp;str</code> whose pointer goes straight to byte 0 of the heap buffer. In the Memory view, the slice arrows skip the <code>String</code> header and point at the bytes.</p>
<p>Because a slice is a borrow, the owner can't mutate the buffer while the slice is still used. In the <b>Broken</b> variant, <code>s.clear()</code> needs <code>&amp;mut s</code> while <code>hello</code> is live, which is error E0502. Without that rule, <code>hello</code> would describe 5 bytes that no longer exist.</p>
<p>String slice ranges count <b>bytes</b>, not characters. <code>é</code> takes two bytes in UTF-8, so <code>&amp;s[0..2]</code> in the <b>UTF-8 panic</b> variant would cut it in half. A <code>&amp;str</code> must always be valid UTF-8, so this is checked at runtime and panics. Use <code>s.chars()</code>, <code>char_indices()</code> or <code>s.get(0..2)</code>, which returns <code>None</code> instead of panicking.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let s = String::from("hello world");
    let hello = &s[0..5];
    let world = &s[6..];
    println!("{hello} | {world}");
    println!("{}", s.len());
}`,
      steps: [
        S(2, [f("main", [v("s", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11")]),
        S(3, [f("main", [v("s", "String", "own", null, "h1"), v("hello", "&str", "ref", "ptr +0 · len 5", "h1")])], [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11")],
          { n: "`hello` is two words: a pointer to byte 0 of `s`'s buffer and a length of 5. No bytes are copied." }),
        S(4, [f("main", [v("s", "String", "own", null, "h1"), v("hello", "&str", "ref", "ptr +0 · len 5", "h1"), v("world", "&str", "ref", "ptr +6 · len 5", "h1")])], [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11")],
          { n: "`&s[6..]` runs to the end. Its pointer starts 6 bytes into the same buffer." }),
        S(5, [f("main", [v("s", "String", "own", null, "h1"), v("hello", "&str", "ref", "ptr +0 · len 5", "h1"), v("world", "&str", "ref", "ptr +6 · len 5", "h1")])], [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11")],
          { o: "hello | world", n: "This is the last use of both slices, so their borrows end here." }),
        S(6, [f("main", [v("s", "String", "own", null, "h1"), v("hello", "&str", "end", "borrow over"), v("world", "&str", "end", "borrow over")])], [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11")],
          { o: "11" }),
        S(7, [f("main", [v("s", "String", "dropped")])], [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11", "freed")],
          { n: "Only `s` frees the buffer. The slices never owned anything." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let mut s = String::from("hello world");
    let hello = &s[0..5];
    s.clear();
    println!("{hello}");
}`,
      err: {
        kind: "compile", lines: [4],
        text: `error[E0502]: cannot borrow \`s\` as mutable because it is also borrowed as immutable
 --> src/main.rs:4:5
  |
3 |     let hello = &s[0..5];
  |                  - immutable borrow occurs here
4 |     s.clear();
  |     ^^^^^^^^^ mutable borrow occurs here
5 |     println!("{hello}");
  |                ----- immutable borrow later used here`,
      },
      steps: [
        S(2, [f("main", [v("s", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11")]),
        S(3, [f("main", [v("s", "String", "own", null, "h1"), v("hello", "&str", "ref", "ptr +0 · len 5", "h1")])], [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11")],
          { n: "`hello` borrows `s` and is used again on line 5." }),
        S(4, [f("main", [v("s", "String", "own", null, "h1"), v("hello", "&str", "bad", "ptr +0 · len 5", "h1")])], [hp("h1", "heap bytes", '""', "len 0 · cap 11")],
          { n: "Hypothetically: `clear` sets the length to 0. `hello` would still claim 5 valid bytes that the `String` no longer holds." }),
        S(5, [f("main", [v("s", "String", "own", null, "h1"), v("hello", "&str", "bad", "ptr +0 · len 5", "h1")])], [hp("h1", "heap bytes", '""', "len 0 · cap 11")],
          { n: "rustc rejects the overlap with E0502. Fix: print `hello` before `s.clear()`, or copy it out with `hello.to_string()`." }),
      ],
    },
    {
      id: "panic", name: "UTF-8 panic",
      code: `fn main() {
    let s = String::from("héllo");
    let x = &s[0..2];
    println!("{x}");
}`,
      err: {
        kind: "panic", lines: [3],
        text: `thread 'main' panicked at src/main.rs:3:15:
end byte index 2 is not a char boundary; it is inside 'é' (bytes 1..3) of \`héllo\`
note: run with \`RUST_BACKTRACE=1\` environment variable to display a backtrace`,
      },
      steps: [
        S(2, [f("main", [v("s", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"héllo"', "len 6 · cap 6")],
          { n: "5 characters but 6 bytes: `é` is encoded as 2 bytes, at indices 1 and 2." }),
        S(3, [f("main", [v("s", "String", "own", null, "h1"), v("x", "&str", "bad", "ptr +0 · len 2", "h1")])], [hp("h1", "heap bytes", '"héllo"', "len 6 · cap 6")],
          { n: "Byte 2 is in the middle of `é`. The slice would not be valid UTF-8, so the indexing panics before `x` exists." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ struct lifetimes */
RF.lab({
  id: "struct-lifetimes", cat: "borrowing", title: "Structs that borrow",
  q: "`Excerpt<'a>` holds a `&'a str` into `text`. What must be true for `ex` to be used?",
  opts: ["Nothing, the struct keeps `text` alive", "`text` must still be alive wherever `ex` is used", "`text` must be a `&'static str`"],
  ans: 1,
  why: "A struct that holds a reference is itself a borrow. `'a` ties the struct to the value it borrows from, so the struct can't be used after that value is dropped. It doesn't extend the owner's life.",
  key: "A struct with a reference field needs a lifetime parameter, and it can never outlive the data it points to.",
  explain: `<p><code>struct Excerpt&lt;'a&gt; { part: &amp;'a str }</code> reads as "an <code>Excerpt</code> can't outlive the string data its <code>part</code> borrows". The borrow checker treats every use of <code>ex</code> as a use of that borrow.</p>
<p>In the Memory view, <code>ex.part</code> points straight at the heap bytes owned by <code>text</code>. In the <b>Works</b> variant, <code>text</code> is declared first and dropped last, so the arrow is always valid.</p>
<p>In the <b>Broken</b> variant, <code>text</code> lives in an inner block. At its closing <code>}</code> the buffer is freed while <code>ex</code> is still used on line 11, so the arrow would dangle. That's error E0597. Fix it by giving <code>text</code> a longer scope or making the struct own its data with a <code>String</code> field.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `struct Excerpt<'a> {
    part: &'a str,
}

fn main() {
    let text = String::from("Rust is fast. It is safe.");
    let ex = Excerpt { part: text.split('.').next().unwrap() };
    println!("{}", ex.part);
}`,
      steps: [
        S(6, [f("main", [v("text", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"Rust is fast. It is safe."', "len 25 · cap 25")]),
        S(7, [f("main", [v("text", "String", "own", null, "h1"), v("ex.part", "&str", "ref", "ptr +0 · len 12", "h1")])], [hp("h1", "heap bytes", '"Rust is fast. It is safe."', "len 25 · cap 25")],
          { n: "`split('.').next()` yields `\"Rust is fast\"`, a slice into `text`'s buffer. `ex` stores only that pointer and length." }),
        S(8, [f("main", [v("text", "String", "own", null, "h1"), v("ex.part", "&str", "ref", "ptr +0 · len 12", "h1")])], [hp("h1", "heap bytes", '"Rust is fast. It is safe."', "len 25 · cap 25")],
          { o: "Rust is fast", n: "`text` is alive here, so reading through `ex` is safe." }),
        S(9, [f("main", [v("text", "String", "own", null, "h1"), v("ex.part", "&str", "dropped")])], [hp("h1", "heap bytes", '"Rust is fast. It is safe."', "len 25 · cap 25")],
          { n: "`ex` was declared last, so it's dropped first. Dropping a reference frees nothing." }),
        S(9, [f("main", [v("text", "String", "dropped"), v("ex.part", "&str", "dropped")])], [hp("h1", "heap bytes", '"Rust is fast. It is safe."', "len 25 · cap 25", "freed")],
          { n: "Then `text` frees the buffer. No reference to it is left." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `struct Excerpt<'a> {
    part: &'a str,
}

fn main() {
    let ex;
    {
        let text = String::from("Rust is fast. It is safe.");
        ex = Excerpt { part: text.split('.').next().unwrap() };
    }
    println!("{}", ex.part);
}`,
      err: {
        kind: "compile", lines: [9],
        text: `error[E0597]: \`text\` does not live long enough
  --> src/main.rs:9:30
   |
8  |         let text = String::from("Rust is fast. It is safe.");
   |             ---- binding \`text\` declared here
9  |         ex = Excerpt { part: text.split('.').next().unwrap() };
   |                              ^^^^ borrowed value does not live long enough
10 |     }
   |     - \`text\` dropped here while still borrowed
11 |     println!("{}", ex.part);
   |                    ------- borrow later used here`,
      },
      steps: [
        S(6, [f("main", [v("ex.part", "&str", "uninit")])], [],
          { n: "`ex` is declared in the outer scope but not initialized yet." }),
        S(8, [f("main", [v("ex.part", "&str", "uninit"), v("text", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"Rust is fast. It is safe."', "len 25 · cap 25")],
          { n: "`text` belongs to the inner block." }),
        S(9, [f("main", [v("ex.part", "&str", "ref", "ptr +0 · len 12", "h1"), v("text", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"Rust is fast. It is safe."', "len 25 · cap 25")],
          { n: "`ex.part` points into `text`'s buffer, so `'a` must last until `ex`'s last use on line 11." }),
        S(10, [f("main", [v("ex.part", "&str", "bad", "dangling", "h1"), v("text", "String", "dropped")])], [hp("h1", "heap bytes", '"Rust is fast. It is safe."', "len 25 · cap 25", "freed")],
          { n: "The block ends: `text` is dropped and frees the buffer while `ex` still borrows it." }),
        S(11, [f("main", [v("ex.part", "&str", "bad", "dangling", "h1")])], [hp("h1", "heap bytes", '"Rust is fast. It is safe."', "len 25 · cap 25", "freed")],
          { n: "Reading `ex.part` would be a use after free. rustc reports E0597 instead. Fix: move `println!` inside the block or declare `text` before `ex`." }),
      ],
    },
  ],
});
