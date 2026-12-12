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
          { n: "`push` could reallocate the buffer while `r1` expects it unchanged. If it moved the bytes, `r1` would point at freed memory. One thread is enough for that: this is the aliasing the rule prevents." }),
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
        S(3, [f("main", [v("s", "String", "own", null, "h1"), v("x", "&str", "bad", "bytes 0..2: not a char boundary", "h1")])], [hp("h1", "heap bytes", '"héllo"', "len 6 · cap 6")],
          { n: "Byte 2 is in the middle of `é`. The slice would not be valid UTF-8, so `&s[0..2]` checks the boundary at runtime, and the check fails." }),
        S(3, [f("main", [v("s", "String", "dropped"), v("x", "&str", "uninit", "never created")], { st: "killed" })], [hp("h1", "heap bytes", '"héllo"', "len 6 · cap 6", "freed")],
          { n: "The indexing panics before `x` exists. Unwinding drops `s` and frees its buffer, line 4 never runs, and the process exits with code 101." }),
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

{
/* ------------------------------------------------------------------ elision */
const elText = () => hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11");
const elTitle = (s = "live") => hp("h2", "heap bytes", '"Notes: draft"', "len 12 · cap 12", s);
const elSep = (s = "live") => hp("h3", "heap bytes", '": "', "len 2 · cap 2", s);
const elLine = (s = "live") => hp("h1", "heap bytes", '"cmd:run"', "len 7 · cap 7", s);
const elPrefix = (s = "live") => hp("h2", "heap bytes", '"cmd:"', "len 4 · cap 4", s);

RF.lab({
  id: "elision", cat: "borrowing", title: "Lifetime elision: when you can skip 'a",
  q: "`fn trim_prefix(s: &str, prefix: &str) -> &str` always returns part of `s`. Does it compile without lifetime annotations?",
  opts: ["Yes, rustc sees from the body that the result comes from `s`", "No: with two reference inputs and no `&self`, rustc won't guess which one the output borrows", "Yes, the output gets the shorter of the two lifetimes"],
  ans: 1,
  why: "Elision only looks at the signature, never the body. One reference input, or a `&self` method, gives an obvious answer. Two plain reference inputs don't, so rustc asks you with E0106 instead of guessing.",
  key: "You can skip `'a` when there is one input reference or a `&self`. Otherwise, name which input the output borrows from.",
  explain: `<p>Every reference has a lifetime, but most signatures don't spell it out. The compiler fills them in with three <b>elision rules</b>:</p>
<ul><li>Each input reference gets its own lifetime.</li><li>If there is exactly <b>one</b> input lifetime, the output gets it: <code>fn first_word(s: &amp;str) -&gt; &amp;str</code>.</li><li>If one input is <code>&amp;self</code> or <code>&amp;mut self</code>, the output gets <code>self</code>'s lifetime, however many other inputs there are.</li></ul>
<p>In <b>Works</b>, follow the arrows: <code>w</code> points into <code>text</code>'s buffer, and <code>h</code> points into <code>doc</code>'s title, not into <code>sep</code>. In <b>Broken</b>, none of the rules decides, so rustc reports E0106 and draws <code>rest</code> with two possible targets.</p>
<p><b>Fixed</b> annotates only <code>s</code>: <code>fn trim_prefix&lt;'a&gt;(s: &amp;'a str, prefix: &amp;str) -&gt; &amp;'a str</code>. Unlike <code>longest</code> in the Lifetime parameters lab, <code>prefix</code> is left out of <code>'a</code>, so it can be dropped while <code>rest</code> is still in use. rustc's own help puts <code>'a</code> on both inputs. That compiles too, but this <code>main</code> would then fail with E0597.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `struct Doc {
    title: String,
}

impl Doc {
    fn head(&self, sep: &str) -> &str {
        self.title.split(sep).next().unwrap()
    }
}

fn first_word(s: &str) -> &str {
    s.split(' ').next().unwrap()
}

fn main() {
    let text = String::from("hello world");
    let w = first_word(&text);
    println!("{w}");
    let doc = Doc { title: String::from("Notes: draft") };
    let sep = String::from(": ");
    let h = doc.head(&sep);
    println!("{h}");
}`,
      steps: [
        S(16, [f("main", [v("text", "String", "own", null, "h1")])], [elText()]),
        S(12, [f("first_word", [v("s", "&str", "ref", "ptr +0 · len 11", "h1")]), f("main", [v("text", "String", "own", null, "h1")])], [elText()],
          { n: "One reference in, one reference out. Rule 2: the output gets the input's lifetime, so rustc reads this as `fn first_word<'a>(s: &'a str) -> &'a str`." }),
        S(17, [f("main", [v("text", "String", "own", null, "h1"), v("w", "&str", "ref", "ptr +0 · len 5 · from text", "h1")])], [elText()],
          { n: "`w` points into `text`'s buffer, and the compiler knows it: `text` stays borrowed while `w` is in use." }),
        S(18, [f("main", [v("text", "String", "own", null, "h1"), v("w", "&str", "ref", "ptr +0 · len 5 · from text", "h1")])], [elText()],
          { o: "hello", n: "Last use of `w`, so the borrow of `text` ends here." }),
        S(19, [f("main", [v("text", "String", "own", null, "h1"), v("w", "&str", "end", "borrow over"), v("doc", "Doc", "own", "Doc { title }", "h2")])], [elText(), elTitle()]),
        S(20, [f("main", [v("text", "String", "own", null, "h1"), v("w", "&str", "end", "borrow over"), v("doc", "Doc", "own", "Doc { title }", "h2"), v("sep", "String", "own", null, "h3")])], [elText(), elTitle(), elSep()]),
        S(7, [f("Doc::head", [v("self", "&Doc", "ref", null, "@main.doc"), v("sep", "&str", "ref", "ptr +0 · len 2", "h3")]), f("main", [v("text", "String", "own", null, "h1"), v("w", "&str", "end", "borrow over"), v("doc", "Doc", "own", "Doc { title }", "h2"), v("sep", "String", "own", null, "h3")])], [elText(), elTitle(), elSep()],
          { n: "Two input references this time, but one is `&self`. Rule 3: the output borrows from `self`. `sep` only gets its own lifetime, unrelated to the result." }),
        S(21, [f("main", [v("text", "String", "own", null, "h1"), v("w", "&str", "end", "borrow over"), v("doc", "Doc", "own", "Doc { title }", "h2"), v("sep", "String", "own", null, "h3"), v("h", "&str", "ref", "ptr +0 · len 5 · from doc", "h2")])], [elText(), elTitle(), elSep()],
          { n: "`h` points into `doc`'s title, exactly what rule 3 promised. `sep` could be dropped now and `h` would still be fine." }),
        S(22, [f("main", [v("text", "String", "own", null, "h1"), v("w", "&str", "end", "borrow over"), v("doc", "Doc", "own", "Doc { title }", "h2"), v("sep", "String", "own", null, "h3"), v("h", "&str", "ref", "ptr +0 · len 5 · from doc", "h2")])], [elText(), elTitle(), elSep()],
          { o: "Notes" }),
        S(23, [f("main", [v("text", "String", "dropped"), v("w", "&str", "dropped"), v("doc", "Doc", "dropped"), v("sep", "String", "dropped"), v("h", "&str", "dropped")])], [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11", "freed"), elTitle("freed"), elSep("freed")],
          { n: "Everything is dropped in reverse order. Only the three owners free buffers." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn trim_prefix(s: &str, prefix: &str) -> &str {
    s.strip_prefix(prefix).unwrap_or(s)
}

fn main() {
    let line = String::from("cmd:run");
    let rest;
    {
        let prefix = String::from("cmd:");
        rest = trim_prefix(&line, &prefix);
    }
    println!("{rest}");
}`,
      err: {
        kind: "compile", lines: [1],
        text: `error[E0106]: missing lifetime specifier
 --> src/main.rs:1:42
  |
1 | fn trim_prefix(s: &str, prefix: &str) -> &str {
  |                   ----          ----     ^ expected named lifetime parameter
  |
  = help: this function's return type contains a borrowed value, but the signature does not say whether it is borrowed from \`s\` or \`prefix\``,
      },
      steps: [
        S(9, [f("main", [v("line", "String", "own", null, "h1"), v("rest", "&str", "uninit"), v("prefix", "String", "own", null, "h2")])], [elLine(), elPrefix()]),
        S(10, [f("main", [v("line", "String", "own", null, "h1"), v("rest", "&str", "bad", "from line or prefix?", "h1 h2"), v("prefix", "String", "own", null, "h2")])], [elLine(), elPrefix()],
          { n: "Rule 1 gives `s` and `prefix` two separate lifetimes. There are two of them and no `&self`, so rules 2 and 3 don't apply. The output could borrow from either input, so rustc stops with E0106 at line 1." }),
        S(11, [f("main", [v("line", "String", "own", null, "h1"), v("rest", "&str", "bad", "from line or prefix?", "h1 h2"), v("prefix", "String", "dropped")])], [elLine(), elPrefix("freed")],
          { n: "Why it matters: `prefix` is dropped here. If `rest` borrowed from it, line 12 would read freed memory. The body happens to return part of `s`, but elision never reads the body." }),
      ],
    },
    {
      id: "fixed", name: "Fixed",
      code: `fn trim_prefix<'a>(s: &'a str, prefix: &str) -> &'a str {
    s.strip_prefix(prefix).unwrap_or(s)
}

fn main() {
    let line = String::from("cmd:run");
    let rest;
    {
        let prefix = String::from("cmd:");
        rest = trim_prefix(&line, &prefix);
    }
    println!("{rest}");
}`,
      steps: [
        S(6, [f("main", [v("line", "String", "own", null, "h1")])], [elLine()]),
        S(7, [f("main", [v("line", "String", "own", null, "h1"), v("rest", "&str", "uninit")])], [elLine()]),
        S(9, [f("main", [v("line", "String", "own", null, "h1"), v("rest", "&str", "uninit"), v("prefix", "String", "own", null, "h2")])], [elLine(), elPrefix()]),
        S(2, [f("trim_prefix", [v("s", "&'a str", "ref", "ptr +0 · len 7", "h1"), v("prefix", "&str", "ref", "ptr +0 · len 4", "h2")]), f("main", [v("line", "String", "own", null, "h1"), v("rest", "&str", "uninit"), v("prefix", "String", "own", null, "h2")])], [elLine(), elPrefix()],
          { n: "Only `s` carries `'a`. `prefix` keeps its own elided lifetime, which the output doesn't depend on." }),
        S(10, [f("main", [v("line", "String", "own", null, "h1"), v("rest", "&str", "ref", "ptr +4 · len 3 · from line", "h1"), v("prefix", "String", "own", null, "h2")])], [elLine(), elPrefix()],
          { n: "`rest` borrows `line` only: 3 bytes starting 4 bytes into its buffer." }),
        S(11, [f("main", [v("line", "String", "own", null, "h1"), v("rest", "&str", "ref", "ptr +4 · len 3 · from line", "h1"), v("prefix", "String", "dropped")])], [elLine(), elPrefix("freed")],
          { n: "`prefix` is dropped while `rest` is still needed. That's fine, because the signature says `rest` doesn't borrow it." }),
        S(12, [f("main", [v("line", "String", "own", null, "h1"), v("rest", "&str", "ref", "ptr +4 · len 3 · from line", "h1")])], [elLine()],
          { o: "run" }),
        S(13, [f("main", [v("line", "String", "dropped"), v("rest", "&str", "dropped")])], [elLine("freed")]),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ 'static */
const stLit = () => hp("s1", "static str", '"hi"', "in the binary, never freed");
const stName = (s = "live") => hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6", s);
const stBoxA = (s = "live") => hp("h2", "&str", "(ptr, len 2)", "Box contents · 16 bytes", s, s === "live" ? "s1" : undefined);
const stBoxB = (s = "live") => hp("h3", "String", "(ptr, len 6, cap 6)", "Box contents · 24 bytes", s, s === "live" ? "h1" : undefined);

RF.lab({
  id: "static-bound", cat: "borrowing", title: "'static: two meanings",
  q: "`keep` requires `T: 'static`. Can you pass it a `String` that `main` creates and that is freed at the end of `main`?",
  opts: ["No: `'static` means the value must live until the program ends", "Yes: `T: 'static` means `T` holds no short-lived borrows, and an owned `String` holds none", "Only if you write `String::from(...).leak()`"],
  ans: 1,
  why: "As a bound, `'static` is a rule about the *type*: it may not contain references that could expire. `String` owns its bytes, so it qualifies even though the value itself is dropped later. `&name` does not, because it borrows a local.",
  key: "`&'static T` is a reference valid forever. `T: 'static` only means the type has no borrows that could expire.",
  explain: `<p><code>'static</code> shows up in two places, and they mean different things.</p>
<ul><li><code>&amp;'static str</code> is a <b>reference</b> that is valid until the program ends. A string literal like <code>"hi"</code> is baked into the compiled binary and never freed, so a reference to it is <code>'static</code>.</li><li><code>T: 'static</code> is a <b>bound</b> on a type: <code>T</code> must not borrow anything that could go away. Owned types like <code>String</code>, <code>Vec&lt;i32&gt;</code> or <code>i32</code> satisfy it, and so does <code>&amp;'static str</code>.</li></ul>
<p><code>keep</code> returns a <code>Box&lt;dyn Debug&gt;</code>, which means <code>Box&lt;dyn Debug + 'static&gt;</code>: the box may be kept around for any length of time, so whatever goes in can't hold a short borrow. <code>thread::spawn</code> has the same bound for the same reason.</p>
<p>In <b>Broken</b>, <code>&amp;name</code> borrows a local. To be <code>'static</code>, that borrow would have to outlive <code>main</code>, so rustc reports E0597. Fix it by passing the <code>String</code> itself (move it in) or a clone.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::fmt::Debug;

fn keep<T: Debug + 'static>(t: T) -> Box<dyn Debug> {
    Box::new(t)
}

fn main() {
    let greeting: &'static str = "hi";
    let name = String::from("ferris");
    let a = keep(greeting);
    let b = keep(name);
    println!("{a:?} {b:?}");
}`,
      steps: [
        S(8, [f("main", [v("greeting", "&'static str", "ref", "ptr · len 2", "s1")])], [stLit()],
          { n: "`\"hi\"` is not on the heap. Its bytes are part of the program file and stay loaded until the process exits, so the reference is valid forever." }),
        S(9, [f("main", [v("greeting", "&'static str", "ref", "ptr · len 2", "s1"), v("name", "String", "own", null, "h1")])], [stLit(), stName()]),
        S(4, [f("keep", [v("t", "&'static str", "ref", "ptr · len 2", "s1")]), f("main", [v("greeting", "&'static str", "ref", "ptr · len 2", "s1"), v("name", "String", "own", null, "h1")])], [stLit(), stName()],
          { n: "`T = &'static str`. Its only borrow lasts forever, so `T: 'static` holds." }),
        S(10, [f("main", [v("greeting", "&'static str", "ref", "ptr · len 2", "s1"), v("name", "String", "own", null, "h1"), v("a", "Box<dyn Debug>", "own", null, "h2")])], [stLit(), stName(), stBoxA()],
          { n: "The box copied the 16-byte reference onto the heap. It still points at the literal in the binary." }),
        S(4, [f("keep", [v("t", "String", "own", null, "h1")]), f("main", [v("greeting", "&'static str", "ref", "ptr · len 2", "s1"), v("name", "String", "moved", "moved → keep"), v("a", "Box<dyn Debug>", "own", null, "h2")])], [stLit(), stName(), stBoxA()],
          { n: "`T = String`. It holds no references at all, so `T: 'static` holds too, even though this `String` will be freed at the end of `main`. The bound is about borrows, not about how long the value lives." }),
        S(11, [f("main", [v("greeting", "&'static str", "ref", "ptr · len 2", "s1"), v("name", "String", "moved", "moved → keep"), v("a", "Box<dyn Debug>", "own", null, "h2"), v("b", "Box<dyn Debug>", "own", null, "h3")])], [stLit(), stName(), stBoxA(), stBoxB()],
          { n: "The 24-byte `String` header moved into the box. The text bytes stayed where they were: `b` now owns them through the box." }),
        S(12, [f("main", [v("greeting", "&'static str", "ref", "ptr · len 2", "s1"), v("name", "String", "moved", "moved → keep"), v("a", "Box<dyn Debug>", "own", null, "h2"), v("b", "Box<dyn Debug>", "own", null, "h3")])], [stLit(), stName(), stBoxA(), stBoxB()],
          { o: '"hi" "ferris"' }),
        S(13, [f("main", [v("greeting", "&'static str", "dropped"), v("name", "String", "moved", "moved → keep"), v("a", "Box<dyn Debug>", "dropped"), v("b", "Box<dyn Debug>", "dropped")])], [stLit(), stName("freed"), stBoxA("freed"), stBoxB("freed")],
          { n: "`b` frees the `String` and its box, `a` frees its box. The literal `\"hi\"` is never freed: it is part of the program." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `use std::fmt::Debug;

fn keep<T: Debug + 'static>(t: T) -> Box<dyn Debug> {
    Box::new(t)
}

fn main() {
    let name = String::from("ferris");
    let a = keep(&name);
    println!("{a:?}");
}`,
      err: {
        kind: "compile", lines: [9],
        text: `error[E0597]: \`name\` does not live long enough
  --> src/main.rs:9:18
   |
8  |     let name = String::from("ferris");
   |         ---- binding \`name\` declared here
9  |     let a = keep(&name);
   |             -----^^^^^-
   |             |    |
   |             |    borrowed value does not live long enough
   |             argument requires that \`name\` is borrowed for \`'static\`
10 |     println!("{a:?}");
11 | }
   | - \`name\` dropped here while still borrowed`,
      },
      steps: [
        S(8, [f("main", [v("name", "String", "own", null, "h1")])], [stName()]),
        S(9, [f("main", [v("name", "String", "own", null, "h1"), v("a", "Box<dyn Debug>", "bad", "holds &name", "h2")])], [stName(), hp("h2", "&String", "(ptr)", "Box contents · 8 bytes", "live", "@name")],
          { n: "`T = &String`, a borrow of the local `name`. For `T: 'static`, that borrow would have to last forever, but `name` is freed when `main` returns. rustc reports E0597." }),
        S(11, [f("main", [v("name", "String", "dropped"), v("a", "Box<dyn Debug>", "dropped")])], [stName("freed"), hp("h2", "&String", "(ptr)", "Box contents · 8 bytes", "freed")],
          { n: "Locals drop in reverse order, so `a` and its box go first, before `name`. Nothing would dangle here, but rustc checks the signature, not this one call: `T: 'static` lets `keep` store the box anywhere, for any length of time. Fix: `keep(name)` or `keep(name.clone())`." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ reborrow */
const rbBuf = (val, m) => hp("h1", "[i32]", val, m);

RF.lab({
  id: "reborrow", cat: "borrowing", title: "Reborrowing &mut",
  q: "`r: &mut Vec<i32>` is passed to a generic `fn show<T: Debug>(t: T)`. Can you call `r.push(3)` afterwards?",
  opts: ["Yes, passing a reference never moves anything", "No: `&mut` isn't `Copy`, and for a generic `T` the compiler moves `r` instead of reborrowing it", "Yes, but only if `show` doesn't modify the vector"],
  ans: 1,
  why: "When a parameter's type is `&mut _`, the compiler quietly passes `&mut *r`, a fresh short borrow. When the parameter is a generic `T`, it doesn't know a reference is wanted, so it moves `r`. A moved `&mut` can't be used again: E0382.",
  key: "`&mut` references are moved, not copied. Calls to `&mut` parameters reborrow implicitly. For generics, write `&mut *r` yourself.",
  explain: `<p>A <code>&amp;mut T</code> must be unique, so it can't be <code>Copy</code>. Then how can <code>add(r, 2); add(r, 3);</code> use <code>r</code> twice? Because the compiler rewrites each call to <code>add(&amp;mut *r, 2)</code>: a <b>reborrow</b>. It creates a new <code>&amp;mut</code> to the same vector that lasts only for the call. While it is alive, <code>r</code> is on hold. When the call returns, <code>r</code> is usable again.</p>
<p>That implicit reborrow only happens when the parameter type is already known to be <code>&amp;mut _</code>. For <code>fn show&lt;T&gt;(t: T)</code>, <code>T</code> is inferred as <code>&amp;mut Vec&lt;i32&gt;</code> and <code>r</code> is moved in, like a <code>String</code> would be. Using <code>r</code> afterwards is E0382.</p>
<p>The fix is to write the reborrow yourself: <code>show(&amp;mut *r)</code>. Watch the <b>Fixed</b> variant: the short-lived <code>t</code> points at <code>nums</code>, and <code>r</code> comes back when <code>show</code> returns.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn add(v: &mut Vec<i32>, x: i32) {
    v.push(x);
}

fn main() {
    let mut nums = vec![1];
    let r = &mut nums;
    add(r, 2);
    add(r, 3);
    println!("{r:?}");
}`,
      steps: [
        S(6, [f("main", [v("nums", "Vec<i32>", "own", null, "h1")])], [rbBuf("[1]", "len 1 · cap 1")]),
        S(7, [f("main", [v("nums", "Vec<i32>", "own", null, "h1"), v("r", "&mut Vec<i32>", "mut", null, "@nums")])], [rbBuf("[1]", "len 1 · cap 1")],
          { n: "`r` is the only way to reach `nums` while it's alive." }),
        S(2, [f("add", [v("v", "&mut Vec<i32>", "mut", "&mut *r", "@main.nums"), v("x", "i32", "val", "2")]), f("main", [v("nums", "Vec<i32>", "own", null, "h1"), v("r", "&mut Vec<i32>", "mut", "on hold", "@nums")])], [rbBuf("[1]", "len 1 · cap 1")],
          { n: "`r` is not moved into `v`. The compiler passes `&mut *r`: a new, shorter `&mut` to the same vector. `r` is on hold until it ends." }),
        S(8, [f("main", [v("nums", "Vec<i32>", "own", null, "h1"), v("r", "&mut Vec<i32>", "mut", null, "@nums")])], [rbBuf("[1, 2, _, _]", "len 2 · cap 4")],
          { n: "`add` returned, the reborrow ended, and `r` is usable again." }),
        S(2, [f("add", [v("v", "&mut Vec<i32>", "mut", "&mut *r", "@main.nums"), v("x", "i32", "val", "3")]), f("main", [v("nums", "Vec<i32>", "own", null, "h1"), v("r", "&mut Vec<i32>", "mut", "on hold", "@nums")])], [rbBuf("[1, 2, _, _]", "len 2 · cap 4")],
          { n: "Second call, second reborrow. Same pattern." }),
        S(9, [f("main", [v("nums", "Vec<i32>", "own", null, "h1"), v("r", "&mut Vec<i32>", "mut", null, "@nums")])], [rbBuf("[1, 2, 3, _]", "len 3 · cap 4")]),
        S(10, [f("main", [v("nums", "Vec<i32>", "own", null, "h1"), v("r", "&mut Vec<i32>", "mut", null, "@nums")])], [rbBuf("[1, 2, 3, _]", "len 3 · cap 4")],
          { o: "[1, 2, 3]" }),
        S(11, [f("main", [v("nums", "Vec<i32>", "dropped"), v("r", "&mut Vec<i32>", "dropped")])], [hp("h1", "[i32]", "[1, 2, 3, _]", "len 3 · cap 4", "freed")]),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `use std::fmt::Debug;

fn show<T: Debug>(t: T) {
    println!("{t:?}");
}

fn main() {
    let mut nums = vec![1, 2];
    let r = &mut nums;
    show(r);
    r.push(3);
    println!("{r:?}");
}`,
      err: {
        kind: "compile", lines: [11],
        text: `error[E0382]: borrow of moved value: \`r\`
  --> src/main.rs:11:5
   |
9  |     let r = &mut nums;
   |         - move occurs because \`r\` has type \`&mut Vec<i32>\`, which does not implement the \`Copy\` trait
10 |     show(r);
   |          - value moved here
11 |     r.push(3);
   |     ^ value borrowed here after move`,
      },
      steps: [
        S(8, [f("main", [v("nums", "Vec<i32>", "own", null, "h1")])], [rbBuf("[1, 2]", "len 2 · cap 2")]),
        S(9, [f("main", [v("nums", "Vec<i32>", "own", null, "h1"), v("r", "&mut Vec<i32>", "mut", null, "@nums")])], [rbBuf("[1, 2]", "len 2 · cap 2")]),
        S(4, [f("show", [v("t", "&mut Vec<i32>", "mut", null, "@main.nums")]), f("main", [v("nums", "Vec<i32>", "own", null, "h1"), v("r", "&mut Vec<i32>", "moved", "moved → show")])], [rbBuf("[1, 2]", "len 2 · cap 2")],
          { n: "`T` is inferred as `&mut Vec<i32>`. The parameter isn't written as `&mut _`, so no implicit reborrow: `r` itself is moved into `t`." }),
        S(11, [f("main", [v("nums", "Vec<i32>", "own", null, "h1"), v("r", "&mut Vec<i32>", "bad", "moved → show")])], [rbBuf("[1, 2]", "len 2 · cap 2")],
          { n: "`r` was moved and `&mut` isn't `Copy`, so it can't be used again: E0382. Fix: `show(&mut *r)`." }),
      ],
    },
    {
      id: "fixed", name: "Fixed",
      code: `use std::fmt::Debug;

fn show<T: Debug>(t: T) {
    println!("{t:?}");
}

fn main() {
    let mut nums = vec![1, 2];
    let r = &mut nums;
    show(&mut *r);
    r.push(3);
    println!("{r:?}");
}`,
      steps: [
        S(8, [f("main", [v("nums", "Vec<i32>", "own", null, "h1")])], [rbBuf("[1, 2]", "len 2 · cap 2")]),
        S(9, [f("main", [v("nums", "Vec<i32>", "own", null, "h1"), v("r", "&mut Vec<i32>", "mut", null, "@nums")])], [rbBuf("[1, 2]", "len 2 · cap 2")]),
        S(4, [f("show", [v("t", "&mut Vec<i32>", "mut", "&mut *r", "@main.nums")]), f("main", [v("nums", "Vec<i32>", "own", null, "h1"), v("r", "&mut Vec<i32>", "mut", "on hold", "@nums")])], [rbBuf("[1, 2]", "len 2 · cap 2")],
          { o: "[1, 2]", n: "`&mut *r` makes a new `&mut` to the vector `r` points at. `t` gets that one, and `r` stays in `main`, on hold." }),
        S(11, [f("main", [v("nums", "Vec<i32>", "own", null, "h1"), v("r", "&mut Vec<i32>", "mut", null, "@nums")])], [rbBuf("[1, 2, 3, _]", "len 3 · cap 4")],
          { n: "`show` returned, so the reborrow is over and `r` can be used again." }),
        S(12, [f("main", [v("nums", "Vec<i32>", "own", null, "h1"), v("r", "&mut Vec<i32>", "mut", null, "@nums")])], [rbBuf("[1, 2, 3, _]", "len 3 · cap 4")],
          { o: "[1, 2, 3]" }),
        S(13, [f("main", [v("nums", "Vec<i32>", "dropped"), v("r", "&mut Vec<i32>", "dropped")])], [hp("h1", "[i32]", "[1, 2, 3, _]", "len 3 · cap 4", "freed")]),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ two-phase borrows */
const tpOld = (val, m, s = "live") => hp("h1", "[usize]", val, m, s);
const tpNew = (val, m) => hp("h2", "[usize]", val, m);
RF.lab({
  id: "two-phase", cat: "borrowing", title: "Two-phase borrows: why v.push(v.len()) compiles",
  q: "`v.push(v.len())` needs `&mut v` for `push` and `&v` for `len`. Does it compile?",
  opts: ["No: E0502, `v` is borrowed as mutable and immutable at once", "Yes: the `&mut v` is only reserved while the arguments run, and activated after", "Yes, because `len()` returns a `Copy` value"],
  ans: 1,
  why: "For a method call with an automatic `&mut self`, rustc creates the `&mut v` in two phases. First it is *reserved*: it behaves like a shared borrow, so `v.len()` may read `v`. Once the arguments are evaluated it is *activated* and becomes exclusive. The two borrows never overlap as exclusive and shared.",
  key: "In `v.push(v.len())` the `&mut v` is reserved first and activated only after the arguments are evaluated. A `&mut` you store in a variable is active at once.",
  explain: `<p>Read <code>v.push(v.len())</code> as <code>Vec::push(&amp;mut v, Vec::len(&amp;v))</code>. Evaluated strictly left to right, the <code>&amp;mut v</code> would exist while <code>&amp;v</code> is taken, which breaks the "one writer or many readers" rule. That made code like this fail before Rust 2018.</p>
<p>The borrow checker now treats the auto-ref of the receiver as a <b>two-phase borrow</b>. In the <b>Works</b> variant, watch <code>self</code> at line 3: it starts as a <b>reserved</b> borrow that only reads (blue, like <code>&amp;</code>), <code>v.len()</code> runs and returns 2, and only then does <code>self</code> become an active <code>&amp;mut</code> (purple) and <code>push</code> writes.</p>
<p>Two-phase borrows only apply to these compiler-made borrows: method receivers, <code>+=</code> and similar. In the <b>Broken</b> variant, <code>let r = &amp;mut v;</code> is an ordinary borrow, active from line 3. Reading <code>v.len()</code> while <code>r</code> is still used is E0502. The <b>Split</b> variant shows the plain fix: compute the length first.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      // audit: the reserved &mut and the shared borrow coexist on purpose: that is a two-phase borrow
      audit: { skip: ["aliasing"] },
      code: `fn main() {
    let mut v = vec![10, 20];
    v.push(v.len());
    println!("{v:?}");
}`,
      steps: [
        S(2, [f("main", [v("v", "Vec<usize>", "own", null, "h1")])], [tpOld("[10, 20]", "len 2 · cap 2 (full)")],
          { n: "`v` holds 2 elements and its buffer is full. `v.len()` returns `usize`, so this is a `Vec<usize>`." }),
        S(3, [f("main", [v("v", "Vec<usize>", "own", null, "h1"), v("self", "&mut Vec<usize>", "ref", "reserved", "@v")])], [tpOld("[10, 20]", "len 2 · cap 2 (full)")],
          { n: "Phase 1: the receiver `&mut v` is created but only *reserved*. Until it is activated it may only read, like a `&`." }),
        S(3, [f("main", [v("v", "Vec<usize>", "own", null, "h1"), v("self", "&mut Vec<usize>", "ref", "reserved", "@v"), v("len", "&Vec<usize>", "ref", "v.len() → 2", "@v")])], [tpOld("[10, 20]", "len 2 · cap 2 (full)")],
          { n: "The argument runs next. `v.len()` takes a shared borrow of `v`. Two readers at once is fine, so this is allowed. It returns 2 and the shared borrow ends." }),
        S(3, [f("Vec::push", [v("self", "&mut Vec<usize>", "mut", "activated", "@main.v"), v("value", "usize", "val", "2")]), f("main", [v("v", "Vec<usize>", "own", null, "h2")])], [tpOld("[10, 20]", "old buffer", "freed"), tpNew("[10, 20, 2, _]", "len 3 · cap 4")],
          { n: "Phase 2: all arguments are evaluated, so `self` is *activated* as a real `&mut`. Now it is exclusive. `push` grows the buffer and writes 2." }),
        S(4, [f("main", [v("v", "Vec<usize>", "own", null, "h2")])], [tpNew("[10, 20, 2, _]", "len 3 · cap 4")],
          { o: "[10, 20, 2]" }),
        S(5, [f("main", [v("v", "Vec<usize>", "dropped")])], [hp("h2", "[usize]", "[10, 20, 2, _]", "len 3 · cap 4", "freed")]),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let mut v = vec![10, 20];
    let r = &mut v;
    r.push(v.len());
    println!("{v:?}");
}`,
      err: {
        kind: "compile", lines: [4],
        text: `error[E0502]: cannot borrow \`v\` as immutable because it is also borrowed as mutable
 --> src/main.rs:4:12
  |
3 |     let r = &mut v;
  |             ------ mutable borrow occurs here
4 |     r.push(v.len());
  |       ---- ^ immutable borrow occurs here
  |       |
  |       mutable borrow later used by call`,
      },
      steps: [
        S(2, [f("main", [v("v", "Vec<usize>", "own", null, "h1")])], [tpOld("[10, 20]", "len 2 · cap 2 (full)")]),
        S(3, [f("main", [v("v", "Vec<usize>", "own", null, "h1"), v("r", "&mut Vec<usize>", "mut", "active", "@v")])], [tpOld("[10, 20]", "len 2 · cap 2 (full)")],
          { n: "You wrote this `&mut` yourself, so there is no reservation phase. `r` is an active, exclusive borrow from this line on." }),
        S(4, [f("main", [v("v", "Vec<usize>", "own", null, "h1"), v("r", "&mut Vec<usize>", "bad", "active", "@v"), v("len", "&Vec<usize>", "bad", "v.len()", "@v")])], [tpOld("[10, 20]", "len 2 · cap 2 (full)")],
          { n: "`v.len()` needs `&v` while `r` is active and about to be used by `push`. A shared borrow inside an exclusive one is E0502." }),
      ],
    },
    {
      id: "split", name: "Split",
      code: `fn main() {
    let mut v = vec![10, 20];
    let n = v.len();
    v.push(n);
    println!("{v:?}");
}`,
      steps: [
        S(2, [f("main", [v("v", "Vec<usize>", "own", null, "h1")])], [tpOld("[10, 20]", "len 2 · cap 2 (full)")]),
        S(3, [f("main", [v("v", "Vec<usize>", "own", null, "h1"), v("n", "usize", "val", "2")])], [tpOld("[10, 20]", "len 2 · cap 2 (full)")],
          { n: "The shared borrow for `len()` starts and ends on this line. `n` is a plain copy of the number 2." }),
        S(4, [f("main", [v("v", "Vec<usize>", "own", null, "h2"), v("n", "usize", "val", "2")])], [tpOld("[10, 20]", "old buffer", "freed"), tpNew("[10, 20, 2, _]", "len 3 · cap 4")],
          { n: "No borrow is live, so `&mut v` for `push` is trivially fine. This is what two-phase borrows let you skip writing." }),
        S(5, [f("main", [v("v", "Vec<usize>", "own", null, "h2"), v("n", "usize", "val", "2")])], [tpNew("[10, 20, 2, _]", "len 3 · cap 4")],
          { o: "[10, 20, 2]" }),
        S(6, [f("main", [v("v", "Vec<usize>", "dropped"), v("n", "usize", "dropped")])], [hp("h2", "[usize]", "[10, 20, 2, _]", "len 3 · cap 4", "freed")]),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ nll limit */
const nlTable = (val, m = "hash table") => hp("h1", "HashMap buckets", val, m);
const nlMain = () => f("main", [v("map", "HashMap<String, i32>", "own", null, "h1")]);
RF.lab({
  id: "nll-limit", cat: "borrowing", title: "When the borrow checker is too strict: conditional returns",
  q: "`first_or_insert` returns `v` from `map.get_mut(k)` if the key exists, and otherwise calls `map.insert`. Does it compile?",
  opts: ["Yes: on the insert path `v` doesn't exist, so `map` is free", "No: E0499, the `get_mut` borrow is treated as live on the insert path too", "No: you can't return a reference from inside `if let`"],
  ans: 1,
  why: "Because `v` may be returned, its borrow of `*map` must last for the whole caller lifetime `'a`. Today's checker (NLL) gives a borrow one lifetime for all paths, so it still counts as live on the path where `get_mut` returned `None`. The program is actually safe: this is a known limitation, not a bug in your code.",
  key: "Returning a borrow on one branch can keep it alive on every branch. The current checker rejects this safe pattern. Use the entry API or check first.",
  explain: `<p>The code in the <b>Broken</b> variant is memory safe: when <code>get_mut</code> returns <code>None</code>, no reference into the map exists, so inserting is fine. But the borrow checker (NLL) gives the loan from line 4 one lifetime. Since <code>v</code> is returned on one path, that lifetime must cover all of <code>'a</code>, which includes lines 7 and 8. So <code>map.insert</code> looks like a second <code>&amp;mut</code>: E0499.</p>
<p>This is a well known case ("NLL problem case #3"). The next-generation borrow checker, <b>Polonius</b>, tracks which loans can reach each point and accepts it. It isn't stable yet, so for now you rewrite the code.</p>
<ul><li><b>Works</b>: the entry API (see the lab <i>HashMap and the entry API</i>). <code>map.entry(k.to_string()).or_insert(0)</code> does the lookup and the insert under one borrow. It builds a <code>String</code> key even when the entry exists.</li><li><b>Check first</b>: <code>contains_key</code>, then insert, then <code>get_mut</code>. No borrow is returned from a branch, so the checker is happy. It hashes the key twice.</li></ul>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::collections::HashMap;

fn first_or_insert<'a>(map: &'a mut HashMap<String, i32>, k: &str) -> &'a mut i32 {
    map.entry(k.to_string()).or_insert(0)
}

fn main() {
    let mut map = HashMap::new();
    map.insert(String::from("a"), 1);
    *first_or_insert(&mut map, "a") += 10;
    *first_or_insert(&mut map, "b") += 5;
    println!("a = {}, b = {}", map["a"], map["b"]);
}`,
      steps: [
        S(8, [f("main", [v("map", "HashMap<String, i32>", "own", "empty, no allocation yet")])], [],
          { n: "`HashMap::new()` doesn't allocate until the first insert." }),
        S(9, [nlMain()], [nlTable('{"a": 1}')]),
        S(4, [f("first_or_insert", [v("map", "&mut HashMap", "mut", null, "@main.map"), v("k", "&str", "ref", '"a"'), v("ret", "&mut i32", "mut", "→ value of \"a\"", "h1")]), f("main", [v("map", "HashMap<String, i32>", "own", "on hold", "h1")])], [nlTable('{"a": 1}')],
          { n: "`entry` takes the `&mut` once. `\"a\"` exists, so `or_insert` returns a `&mut i32` to its value. One borrow, one path." }),
        S(10, [nlMain()], [nlTable('{"a": 11}')],
          { n: "`+= 10` writes through the returned reference, then the borrow ends." }),
        S(4, [f("first_or_insert", [v("map", "&mut HashMap", "mut", null, "@main.map"), v("k", "&str", "ref", '"b"'), v("ret", "&mut i32", "mut", "→ value of \"b\"", "h1")]), f("main", [v("map", "HashMap<String, i32>", "own", "on hold", "h1")])], [nlTable('{"a": 11, "b": 0}')],
          { n: "`\"b\"` is missing, so `or_insert(0)` inserts it and returns a reference to the new 0." }),
        S(11, [nlMain()], [nlTable('{"a": 11, "b": 5}')]),
        S(12, [nlMain()], [nlTable('{"a": 11, "b": 5}')], { o: "a = 11, b = 5" }),
        S(13, [f("main", [v("map", "HashMap<String, i32>", "dropped")])], [hp("h1", "HashMap buckets", '{"a": 11, "b": 5}', "hash table", "freed")],
          { n: "Dropping the map frees the table and both `String` keys." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `use std::collections::HashMap;

fn first_or_insert<'a>(map: &'a mut HashMap<String, i32>, k: &str) -> &'a mut i32 {
    if let Some(v) = map.get_mut(k) {
        return v;
    }
    map.insert(k.to_string(), 0);
    map.get_mut(k).unwrap()
}

fn main() {
    let mut map = HashMap::new();
    map.insert(String::from("a"), 1);
    *first_or_insert(&mut map, "a") += 10;
    *first_or_insert(&mut map, "b") += 5;
    println!("a = {}, b = {}", map["a"], map["b"]);
}`,
      err: {
        kind: "compile", lines: [7, 8],
        text: `error[E0499]: cannot borrow \`*map\` as mutable more than once at a time
 --> src/main.rs:7:5
  |
3 | fn first_or_insert<'a>(map: &'a mut HashMap<String, i32>, k: &str) -> &'a mut i32 {
  |                    -- lifetime \`'a\` defined here
4 |     if let Some(v) = map.get_mut(k) {
  |                      --- first mutable borrow occurs here
5 |         return v;
  |                - returning this value requires that \`*map\` is borrowed for \`'a\`
6 |     }
7 |     map.insert(k.to_string(), 0);
  |     ^^^ second mutable borrow occurs here

error[E0499]: cannot borrow \`*map\` as mutable more than once at a time
 --> src/main.rs:8:5
  |
3 | fn first_or_insert<'a>(map: &'a mut HashMap<String, i32>, k: &str) -> &'a mut i32 {
  |                    -- lifetime \`'a\` defined here
4 |     if let Some(v) = map.get_mut(k) {
  |                      --- first mutable borrow occurs here
5 |         return v;
  |                - returning this value requires that \`*map\` is borrowed for \`'a\`
...
8 |     map.get_mut(k).unwrap()
  |     ^^^ second mutable borrow occurs here`,
      },
      steps: [
        S(13, [nlMain()], [nlTable('{"a": 1}')]),
        S(4, [f("first_or_insert", [v("map", "&mut HashMap", "mut", "lent to get_mut", "@main.map"), v("k", "&str", "ref", '"a"'), v("v", "&mut i32", "mut", "borrowed for 'a", "h1")]), f("main", [v("map", "HashMap<String, i32>", "own", "on hold", "h1")])], [nlTable('{"a": 1}')],
          { n: "`get_mut` reborrows `*map`. Because `v` may be returned as `&'a mut i32`, that reborrow must last for all of `'a`: until the caller is done with the result." }),
        S(5, [f("first_or_insert", [v("map", "&mut HashMap", "mut", "lent to get_mut", "@main.map"), v("k", "&str", "ref", '"a"'), v("v", "&mut i32", "mut", "returned", "h1")]), f("main", [v("map", "HashMap<String, i32>", "own", "on hold", "h1")])], [nlTable('{"a": 1}')],
          { n: "On the `Some` path this is exactly right: the caller gets a reference into the table." }),
        S(7, [f("first_or_insert", [v("map", "&mut HashMap", "bad", "still lent for 'a?", "@main.map"), v("k", "&str", "ref", '"b"'), v("v", "&mut i32", "end", "never existed")]), f("main", [v("map", "HashMap<String, i32>", "own", "on hold", "h1")])], [nlTable('{"a": 11}')],
          { n: "Now the `None` path, for `\"b\"`. No `v` exists, so `insert` would be safe. But NLL gives the line 4 loan one lifetime for every path, and that lifetime covers `'a`, so `*map` still counts as borrowed: E0499." }),
        S(8, [f("first_or_insert", [v("map", "&mut HashMap", "bad", "still lent for 'a?", "@main.map"), v("k", "&str", "ref", '"b"'), v("v", "&mut i32", "end", "never existed")]), f("main", [v("map", "HashMap<String, i32>", "own", "on hold", "h1")])], [nlTable('{"a": 11}')],
          { n: "Same error for the second `get_mut`. Polonius, the next borrow checker, sees that the loan only reaches the `return` path and accepts this. Today, rewrite it with the entry API." }),
      ],
    },
    {
      id: "check-first", name: "Check first",
      code: `use std::collections::HashMap;

fn first_or_insert<'a>(map: &'a mut HashMap<String, i32>, k: &str) -> &'a mut i32 {
    if !map.contains_key(k) {
        map.insert(k.to_string(), 0);
    }
    map.get_mut(k).unwrap()
}

fn main() {
    let mut map = HashMap::new();
    map.insert(String::from("a"), 1);
    *first_or_insert(&mut map, "a") += 10;
    *first_or_insert(&mut map, "b") += 5;
    println!("a = {}, b = {}", map["a"], map["b"]);
}`,
      steps: [
        S(12, [nlMain()], [nlTable('{"a": 1}')]),
        S(4, [f("first_or_insert", [v("map", "&mut HashMap", "mut", null, "@main.map"), v("k", "&str", "ref", '"a"')]), f("main", [v("map", "HashMap<String, i32>", "own", "on hold", "h1")])], [nlTable('{"a": 1}')],
          { n: "`contains_key` takes a short shared borrow and returns a `bool`. Nothing borrowed escapes the `if`." }),
        S(7, [f("first_or_insert", [v("map", "&mut HashMap", "mut", null, "@main.map"), v("k", "&str", "ref", '"a"'), v("ret", "&mut i32", "mut", "→ value of \"a\"", "h1")]), f("main", [v("map", "HashMap<String, i32>", "own", "on hold", "h1")])], [nlTable('{"a": 1}')],
          { n: "The only borrow that is returned is taken on the last line, after any insert. One path, so NLL accepts it." }),
        S(13, [nlMain()], [nlTable('{"a": 11}')]),
        S(5, [f("first_or_insert", [v("map", "&mut HashMap", "mut", null, "@main.map"), v("k", "&str", "ref", '"b"')]), f("main", [v("map", "HashMap<String, i32>", "own", "on hold", "h1")])], [nlTable('{"a": 11, "b": 0}')],
          { n: "`\"b\"` is missing, so it is inserted. The `&mut` for `insert` ends on this line." }),
        S(7, [f("first_or_insert", [v("map", "&mut HashMap", "mut", null, "@main.map"), v("k", "&str", "ref", '"b"'), v("ret", "&mut i32", "mut", "→ value of \"b\"", "h1")]), f("main", [v("map", "HashMap<String, i32>", "own", "on hold", "h1")])], [nlTable('{"a": 11, "b": 0}')],
          { n: "Second lookup for the same key: the price of this version." }),
        S(14, [nlMain()], [nlTable('{"a": 11, "b": 5}')]),
        S(15, [nlMain()], [nlTable('{"a": 11, "b": 5}')], { o: "a = 11, b = 5" }),
        S(16, [f("main", [v("map", "HashMap<String, i32>", "dropped")])], [hp("h1", "HashMap buckets", '{"a": 11, "b": 5}', "hash table", "freed")]),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ DISJOINT FIELDS */
const dfV2 = () => hp("h1", "[i32; 2]", "[1, 2]", "len 2 · cap 2 (full)");
const dfV3 = () => [hp("h1", "[i32; 2]", "[1, 2]", "old buffer", "freed"), hp("h2", "[i32; 4]", "[1, 2, 3, _]", "len 3 · cap 4")];
const dfV4 = (s = "live") => hp("h2", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4", s);
const dfS = (items = "h1") => [v("s.items", "Vec<i32>", "own", null, items), v("s.limit", "usize", "val", "4")];
const dfItems = (val) => v("items", "&mut Vec<i32>", "mut", val, "@main.s.items");
const dfLimit = () => v("limit", "&usize", "ref", null, "@main.s.limit");
const dfEnd = [v("items", "&mut Vec<i32>", "end", "borrow over"), v("limit", "&usize", "end", "borrow over")];
const dfSelf = (st) => v("self", "&mut Stack", st, "&mut s", "@main.s.items @main.s.limit");

RF.lab({
  id: "disjoint-fields", cat: "borrowing", title: "Borrowing two fields at once",
  q: "`items_mut(&mut self)` returns `&mut self.items` and `limit(&self)` returns `&self.limit`. Does `let items = s.items_mut(); let limit = s.limit();` compile if both are used afterwards?",
  opts: ["Yes: they touch different fields", "No: `items_mut` borrows all of `s` mutably, so `s.limit()` conflicts", "Only if `limit` is a `Copy` type"],
  ans: 1,
  why: "Inside one function the borrow checker tracks each field as its own place, so `&mut s.items` and `&s.limit` can coexist. A method call only shows its signature: `&mut self` borrows the whole `s`, and the returned `&mut Vec<i32>` keeps that whole borrow alive. Calling `s.limit()` then needs `&s`, which is error E0502.",
  key: "Borrowing fields directly splits the borrow. Going through `&mut self` methods borrows the whole struct. To hand out several fields, borrow them in place or return them together from one method.",
  explain: `<p>The borrow checker works with <b>places</b>: <code>s</code>, <code>s.items</code> and <code>s.limit</code> are three of them, and the last two don't overlap. So in <code>main</code>, a <code>&amp;mut s.items</code> and a <code>&amp;s.limit</code> can be live at the same time. Watch the arrows at lines 14 and 15 of the Works variant: each one points at a single field.</p>
<p>A method is checked from its signature alone. <code>fn items_mut(&amp;mut self) -&gt; &amp;mut Vec&lt;i32&gt;</code> says: give me exclusive access to all of <code>self</code>, and the result keeps that access going. The caller can't see that the body only touches <code>items</code>. This is deliberate: you can change the body later without breaking callers.</p>
<p>Fixes:</p>
<ul><li>Borrow the fields directly when you're inside the module that can see them.</li><li>Write one method that splits the borrow and returns all the parts, like <code>fn parts(&amp;mut self) -&gt; (&amp;mut Vec&lt;i32&gt;, &amp;usize)</code>. Inside the method, the fields are separate places again.</li><li>Copy small values out first: <code>let limit = *s.limit();</code> ends that borrow at once.</li></ul>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `struct Stack {
    items: Vec<i32>,
    limit: usize,
}

impl Stack {
    fn parts(&mut self) -> (&mut Vec<i32>, &usize) {
        (&mut self.items, &self.limit)
    }
}

fn main() {
    let mut s = Stack { items: vec![1, 2], limit: 4 };
    let items = &mut s.items;
    let limit = &s.limit;
    if items.len() < *limit {
        items.push(3);
    }
    println!("{:?}", s.items);
    let (items, limit) = s.parts();
    if items.len() < *limit {
        items.push(4);
    }
    println!("{:?}", s.items);
}`,
      steps: [
        S(13, [f("main", dfS())], [dfV2()],
          { n: "`s` is shown field by field. `s.items` owns a buffer on the heap, `s.limit` is a plain number on the stack." }),
        S(14, [f("main", [...dfS(), dfItems()])], [dfV2()],
          { n: "`&mut s.items` borrows just that field. `s.limit` is not part of this borrow." }),
        S(15, [f("main", [...dfS(), dfItems(), dfLimit()])], [dfV2()],
          { n: "A shared borrow of `s.limit` while `s.items` is mutably borrowed: fine, because the two places don't overlap." }),
        S(16, [f("main", [...dfS(), dfItems(), dfLimit()])], [dfV2()],
          { n: "`2 < 4`, so we push. Both borrows are used on this line." }),
        S(17, [f("main", [...dfS("h2"), dfItems(), v("limit", "&usize", "end", "borrow over")])], dfV3(),
          { n: "The buffer was full, so `push` moves to a new one with capacity 4. That's safe: nothing points into the old buffer." }),
        S(19, [f("main", [...dfS("h2"), ...dfEnd])], dfV3().slice(1),
          { o: "[1, 2, 3]", n: "Both borrows ended at their last use, so `s.items` can be read again." }),
        S(8, [f("Stack::parts", [dfSelf("mut")]), f("main", [...dfS("h2"), ...dfEnd])], dfV3().slice(1),
          { n: "Inside `parts`, `self.items` and `self.limit` are separate places again, so one `&mut` and one `&` can be taken together." }),
        S(20, [f("main", [...dfS("h2"), dfItems("new items"), v("limit", "&usize", "ref", "new limit", "@main.s.limit")])], dfV3().slice(1),
          { n: "New `items` and `limit` bindings shadow the old ones. The caller gets both borrows from one call. `s` stays borrowed as a whole while they live, but you already hold everything you need." }),
        S(21, [f("main", [...dfS("h2"), dfItems("new items"), v("limit", "&usize", "ref", "new limit", "@main.s.limit")])], dfV3().slice(1),
          { n: "`3 < 4`, push again." }),
        S(22, [f("main", [...dfS("h2"), dfItems("new items"), v("limit", "&usize", "end", "borrow over")])], [dfV4()],
          { n: "There is room this time: `len` becomes 4, no new allocation." }),
        S(24, [f("main", [...dfS("h2"), ...dfEnd])], [dfV4()],
          { o: "[1, 2, 3, 4]" }),
        S(25, [f("main", [v("s.items", "Vec<i32>", "dropped"), v("s.limit", "usize", "dropped")])], [dfV4("freed")]),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `struct Stack {
    items: Vec<i32>,
    limit: usize,
}

impl Stack {
    fn items_mut(&mut self) -> &mut Vec<i32> {
        &mut self.items
    }
    fn limit(&self) -> &usize {
        &self.limit
    }
}

fn main() {
    let mut s = Stack { items: vec![1, 2], limit: 4 };
    let items = s.items_mut();
    let limit = s.limit();
    if items.len() < *limit {
        items.push(3);
    }
    println!("{:?}", s.items);
}`,
      err: {
        kind: "compile", lines: [18],
        text: `error[E0502]: cannot borrow \`s\` as immutable because it is also borrowed as mutable
  --> src/main.rs:18:17
   |
17 |     let items = s.items_mut();
   |                 - mutable borrow occurs here
18 |     let limit = s.limit();
   |                 ^ immutable borrow occurs here
19 |     if items.len() < *limit {
   |        ----- mutable borrow later used here`,
      },
      steps: [
        S(16, [f("main", dfS())], [dfV2()]),
        S(8, [f("Stack::items_mut", [dfSelf("mut")]), f("main", dfS())], [dfV2()],
          { n: "`&mut self` is a borrow of all of `s`: both fields." }),
        S(17, [f("main", [...dfS(), dfItems("holds &mut s")])], [dfV2()],
          { n: "The arrow points at `s.items`, but the caller only knows the signature. The result is tied to the `&mut self` borrow, so as far as `main` is concerned, all of `s` stays mutably borrowed while `items` lives." }),
        S(18, [f("main", [...dfS(), dfItems("holds &mut s"), v("limit", "&usize", "bad", "needs &s", "@main.s.limit")])], [dfV2()],
          { n: "`s.limit()` needs `&s`, and `s` is still mutably borrowed through `items`, which is used on line 19. That's E0502, even though the two methods touch different fields." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ impl trait captures */
const ITC_FNS = `fn evens(v: &Vec<i32>) -> impl Iterator<Item = &i32> {
    v.iter().filter(|x| *x % 2 == 0)
}

fn long_words(text: &str, min: usize) -> impl Iterator<Item = String> + '_ {
    text.split(' ').filter(move |w| w.len() >= min).map(String::from)
}
`;
const ITC_MAIN = `
fn main() {
    let v = vec![1, 2, 3, 4];
    let e: Vec<&i32> = evens(&v).collect();
    println!("{e:?}");
    let text = String::from("a borrow checker test");
    let words = long_words(&text, 5);
    for w in words {
        println!("{w}");
    }
}`;
const ITC_V = () => v("v", "Vec<i32>", "own", null, "h1");
const ITC_HV = (s = "live") => hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4", s);
const ITC_E = () => v("e", "Vec<&i32>", "own", null, "h2");
const ITC_HE = (s = "live") => hp("h2", "[&i32; 2]", "[●, ●]", "points into v's buffer", s, s === "live" ? "h1" : undefined);
const ITC_HT = (s = "live") => hp("h3", "str", "\"a borrow checker test\"", "21 bytes", s);

RF.lab({
  id: "impl-trait-captures", cat: "borrowing", title: "Returning iterators that borrow: + '_",
  q: "`fn long_words(text: &str, min: usize) -> impl Iterator<Item = String>` returns `text.split(' ').filter(..).map(String::from)`. The items are owned `String`s. Does it compile in edition 2021?",
  opts: ["Yes: the items are owned, so nothing is borrowed", "No: the iterator itself still borrows `text`, and the return type has to say so with `+ '_`", "Only if `text` is a `String` instead of `&str`"],
  ans: 1,
  why: "The items are owned, but the iterator that makes them is not: `Split` keeps a `&str` into `text` and reads from it on every `next`. In edition 2021, `impl Trait` in return position only captures the lifetimes that appear in its bounds. `Iterator<Item = String>` names none, so rustc reports E0700. `+ '_` adds the lifetime to the bounds.",
  key: "A returned `impl Iterator` that holds a borrow must mention that lifetime: `-> impl Iterator<Item = String> + '_`. The caller then can't drop the source while the iterator is alive.",
  explain: `<p><code>impl Iterator</code> in return position hides a concrete type, here <code>Map&lt;Filter&lt;Split&lt;'_, char&gt;, ..&gt;, ..&gt;</code>. That hidden type contains a <code>&amp;str</code> into the caller's <code>String</code>. Watch <code>words</code> in the Memory view at line 14: it is a small struct on the stack with an arrow into <code>text</code>'s heap buffer.</p>
<ul><li><code>evens</code> compiles without help: <code>Item = &amp;i32</code> already names the input lifetime (by elision), so the hidden type may use it.</li><li><code>long_words</code> has <code>Item = String</code>, which names no lifetime. Edition 2021 then assumes the hidden type borrows nothing, and the <b>No + '_</b> variant fails with E0700. Writing <code>+ '_</code> (or <code>+ 'a</code> with a named lifetime) says "this iterator may borrow from the input".</li><li>Edition 2024 changed the rule: return-position <code>impl Trait</code> captures every lifetime in scope, so <code>+ '_</code> is no longer needed there. The precise form, which works in both, is <code>+ use&lt;'_&gt;</code>: it lists exactly what the hidden type captures.</li></ul>
<p>The signature is a promise to the caller. Because <code>words</code> borrows <code>text</code>, the <b>Drop too early</b> variant can't free <code>text</code> while the loop still reads from it: E0505, the same rule as Borrowing into a Vec.</p>`,
  variants: [
    {
      id: "works", name: "Works (+ '_)",
      code: ITC_FNS + ITC_MAIN,
      steps: [
        S(10, [f("main", [ITC_V()])], [ITC_HV()],
          { n: "`v` owns a heap buffer of four `i32`s." }),
        S(2, [f("main", [ITC_V()]), f("evens", [v("v", "&Vec<i32>", "ref", null, "@main.v")])], [ITC_HV()],
          { n: "`evens` returns a `Filter` over `v.iter()`. `Item = &i32` already mentions the borrowed lifetime, so elision ties the iterator to `v`." }),
        S(11, [f("main", [ITC_V(), ITC_E()])], [ITC_HV(), ITC_HE()],
          { n: "`collect` runs the iterator. `e` holds two references into `v`'s buffer: `&2` and `&4`." }),
        S(12, [f("main", [ITC_V(), ITC_E()])], [ITC_HV(), ITC_HE()],
          { o: "[2, 4]" }),
        S(13, [f("main", [ITC_V(), ITC_E(), v("text", "String", "own", null, "h3")])], [ITC_HV(), ITC_HE(), ITC_HT()],
          { n: "`text` owns 21 bytes on the heap." }),
        S(6, [f("main", [ITC_V(), ITC_E(), v("text", "String", "own", null, "h3")]),
              f("long_words", [v("text", "&str", "ref", null, "h3"), v("min", "usize", "val", "5")])], [ITC_HV(), ITC_HE(), ITC_HT()],
          { n: "Nothing runs yet: `split`, `filter` and `map` only build a struct. `Split` stores the `&str`, the closure stores `min` by value." }),
        S(14, [f("main", [ITC_V(), ITC_E(), v("text", "String", "own", null, "h3"), v("words", "impl Iterator", "ref", "Map<Filter<Split>> · min 5", "h3")])], [ITC_HV(), ITC_HE(), ITC_HT()],
          { n: "`words` lives on the stack, but its `Split` state points into `text`'s buffer. That borrow is why the return type needs `+ '_`." }),
        S(16, [f("main", [ITC_V(), ITC_E(), v("text", "String", "own", null, "h3"), v("words", "impl Iterator", "moved", "moved into the loop"), v("w", "String", "own", null, "h4")])],
          [ITC_HV(), ITC_HE(), ITC_HT(), hp("h4", "str", "\"borrow\"", "6 bytes, copied from text")],
          { o: "borrow", n: "`next` skips `\"a\"` (too short) and copies `\"borrow\"` into a new `String`. The item is owned, the iterator is not." }),
        S(16, [f("main", [ITC_V(), ITC_E(), v("text", "String", "own", null, "h3"), v("words", "impl Iterator", "moved", "moved into the loop"), v("w", "String", "own", null, "h5")])],
          [ITC_HV(), ITC_HE(), ITC_HT(), hp("h4", "str", "\"borrow\"", "6 bytes", "freed"), hp("h5", "str", "\"checker\"", "7 bytes, copied from text")],
          { o: "checker", n: "The previous `w` was dropped at the end of its iteration. `next` copies `\"checker\"` into a new `String`, and the loop body prints it." }),
        S(18, [f("main", [v("v", "Vec<i32>", "dropped"), v("e", "Vec<&i32>", "dropped"), v("text", "String", "dropped")])],
          [ITC_HV("freed"), ITC_HE("freed"), ITC_HT("freed"), hp("h5", "str", "\"checker\"", "7 bytes", "freed")],
          { n: "This `w` was dropped too. The next call to `next` filtered out `\"test\"` (4 bytes) and returned `None`, so the loop ended. `text`, `e` and `v` are dropped in reverse order and their buffers freed." }),
      ],
    },
    {
      id: "no-bound", name: "No + '_",
      code: ITC_FNS.replace(" + '_ {", " {") + ITC_MAIN,
      err: {
        kind: "compile", lines: [5, 6],
        text: `error[E0700]: hidden type for \`impl Iterator<Item = String>\` captures lifetime that does not appear in bounds
 --> src/main.rs:6:5
  |
5 | fn long_words(text: &str, min: usize) -> impl Iterator<Item = String> {
  |                     ----                 ---------------------------- opaque type defined here
  |                     |
  |                     hidden type \`Map<Filter<Split<'_, char>, ..>, ..>\` captures the anonymous lifetime defined here
6 |     text.split(' ').filter(move |w| w.len() >= min).map(String::from)
  |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  |
help: add a \`use<...>\` bound to explicitly capture \`'_\`
  |
5 | fn long_words(text: &str, min: usize) -> impl Iterator<Item = String> + use<'_> {
  |                                                                       +++++++++`,
      },
      steps: [
        S(6, [f("main", [v("text", "String", "own", null, "h3")]),
              f("long_words", [v("text", "&str", "ref", null, "h3"), v("min", "usize", "val", "5")])], [ITC_HT()],
          { n: "The hidden type holds `text`, a `&str` with the caller's lifetime." }),
        S(5, [f("main", [v("text", "String", "own", null, "h3")]),
              f("long_words", [v("text", "&str", "bad", "lifetime not in bounds", "h3"), v("min", "usize", "val", "5")])], [ITC_HT()],
          { n: "But `impl Iterator<Item = String>` mentions no lifetime. In edition 2021 that promises the iterator borrows nothing, which is false. rustc rejects it." }),
      ],
    },
    {
      id: "drop-early", name: "Drop too early",
      code: ITC_FNS + ITC_MAIN.replace("    for w in words {", "    drop(text);\n    for w in words {"),
      err: {
        kind: "compile", lines: [15, 16],
        text: `error[E0505]: cannot move out of \`text\` because it is borrowed
  --> src/main.rs:15:10
   |
13 |     let text = String::from("a borrow checker test");
   |         ---- binding \`text\` declared here
14 |     let words = long_words(&text, 5);
   |                            ----- borrow of \`text\` occurs here
15 |     drop(text);
   |          ^^^^ move out of \`text\` occurs here
16 |     for w in words {
   |              ----- borrow later used here`,
      },
      steps: [
        S(14, [f("main", [ITC_V(), ITC_E(), v("text", "String", "own", null, "h3"), v("words", "impl Iterator", "ref", "Map<Filter<Split>> · min 5", "h3")])], [ITC_HV(), ITC_HE(), ITC_HT()],
          { n: "Thanks to `+ '_`, the compiler knows `words` borrows `text`." }),
        S(15, [f("main", [ITC_V(), ITC_E(), v("text", "String", "moved"), v("words", "impl Iterator", "bad", "dangling", "h3")])], [ITC_HV(), ITC_HE(), ITC_HT("freed")],
          { n: "Hypothetically: `drop(text)` frees the buffer while `words` still points into it." }),
        S(16, [f("main", [ITC_V(), ITC_E(), v("text", "String", "moved"), v("words", "impl Iterator", "bad", "dangling", "h3")])], [ITC_HV(), ITC_HE(), ITC_HT("freed")],
          { n: "The loop would read freed memory. The borrow in the signature is what lets rustc catch this in `main`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ self-referential */
const srBuf = () => hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11");

RF.lab({
  id: "self-referential", cat: "borrowing", title: "Self-referential structs: why a struct can't borrow its own field",
  q: "`parse` creates a `String` called `text`, slices its first word into `first`, and returns `Parsed { text, first }`. What happens?",
  opts: ["It compiles: the bytes are on the heap, so the slice stays valid when the struct moves", "rustc rejects it: `text` is borrowed by `first`, so it can't be moved into the struct and returned", "It compiles, but `first` dangles at runtime"],
  ans: 1,
  why: "`first` is a borrow of the local variable `text`. Building the struct moves `text`, and returning it ends `parse`'s frame. The borrow checker forbids moving a value while it's borrowed (E0505) and returning a reference to a local (E0515). It never looks at whether the bytes live on the heap.",
  key: "A struct can't hold both an owner and a reference into that owner. Keep the owner outside, or store an index or range instead of a reference.",
  explain: `<p>A self-referential struct is one where one field points into another field of the same struct. In Rust you can write the type, <code>struct Parsed&lt;'a&gt; { text: String, first: &amp;'a str }</code>, but you can't build a useful value of it, because every move of the struct would also move the thing <code>first</code> points to.</p>
<p>In the <b>Both in one</b> variant, watch <code>first</code> at line 9: it borrows <code>parse.text</code>, and that variable is about to move into the struct and then vanish with the frame. rustc reasons about variables, not about where the bytes happen to live. Even if it did, the struct could later call <code>text.push_str(..)</code>, reallocate, and leave <code>first</code> pointing at the freed buffer, the same bug as in the Borrowing into a Vec lab.</p>
<ul><li><b>Owner outside</b>: the <code>String</code> lives in <code>main</code>, and the struct only borrows it. You can move the struct freely, because the owner never moves.</li><li><b>Store a range</b>: keep <code>0..5</code> instead of a reference, and slice on demand. Indexes stay correct after a move.</li></ul>
<p>Some types really must point into themselves, like the state machine behind an <code>async fn</code>. Those use <code>Pin</code> to promise they will never move again: see the Pin lab.</p>`,
  variants: [
    {
      id: "outside", name: "Owner outside",
      code: `struct Parsed<'a> {
    first: &'a str,
}

fn parse(text: &str) -> Parsed<'_> {
    Parsed { first: text.split(' ').next().unwrap() }
}

fn main() {
    let text = String::from("hello world");
    let p = parse(&text);
    let moved = p;
    println!("first word: {}", moved.first);
}`,
      steps: [
        S(10, [f("main", [v("text", "String", "own", null, "h1")])], [srBuf()],
          { n: "`main` owns the `String`. It will stay in this frame for the whole program." }),
        S(6, [f("parse", [v("text", "&str", "ref", "ptr +0 · len 11", "h1")]), f("main", [v("text", "String", "own", null, "h1")])], [srBuf()],
          { n: "`parse` only gets a borrow. It returns a slice of the first 5 bytes, wrapped in `Parsed`." }),
        S(11, [f("main", [v("text", "String", "own", null, "h1"), v("p.first", "&str", "ref", "ptr +0 · len 5", "h1")])], [srBuf()],
          { n: "`p` is 16 bytes: a pointer and a length. Its lifetime `'a` is tied to `main`'s `text`, which hasn't moved." }),
        S(12, [f("main", [v("text", "String", "own", null, "h1"), v("p.first", "&str", "moved", "moved → moved"), v("moved.first", "&str", "ref", "ptr +0 · len 5", "h1")])], [srBuf()],
          { n: "Moving the struct copies its 16 bytes. The pointer inside still aims at the same bytes, because the owner `text` didn't move." }),
        S(13, [f("main", [v("text", "String", "own", null, "h1"), v("p.first", "&str", "moved", "moved → moved"), v("moved.first", "&str", "ref", "ptr +0 · len 5", "h1")])], [srBuf()],
          { o: "first word: hello" }),
        S(14, [f("main", [v("text", "String", "dropped"), v("p.first", "&str", "moved", "moved → moved"), v("moved.first", "&str", "dropped")])], [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11", "freed")],
          { n: "`moved` drops first, then `text` frees the buffer. No reference outlives it." }),
      ],
    },
    {
      id: "broken", name: "Both in one",
      code: `struct Parsed<'a> {
    text: String,
    first: &'a str,
}

fn parse<'a>(input: &str) -> Parsed<'a> {
    let text = input.to_string();
    let first = text.split(' ').next().unwrap();
    Parsed { text, first }
}

fn main() {
    let p = parse("hello world");
    println!("{}", p.first);
}`,
      err: {
        kind: "compile", lines: [9],
        text: `error[E0515]: cannot return value referencing local variable \`text\`
 --> src/main.rs:9:5
  |
8 |     let first = text.split(' ').next().unwrap();
  |                 ---- \`text\` is borrowed here
9 |     Parsed { text, first }
  |     ^^^^^^^^^^^^^^^^^^^^^^ returns a value referencing data owned by the current function

error[E0505]: cannot move out of \`text\` because it is borrowed
 --> src/main.rs:9:14
  |
6 | fn parse<'a>(input: &str) -> Parsed<'a> {
  |          -- lifetime \`'a\` defined here
7 |     let text = input.to_string();
  |         ---- binding \`text\` declared here
8 |     let first = text.split(' ').next().unwrap();
  |                 ---- borrow of \`text\` occurs here
9 |     Parsed { text, first }
  |     ---------^^^^---------
  |     |        |
  |     |        move out of \`text\` occurs here
  |     returning this value requires that \`text\` is borrowed for \`'a\``,
      },
      steps: [
        S(7, [f("parse", [v("input", "&str", "ref", '"hello world" (static)'), v("text", "String", "own", null, "h1")]), f("main", [v("p", "Parsed", "uninit")])], [srBuf()],
          { n: "`text` is a local of `parse`. It owns a fresh heap copy of the input." }),
        S(8, [f("parse", [v("input", "&str", "ref", '"hello world" (static)'), v("text", "String", "own", null, "h1"), v("first", "&str", "ref", "borrows text", "@parse.text")]), f("main", [v("p", "Parsed", "uninit")])], [srBuf()],
          { n: "To the borrow checker, `first` is a borrow of the variable `text`. That borrow must stay valid for as long as `first` is used." }),
        S(9, [f("parse", [v("input", "&str", "ref", '"hello world" (static)'), v("text", "String", "moved", "moved → struct"), v("first", "&str", "bad", "borrow of a moved value", "@parse.text")]), f("main", [v("p", "Parsed", "uninit")])], [srBuf()],
          { n: "Hypothetically: `Parsed { text, first }` moves `text` into the struct. `first` still points at the old place, `parse.text`, which no longer owns anything. That's E0505." }),
        S(13, [f("parse", [v("text", "String", "moved", "moved → struct"), v("first", "&str", "bad", "borrow of a moved value", "@parse.text")], { st: "done" }), f("main", [v("p.text", "String", "own", null, "h1"), v("p.first", "&str", "bad", "points into parse's dead frame", "@parse.text")])], [srBuf()],
          { n: "Then `parse` returns and its frame is gone, but `p.first` would still be tied to it. That's E0515. The bytes happen to be on the heap, yet `p.text.push_str(..)` could reallocate them at any time, so rustc can't accept this either way." }),
      ],
    },
    {
      id: "range", name: "Store a range",
      code: `struct Parsed {
    text: String,
    first: std::ops::Range<usize>,
}

impl Parsed {
    fn new(input: &str) -> Parsed {
        let text = input.to_string();
        let end = text.find(' ').unwrap_or(text.len());
        Parsed { text, first: 0..end }
    }

    fn first(&self) -> &str {
        &self.text[self.first.clone()]
    }
}

fn main() {
    let p = Parsed::new("hello world");
    let moved = p;
    println!("first word: {}", moved.first());
    println!("whole: {}", moved.text);
}`,
      steps: [
        S(9, [f("Parsed::new", [v("input", "&str", "ref", '"hello world" (static)'), v("text", "String", "own", null, "h1"), v("end", "usize", "val", "5")]), f("main", [v("p", "Parsed", "uninit")])], [srBuf()],
          { n: "Instead of a slice, find where the first word ends: byte 5. `end` is a plain number, not a borrow." }),
        S(10, [f("Parsed::new", [v("input", "&str", "ref", '"hello world" (static)'), v("text", "String", "moved", "moved → struct"), v("end", "usize", "val", "5")]), f("main", [v("p", "Parsed", "uninit")])], [srBuf()],
          { n: "Moving `text` into the struct is fine: nothing borrows it." }),
        S(19, [f("main", [v("p.text", "String", "own", null, "h1"), v("p.first", "Range<usize>", "val", "0..5")])], [srBuf()],
          { n: "`Parsed` has no lifetime parameter. It owns everything it needs, so it can be returned, stored or sent anywhere." }),
        S(20, [f("main", [v("p.text", "String", "moved", "moved → moved"), v("p.first", "Range<usize>", "moved", "moved → moved"), v("moved.text", "String", "own", null, "h1"), v("moved.first", "Range<usize>", "val", "0..5")])], [srBuf()],
          { n: "Move it: the 24-byte `String` header and the range are copied to a new place. `0..5` still means the same bytes, wherever the struct ends up." }),
        S(14, [f("Parsed::first", [v("self", "&Parsed", "ref", null, "@main.moved.text"), v("(return)", "&str", "ref", "ptr +0 · len 5", "h1")]), f("main", [v("p.text", "String", "moved", "moved → moved"), v("p.first", "Range<usize>", "moved", "moved → moved"), v("moved.text", "String", "own", null, "h1"), v("moved.first", "Range<usize>", "val", "0..5")])], [srBuf()],
          { n: "The slice is made on demand, from `&self`. Its lifetime is the borrow of `moved`, so it can't outlive the struct." }),
        S(21, [f("main", [v("p.text", "String", "moved", "moved → moved"), v("p.first", "Range<usize>", "moved", "moved → moved"), v("moved.text", "String", "own", null, "h1"), v("moved.first", "Range<usize>", "val", "0..5")])], [srBuf()],
          { o: "first word: hello" }),
        S(22, [f("main", [v("p.text", "String", "moved", "moved → moved"), v("p.first", "Range<usize>", "moved", "moved → moved"), v("moved.text", "String", "own", null, "h1"), v("moved.first", "Range<usize>", "val", "0..5")])], [srBuf()],
          { o: "whole: hello world" }),
        S(23, [f("main", [v("p.text", "String", "moved", "moved → moved"), v("p.first", "Range<usize>", "moved", "moved → moved"), v("moved.text", "String", "dropped"), v("moved.first", "Range<usize>", "dropped")])], [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11", "freed")],
          { n: "`moved` drops and frees the buffer. `p` was moved out, so it drops nothing." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ option-as-mut */
const OA_T = (val, s = "live") => hp("h1", "heap bytes", val, `len ${val.length - 2}`, s);
const OA_N = (val, s = "live") => hp("h2", "heap bytes", val, `len ${val.length - 2}`, s);
const OA_TV = () => v("title", "Option<String>", "own", "Some(ptr)", "h1");
RF.lab({
  id: "option-as-mut", cat: "borrowing", title: "Changing what's inside an Option: as_mut, if let Some(x) = &mut, get_or_insert_with",
  q: "`title` is `Some(String::from(\"draft\"))`. After `if let Some(s) = title.as_mut() { s.push_str(\" v2\"); }`, what does `title` hold?",
  opts: ["`Some(\"draft v2\")`", "`Some(\"draft\")`: `s` was a copy", "Nothing: the `String` moved into `s`, so `title` can't be used"],
  ans: 0,
  why: "`as_mut` turns `&mut Option<String>` into `Option<&mut String>`. `s` is a mutable reference to the `String` that stays inside `title`, so `push_str` edits it in place. Nothing moves and nothing is copied.",
  key: "To edit the value inside an `Option` without taking it out, borrow it: `opt.as_mut()` or `if let Some(x) = &mut opt`. `get_or_insert_with` fills a `None` first.",
  explain: `<p>Matching <code>if let Some(s) = opt</code> on the <code>Option</code> itself binds by value: the <code>String</code> moves out into <code>s</code>, and it's dropped when the block ends. Your edit is lost and <code>opt</code> is left partly moved. To edit in place, match on a mutable borrow instead:</p>
<ul><li><code>opt.as_mut()</code> gives <code>Option&lt;&amp;mut String&gt;</code>. It also chains: <code>opt.as_mut().map(|s| s.push('!'))</code>.</li>
<li><code>if let Some(s) = &amp;mut opt</code> does the same through binding modes (see <b>Matching by reference</b>).</li>
<li><code>opt.get_or_insert_with(|| ...)</code> returns <code>&amp;mut T</code>. If <code>opt</code> is <code>None</code>, it first runs the closure and stores the result. If it's already <code>Some</code>, the closure never runs.</li></ul>
<p><code>opt.unwrap().push_str(..)</code> has the same problem as the broken variant: <code>unwrap</code> takes <code>self</code>, so it consumes the <code>Option</code>, and the edited <code>String</code> is a temporary that's dropped at the end of the statement. Use <code>opt.as_mut().unwrap()</code> if you really want to unwrap.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let mut title = Some(String::from("draft"));
    if let Some(s) = title.as_mut() {
        s.push_str(" v2");
    }
    if let Some(s) = &mut title {
        s.push('!');
    }
    println!("{title:?}");
    let mut note: Option<String> = None;
    let n = note.get_or_insert_with(|| String::from("new"));
    n.push_str(" note");
    println!("{note:?}");
    let again = note.get_or_insert_with(|| String::from("unused"));
    println!("{again}");
}`,
      steps: [
        S(2, [f("main", [OA_TV()])], [OA_T('"draft"')],
          { n: "The `String`'s bytes are on the heap. `title` is `Some` around the `String`'s pointer, length and capacity." }),
        S(3, [f("main", [OA_TV(), v("s", "&mut String", "mut", null, "@title")])], [OA_T('"draft"')],
          { n: "`as_mut()` borrows `title` mutably and returns `Option<&mut String>`. `s` points at the `String` that is still inside `title`." }),
        S(4, [f("main", [OA_TV(), v("s", "&mut String", "mut", null, "@title")])], [OA_T('"draft v2"')],
          { n: "`push_str` writes through `s`. The `String` it changes is the one `title` owns." }),
        S(6, [f("main", [OA_TV(), v("s", "&mut String", "mut", null, "@title")])], [OA_T('"draft v2"')],
          { n: "Same thing, different spelling: matching on `&mut title` makes `s` a `&mut String` too. The first `s` ended with its block." }),
        S(7, [f("main", [OA_TV(), v("s", "&mut String", "mut", null, "@title")])], [OA_T('"draft v2!"')]),
        S(9, [f("main", [OA_TV()])], [OA_T('"draft v2!"')],
          { o: "Some(\"draft v2!\")", n: "Both edits landed in `title`. Nothing was moved out." }),
        S(10, [f("main", [OA_TV(), v("note", "Option<String>", "val", "None")])], [OA_T('"draft v2!"')],
          { n: "`None` owns nothing, so there's no heap buffer yet." }),
        S(11, [f("main", [OA_TV(), v("note", "Option<String>", "own", "Some(ptr)", "h2"), v("n", "&mut String", "mut", null, "@note")])], [OA_T('"draft v2!"'), OA_N('"new"')],
          { n: "`note` was `None`, so `get_or_insert_with` runs the closure, stores `Some(\"new\")` in `note`, and returns a `&mut String` to it." }),
        S(12, [f("main", [OA_TV(), v("note", "Option<String>", "own", "Some(ptr)", "h2"), v("n", "&mut String", "mut", null, "@note")])], [OA_T('"draft v2!"'), OA_N('"new note"')],
          { n: "The edit goes into the `String` inside `note`. This is `n`'s last use, so its borrow ends here." }),
        S(13, [f("main", [OA_TV(), v("note", "Option<String>", "own", "Some(ptr)", "h2"), v("n", "&mut String", "end", "borrow over")])], [OA_T('"draft v2!"'), OA_N('"new note"')],
          { o: "Some(\"new note\")" }),
        S(14, [f("main", [OA_TV(), v("note", "Option<String>", "own", "Some(ptr)", "h2"), v("n", "&mut String", "end", "borrow over"), v("again", "&mut String", "mut", null, "@note")])], [OA_T('"draft v2!"'), OA_N('"new note"')],
          { n: "`note` is already `Some`, so the closure never runs: `\"unused\"` is never allocated. `again` borrows the existing `String`." }),
        S(15, [f("main", [OA_TV(), v("note", "Option<String>", "own", "Some(ptr)", "h2"), v("n", "&mut String", "end", "borrow over"), v("again", "&mut String", "mut", null, "@note")])], [OA_T('"draft v2!"'), OA_N('"new note"')],
          { o: "new note" }),
        S(16, [f("main", [v("title", "Option<String>", "dropped"), v("note", "Option<String>", "dropped"), v("n", "&mut String", "end", "borrow over"), v("again", "&mut String", "end", "borrow over")])], [OA_T('"draft v2!"', "freed"), OA_N('"new note"', "freed")],
          { n: "Both `Option`s still own their `String`s, so dropping them frees both buffers." }),
      ],
    },
    {
      id: "moved-out", name: "if let Some(s) = opt",
      code: `fn main() {
    let title = Some(String::from("draft"));
    if let Some(mut s) = title {
        s.push_str(" v2");
    }
    println!("{title:?}");
}`,
      err: {
        kind: "compile", lines: [6],
        text: `error[E0382]: borrow of partially moved value: \`title\`
 --> src/main.rs:6:16
  |
3 |     if let Some(mut s) = title {
  |                 ----- value partially moved here
...
6 |     println!("{title:?}");
  |                ^^^^^ value borrowed here after partial move
  |
  = note: partial move occurs because value has type \`String\`, which does not implement the \`Copy\` trait`,
      },
      steps: [
        S(2, [f("main", [OA_TV()])], [OA_T('"draft"')]),
        S(3, [f("main", [v("title", "Option<String>", "moved", "Some(moved → s)"), v("s", "String", "own", "ptr · len 5", "h1")])], [OA_T('"draft"')],
          { n: "No `&mut`, no `as_mut()`: the pattern binds by value, so the `String` moves out of `title` into `s`." }),
        S(4, [f("main", [v("title", "Option<String>", "moved", "Some(moved → s)"), v("s", "String", "own", "ptr · len 8", "h1")])], [OA_T('"draft v2"')],
          { n: "The edit happens, but to `s`'s `String`, which `title` no longer owns." }),
        S(5, [f("main", [v("title", "Option<String>", "moved", "Some(moved → s)"), v("s", "String", "dropped")])], [OA_T('"draft v2"', "freed")],
          { n: "`s` goes out of scope at the end of the block, and the edited `String` is freed. The edit is lost." }),
        S(6, [f("main", [v("title", "Option<String>", "bad", "Some(<moved>)")])], [OA_T('"draft v2"', "freed")],
          { n: "Printing `title` would read a `String` that was moved out and freed, so rustc rejects the program. Fix: `let mut title` and `if let Some(s) = title.as_mut()`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ aliasing */
const AL_FNS = `fn add_into(dst: &mut i32, src: &i32) {
    *dst += *src;
}

fn double_into(dst: &mut i32, src: &i32) {
    *dst = 0;
    *dst += *src * 2;
}
`;

RF.lab({
  id: "aliasing", cat: "borrowing", title: "No aliasing &mut: why swap(&mut x, &mut x) won't compile",
  q: "`fn add_into(dst: &mut i32, src: &i32)` works fine with two different variables. What happens with `add_into(&mut n, &n)`?",
  opts: ["It compiles and adds `n` to itself", "It fails with E0502: `n` can't be borrowed as `&` while it is already borrowed as `&mut`", "It compiles, but panics at runtime because the two references overlap"],
  ans: 1,
  why: "`&mut n` is live for the whole call, and `&n` is created while it is live. A `&mut` must be the only way to reach `n`, so the shared borrow is rejected with E0502. The checker looks only at the call and the signature, not at what the function body does.",
  key: "A `&mut T` parameter promises the function that nothing else points at that value during the call. That promise is what lets the compiler optimise and what keeps the code correct.",
  explain: `<p>In <b>Works</b>, <code>dst</code> and <code>src</code> point at two different variables. Because a <code>&amp;mut</code> can never overlap another live reference, the compiler may assume inside <code>double_into</code> that writing <code>*dst = 0</code> leaves <code>*src</code> unchanged. It can read <code>*src</code> once into a register and reuse it.</p>
<p>In <b>Same variable</b>, both parameters would point at <code>n</code>. Then <code>*dst = 0</code> also sets <code>*src</code> to 0, and <code>double_into</code> returns 0 instead of double. Worse, the answer would depend on whether the optimiser kept <code>*src</code> in a register. C has this problem (it is why C has the <code>restrict</code> keyword); Rust rules it out at every call site.</p>
<p><code>std::mem::swap(&amp;mut a, &amp;mut a)</code> is the same rule with two <code>&amp;mut</code>: error E0499. Swapping a value with itself would be harmless, but <code>swap</code> is written assuming its two arguments are different places. See <b>Shared borrows</b> and <b>Reborrowing &amp;mut</b> for the basic rules.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: AL_FNS + `
fn main() {
    let mut total = 10;
    let step = 7;
    add_into(&mut total, &step);
    println!("total = {total}");
    let mut out = 1;
    double_into(&mut out, &step);
    println!("out = {out}");
}`,
      steps: [
        S(11, [f("main", [v("total", "i32", "val", "10")])], []),
        S(12, [f("main", [v("total", "i32", "val", "10"), v("step", "i32", "val", "7")])], []),
        S(2, [f("add_into", [v("dst", "&mut i32", "mut", null, "@main.total"), v("src", "&i32", "ref", null, "@main.step")]), f("main", [v("total", "i32", "val", "17"), v("step", "i32", "val", "7")])], [],
          { n: "`dst` points at `total`, `src` at `step`: two different places. `10 + 7 = 17` is written into `total`." }),
        S(14, [f("main", [v("total", "i32", "val", "17"), v("step", "i32", "val", "7")])], [],
          { o: "total = 17", n: "The call is over, so both borrows ended and `total` can be read again." }),
        S(15, [f("main", [v("total", "i32", "val", "17"), v("step", "i32", "val", "7"), v("out", "i32", "val", "1")])], []),
        S(6, [f("double_into", [v("dst", "&mut i32", "mut", null, "@main.out"), v("src", "&i32", "ref", null, "@main.step")]), f("main", [v("total", "i32", "val", "17"), v("step", "i32", "val", "7"), v("out", "i32", "val", "0")])], [],
          { n: "`*dst = 0` clears `out`. Since `dst` is a `&mut`, no other reference can point at `out`, so `*src` is still 7. The compiler may even have loaded it into a register already." }),
        S(7, [f("double_into", [v("dst", "&mut i32", "mut", null, "@main.out"), v("src", "&i32", "ref", null, "@main.step")]), f("main", [v("total", "i32", "val", "17"), v("step", "i32", "val", "7"), v("out", "i32", "val", "14")])], [],
          { n: "`0 + 7 * 2 = 14`. Exactly what the function's name says." }),
        S(17, [f("main", [v("total", "i32", "val", "17"), v("step", "i32", "val", "7"), v("out", "i32", "val", "14")])], [],
          { o: "out = 14" }),
        S(18, [f("main", [v("total", "i32", "dropped"), v("step", "i32", "dropped"), v("out", "i32", "dropped")])], []),
      ],
    },
    {
      id: "same", name: "Same variable",
      code: AL_FNS + `
fn main() {
    let mut n = 7;
    add_into(&mut n, &n);
    double_into(&mut n, &n);
    println!("n = {n}");
}`,
      err: {
        kind: "compile", lines: [12, 13],
        text: `error[E0502]: cannot borrow \`n\` as immutable because it is also borrowed as mutable
  --> src/main.rs:12:22
   |
12 |     add_into(&mut n, &n);
   |     -------- ------  ^^ immutable borrow occurs here
   |     |        |
   |     |        mutable borrow occurs here
   |     mutable borrow later used by call

error[E0502]: cannot borrow \`n\` as immutable because it is also borrowed as mutable
  --> src/main.rs:13:25`,
      },
      steps: [
        S(11, [f("main", [v("n", "i32", "val", "7")])], []),
        S(12, [f("main", [v("n", "i32", "val", "7"), v("(arg 1)", "&mut i32", "mut", null, "@n"), v("(arg 2)", "&i32", "bad", null, "@n")])], [],
          { n: "Arguments are evaluated left to right. `&mut n` comes first and must stay live until the call returns, so creating `&n` next to it is E0502." }),
        S(2, [f("add_into", [v("dst", "&mut i32", "bad", null, "@main.n"), v("src", "&i32", "bad", null, "@main.n")]), f("main", [v("n", "i32", "val", "14")])], [],
          { n: "Hypothetically: for `add_into` the overlap happens to be harmless, `7 + 7 = 14`. rustc doesn't read the body to find that out. It only checks the call against the signature." }),
        S(6, [f("double_into", [v("dst", "&mut i32", "bad", null, "@main.n"), v("src", "&i32", "bad", null, "@main.n")]), f("main", [v("n", "i32", "val", "0")])], [],
          { n: "Here is why the rule exists. `*dst = 0` also zeroes `*src`, because they are the same `i32`." }),
        S(7, [f("double_into", [v("dst", "&mut i32", "bad", null, "@main.n"), v("src", "&i32", "bad", null, "@main.n")]), f("main", [v("n", "i32", "bad", "0 or 28?")])], [],
          { n: "Reading `*src` now gives `0 + 0 * 2 = 0`. If the optimiser had kept the old `*src` (14) in a register, you'd get 28. Same program, two answers. Rust's no-aliasing rule makes this situation impossible to write." }),
      ],
    },
    {
      id: "swap", name: "swap(&mut a, &mut a)",
      code: `fn main() {
    let mut a = 1;
    let mut b = 2;
    std::mem::swap(&mut a, &mut b);
    println!("a = {a}, b = {b}");
    std::mem::swap(&mut a, &mut a);
    println!("a = {a}");
}`,
      err: {
        kind: "compile", lines: [6],
        text: `error[E0499]: cannot borrow \`a\` as mutable more than once at a time
 --> src/main.rs:6:28
  |
6 |     std::mem::swap(&mut a, &mut a);
  |     -------------- ------  ^^^^^^ second mutable borrow occurs here
  |     |              |
  |     |              first mutable borrow occurs here
  |     first borrow later used by call`,
      },
      steps: [
        S(3, [f("main", [v("a", "i32", "val", "1"), v("b", "i32", "val", "2")])], []),
        S(4, [f("std::mem::swap", [v("x", "&mut i32", "mut", null, "@main.a"), v("y", "&mut i32", "mut", null, "@main.b")]), f("main", [v("a", "i32", "val", "2"), v("b", "i32", "val", "1")])], [],
          { n: "Two `&mut` into two different variables. `swap` exchanges the values: `a = 2`, `b = 1`." }),
        S(6, [f("main", [v("a", "i32", "val", "2"), v("b", "i32", "val", "1"), v("(arg 1)", "&mut i32", "mut", null, "@a"), v("(arg 2)", "&mut i32", "bad", null, "@a")])], [],
          { n: "The second `&mut a` is created while the first is still waiting to be passed in. Two live `&mut` to one place is E0499, even though swapping `a` with itself would change nothing." }),
      ],
    },
  ],
});
}
