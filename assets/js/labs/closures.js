RF.category("closures", "Closures & iterators", "What a closure captures, and how `iter`, `iter_mut` and `into_iter` borrow or consume.", "loop");

/* ------------------------------------------------------------------ closure capture */
RF.lab({
  id: "closure-capture", cat: "closures", title: "What closures capture",
  q: "`take` is `|| name`, a closure that returns the captured `String`. How many times can you call it?",
  opts: ["As many times as you like, like any function", "Once: it gives away the `String` it owns, so it's `FnOnce`", "Twice, then `name` is dropped"],
  ans: 1,
  why: "Returning `name` moves it out of the closure, so the closure has to own it. After the first call there's nothing left to give back, so the compiler only lets you call it once.",
  key: "A closure captures each variable in the least demanding way its body allows: `&T` (`Fn`), `&mut T` (`FnMut`) or by value (`FnOnce` if the body moves it out).",
  explain: `<p>A closure is a struct the compiler writes for you, with one field per captured variable. Watch the <b>Memory</b> view: each closure is a stack value whose arrow shows what it holds.</p>
<ul><li><code>greet</code> only reads <code>name</code>, so it stores <code>&amp;name</code>. It's <code>Fn</code> and can be called any number of times.</li>
<li><code>bump</code> changes <code>count</code>, so it stores <code>&amp;mut count</code>. It's <code>FnMut</code>, and calling it needs <code>let mut bump</code>. While it lives, nobody else can touch <code>count</code>.</li>
<li><code>take</code> returns <code>name</code>, so it must own it. The <code>String</code> header moves into the closure when it is <i>created</i>, not when it's called. It's <code>FnOnce</code>.</li></ul>
<p>The <b>Broken</b> variant calls <code>take</code> twice. The first call consumes the closure, so the second is a use of a moved value, error E0382.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let name = String::from("ferris");
    let mut count = 0;
    let greet = || println!("hi {name}");
    let mut bump = || count += 1;
    greet();
    bump();
    bump();
    println!("count {count}");
    let take = || name;
    let owned = take();
    println!("took {owned}");
}`,
      steps: [
        S(2, [f("main", [v("name", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")]),
        S(3, [f("main", [v("name", "String", "own", null, "h1"), v("count", "i32", "val", "0")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")]),
        S(4, [f("main", [v("name", "String", "own", null, "h1"), v("count", "i32", "val", "0"), v("greet", "closure: Fn", "ref", "{ &name }", "@name")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "`greet` only reads `name`, so it captures `&name`. Nothing runs yet: this just builds the closure value." }),
        S(5, [f("main", [v("name", "String", "own", null, "h1"), v("count", "i32", "val", "0"), v("greet", "closure: Fn", "ref", "{ &name }", "@name"), v("bump", "closure: FnMut", "mut", "{ &mut count }", "@count")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "`bump` changes `count`, so it captures `&mut count`. Calling it mutates the closure's state, so `bump` itself must be `mut`." }),
        S(6, [f("main", [v("name", "String", "own", null, "h1"), v("count", "i32", "val", "0"), v("greet", "closure: Fn", "ref", "{ &name }", "@name"), v("bump", "closure: FnMut", "mut", "{ &mut count }", "@count")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { o: "hi ferris", n: "Calling `greet` reads `name` through the captured reference. This is its last use, so the borrow ends." }),
        S(7, [f("main", [v("name", "String", "own", null, "h1"), v("count", "i32", "val", "1"), v("greet", "closure: Fn", "end", "borrow over"), v("bump", "closure: FnMut", "mut", "{ &mut count }", "@count")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "`bump` writes through its `&mut count`: `count` becomes 1." }),
        S(8, [f("main", [v("name", "String", "own", null, "h1"), v("count", "i32", "val", "2"), v("greet", "closure: Fn", "end", "borrow over"), v("bump", "closure: FnMut", "mut", "{ &mut count }", "@count")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "An `FnMut` closure can be called again. This is `bump`'s last use, so the exclusive borrow ends here." }),
        S(9, [f("main", [v("name", "String", "own", null, "h1"), v("count", "i32", "val", "2"), v("greet", "closure: Fn", "end", "borrow over"), v("bump", "closure: FnMut", "end", "borrow over")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { o: "count 2", n: "With both borrows over, `count` can be read directly again." }),
        S(10, [f("main", [v("name", "String", "moved", "moved → take"), v("count", "i32", "val", "2"), v("greet", "closure: Fn", "end", "borrow over"), v("bump", "closure: FnMut", "end", "borrow over"), v("take", "closure: FnOnce", "own", "{ name: String }", "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "`take` returns `name`, which moves it, so the closure must own it. The header moves in now, at creation. The heap bytes don't move." }),
        S(11, [f("main", [v("name", "String", "moved", "moved → take"), v("count", "i32", "val", "2"), v("greet", "closure: Fn", "end", "borrow over"), v("bump", "closure: FnMut", "end", "borrow over"), v("take", "closure: FnOnce", "moved", "consumed"), v("owned", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "Calling an `FnOnce` closure consumes it. The `String` moves out to `owned`." }),
        S(12, [f("main", [v("name", "String", "moved", "moved → take"), v("count", "i32", "val", "2"), v("greet", "closure: Fn", "end", "borrow over"), v("bump", "closure: FnMut", "end", "borrow over"), v("take", "closure: FnOnce", "moved", "consumed"), v("owned", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { o: "took ferris" }),
        S(13, [f("main", [v("name", "String", "moved", "moved → take"), v("count", "i32", "val", "2"), v("take", "closure: FnOnce", "moved", "consumed"), v("owned", "String", "dropped")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6", "freed")],
          { n: "Only `owned` is dropped. `name` and `take` were moved from, so the buffer is freed exactly once." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let name = String::from("ferris");
    let take = || name;
    let a = take();
    let b = take();
    println!("{a} {b}");
}`,
      err: {
        kind: "compile", lines: [5],
        text: `error[E0382]: use of moved value: \`take\`
 --> src/main.rs:5:13
  |
4 |     let a = take();
  |             ------ \`take\` moved due to this call
5 |     let b = take();
  |             ^^^^ value used here after move
  |
note: closure cannot be invoked more than once because it moves the variable \`name\` out of its environment
 --> src/main.rs:3:19
  |
3 |     let take = || name;
  |                   ^^^^
note: this value implements \`FnOnce\`, which causes it to be moved when called
 --> src/main.rs:4:13
  |
4 |     let a = take();
  |             ^^^^`,
      },
      steps: [
        S(2, [f("main", [v("name", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")]),
        S(3, [f("main", [v("name", "String", "moved", "moved → take"), v("take", "closure: FnOnce", "own", "{ name: String }", "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "`take` moves `name` out of its body, so it owns the `String`." }),
        S(4, [f("main", [v("name", "String", "moved", "moved → take"), v("take", "closure: FnOnce", "moved", "consumed"), v("a", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "The first call hands the `String` to `a` and consumes the closure." }),
        S(5, [f("main", [v("name", "String", "moved", "moved → take"), v("take", "closure: FnOnce", "bad", "consumed"), v("a", "String", "own", null, "h1"), v("b", "String", "bad", "?")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "A second call would have to give away the same `String` again, and then `a` and `b` would both free it. Fix: return `name.clone()` from the closure to make it `Fn`, or call it once." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ iter kinds */
RF.lab({
  id: "iter-kinds", cat: "closures", title: "iter, iter_mut and into_iter",
  q: "After `for x in v { ... }`, can you still use `v`?",
  opts: ["Yes, a `for` loop only reads the Vec", "No: `for x in v` calls `into_iter()`, which takes ownership of `v`", "Yes, but only if the loop didn't change anything"],
  ans: 1,
  why: "`for x in v` is `IntoIterator::into_iter(v)`, which moves the Vec into the iterator. The iterator hands out the elements by value and frees the buffer when the loop ends. Loop over `&v` or `&mut v` to keep the Vec.",
  key: "`for x in &v` borrows (`x: &T`), `for x in &mut v` borrows exclusively (`x: &mut T`), `for x in v` consumes (`x: T`).",
  explain: `<p>A <code>for</code> loop calls <code>into_iter()</code> on whatever you give it, and the type decides what that means:</p>
<ul><li><code>&amp;v</code> is the same as <code>v.iter()</code>: each <code>x</code> is a <code>&amp;i32</code> pointing into the buffer.</li>
<li><code>&amp;mut v</code> is the same as <code>v.iter_mut()</code>: each <code>x</code> is a <code>&amp;mut i32</code>, so <code>*x *= 10</code> changes the elements in place.</li>
<li><code>v</code> moves the Vec into a <code>vec::IntoIter</code>. In the <b>Memory</b> view the buffer's owner changes from <code>v</code> to the loop's iterator, which frees it when the loop ends.</li></ul>
<p>The <b>Broken</b> variant prints <code>v</code> after the consuming loop. <code>v</code> was moved, so this is error E0382, and rustc points at the <code>into_iter</code> call it inserted for you.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let mut v = vec![1, 2, 3];
    for x in &v {
        println!("read {x}");
    }
    for x in &mut v {
        *x *= 10;
    }
    for x in v {
        println!("own {x}");
    }
}`,
      steps: [
        S(2, [f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")]),
        S(3, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("x", "&i32", "ref", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { n: "`for x in &v` is `v.iter()`. Each `x` is a shared reference into the heap buffer." }),
        S(4, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("x", "&i32", "ref", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { o: "read 1" }),
        S(4, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("x", "&i32", "ref", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { o: "read 2" }),
        S(4, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("x", "&i32", "ref", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { o: "read 3", n: "The loop only borrowed `v`. When it ends, `v` still owns its buffer." }),
        S(6, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("x", "&mut i32", "mut", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { n: "`for x in &mut v` is `v.iter_mut()`. Each `x` is an exclusive reference to one element." }),
        S(7, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("x", "&mut i32", "mut", null, "h1")])], [hp("h1", "[i32; 3]", "[10, 2, 3]", "len 3 · cap 3")],
          { n: "Writing through `x` changes the element in place." }),
        S(7, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("x", "&mut i32", "mut", null, "h1")])], [hp("h1", "[i32; 3]", "[10, 20, 3]", "len 3 · cap 3")]),
        S(7, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("x", "&mut i32", "mut", null, "h1")])], [hp("h1", "[i32; 3]", "[10, 20, 30]", "len 3 · cap 3")]),
        S(9, [f("main", [v("v", "Vec<i32>", "moved", "moved → loop"), v("iter", "vec::IntoIter<i32>", "own", null, "h1")])], [hp("h1", "[i32; 3]", "[10, 20, 30]", "len 3 · cap 3")],
          { n: "`for x in v` calls `v.into_iter()`, which moves the Vec. The loop's hidden iterator now owns the buffer." }),
        S(10, [f("main", [v("v", "Vec<i32>", "moved", "moved → loop"), v("iter", "vec::IntoIter<i32>", "own", null, "h1"), v("x", "i32", "val", "10")])], [hp("h1", "[i32; 3]", "[10, 20, 30]", "len 3 · cap 3")],
          { o: "own 10", n: "Each `x` is an `i32` moved out of the buffer, not a reference." }),
        S(10, [f("main", [v("v", "Vec<i32>", "moved", "moved → loop"), v("iter", "vec::IntoIter<i32>", "own", null, "h1"), v("x", "i32", "val", "20")])], [hp("h1", "[i32; 3]", "[10, 20, 30]", "len 3 · cap 3")],
          { o: "own 20" }),
        S(10, [f("main", [v("v", "Vec<i32>", "moved", "moved → loop"), v("iter", "vec::IntoIter<i32>", "own", null, "h1"), v("x", "i32", "val", "30")])], [hp("h1", "[i32; 3]", "[10, 20, 30]", "len 3 · cap 3")],
          { o: "own 30" }),
        S(11, [f("main", [v("v", "Vec<i32>", "moved", "moved → loop"), v("iter", "vec::IntoIter<i32>", "dropped")])], [hp("h1", "[i32; 3]", "[10, 20, 30]", "len 3 · cap 3", "freed")],
          { n: "The loop ends and drops the iterator, which frees the buffer." }),
        S(12, [f("main", [v("v", "Vec<i32>", "moved", "moved → loop")])], [],
          { n: "`v` was moved from, so nothing is dropped at `}`." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let v = vec![1, 2, 3];
    for x in v {
        println!("own {x}");
    }
    println!("{v:?}");
}`,
      err: {
        kind: "compile", lines: [6],
        text: `error[E0382]: borrow of moved value: \`v\`
 --> src/main.rs:6:16
  |
2 |     let v = vec![1, 2, 3];
  |         - move occurs because \`v\` has type \`Vec<i32>\`, which does not implement the \`Copy\` trait
3 |     for x in v {
  |              - \`v\` moved due to this implicit call to \`.into_iter()\`
...
6 |     println!("{v:?}");
  |                ^ value borrowed here after move
  |
note: \`into_iter\` takes ownership of the receiver \`self\`, which moves \`v\`
help: consider iterating over a slice of the \`Vec<i32>\`'s content to avoid moving into the \`for\` loop
  |
3 |     for x in &v {
  |              +`,
      },
      steps: [
        S(2, [f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")]),
        S(3, [f("main", [v("v", "Vec<i32>", "moved", "moved → loop"), v("iter", "vec::IntoIter<i32>", "own", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { n: "`for x in v` moves `v` into the loop's iterator." }),
        S(5, [f("main", [v("v", "Vec<i32>", "moved", "moved → loop"), v("iter", "vec::IntoIter<i32>", "dropped")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3", "freed")],
          { n: "The loop ends and the buffer is freed." }),
        S(6, [f("main", [v("v", "Vec<i32>", "bad", "moved → loop")])], [],
          { n: "Reading `v` here would read freed memory. Fix: loop over `&v` instead, as rustc suggests." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ lazy iterators */
RF.lab({
  id: "lazy-iterators", cat: "closures", title: "Iterators are lazy",
  q: "`v.iter().map(|x| { println!(\"visit {x}\"); x * 2 });` on its own line: how many times does the closure run?",
  opts: ["Three times, once per element", "Zero: `map` only builds an adapter, and nothing pulls items from it", "Once, for the first element"],
  ans: 1,
  why: "Iterator adapters like `map` just wrap another iterator and store the closure. The closure runs only when something calls `next()`, like `collect`, `sum` or a `for` loop.",
  key: "Iterator adapters are lazy. Nothing happens until a consumer such as `collect`, `for` or `sum` pulls items through them.",
  explain: `<p><code>v.iter().map(f)</code> returns a <code>Map&lt;Iter&lt;i32&gt;, F&gt;</code>: a small struct holding a pointer into <code>v</code>'s buffer and the closure. Building it allocates nothing and runs nothing.</p>
<p>In the <b>Unused</b> variant that struct is dropped at the <code>;</code>, so no <code>visit</code> line is printed. rustc warns, because iterator adapters are marked <code>#[must_use]</code>.</p>
<p>In the <b>Collected</b> variant, <code>collect</code> calls <code>next()</code> repeatedly. Each call runs the closure once, and the results go into a <b>new</b> heap buffer. The length is known up front, so <code>collect</code> allocates exactly 3 slots before the first visit.</p>`,
  variants: [
    {
      id: "works", name: "Collected",
      code: `fn main() {
    let v = vec![1, 2, 3];
    let doubled = v.iter().map(|x| {
        println!("visit {x}");
        x * 2
    }).collect::<Vec<_>>();
    println!("{doubled:?}");
}`,
      steps: [
        S(2, [f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")]),
        S(3, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("doubled", "Vec<i32>", "uninit")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3"), hp("h2", "[i32; 3]", "[_, _, _]", "len 0 · cap 3")],
          { n: "`collect` asks the iterator for its length (3) and allocates the new buffer before pulling any items." }),
        S(4, [f("closure", [v("x", "&i32", "ref", null, "h1")]), f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("doubled", "Vec<i32>", "uninit")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3"), hp("h2", "[i32; 3]", "[_, _, _]", "len 0 · cap 3")],
          { o: "visit 1", n: "The first `next()` call runs the closure with `x` pointing at `v[0]`." }),
        S(5, [f("closure", [v("x", "&i32", "ref", null, "h1")]), f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("doubled", "Vec<i32>", "uninit")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3"), hp("h2", "[i32; 3]", "[2, _, _]", "len 1 · cap 3")],
          { n: "The returned `2` is written into the new buffer." }),
        S(4, [f("closure", [v("x", "&i32", "ref", null, "h1")]), f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("doubled", "Vec<i32>", "uninit")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3"), hp("h2", "[i32; 3]", "[2, _, _]", "len 1 · cap 3")],
          { o: "visit 2" }),
        S(5, [f("closure", [v("x", "&i32", "ref", null, "h1")]), f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("doubled", "Vec<i32>", "uninit")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3"), hp("h2", "[i32; 3]", "[2, 4, _]", "len 2 · cap 3")]),
        S(4, [f("closure", [v("x", "&i32", "ref", null, "h1")]), f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("doubled", "Vec<i32>", "uninit")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3"), hp("h2", "[i32; 3]", "[2, 4, _]", "len 2 · cap 3")],
          { o: "visit 3" }),
        S(5, [f("closure", [v("x", "&i32", "ref", null, "h1")]), f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("doubled", "Vec<i32>", "uninit")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3"), hp("h2", "[i32; 3]", "[2, 4, 6]", "len 3 · cap 3")]),
        S(6, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("doubled", "Vec<i32>", "own", null, "h2")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3"), hp("h2", "[i32; 3]", "[2, 4, 6]", "len 3 · cap 3")],
          { n: "The iterator has run out, so `collect` stops and hands the new Vec to `doubled`. `v` is untouched: `iter()` only borrowed it." }),
        S(7, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("doubled", "Vec<i32>", "own", null, "h2")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3"), hp("h2", "[i32; 3]", "[2, 4, 6]", "len 3 · cap 3")],
          { o: "[2, 4, 6]" }),
        S(8, [f("main", [v("v", "Vec<i32>", "dropped"), v("doubled", "Vec<i32>", "dropped")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3", "freed"), hp("h2", "[i32; 3]", "[2, 4, 6]", "len 3 · cap 3", "freed")],
          { n: "Two Vecs, two buffers, each freed once." }),
      ],
    },
    {
      id: "unused", name: "Unused",
      code: `fn main() {
    let v = vec![1, 2, 3];
    v.iter().map(|x| {
        println!("visit {x}");
        x * 2
    });
    println!("done");
}`,
      err: {
        kind: "warn", lines: [3],
        text: `warning: unused \`Map\` that must be used
 --> src/main.rs:3:5
  |
3 | /     v.iter().map(|x| {
4 | |         println!("visit {x}");
5 | |         x * 2
6 | |     });
  | |______^
  |
  = note: iterators are lazy and do nothing unless consumed
  = note: \`#[warn(unused_must_use)]\` (part of \`#[warn(unused)]\`) on by default
help: use \`let _ = ...\` to ignore the resulting value
  |
3 |     let _ = v.iter().map(|x| {
  |     +++++++`,
      },
      steps: [
        S(2, [f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")]),
        S(3, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("map", "Map<Iter<i32>, _>", "ref", "not started", "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { n: "`map` builds an adapter that holds a pointer into `v`'s buffer and the closure. No element is visited." }),
        S(7, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("map", "Map<Iter<i32>, _>", "dropped")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { o: "done", n: "The adapter was dropped at the `;` without ever calling `next()`. The closure never ran, so no `visit` line appears." }),
        S(8, [f("main", [v("v", "Vec<i32>", "dropped")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3", "freed")]),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ iterator invalidation */
RF.lab({
  id: "iter-invalidation", cat: "closures", title: "Changing a Vec while iterating",
  q: "Can you `v.push(...)` inside `for x in &v`?",
  opts: ["Yes, the loop just runs longer", "No: the loop's iterator borrows `v`, and `push` needs `&mut v`", "Yes, if the Vec has spare capacity"],
  ans: 1,
  why: "`for x in &v` keeps a shared borrow of `v` alive for the whole loop, because the iterator holds pointers into the buffer. `push` needs an exclusive borrow, and it may reallocate the buffer out from under the iterator.",
  key: "While you iterate over `&v`, the Vec can't be changed. Collect the changes elsewhere and apply them after the loop.",
  explain: `<p>This is the same hazard as in the <i>Borrowing into a Vec</i> lab, but the reference is hidden inside the loop. <code>for x in &amp;v</code> creates a <code>slice::Iter</code> holding a pointer to the current element and one to the end of the buffer. If <code>push</code> reallocated, both would point into freed memory. In C++ this is the classic <i>iterator invalidation</i> bug.</p>
<p>The <b>Broken</b> variant is rejected with E0502: the iterator's shared borrow lasts until the loop ends, and <code>v.push</code> needs <code>&amp;mut v</code> inside it.</p>
<p>The <b>Works</b> variant collects new values into a second Vec, <code>extra</code>, and appends them with <code>extend</code> once the loop's borrow is over. Watch the Memory view at line 7: <code>v</code> grows from capacity 3 to 6, so it moves to a new buffer, which is safe because nothing points to the old one. Other fixes: iterate by index (<code>for i in 0..v.len()</code>, which reads <code>v[i]</code> without holding a borrow), or build the new values with <code>v.iter().map(...).collect()</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let mut v = vec![1, 2, 3];
    let mut extra = Vec::new();
    for x in &v {
        extra.push(*x * 10);
    }
    v.extend(extra);
    println!("{v:?}");
}`,
      steps: [
        S(2, [f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3 (full)")]),
        S(3, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("extra", "Vec<i32>", "own", "empty, no buffer")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3 (full)")],
          { n: "`Vec::new()` doesn't allocate until the first push." }),
        S(4, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("extra", "Vec<i32>", "own", "empty, no buffer"), v("iter", "slice::Iter<i32>", "ref", null, "h1"), v("x", "&i32", "ref", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3 (full)")],
          { n: "The loop's hidden iterator points into `v`'s buffer. It keeps `v` borrowed until the loop ends." }),
        S(5, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("extra", "Vec<i32>", "own", null, "h2"), v("iter", "slice::Iter<i32>", "ref", null, "h1"), v("x", "&i32", "ref", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3 (full)"), hp("h2", "[i32; 4]", "[10, _, _, _]", "len 1 · cap 4")],
          { n: "Pushing to `extra` is fine: it's a different Vec. Its first push allocates room for 4." }),
        S(5, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("extra", "Vec<i32>", "own", null, "h2"), v("iter", "slice::Iter<i32>", "ref", null, "h1"), v("x", "&i32", "ref", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3 (full)"), hp("h2", "[i32; 4]", "[10, 20, _, _]", "len 2 · cap 4")]),
        S(5, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("extra", "Vec<i32>", "own", null, "h2"), v("iter", "slice::Iter<i32>", "ref", null, "h1"), v("x", "&i32", "ref", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3 (full)"), hp("h2", "[i32; 4]", "[10, 20, 30, _]", "len 3 · cap 4")]),
        S(6, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("extra", "Vec<i32>", "own", null, "h2"), v("iter", "slice::Iter<i32>", "end", "borrow over")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3 (full)"), hp("h2", "[i32; 4]", "[10, 20, 30, _]", "len 3 · cap 4")],
          { n: "The loop is over, and so is its borrow of `v`." }),
        S(7, [f("main", [v("v", "Vec<i32>", "own", null, "h3"), v("extra", "Vec<i32>", "moved", "moved → extend")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "old buffer", "freed"), hp("h2", "[i32; 4]", "[10, 20, 30, _]", "len 3 · cap 4", "freed"), hp("h3", "[i32; 6]", "[1, 2, 3, 10, 20, 30]", "len 6 · cap 6")],
          { n: "`extend` needs room for 6: allocate a new buffer, copy, free the old one. Nothing points to the old buffer, so this is safe. `extra` was moved in and freed." }),
        S(8, [f("main", [v("v", "Vec<i32>", "own", null, "h3"), v("extra", "Vec<i32>", "moved", "moved → extend")])], [hp("h3", "[i32; 6]", "[1, 2, 3, 10, 20, 30]", "len 6 · cap 6")],
          { o: "[1, 2, 3, 10, 20, 30]" }),
        S(9, [f("main", [v("v", "Vec<i32>", "dropped"), v("extra", "Vec<i32>", "moved", "moved → extend")])], [hp("h3", "[i32; 6]", "[1, 2, 3, 10, 20, 30]", "len 6 · cap 6", "freed")]),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let mut v = vec![1, 2, 3];
    for x in &v {
        v.push(*x * 10);
    }
    println!("{v:?}");
}`,
      err: {
        kind: "compile", lines: [4],
        text: `error[E0502]: cannot borrow \`v\` as mutable because it is also borrowed as immutable
 --> src/main.rs:4:9
  |
3 |     for x in &v {
  |              --
  |              |
  |              immutable borrow occurs here
  |              immutable borrow later used here
4 |         v.push(*x * 10);
  |         ^^^^^^^^^^^^^^^ mutable borrow occurs here`,
      },
      steps: [
        S(2, [f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3 (full)")]),
        S(3, [f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("iter", "slice::Iter<i32>", "ref", null, "h1"), v("x", "&i32", "ref", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3 (full)")],
          { n: "The loop's iterator borrows `v` and points into its buffer for the whole loop." }),
        S(4, [f("main", [v("v", "Vec<i32>", "own", null, "h2"), v("iter", "slice::Iter<i32>", "bad", "dangling", "h1"), v("x", "&i32", "bad", "dangling", "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "old buffer", "freed"), hp("h2", "[i32; 6]", "[1, 2, 3, 10, _, _]", "len 4 · cap 6")],
          { n: "Hypothetically: the buffer is full, so `push` moves the data to a new allocation. The iterator still points to the freed one." }),
        S(3, [f("main", [v("v", "Vec<i32>", "own", null, "h2"), v("iter", "slice::Iter<i32>", "bad", "dangling", "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "old buffer", "freed"), hp("h2", "[i32; 6]", "[1, 2, 3, 10, _, _]", "len 4 · cap 6")],
          { n: "The next iteration would read freed memory. Without a reallocation, the iterator would still only visit the original 3 items, since it fixed its end pointer when it was created. But any `push` might reallocate, so the borrow checker forbids it. Fix: push into a second Vec and `extend` after the loop." }),
      ],
    },
  ],
});


{
const fnHeap = (st = "live") => [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6", st)];
const fnMain = (count, greet, extra = []) => f("main", [v("name", "String", "own", null, "h1"), v("count", "i32", "val", count), greet, ...extra]);
const greetRef = v("greet", "closure: Fn", "ref", "{ &name }", "@name");
const greetEnd = v("greet", "closure: Fn", "end", "borrow over");
RF.lab({
  id: "fn-traits", cat: "closures", title: "Fn, FnMut and FnOnce",
  q: "`bye` moves the captured `name` out of its body. Can you pass it to `fn call_twice<F: Fn()>(f: F)`?",
  opts: ["Yes: any closure with no arguments fits `Fn()`", "No: `bye` only implements `FnOnce`, and `call_twice` asks for `Fn`", "Yes, but it panics on the second call"],
  ans: 1,
  why: "The compiler decides which of `Fn`, `FnMut` and `FnOnce` a closure implements from what its body does. Moving `name` out can only happen once, so `bye` is `FnOnce` only. `call_twice` promises to call `f` twice, so its bound is `Fn`, and the call is rejected with E0525.",
  key: "`Fn` can be called through `&`, `FnMut` through `&mut`, `FnOnce` by value. A function's bound says which calls it will make: `Fn` is the strictest for the closure, `FnOnce` the loosest.",
  explain: `<p>The <b>What closures capture</b> lab showed how a closure picks what to store. This one is about the other side: the bound a function puts on the closures it accepts. Each trait matches one way of calling:</p>
<ul><li><code>Fn</code>: called through <code>&amp;self</code>, so it can only read its captures. <code>greet</code> stores <code>&amp;name</code>.</li><li><code>FnMut</code>: called through <code>&amp;mut self</code>, so it may change its captures. That's why <code>call_twice_mut</code> takes <code>mut f</code>: calling <code>f</code> borrows it mutably.</li><li><code>FnOnce</code>: called by value, consuming the closure. <code>bye</code> stores the <code>String</code> itself and gives it away inside its body.</li></ul>
<p>They nest: every <code>Fn</code> closure is also <code>FnMut</code> and <code>FnOnce</code>, and every <code>FnMut</code> is also <code>FnOnce</code>. So pick the loosest bound your function can live with. <code>call_once</code> calls <code>f</code> once, so <code>FnOnce</code> lets it accept all three closures. <code>call_twice</code> needs <code>Fn</code> and accepts only <code>greet</code>.</p>
<p>Notice that <code>greet</code> is passed by value twice. A closure that captures only shared references is <code>Copy</code>, so passing it copies the one pointer it holds.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn call_twice<F: Fn()>(f: F) {
    f();
    f();
}

fn call_twice_mut<F: FnMut()>(mut f: F) {
    f();
    f();
}

fn call_once<F: FnOnce()>(f: F) {
    f();
}

fn main() {
    let name = String::from("ferris");
    let mut count = 0;
    let greet = || println!("hi {name}");
    call_twice(greet);
    call_once(greet);
    call_twice_mut(|| count += 1);
    println!("count {count}");
    let bye = || {
        let s = name;
        println!("bye {s}");
    };
    call_once(bye);
}`,
      steps: [
        S(16, [f("main", [v("name", "String", "own", null, "h1")])], fnHeap()),
        S(17, [f("main", [v("name", "String", "own", null, "h1"), v("count", "i32", "val", "0")])], fnHeap()),
        S(18, [fnMain("0", greetRef)], fnHeap(),
          { n: "`greet` is a value with one field, `&name`. Its body only reads `name`, so it implements `Fn`, and with it `FnMut` and `FnOnce`." }),
        S(2, [f("call_twice", [v("f", "closure: Fn", "ref", "{ &name }", "@main.name")]), fnMain("0", greetRef)], fnHeap(),
          { o: "hi ferris", n: "`greet` is copied into `f`: a closure holding only shared references is `Copy`. `F: Fn()` lets `call_twice` call `f` through a shared reference, as often as it likes." }),
        S(3, [f("call_twice", [v("f", "closure: Fn", "ref", "{ &name }", "@main.name")]), fnMain("0", greetRef)], fnHeap(),
          { o: "hi ferris" }),
        S(12, [f("call_once", [v("f", "closure: Fn", "ref", "{ &name }", "@main.name")]), fnMain("0", greetRef)], fnHeap(),
          { o: "hi ferris", n: "`call_once` asks only for `FnOnce`, and an `Fn` closure qualifies. `greet` is still usable here because the first call got a copy. This is its last use." }),
        S(7, [f("call_twice_mut", [v("f", "closure: FnMut", "mut", "{ &mut count }", "@main.count")]), fnMain("1", greetEnd)], fnHeap(),
          { n: "This closure changes `count`, so its field is `&mut count` and it is `FnMut`. Each call borrows `f` mutably, which is why the parameter is `mut f`." }),
        S(8, [f("call_twice_mut", [v("f", "closure: FnMut", "mut", "{ &mut count }", "@main.count")]), fnMain("2", greetEnd)], fnHeap(),
          { n: "A second call through the same `&mut count`: `count` is 2." }),
        S(22, [fnMain("2", greetEnd)], fnHeap(), { o: "count 2", n: "`f` was dropped when `call_twice_mut` returned, so the exclusive borrow is over and `main` can read `count`." }),
        S(23, [f("main", [v("name", "String", "moved", "moved → bye"), v("count", "i32", "val", "2"), greetEnd, v("bye", "closure: FnOnce", "own", "{ name: String }", "h1")])], fnHeap(),
          { n: "`bye` moves `name` out in its body, so it has to own it: its field is the `String` itself. A closure that gives away what it owns can run only once, so it implements `FnOnce` and nothing else." }),
        S(24, [f("bye (closure)", [v("s", "String", "own", null, "h1")]), f("call_once", [v("f", "closure: FnOnce", "moved", "consumed")]), f("main", [v("name", "String", "moved", "moved → bye"), v("count", "i32", "val", "2"), greetEnd, v("bye", "closure: FnOnce", "moved", "moved → call_once")])], fnHeap(),
          { n: "`call_once` calls `f` by value, which consumes the closure. Inside, `let s = name` moves the `String` out of it." }),
        S(25, [f("bye (closure)", [v("s", "String", "own", null, "h1")]), f("call_once", [v("f", "closure: FnOnce", "moved", "consumed")]), f("main", [v("name", "String", "moved", "moved → bye"), v("count", "i32", "val", "2"), greetEnd, v("bye", "closure: FnOnce", "moved", "moved → call_once")])], fnHeap(),
          { o: "bye ferris" }),
        S(26, [f("bye (closure)", [v("s", "String", "dropped")]), f("call_once", [v("f", "closure: FnOnce", "moved", "consumed")]), f("main", [v("name", "String", "moved", "moved → bye"), v("count", "i32", "val", "2"), greetEnd, v("bye", "closure: FnOnce", "moved", "moved → call_once")])], fnHeap("freed"),
          { n: "`s` goes out of scope at the end of the closure body and frees the buffer. A second call would have no `String` left, which is exactly what `FnOnce` rules out." }),
        S(28, [f("main", [v("name", "String", "moved", "moved → bye"), v("count", "i32", "dropped"), v("bye", "closure: FnOnce", "moved", "moved → call_once")])], fnHeap("freed"),
          { n: "Nothing left to free in `main`: `name` moved into `bye`, and `bye` was consumed." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn call_twice<F: Fn()>(f: F) {
    f();
    f();
}

fn call_twice_mut<F: FnMut()>(mut f: F) {
    f();
    f();
}

fn call_once<F: FnOnce()>(f: F) {
    f();
}

fn main() {
    let name = String::from("ferris");
    let mut count = 0;
    let greet = || println!("hi {name}");
    call_twice(greet);
    call_once(greet);
    call_twice_mut(|| count += 1);
    println!("count {count}");
    let bye = || {
        let s = name;
        println!("bye {s}");
    };
    call_twice(bye);
}`,
      err: {
        kind: "compile", lines: [23, 27],
        text: `error[E0525]: expected a closure that implements the \`Fn\` trait, but this closure only implements \`FnOnce\`
  --> src/main.rs:23:15
   |
23 |     let bye = || {
   |               ^^ this closure implements \`FnOnce\`, not \`Fn\`
24 |         let s = name;
   |                 ---- closure is \`FnOnce\` because it moves the variable \`name\` out of its environment
...
27 |     call_twice(bye);
   |     ---------- --- the requirement to implement \`Fn\` derives from here
   |     |
   |     required by a bound introduced by this call
   |
note: required by a bound in \`call_twice\`
  --> src/main.rs:1:18
   |
 1 | fn call_twice<F: Fn()>(f: F) {
   |                  ^^^^ required by this bound in \`call_twice\``,
      },
      steps: [
        S(23, [f("main", [v("name", "String", "moved", "moved → bye"), v("count", "i32", "val", "2"), greetEnd, v("bye", "closure: FnOnce", "own", "{ name: String }", "h1")])], fnHeap(),
          { n: "As before, `bye` owns the `String` and gives it away when called, so it is `FnOnce` only." }),
        S(27, [f("call_twice", [v("f", "closure: FnOnce", "bad", "needs Fn", "h1")]), f("main", [v("name", "String", "moved", "moved → bye"), v("count", "i32", "val", "2"), greetEnd, v("bye", "closure: FnOnce", "moved", "moved → call_twice")])], fnHeap(),
          { n: "`call_twice` calls `f` twice. The first call would move the `String` out and free it, and the second would have nothing to give away. The `F: Fn()` bound states that requirement, and `bye` doesn't meet it. Pass it to `call_once`, or make the body `let s = name.clone();` so it only reads `name`." }),
      ],
    },
  ],
});
}


{
/* ------------------------------------------------------------------ returning closures */
const RC_BOXED = `fn adder(n: i32) -> impl Fn(i32) -> i32 {
    move |x| x + n
}

fn make(op: &str, n: i32) -> Box<dyn Fn(i32) -> i32> {
    if op == "add" {
        Box::new(move |x| x + n)
    } else {
        Box::new(move |x| x * n)
    }
}

fn main() {
    let add5 = adder(5);
    let add10 = adder(10);
    println!("{} {}", add5(1), add10(1));
    let add2 = make("add", 2);
    let mul3 = make("mul", 3);
    println!("{} {}", add2(10), mul3(10));
}`;
const RC_IMPL = RC_BOXED
  .replace("Box<dyn Fn(i32) -> i32>", "impl Fn(i32) -> i32")
  .replace("Box::new(move |x| x + n)", "move |x| x + n")
  .replace("Box::new(move |x| x * n)", "move |x| x * n");
const RC_NOMOVE = RC_BOXED.replace("    move |x| x + n\n}", "    |x| x + n\n}");

const rcAdd = (name, n) => v(name, "impl Fn(i32) -> i32", "own", `closure { n: ${n} }`);
const rcBox = (name, id) => v(name, "Box<dyn Fn(i32) -> i32>", "own", "data ptr · vtable ptr", id);
const rcH1 = (s) => hp("h1", "closure (x + n)", "{ n: 2 }", "4 bytes", s);
const rcH2 = (s) => hp("h2", "closure (x * n)", "{ n: 3 }", "4 bytes", s);

RF.lab({
  id: "return-closures", cat: "closures", title: "Returning closures: impl Fn and Box<dyn Fn>",
  q: "`make` returns `move |x| x + n` from one branch and `move |x| x * n` from the other. Why can't its return type be `impl Fn(i32) -> i32`?",
  opts: ["`impl Fn` closures can't capture variables", "Each closure has its own type, and `impl Fn` stands for one single type", "Closures can't be returned from inside an `if`"],
  ans: 1,
  why: "Every closure expression gets its own anonymous struct type, even if two look identical. `impl Fn(i32) -> i32` in return position means \"one concrete type that I won't name\", so both branches must produce the same type. Boxing them as `Box<dyn Fn(i32) -> i32>` turns both into the same type: a pointer plus a vtable.",
  key: "Return `impl Fn` when there's one closure, `Box<dyn Fn>` when different closures can come back. Use `move` so the closure owns what it captures.",
  explain: `<p>A closure is a struct the compiler writes for you, with one field per capture (see <b>What closures capture</b>). Its type has no name you can write, so a function returns it as <code>impl Fn(i32) -&gt; i32</code>: the caller knows it can call it, and the compiler knows the exact type. No heap, no indirection: <code>add5</code> is a 4-byte value on the stack holding <code>n</code>.</p>
<ul><li><code>adder(5)</code> and <code>adder(10)</code> return the <i>same</i> type with different data, because both come from the one closure expression on line 2.</li><li><code>make</code> has two closure expressions, so two types. <code>Box&lt;dyn Fn&gt;</code> moves each one to the heap and erases its type behind a vtable, as in <b>Trait objects</b>. Calls go through that vtable.</li></ul>
<p>The <b>impl Fn + if</b> variant shows E0308. The <b>No move</b> variant forgets <code>move</code>: the closure would only borrow <code>n</code>, a parameter that is gone once <code>adder</code> returns, so rustc rejects it with E0373.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: RC_BOXED,
      steps: [
        S(2, [f("adder", [v("n", "i32", "val", "5")], { l: 2 }), f("main", [])], [],
          { n: "`move` makes the closure take its own copy of `n`. The closure value is a struct with one `i32` field." }),
        S(14, [f("main", [rcAdd("add5", 5)])], [],
          { n: "`adder`'s frame is gone, but the closure carries `n` inside itself. It lives on `main`'s stack: 4 bytes, no heap." }),
        S(15, [f("main", [rcAdd("add5", 5), rcAdd("add10", 10)])], [],
          { n: "Same closure type as `add5`, holding a different `n`." }),
        S(16, [f("main", [rcAdd("add5", 5), rcAdd("add10", 10)])], [],
          { o: "6 11", n: "The compiler knows the exact type, so each call is a direct call, often inlined." }),
        S(7, [f("make", [v("op", "&str", "ref", '"add"'), v("n", "i32", "val", "2")], { l: 7 }), f("main", [rcAdd("add5", 5), rcAdd("add10", 10)])], [rcH1()],
          { n: "`Box::new` moves the closure, with its captured `n`, into a 4-byte heap allocation." }),
        S(17, [f("main", [rcAdd("add5", 5), rcAdd("add10", 10), rcBox("add2", "h1")])], [rcH1()],
          { n: "`add2` is a fat pointer: one pointer to the closure's data on the heap, one to a vtable with that closure type's call function." }),
        S(9, [f("make", [v("op", "&str", "ref", '"mul"'), v("n", "i32", "val", "3")], { l: 9 }), f("main", [rcAdd("add5", 5), rcAdd("add10", 10), rcBox("add2", "h1")])], [rcH1(), rcH2()],
          { n: "The `else` branch builds a different closure type. Both branches are `Box<dyn Fn(i32) -> i32>`, so `if` and `else` agree." }),
        S(18, [f("main", [rcAdd("add5", 5), rcAdd("add10", 10), rcBox("add2", "h1"), rcBox("mul3", "h2")])], [rcH1(), rcH2()],
          { n: "Two boxes of the same type, pointing at closures of different types." }),
        S(19, [f("main", [rcAdd("add5", 5), rcAdd("add10", 10), rcBox("add2", "h1"), rcBox("mul3", "h2")])], [rcH1(), rcH2()],
          { o: "12 30", n: "Each call looks up the function in the box's vtable and passes it the heap data: 10 + 2 and 10 * 3." }),
        S(20, [f("main", [v("add5", "impl Fn(i32) -> i32", "dropped"), v("add10", "impl Fn(i32) -> i32", "dropped"), v("add2", "Box<dyn Fn(i32) -> i32>", "dropped"), v("mul3", "Box<dyn Fn(i32) -> i32>", "dropped")])], [rcH1("freed"), rcH2("freed")],
          { n: "Dropping each box frees its closure. `add5` and `add10` were plain stack values." }),
      ],
    },
    {
      id: "impl-if", name: "impl Fn + if",
      code: RC_IMPL,
      err: {
        kind: "compile", lines: [7, 9],
        text: `error[E0308]: \`if\` and \`else\` have incompatible types
  --> src/main.rs:9:9
   |
 6 | /     if op == "add" {
 7 | |         move |x| x + n
   | |         --------------
   | |         |
   | |         the expected closure
   | |         expected because of this
 8 | |     } else {
 9 | |         move |x| x * n
   | |         ^^^^^^^^^^^^^^ expected closure, found a different closure
10 | |     }
   | |_____- \`if\` and \`else\` have incompatible types
   |
   = note: expected closure \`{closure@src/main.rs:7:9: 7:17}\`
              found closure \`{closure@src/main.rs:9:9: 9:17}\`
   = note: no two closures, even if identical, have the same type
   = help: consider boxing your closure and/or using it as a trait object`,
      },
      steps: [
        S(7, [f("make", [v("op", "&str", "ref", '"add"'), v("n", "i32", "val", "2"), v("result", "{closure@7:9}", "own", "{ n: 2 }")], { l: 7 }), f("main", [])], [],
          { n: "The `if` branch produces a value of the anonymous type `{closure@7:9}`. That fixes the type of the whole `if` expression." }),
        S(9, [f("make", [v("op", "&str", "ref", '"mul"'), v("n", "i32", "val", "3"), v("result", "{closure@9:9}", "bad", "{ n: 3 }")], { l: 9 }), f("main", [])], [],
          { n: "The `else` branch produces `{closure@9:9}`, a different type with the same layout. `impl Fn` still means one type, so rustc rejects it. Box both branches and return `Box<dyn Fn(i32) -> i32>`, as the help says." }),
      ],
    },
    {
      id: "no-move", name: "No move",
      code: RC_NOMOVE,
      err: {
        kind: "compile", lines: [2],
        text: `error[E0373]: closure may outlive the current function, but it borrows \`n\`, which is owned by the current function
 --> src/main.rs:2:5
  |
2 |     |x| x + n
  |     ^^^     - \`n\` is borrowed here
  |     |
  |     may outlive borrowed value \`n\`
  |
note: closure is returned here
 --> src/main.rs:2:5
  |
2 |     |x| x + n
  |     ^^^^^^^^^
help: to force the closure to take ownership of \`n\` (and any other referenced variables), use the \`move\` keyword
  |
2 |     move |x| x + n
  |     ++++`,
      },
      steps: [
        S(2, [f("adder", [v("n", "i32", "val", "5"), v("closure", "impl Fn(i32) -> i32", "ref", "{ &n }", "@n")], { l: 2 }), f("main", [])], [],
          { n: "Without `move`, the closure only reads `n`, so it captures `&n`: a pointer into `adder`'s frame." }),
        S(14, [f("main", [v("add5", "impl Fn(i32) -> i32", "bad", "{ &n } → dangling")])], [],
          { n: "`adder` returned and its frame, with `n`, is gone. `add5` would point at a dead stack slot. Adding `move` copies `n` into the closure instead." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ collect-result */
const crIn = v("inputs", "[&str; 4]", "val", '["1", "2", "x", "4"]');
const crGood = v("good", "[&str; 2]", "val", '["5", "6"]');
const crNumsErr = v("nums", "Result<Vec<i32>, ParseIntError>", "val", "Err(InvalidDigit)");
const crMain = (extra = []) => f("main", [crIn, ...extra]);
const crCl = (s) => f("closure", [v("s", "&&str", "ref", s)]);
const crPart = (val, len, s = "live") => hp("h1", "[i32]", val, `len ${len} · partial result`, s);
const crAll = (s = "own") => v("all", "Result<Vec<i32>, ParseIntError>", s, s === "own" ? "Ok(..)" : undefined, s === "own" ? "h2" : undefined);
const crAllHeap = (s = "live") => hp("h2", "[i32]", "[5, 6]", "len 2", s);
RF.lab({
  id: "collect-result", cat: "closures", title: "collect() into Result: stop at the first error",
  q: "`[\"1\", \"2\", \"x\", \"4\"]` is parsed with `.map(|s| s.parse::<i32>())` and collected into `Result<Vec<i32>, _>`. How many strings get parsed?",
  opts: ["All 4, then `collect` returns the first error it saw", "3: `collect` stops at `\"x\"` and `\"4\"` is never parsed", "None: you can't collect `Result`s into a `Result`"],
  ans: 1,
  why: "`Result<Vec<T>, E>` implements `FromIterator<Result<T, E>>`. It unwraps each `Ok` into the Vec, and on the first `Err` it stops pulling items and returns that error. Iterators are lazy, so stopping means the closure is never called for `\"4\"`.",
  key: "Collect an iterator of `Result<T, E>` into `Result<Vec<T>, E>`: `Ok(vec)` if every item is `Ok`, otherwise the first `Err`, and nothing after it runs. `Option` and `sum` work the same way.",
  explain: `<p><code>collect</code> doesn't decide the output type by itself. It calls <code>FromIterator</code> for whatever type you ask for. Besides <code>Vec&lt;T&gt;</code>, the standard library implements it for <code>Result&lt;Vec&lt;T&gt;, E&gt;</code> and <code>Option&lt;Vec&lt;T&gt;&gt;</code>, which turn "many results" into "one result".</p>
<ul><li>Every item <code>Ok</code>: you get <code>Ok(vec)</code> with the unwrapped values.</li><li>An item is <code>Err(e)</code>: the partial Vec is dropped, you get <code>Err(e)</code>, and the rest of the iterator is never pulled. That's the <b>Iterators are lazy</b> lab at work: no <code>parse 4</code> line.</li><li><code>Option&lt;Vec&lt;T&gt;&gt;</code> does the same with <code>None</code>, and <code>sum::&lt;Result&lt;i32, _&gt;&gt;()</code> adds up the <code>Ok</code> values or returns the first <code>Err</code>.</li></ul>
<p>It's the iterator version of <code>?</code>: inside a function returning <code>Result</code>, <code>let nums = iter.collect::&lt;Result&lt;Vec&lt;_&gt;, _&gt;&gt;()?;</code> parses everything or returns early. The <b>Broken</b> variant asks for a plain <code>Vec&lt;i32&gt;</code>, but the items are <code>Result</code>s, so there's no <code>FromIterator</code> impl to call: E0277.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let inputs = ["1", "2", "x", "4"];
    let nums: Result<Vec<i32>, _> = inputs
        .iter()
        .map(|s| {
            println!("parse {s}");
            s.parse::<i32>()
        })
        .collect();
    println!("{nums:?}");

    let good = ["5", "6"];
    let all: Result<Vec<i32>, _> = good.iter().map(|s| s.parse::<i32>()).collect();
    println!("{all:?}");

    let firsts: Option<Vec<char>> = ["ab", "", "cd"].iter().map(|s| s.chars().next()).collect();
    println!("{firsts:?}");

    let total = good.iter().map(|s| s.parse::<i32>()).sum::<Result<i32, _>>();
    println!("{total:?}");
}`,
      steps: [
        S(2, [crMain()], [], { n: "An array of four `&str`s on the stack. The string data lives in the program's binary, not on the heap." }),
        S(9, [crMain([v("nums", "Result<Vec<i32>, ParseIntError>", "uninit")])], [],
          { n: "Nothing has run yet: `iter` and `map` only built adapters. `collect` drives them. For `Result<Vec<_>, _>` it pulls items one at a time, pushes each `Ok` value into a new Vec, and watches for an `Err`." }),
        S(6, [crCl('"1"'), crMain([v("nums", "Result<Vec<i32>, ParseIntError>", "uninit")])], [], { o: "parse 1" }),
        S(7, [crCl('"1"'), crMain([v("nums", "Result<Vec<i32>, ParseIntError>", "uninit")])], [crPart("[1]", 1)],
          { n: "`Ok(1)`: `collect` unwraps it and pushes `1` into the Vec it's building." }),
        S(6, [crCl('"2"'), crMain([v("nums", "Result<Vec<i32>, ParseIntError>", "uninit")])], [crPart("[1]", 1)], { o: "parse 2" }),
        S(7, [crCl('"2"'), crMain([v("nums", "Result<Vec<i32>, ParseIntError>", "uninit")])], [crPart("[1, 2]", 2)]),
        S(6, [crCl('"x"'), crMain([v("nums", "Result<Vec<i32>, ParseIntError>", "uninit")])], [crPart("[1, 2]", 2)], { o: "parse x" }),
        S(7, [crCl('"x"'), crMain([v("nums", "Result<Vec<i32>, ParseIntError>", "uninit")])], [crPart("[1, 2]", 2)],
          { n: "`\"x\".parse` returns `Err(InvalidDigit)`. `collect` keeps the error and stops asking for items." }),
        S(9, [crMain([crNumsErr])], [crPart("[1, 2]", 2, "freed")],
          { n: "The partial Vec `[1, 2]` is dropped and its buffer freed. `nums` is the error. `\"4\"` was never pulled through `map`, so its closure call never happened: there is no `parse 4` line." }),
        S(10, [crMain([crNumsErr])], [], { o: "Err(ParseIntError { kind: InvalidDigit })" }),
        S(13, [crMain([crNumsErr, crGood, crAll()])], [crAllHeap()],
          { n: "This time both strings parse, so `collect` returns `Ok` with the full Vec inside." }),
        S(14, [crMain([crNumsErr, crGood, crAll()])], [crAllHeap()], { o: "Ok([5, 6])" }),
        S(16, [crMain([crNumsErr, crGood, crAll(), v("firsts", "Option<Vec<char>>", "val", "None")])], [crAllHeap()],
          { n: "`Option<Vec<_>>` works the same way. `\"\".chars().next()` is `None`, so the whole result is `None` and `\"cd\"` is never looked at." }),
        S(17, [crMain([crNumsErr, crGood, crAll(), v("firsts", "Option<Vec<char>>", "val", "None")])], [crAllHeap()], { o: "None" }),
        S(19, [crMain([crNumsErr, crGood, crAll(), v("firsts", "Option<Vec<char>>", "val", "None"), v("total", "Result<i32, ParseIntError>", "val", "Ok(11)")])], [crAllHeap()],
          { n: "`sum` follows the same rule: it adds up the `Ok` values, or returns the first `Err`. No Vec is built, so nothing is allocated." }),
        S(20, [crMain([crNumsErr, crGood, crAll(), v("firsts", "Option<Vec<char>>", "val", "None"), v("total", "Result<i32, ParseIntError>", "val", "Ok(11)")])], [crAllHeap()], { o: "Ok(11)" }),
        S(21, [crMain([crNumsErr, crGood, crAll("dropped"), v("firsts", "Option<Vec<char>>", "val", "None"), v("total", "Result<i32, ParseIntError>", "val", "Ok(11)")])], [crAllHeap("freed")],
          { n: "`all` owns the only remaining Vec, and it's freed here." }),
      ],
    },
    {
      id: "broken", name: "Plain Vec",
      code: `fn main() {
    let inputs = ["1", "2", "x", "4"];
    let nums: Vec<i32> = inputs.iter().map(|s| s.parse::<i32>()).collect();
    println!("{nums:?}");
}`,
      err: {
        kind: "compile", lines: [3],
        text: `error[E0277]: a value of type \`Vec<i32>\` cannot be built from an iterator over elements of type \`Result<i32, ParseIntError>\`
    --> src/main.rs:3:66
     |
   3 |     let nums: Vec<i32> = inputs.iter().map(|s| s.parse::<i32>()).collect();
     |                                                                  ^^^^^^^ value of type \`Vec<i32>\` cannot be built from \`std::iter::Iterator<Item=Result<i32, ParseIntError>>\`
     |
help: the trait \`FromIterator<Result<i32, ParseIntError>>\` is not implemented for \`Vec<i32>\`
      but trait \`FromIterator<i32>\` is implemented for it
     = help: for that trait implementation, expected \`i32\`, found \`Result<i32, ParseIntError>\`
note: the method call chain might not have had the expected associated types
note: required by a bound in \`collect\``,
      },
      steps: [
        S(2, [crMain()], []),
        S(3, [crMain([v("nums", "Vec<i32>", "bad", "from Result items?")])], [],
          { n: "Each item is a `Result<i32, ParseIntError>`, and `collect` looks for `impl FromIterator<Result<i32, ParseIntError>> for Vec<i32>`. There isn't one: a `Vec<i32>` has nowhere to put an error. Ask for `Result<Vec<i32>, _>` instead, or decide per item what an error means." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ SORT_BY_KEY */
const skVec = (order, s = "live") => order === "ab"
  ? hp("h1", "[Person; 2]", "[{ name: ●, age: 41 }, { name: ●, age: 29 }]", "len 2 · cap 2", s, s === "live" ? "h2 h3" : undefined)
  : hp("h1", "[Person; 2]", "[{ name: ●, age: 29 }, { name: ●, age: 41 }]", "len 2 · cap 2", s, s === "live" ? "h3 h2" : undefined);
const skNames = (s = "live") => [hp("h2", "heap bytes", '"Al"', "len 2 · cap 2", s), hp("h3", "heap bytes", '"Bo"', "len 2 · cap 2", s)];
const skHeap = (order, s) => [skVec(order, s), ...skNames(s)];
const skMain = (s = "own") => f("main", [v("people", "Vec<Person>", s, s === "own" ? null : undefined, s === "own" ? "h1" : undefined)]);
const skSort = (fn) => f(fn, [v("self", "&mut [Person]", "mut", null, "@main.people")]);
const skHead = () => [
  S(7, [skMain()], skHeap("ab"),
    { n: "The `Vec` buffer holds two `Person` values side by side. Each `name` field is a `String` header pointing to its own bytes." }),
  S(11, [f("key closure", [v("p", "&Person", "ref", null, "h1"), v("key", "u32", "val", "29")]), skSort("sort_by_key"), skMain()], skHeap("ab"),
    { n: "`sort_by_key` calls the closure with `&Person` and keeps what it returns. The standard sort happens to start with the second element, Bo. `p.age` is a `u32`, copied out of the element, so the key borrows nothing." }),
  S(11, [skMain()], skHeap("ba"),
    { n: "29 sorts before 41, so the two `Person` structs swap places in the buffer. Only the headers move: the name bytes stay where they are, and the arrows follow." }),
  S(12, [skMain()], skHeap("ba"), { o: "Bo Al" }),
];

RF.lab({
  id: "sort-by-key", cat: "closures", title: "sort_by_key and borrowed keys",
  q: "`people.sort_by_key(|p| p.age)` compiles. What about `people.sort_by_key(|p| &p.name)` to sort by name without cloning?",
  opts: ["It compiles: `&String` implements `Ord`", "It fails: the key can't borrow from the element it was computed from", "It compiles but sorts by address"],
  ans: 1,
  why: "The signature is `fn sort_by_key<K: Ord, F: FnMut(&T) -> K>(&mut self, f: F)`. `K` is picked once for the whole call, before any element is borrowed, but each call to `f` gets a fresh, short borrow of one element. A `&String` borrowed from that element would need a lifetime that is different on every call, and one type `K` can't name it. rustc says \"lifetime may not live long enough\".",
  key: "`sort_by_key` needs an owned key (`u32`, a clone). To compare borrowed fields, use `sort_by(|a, b| a.name.cmp(&b.name))`. If the key is costly to compute, `sort_by_cached_key` computes it once per element.",
  explain: `<p>Read the bound <code>F: FnMut(&amp;T) -&gt; K</code> carefully. The <code>&amp;T</code> has its own lifetime for each call, but <code>K</code> is a single type chosen by the caller of <code>sort_by_key</code>. So the key can't mention that per-call lifetime: it can't be a reference into the element. A <code>Copy</code> field like <code>age</code> is fine, and so is anything you own, like a clone.</p>
<p>There is a good reason for the rule. <code>sort_by_key</code> moves elements around while it sorts. A key that borrowed from an element would point at a slot that may have changed under it.</p>
<p>Three ways to sort by a <code>String</code> field:</p>
<ul><li><code>sort_by(|a, b| a.name.cmp(&amp;b.name))</code>: the closure borrows two elements and returns an <code>Ordering</code>, which holds no borrow. No allocation. This is the usual answer.</li><li><code>sort_by_cached_key(|p| p.name.clone())</code>: computes each key once and keeps them in a side buffer, so it allocates one <code>String</code> per element. Worth it when the key is expensive to compute.</li><li><code>sort_by_key(|p| p.name.clone())</code>: compiles, but may compute and drop the key many times per element during the sort.</li></ul>
<p>The <b>Fn, FnMut and FnOnce</b> lab covers why the bound is <code>FnMut</code>: the sort calls the closure many times.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `struct Person {
    name: String,
    age: u32,
}

fn main() {
    let mut people = vec![
        Person { name: String::from("Al"), age: 41 },
        Person { name: String::from("Bo"), age: 29 },
    ];
    people.sort_by_key(|p| p.age);
    println!("{} {}", people[0].name, people[1].name);
    people.sort_by(|a, b| a.name.cmp(&b.name));
    println!("{} {}", people[0].name, people[1].name);
}`,
      steps: [
        ...skHead(),
        S(13, [f("compare closure", [v("a", "&Person", "ref", null, "h1"), v("b", "&Person", "ref", null, "h1"), v("result", "Ordering", "val", "Less")]), skSort("sort_by"), skMain()], skHeap("ba"),
          { n: "`sort_by` lends the closure two elements at once and only asks for an `Ordering` back. Here `a` is Al and `b` is Bo. `\"Al\" < \"Bo\"`, so `Less`. Nothing borrowed leaves the call, so comparing the `String`s in place is fine." }),
        S(13, [skMain()], skHeap("ab"),
          { n: "The structs swap back. No key was stored and nothing was allocated." }),
        S(14, [skMain()], skHeap("ab"), { o: "Al Bo" }),
        S(15, [skMain("dropped")], skHeap("ab", "freed"),
          { n: "Dropping `people` drops each `Person`, which frees each name, then frees the buffer." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `struct Person {
    name: String,
    age: u32,
}

fn main() {
    let mut people = vec![
        Person { name: String::from("Al"), age: 41 },
        Person { name: String::from("Bo"), age: 29 },
    ];
    people.sort_by_key(|p| p.age);
    println!("{} {}", people[0].name, people[1].name);
    people.sort_by_key(|p| &p.name);
    println!("{} {}", people[0].name, people[1].name);
}`,
      err: {
        kind: "compile", lines: [13],
        text: `error: lifetime may not live long enough
  --> src/main.rs:13:28
   |
13 |     people.sort_by_key(|p| &p.name);
   |                         -- ^^^^^^^ returning this value requires that \`'1\` must outlive \`'2\`
   |                         ||
   |                         |return type of closure is &'2 String
   |                         has type \`&'1 Person\``,
      },
      steps: [
        ...skHead().slice(0, 3),
        S(12, [skMain()], skHeap("ba")),
        S(13, [f("key closure", [v("p", "&'1 Person", "ref", "borrow for this call", "h1"), v("key", "&'2 String", "bad", "outlives p", "h2")]), skSort("sort_by_key"), skMain()], skHeap("ba"),
          { n: "`'1` is the borrow of one element, for this call only. `'2` is the lifetime inside `K`, fixed for the whole sort. Returning `&p.name` would need `'1` to last as long as `'2`, and it doesn't. There's no error code: this is a plain lifetime error." }),
      ],
    },
    {
      id: "cached", name: "sort_by_cached_key",
      code: `struct Person {
    name: String,
    age: u32,
}

fn main() {
    let mut people = vec![
        Person { name: String::from("Al"), age: 41 },
        Person { name: String::from("Bo"), age: 29 },
    ];
    people.sort_by_key(|p| p.age);
    println!("{} {}", people[0].name, people[1].name);
    people.sort_by_cached_key(|p| p.name.clone());
    println!("{} {}", people[0].name, people[1].name);
}`,
      steps: [
        ...skHead(),
        S(13, [f("key closure", [v("p", "&Person", "ref", null, "h1"), v("key", "String", "own", null, "h4")]), skSort("sort_by_cached_key"), skMain()],
          [...skHeap("ba"), hp("h4", "heap bytes", '"Bo"', "len 2 · cap 2 (clone)")],
          { n: "The key is `p.name.clone()`: a new `String` with its own bytes. It owns its data, so it can outlive the borrow of `p`." }),
        S(13, [f("sort_by_cached_key", [v("self", "&mut [Person]", "mut", null, "@main.people"), v("keys", "Vec<(String, index)>", "own", null, "h5")]), skMain()],
          [...skHeap("ba"), hp("h5", "[(String, index); 2]", '[("Bo", 0), ("Al", 1)]', "len 2 · cap 2", "live", "h4 h6"), hp("h4", "heap bytes", '"Bo"', "len 2 · cap 2 (clone)"), hp("h6", "heap bytes", '"Al"', "len 2 · cap 2 (clone)")],
          { n: "Each key is computed exactly once and stored with its element's index. That's one allocation per element plus the side buffer: the price of caching." }),
        S(13, [skMain()], [...skHeap("ab"), hp("h5", "[(String, index); 2]", '[("Al", 1), ("Bo", 0)]', "len 2 · cap 2", "freed"), hp("h4", "heap bytes", '"Bo"', "len 2 · cap 2 (clone)", "freed"), hp("h6", "heap bytes", '"Al"', "len 2 · cap 2 (clone)", "freed")],
          { n: "The pairs are sorted, then the elements are swapped into that order. The keys and the side buffer are dropped before the call returns." }),
        S(14, [skMain()], skHeap("ab"), { o: "Al Bo" }),
        S(15, [skMain("dropped")], skHeap("ab", "freed")),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ iterator adapters */
const iaH = (st = "live") => [hp("h1", "[&str; 3]", '["3", "x", "5"]', "len 3 · cap 3 · text is static", st)];
const iaMain = (at, total = null) => f("main", [
  v("words", "Vec<&str>", "own", null, "h1"),
  at == null ? v("chain", "Map<FilterMap<Iter<&str>, _>, _>", "dropped") : v("chain", "Map<FilterMap<Iter<&str>, _>, _>", "ref", at, "h1"),
  total == null ? v("total", "i32", "uninit") : v("total", "i32", "val", total),
]);
const iaFold = (acc) => f("fold", [v("acc", "i32", "val", String(acc))]);
RF.lab({
  id: "iter-adapters", cat: "closures", title: "Iterator chains: map, filter_map, fold",
  q: "The chain prints `parse {w}` in `filter_map` and `fold {acc} + {n}` in `fold`, over `[\"3\", \"x\", \"5\"]`. In what order do the lines come out?",
  opts: ["All three `parse` lines first, then the two `fold` lines", "Interleaved: each item goes through the whole chain before the next item is parsed", "The two `fold` lines first, because `fold` is called last"],
  ans: 1,
  why: "Adapters don't make intermediate Vecs. `fold` calls `next()` on `map`, which calls `next()` on `filter_map`, which pulls one item from `iter()`. That one item travels up the whole chain, and only then is the next one pulled.",
  key: "An iterator chain processes one item at a time, end to end. `fold` keeps one accumulator and replaces it with whatever the closure returns.",
  explain: `<p>Read the chain from the bottom up. <code>fold</code> is the consumer: it starts with <code>acc = 0</code> and asks <code>map</code> for an item. <code>map</code> asks <code>filter_map</code>, and <code>filter_map</code> takes the next <code>&amp;str</code> from <code>iter()</code>. No step builds a list. At any moment there is at most <b>one</b> item in flight.</p>
<ul><li><code>filter_map</code> runs its closure and keeps only <code>Some</code> values. For <code>"x"</code>, <code>parse</code> fails, the closure returns <code>None</code>, and <code>filter_map</code> just pulls the next word. <code>map</code> and <code>fold</code> never see it.</li><li><code>map</code> turns each number into a new one: 3 becomes 30.</li><li><code>fold</code> calls its closure with the current <code>acc</code> and the item, and the return value becomes the next <code>acc</code>: 0, then 30, then 80. Watch the <code>fold</code> frame in the Memory view.</li></ul>
<p>The <b>Broken</b> variant shows a common slip with <code>filter</code>. <code>iter()</code> yields <code>&amp;i32</code>, and <code>filter</code> hands its closure a reference to each item, so <code>x</code> is <code>&amp;&amp;i32</code> and <code>x &gt; 2</code> compares a reference with a number. Write <code>**x &gt; 2</code>, or destructure in the parameter: <code>|&amp;&amp;x| x &gt; 2</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let words = vec!["3", "x", "5"];
    let total = words
        .iter()
        .filter_map(|w| {
            println!("parse {w}");
            w.parse::<i32>().ok()
        })
        .map(|n| n * 10)
        .fold(0, |acc, n| {
            println!("fold {acc} + {n} = {}", acc + n);
            acc + n
        });
    println!("total {total}");
}`,
      steps: [
        S(2, [f("main", [v("words", "Vec<&str>", "own", null, "h1")])], iaH(),
          { n: "`words` owns a heap buffer of three `&str`. Each one points to static text compiled into the program, so the text itself isn't on the heap." }),
        S(3, [iaFold(0), iaMain("next: index 0")], iaH(),
          { n: "`iter`, `filter_map` and `map` only build nested adapter structs (shown as `chain`). `fold` is the consumer: it sets `acc = 0` and starts pulling items from the outer `map`. Think of it as calling `next()` again and again, which is what the default `fold` does. The standard library runs these loops internally for speed, but the order is the same." }),
        S(6, [f("filter_map closure", [v("w", "&&str", "ref", '"3"', "h1")]), iaFold(0), iaMain("next: index 0")], iaH(),
          { o: "parse 3", n: "`fold` asks `map`, `map` asks `filter_map`, and `filter_map` takes item 0 from `iter()`. Its closure gets `w` pointing at `\"3\"`." }),
        S(7, [f("filter_map closure", [v("w", "&&str", "ref", '"3"', "h1")]), iaFold(0), iaMain("next: index 1")], iaH(),
          { n: "`\"3\"` parses, so the closure returns `Some(3)`. `filter_map` unwraps it and hands `3` up to `map`." }),
        S(9, [f("map closure", [v("n", "i32", "val", "3")]), iaFold(0), iaMain("next: index 1")], iaH(),
          { n: "`map` turns 3 into 30. Item 1 hasn't been read yet: item 0 is still on its way up." }),
        S(11, [f("fold closure", [v("acc", "i32", "val", "0"), v("n", "i32", "val", "30")]), iaFold(0), iaMain("next: index 1")], iaH(),
          { o: "fold 0 + 30 = 30", n: "`fold` calls its closure with the current accumulator (0) and the item (30)." }),
        S(12, [iaFold(30), iaMain("next: index 1")], iaH(),
          { n: "The closure returns 30, and `fold` stores it as the new `acc`. Item 0 is finished. Only now does `fold` ask for the next item." }),
        S(6, [f("filter_map closure", [v("w", "&&str", "ref", '"x"', "h1")]), iaFold(30), iaMain("next: index 1")], iaH(),
          { o: "parse x" }),
        S(7, [f("filter_map closure", [v("w", "&&str", "ref", '"x"', "h1")]), iaFold(30), iaMain("next: index 2")], iaH(),
          { n: "`\"x\"` doesn't parse: `None`. `filter_map` drops it and pulls the next word straight away, before anything goes up to `map`. `map` and `fold` never see `\"x\"`." }),
        S(6, [f("filter_map closure", [v("w", "&&str", "ref", '"5"', "h1")]), iaFold(30), iaMain("next: index 2")], iaH(),
          { o: "parse 5" }),
        S(7, [f("filter_map closure", [v("w", "&&str", "ref", '"5"', "h1")]), iaFold(30), iaMain("done")], iaH(),
          { n: "`Some(5)`, so `5` goes up to `map`." }),
        S(9, [f("map closure", [v("n", "i32", "val", "5")]), iaFold(30), iaMain("done")], iaH(),
          { n: "5 becomes 50." }),
        S(11, [f("fold closure", [v("acc", "i32", "val", "30"), v("n", "i32", "val", "50")]), iaFold(30), iaMain("done")], iaH(),
          { o: "fold 30 + 50 = 80", n: "This time `acc` is 30, the value the closure returned last time." }),
        S(12, [iaFold(80), iaMain("done")], iaH(),
          { n: "`acc` becomes 80. The next pull reaches the end of `words`, so the chain runs out and `fold` stops." }),
        S(13, [iaMain(null, "80")], iaH(),
          { n: "`fold` returns its final `acc`, 80, into `total`. The adapter structs are dropped. No intermediate Vec was ever allocated: the only heap buffer is still `words`." }),
        S(14, [iaMain(null, "80")], iaH(),
          { o: "total 80" }),
        S(15, [f("main", [v("words", "Vec<&str>", "dropped"), v("total", "i32", "val", "80")])], iaH("freed")),
      ],
    },
    {
      id: "broken", name: "Broken: filter",
      code: `fn main() {
    let v = vec![1, 5, 2, 8];
    let big: Vec<&i32> = v.iter().filter(|x| x > 2).collect();
    println!("{big:?}");
}`,
      err: {
        kind: "compile", lines: [3],
        text: `error[E0308]: mismatched types
 --> src/main.rs:3:50
  |
3 |     let big: Vec<&i32> = v.iter().filter(|x| x > 2).collect();
  |                                                  ^ expected \`&&_\`, found integer`,
      },
      steps: [
        S(2, [f("main", [v("v", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 4]", "[1, 5, 2, 8]", "len 4 · cap 4")]),
        S(3, [f("filter closure", [v("x", "&&i32", "bad", "&(&1)", "h1")]), f("main", [v("v", "Vec<i32>", "own", null, "h1"), v("big", "Vec<&i32>", "uninit")])], [hp("h1", "[i32; 4]", "[1, 5, 2, 8]", "len 4 · cap 4")],
          { n: "`iter()` yields `&i32`. `filter` only looks at items, so it lends each one to the closure: `x` is a `&&i32`. `x > 2` compares two levels of reference with a plain integer, and Rust won't dereference for you in a comparison. Write `**x > 2` or `|&&x| x > 2`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ hrtb */
const hrApply = (vars) => f("apply", [v("f", "impl Fn(&str) -> usize", "val", "closure · 0 bytes"), ...vars]);
const hrMain = () => f("main", [v("count", "{closure}", "val", "|s: &str| s.len() · 0 bytes")]);
const hrApplyA = (vars) => f("apply<'a>", [v("f", "impl Fn(&'a str) -> usize", "val", "'a: chosen by main"), ...vars]);
RF.lab({
  id: "hrtb", cat: "closures", title: "Closures that take references: for<'a>",
  q: "`apply` builds a `String` inside its own body and calls `f(&a)` on it. Which bound on `F` lets that compile?",
  opts: ["`F: Fn(&str) -> usize`, which means `F` works for *every* lifetime of the argument", "`fn apply<'a, F: Fn(&'a str) -> usize>`, naming the lifetime on `apply`", "Neither: a closure can't take a reference to a local of another function"],
  ans: 0,
  why: "`Fn(&str) -> usize` is short for `for<'a> Fn(&'a str) -> usize`: the closure must accept a `&str` of *any* lifetime, so `apply` may pass it a borrow that lives for two lines. With `<'a>` on `apply`, the *caller* picks `'a`, and it must outlive the whole call to `apply`. A local of `apply` can't live that long: E0597.",
  key: "Write `F: Fn(&T)` (or `for<'a> Fn(&'a T)`) when the function itself creates the borrows. A lifetime parameter on the function means \"one lifetime, chosen by the caller\".",
  explain: `<p>A lifetime parameter on a function, like <code>fn apply&lt;'a, ...&gt;</code>, is picked by the caller, once per call. Every lifetime the caller can name lives longer than the call to <code>apply</code> itself. So <code>Fn(&amp;'a str)</code> means "a closure that takes a <code>&amp;str</code> borrowed for that one long lifetime".</p>
<p><code>Fn(&amp;str) -&gt; usize</code> in a bound uses elision, and it means something else: <code>for&lt;'a&gt; Fn(&amp;'a str) -&gt; usize</code>. That <code>for&lt;'a&gt;</code> is a <b>higher-ranked trait bound</b>: the closure must work for <i>every</i> <code>'a</code>. Each call can then use a fresh, short lifetime. In the Works variant they are <code>'1</code> (a borrow of <code>a</code>, inside the first block) and <code>'2</code> (a borrow of <code>b</code>, inside the second).</p>
<ul><li>Closures and functions like <code>|s: &amp;str| s.len()</code> or <code>str::len</code> already satisfy the higher-ranked bound, because their own signature is generic over the lifetime.</li><li>You rarely write <code>for&lt;'a&gt;</code> yourself. You need it spelled out only when the bound isn't a plain <code>Fn(...)</code>, for example <code>where for&lt;'a&gt; &amp;'a T: IntoIterator</code>.</li></ul>
<p>Related labs: <b>Lifetime parameters</b> and <b>Lifetime elision</b>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn apply<F: Fn(&str) -> usize>(f: F) {
    {
        let a = String::from("hi");
        println!("{a}: {}", f(&a));
    }
    {
        let b = String::from("hello");
        println!("{b}: {}", f(&b));
    }
}

fn main() {
    let count = |s: &str| s.len();
    apply(count);
}`,
      steps: [
        S(13, [hrMain()], [],
          { n: "`count` captures nothing, so it is zero bytes. Its parameter type `&str` has no named lifetime: the closure accepts a borrow of any lifetime." }),
        S(1, [hrApply([]), hrMain()], [],
          { n: "The bound `F: Fn(&str) -> usize` is sugar for `for<'a> Fn(&'a str) -> usize`. `apply` doesn't promise anything about a lifetime up front: `f` must work for whichever one `apply` uses." }),
        S(3, [hrApply([v("a", "String", "own", null, "h1")]), hrMain()], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")],
          { n: "`a` is a local of the inner block. It lives from line 3 to the `}` on line 5." }),
        S(13, [f("main::{closure}", [v("s", "&'1 str", "ref", "'1 = this call only", "h1")]), hrApply([v("a", "String", "own", null, "h1")]), hrMain()], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")],
          { n: "`f(&a)` picks `'a = '1`, a lifetime that covers just this call on line 4. Because the bound holds for *every* `'a`, a lifetime this short is fine." }),
        S(4, [hrApply([v("a", "String", "own", null, "h1")]), hrMain()], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")],
          { o: "hi: 2", n: "The closure returned `2`. The borrow `'1` ended with the call." }),
        S(5, [hrApply([v("a", "String", "dropped")]), hrMain()], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2", "freed")],
          { n: "`a` is dropped at the end of its block. Nothing borrows it any more, so this is fine." }),
        S(7, [hrApply([v("b", "String", "own", null, "h2")]), hrMain()], [hp("h2", "heap bytes", '"hello"', "len 5 · cap 5")],
          { n: "A second local, in a different block, with a lifetime that doesn't overlap `a`'s at all." }),
        S(13, [f("main::{closure}", [v("s", "&'2 str", "ref", "'2 = this call only", "h2")]), hrApply([v("b", "String", "own", null, "h2")]), hrMain()], [hp("h2", "heap bytes", '"hello"', "len 5 · cap 5")],
          { n: "Same `f`, new lifetime: `'a = '2` this time. One closure, called with two unrelated lifetimes. That is what `for<'a>` buys you." }),
        S(8, [hrApply([v("b", "String", "own", null, "h2")]), hrMain()], [hp("h2", "heap bytes", '"hello"', "len 5 · cap 5")],
          { o: "hello: 5" }),
        S(9, [hrApply([v("b", "String", "dropped")]), hrMain()], [hp("h2", "heap bytes", '"hello"', "len 5 · cap 5", "freed")]),
        S(15, [hrMain()], [],
          { n: "`apply` returned. Every borrow it made was of its own locals, and each ended before that local was dropped." }),
      ],
    },
    {
      id: "broken", name: "Named 'a",
      code: `fn apply<'a, F: Fn(&'a str) -> usize>(f: F) {
    {
        let a = String::from("hi");
        println!("{a}: {}", f(&a));
    }
    {
        let b = String::from("hello");
        println!("{b}: {}", f(&b));
    }
}

fn main() {
    let count = |s: &str| s.len();
    apply(count);
}`,
      err: {
        kind: "compile", lines: [4, 8],
        text: `error[E0597]: \`a\` does not live long enough
  --> src/main.rs:4:31
   |
 1 | fn apply<'a, F: Fn(&'a str) -> usize>(f: F) {
   |          -- lifetime \`'a\` defined here
 2 |     {
 3 |         let a = String::from("hi");
   |             - binding \`a\` declared here
 4 |         println!("{a}: {}", f(&a));
   |                             --^^-
   |                             | |
   |                             | borrowed value does not live long enough
   |                             argument requires that \`a\` is borrowed for \`'a\`
 5 |     }
   |     - \`a\` dropped here while still borrowed`,
      },
      steps: [
        S(1, [hrApplyA([]), hrMain()], [],
          { n: "Now `'a` is a parameter of `apply`. `main` chooses it at the call on line 14, and any lifetime `main` can name outlives the whole body of `apply`." }),
        S(3, [hrApplyA([v("a", "String", "own", null, "h1")]), hrMain()], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")],
          { n: "`a` lives only until line 5." }),
        S(4, [f("main::{closure}", [v("s", "&'a str", "bad", "must last for 'a", "h1")]), hrApplyA([v("a", "String", "own", null, "h1")]), hrMain()], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")],
          { n: "`f` only accepts `&'a str`, so `&a` would have to be borrowed for `'a`: longer than `apply` runs. The closure itself would be happy with less, but the bound says otherwise." }),
        S(5, [hrApplyA([v("a", "String", "dropped")]), hrMain()], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2", "freed")],
          { n: "`a` is dropped here while the bound still claims it is borrowed for `'a`. That is E0597, reported for `a` and again for `b` on line 8. Fix: drop the `'a` and write `F: Fn(&str) -> usize`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ windows-chunks */
const wcBuf = (s = "live") => hp("h1", "[i32; 5]", "[12, 15, 14, 18, 21]", "len 5 · cap 5", s);
const wcTemps = () => v("temps", "Vec<i32>", "own", null, "h1");
const wcSl = (name, start, len) => v(name, "&[i32]", "ref", `ptr → temps[${start}] · len ${len}`, "h1");
const wcDays = () => v("days", "[&str; 3]", "val", '["mon", "tue", "wed"]');
const wcZip = (i) => [wcTemps(), wcDays(), v("day", "&&str", "ref", `→ days[${i}]`, "@main.days"), v("t", "&i32", "ref", `→ temps[${i}]`, "h1")];
const wcM = (vars) => f("main", vars);
RF.lab({
  id: "windows-chunks", cat: "closures", title: "windows, chunks and zip: looking at neighbours",
  q: "`temps` holds 5 numbers. What does `temps.windows(2)` hand you?",
  opts: ["2 new Vecs of 2 numbers each, plus a leftover", "4 overlapping `&[i32]` views of length 2 into `temps`'s own buffer", "5 slices: the last one has length 1"],
  ans: 1,
  why: "A window of size 2 starts at every index where 2 elements still fit: indexes 0 to 3, so 5 - 2 + 1 = 4 windows. Each one is a `&[i32]`, a pointer plus a length into the existing buffer. Nothing is copied or allocated.",
  key: "`windows(n)` overlaps, `chunks(n)` doesn't (its last chunk may be shorter), `zip` pairs two iterators and stops at the shorter one. All of them borrow, none of them allocate.",
  explain: `<p><code>windows(n)</code> and <code>chunks(n)</code> are methods on slices, so they work on a <code>Vec</code>, an array or any <code>&amp;[T]</code>. Both yield <code>&amp;[T]</code>: fat pointers (address + length) into the buffer you already have. In the Memory view every slice arrow lands on the same heap allocation, and the HEAP column never grows.</p>
<ul><li><code>windows(2)</code> moves one element at a time, so neighbours overlap: ideal for "compare each item with the next" like finding rises. Each window has exactly <code>n</code> elements, so 5 items give 4 windows.</li>
<li><code>chunks(3)</code> cuts the slice into pieces that don't overlap. The last piece gets whatever is left, here 2 elements. Nothing is dropped.</li>
<li><code>a.zip(b)</code> takes one item from each side and yields a pair. It ends as soon as either side ends, so the extra temperatures are silently ignored.</li></ul>
<p>The <b>chunks_exact</b> variant uses <code>chunks_exact(2)</code>, which only yields full chunks. The odd one out is skipped without a word: you have to ask for it with <code>remainder()</code>. A related trap: <code>windows(0)</code> and <code>chunks(0)</code> panic, because a size of 0 makes no sense.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let temps = vec![12, 15, 14, 18, 21];
    for w in temps.windows(2) {
        if w[1] > w[0] {
            println!("rise {} -> {}", w[0], w[1]);
        }
    }
    for c in temps.chunks(3) {
        println!("chunk {c:?}");
    }
    let days = ["mon", "tue", "wed"];
    for (day, t) in days.iter().zip(&temps) {
        println!("{day}: {t}");
    }
}`,
      steps: [
        S(2, [wcM([wcTemps()])], [wcBuf()], { n: "Five readings in one heap buffer. This is the only allocation the program makes." }),
        S(3, [wcM([wcTemps(), wcSl("w", 0, 2)])], [wcBuf()],
          { n: "`windows(2)` yields `&[i32]` slices of length 2. The first is a fat pointer: the address of `temps[0]` and a length of 2. No numbers are copied." }),
        S(5, [wcM([wcTemps(), wcSl("w", 0, 2)])], [wcBuf()], { o: "rise 12 -> 15", n: "`w[0]` and `w[1]` index into the window, so they read `temps[0]` and `temps[1]`." }),
        S(4, [wcM([wcTemps(), wcSl("w", 1, 2)])], [wcBuf()],
          { n: "The next window starts one element later, so it overlaps the previous one: `[15, 14]`. Not a rise, nothing printed." }),
        S(5, [wcM([wcTemps(), wcSl("w", 2, 2)])], [wcBuf()], { o: "rise 14 -> 18" }),
        S(5, [wcM([wcTemps(), wcSl("w", 3, 2)])], [wcBuf()],
          { o: "rise 18 -> 21", n: "4 windows from 5 elements: 5 - 2 + 1. A window never runs past the end, so there is no `[21]` window." }),
        S(8, [wcM([wcTemps(), wcSl("c", 0, 3)])], [wcBuf()],
          { n: "`chunks(3)` also yields `&[i32]`, but the pieces don't overlap: the first covers `temps[0..3]`." }),
        S(9, [wcM([wcTemps(), wcSl("c", 0, 3)])], [wcBuf()], { o: "chunk [12, 15, 14]" }),
        S(9, [wcM([wcTemps(), wcSl("c", 3, 2)])], [wcBuf()],
          { o: "chunk [18, 21]", n: "Only 2 elements are left, so the last chunk has length 2. `chunks` never pads and never drops elements." }),
        S(11, [wcM([wcTemps(), wcDays()])], [wcBuf()],
          { n: "`days` is an array on the stack. Its three `&str`s point at text in the binary, not at the heap." }),
        S(13, [wcM(wcZip(0))], [wcBuf()],
          { o: "mon: 12", n: "`zip` asks each side for its next item and yields them as a pair: a `&&str` into `days` and a `&i32` into the heap buffer." }),
        S(13, [wcM(wcZip(1))], [wcBuf()], { o: "tue: 15" }),
        S(13, [wcM(wcZip(2))], [wcBuf()], { o: "wed: 14" }),
        S(12, [wcM([wcTemps(), wcDays()])], [wcBuf()],
          { n: "`days.iter()` returns `None` on the 4th call, so `zip` stops. `18` and `21` are never paired: `zip` ends at the shorter side, without an error." }),
        S(15, [wcM([v("temps", "Vec<i32>", "dropped"), v("days", "[&str; 3]", "dropped")])], [wcBuf("freed")],
          { n: "All the slices were borrows. Only `temps` owns the buffer, and it frees it here." }),
      ],
    },
    {
      id: "exact", name: "chunks_exact",
      code: `fn main() {
    let temps = vec![12, 15, 14, 18, 21];
    let mut total = 0;
    for pair in temps.chunks_exact(2) {
        println!("pair {pair:?}");
        total += pair[0] + pair[1];
    }
    println!("total {total}");
    let rest = temps.chunks_exact(2).remainder();
    println!("remainder {rest:?}");
}`,
      err: {
        kind: "note", lines: [4, 8],
        text: `note: "total 59", but the five readings add up to 80.
      chunks_exact(2) only yields full chunks of 2. The 21 at the end
      doesn't fill a chunk, so the loop never sees it. No error, no warning:
      ask for it with remainder() (line 9).`,
      },
      steps: [
        S(3, [wcM([wcTemps(), v("total", "i32", "val", "0")])], [wcBuf()]),
        S(5, [wcM([wcTemps(), v("total", "i32", "val", "0"), wcSl("pair", 0, 2)])], [wcBuf()],
          { o: "pair [12, 15]", n: "`chunks_exact(2)` promises every chunk has exactly 2 elements, so `pair[0]` and `pair[1]` can never be out of bounds." }),
        S(6, [wcM([wcTemps(), v("total", "i32", "val", "27"), wcSl("pair", 0, 2)])], [wcBuf()]),
        S(5, [wcM([wcTemps(), v("total", "i32", "val", "27"), wcSl("pair", 2, 2)])], [wcBuf()], { o: "pair [14, 18]" }),
        S(6, [wcM([wcTemps(), v("total", "i32", "val", "59"), wcSl("pair", 2, 2)])], [wcBuf()]),
        S(4, [wcM([wcTemps(), v("total", "i32", "val", "59")])], [wcBuf()],
          { n: "Only `temps[4]` is left, and 1 element can't fill a chunk of 2. To keep its promise, `chunks_exact` ends the loop here instead of yielding a short chunk." }),
        S(8, [wcM([wcTemps(), v("total", "i32", "val", "59")])], [wcBuf()],
          { o: "total 59", n: "The 21 was skipped silently. With `chunks(2)` the loop would have seen `[21]` and `pair[1]` would have panicked, which is at least loud." }),
        S(9, [wcM([wcTemps(), v("total", "i32", "val", "59"), wcSl("rest", 4, 1)])], [wcBuf()],
          { n: "`remainder()` hands you the leftover: one more borrowed slice into the same buffer, starting at `temps[4]`." }),
        S(10, [wcM([wcTemps(), v("total", "i32", "val", "59"), wcSl("rest", 4, 1)])], [wcBuf()], { o: "remainder [21]" }),
        S(11, [wcM([v("temps", "Vec<i32>", "dropped"), v("total", "i32", "dropped")])], [wcBuf("freed")]),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ partition-unzip */
const puWords = (s = "own", to = "h1") => v("words", "Vec<String>", s, null, to);
const puWBuf = (st = "live") => hp("h1", "[String; 3]", "[● fig, ● banana, ● kiwi]", "len 3 · three 24-byte String headers", st, "h2 h3 h4");
const puStrs = () => [hp("h2", "heap bytes", '"fig"', "len 3"), hp("h3", "heap bytes", '"banana"', "len 6"), hp("h4", "heap bytes", '"kiwi"', "len 4")];
const puRefShort = (st = "live") => hp("h5", "[&String; 4]", "[● words[0], ● words[2], _, _]", "len 2 · cap 4", st, "h1");
const puRefLong = (st = "live") => hp("h6", "[&String; 4]", "[● words[1], _, _, _]", "len 1 · cap 4", st, "h1");
const puOwnShort = (st = "live") => hp("h7", "[String; 4]", "[● fig, ● kiwi, _, _]", "len 2 · cap 4", st, "h2 h4");
const puOwnLong = (st = "live") => hp("h8", "[String; 4]", "[● banana, _, _, _]", "len 1 · cap 4", st, "h3");
const puOwned = () => [v("short", "Vec<String>", "own", null, "h7"), v("long", "Vec<String>", "own", null, "h8")];
const puPairs = (st = "live") => hp("h9", "[(&str, u32); 3]", '[("ann", 90), ("bob", 72), ("cy", 85)]', "len 3", st);
const puNames = (st = "live") => hp("h10", "[&str; 4]", '["ann", "bob", "cy", _]', "len 3 · cap 4", st);
const puScores = (st = "live") => hp("h11", "[u32; 4]", "[90, 72, 85, _]", "len 3 · cap 4", st);
const puUnz = () => [v("names", "Vec<&str>", "own", null, "h10"), v("scores", "Vec<u32>", "own", null, "h11")];
const puAfter = () => [...puStrs(), puOwnShort(), puOwnLong()];

RF.lab({
  id: "partition-unzip", cat: "closures", title: "partition, unzip and collecting into two",
  q: "`words` is a `Vec<String>`. After `let (short, long): (Vec<&String>, Vec<&String>) = words.iter().partition(|w| w.len() < 5);`, what do `short` and `long` hold?",
  opts: ["Clones of the matching Strings", "References into `words`, which is still usable afterwards", "The Strings themselves, moved out of `words`"],
  ans: 1,
  why: "`iter()` yields `&String`, so `partition` pushes references into two new buffers. The Strings stay in `words`. With `into_iter()` the items are the Strings themselves: they move into the new Vecs and `words` is consumed.",
  key: "`partition` and `unzip` build two collections in one pass. Their element type follows the iterator: `iter()` gives references, `into_iter()` moves the values.",
  explain: `<p><code>collect()</code> builds one collection. Three tools build two, or a map, in a single pass:</p>
<ul><li><code>partition(pred)</code> sends each item to the first collection if <code>pred</code> is true, otherwise to the second.</li><li><code>unzip()</code> takes an iterator of pairs <code>(A, B)</code> and returns <code>(Vec&lt;A&gt;, Vec&lt;B&gt;)</code>.</li><li><code>collect::&lt;HashMap&lt;K, V&gt;&gt;()</code> takes the same pairs and builds a map. A <code>HashMap</code>'s order is unspecified, so the program sorts the entries before printing.</li></ul>
<p>Watch the Memory view at lines 7 and 11. With <code>iter()</code> the new buffers hold pointers back into <code>words</code>. With <code>into_iter()</code> the 24-byte String headers move into the new buffers, the old buffer is freed, and the text bytes never move at all.</p>
<p>The <b>Wrong type</b> variant asks for <code>Vec&lt;String&gt;</code> from <code>iter()</code>. That fails with <code>String: Copy</code>: <code>Vec&lt;T&gt;</code> can only be extended from <code>&amp;T</code> by copying, which needs <code>T: Copy</code>. (So the same code with <code>Vec&lt;i32&gt;</code> would quietly compile.) Use <code>into_iter()</code>, or <code>.cloned()</code> if you need to keep <code>words</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::collections::HashMap;

fn main() {
    let words = vec![String::from("fig"), String::from("banana"), String::from("kiwi")];
    {
        let (short, long): (Vec<&String>, Vec<&String>) =
            words.iter().partition(|w| w.len() < 5);
        println!("borrowed: {short:?} {long:?}");
    }
    let (short, long): (Vec<String>, Vec<String>) =
        words.into_iter().partition(|w| w.len() < 5);
    println!("owned: {short:?} {long:?}");

    let pairs = vec![("ann", 90), ("bob", 72), ("cy", 85)];
    let (names, scores): (Vec<&str>, Vec<u32>) = pairs.iter().copied().unzip();
    println!("{names:?} {scores:?}");
    let map: HashMap<&str, u32> = pairs.into_iter().collect();
    let mut sorted: Vec<(&str, u32)> = map.into_iter().collect();
    sorted.sort();
    println!("{sorted:?}");
}`,
      steps: [
        S(4, [f("main", [puWords()])], [puWBuf(), ...puStrs()],
          { n: "One buffer holds three String headers (pointer, length, capacity). Each header points at its own text on the heap." }),
        S(7, [f("main", [puWords(), v("short", "Vec<&String>", "own", null, "h5"), v("long", "Vec<&String>", "own", null, "h6")])], [puWBuf(), ...puStrs(), puRefShort(), puRefLong()],
          { n: "`iter()` yields `&String`. `partition` makes two new Vecs and pushes each reference into one of them: `fig` and `kiwi` are shorter than 5, `banana` isn't. Nothing is copied or moved out of `words`." }),
        S(8, [f("main", [puWords(), v("short", "Vec<&String>", "own", null, "h5"), v("long", "Vec<&String>", "own", null, "h6")])], [puWBuf(), ...puStrs(), puRefShort(), puRefLong()],
          { o: 'borrowed: ["fig", "kiwi"] ["banana"]' }),
        S(9, [f("main", [puWords(), v("short", "Vec<&String>", "dropped"), v("long", "Vec<&String>", "dropped")])], [puWBuf(), ...puStrs(), puRefShort("freed"), puRefLong("freed")],
          { n: "The block ends. The two buffers of references are freed. The Strings belong to `words`, so they stay." }),
        S(11, [f("main", [puWords("moved", null), ...puOwned()])], [puWBuf("freed"), ...puAfter()],
          { n: "`into_iter()` yields each `String` by value. `partition` moves the headers into two new buffers and frees `words`' old buffer. The text bytes (`h2`, `h3`, `h4`) don't move: only their owners changed." }),
        S(12, [f("main", [puWords("moved", null), ...puOwned()])], puAfter(),
          { o: 'owned: ["fig", "kiwi"] ["banana"]' }),
        S(14, [f("main", [...puOwned(), v("pairs", "Vec<(&str, u32)>", "own", null, "h9")])], [...puAfter(), puPairs()],
          { n: "A Vec of pairs. The `&str`s point at string literals in the program's read-only data, not the heap." }),
        S(15, [f("main", [...puOwned(), v("pairs", "Vec<(&str, u32)>", "own", null, "h9"), ...puUnz()])], [...puAfter(), puPairs(), puNames(), puScores()],
          { n: "`iter().copied()` yields copies of each `(&str, u32)` pair. `unzip` pushes the left halves into one Vec and the right halves into another. `pairs` is untouched." }),
        S(16, [f("main", [...puOwned(), v("pairs", "Vec<(&str, u32)>", "own", null, "h9"), ...puUnz()])], [...puAfter(), puPairs(), puNames(), puScores()],
          { o: '["ann", "bob", "cy"] [90, 72, 85]' }),
        S(17, [f("main", [...puOwned(), v("pairs", "Vec<(&str, u32)>", "moved"), ...puUnz(), v("map", "HashMap<&str, u32>", "own", null, "h12")])], [...puAfter(), puPairs("freed"), puNames(), puScores(), hp("h12", "hash table", "ann→90 · bob→72 · cy→85", "3 entries · order unspecified")],
          { n: "Collecting pairs into a `HashMap` makes each pair a key and a value. `into_iter()` consumes `pairs`, so its buffer is freed." }),
        S(18, [f("main", [...puOwned(), ...puUnz(), v("map", "HashMap<&str, u32>", "moved"), v("sorted", "Vec<(&str, u32)>", "own", null, "h13")])], [...puAfter(), puNames(), puScores(), hp("h12", "hash table", "", "consumed", "freed"), hp("h13", "[(&str, u32); 3]", "3 pairs, in hash order", "len 3")],
          { n: "Iterating a `HashMap` gives its entries in an order that can change from run to run. Printing `map` directly would not be stable." }),
        S(19, [f("main", [...puOwned(), ...puUnz(), v("sorted", "Vec<(&str, u32)>", "own", null, "h13")])], [...puAfter(), puNames(), puScores(), hp("h13", "[(&str, u32); 3]", '[("ann", 90), ("bob", 72), ("cy", 85)]', "len 3 · sorted")],
          { n: "Sorting the pairs (by name, then score) fixes the order." }),
        S(20, [f("main", [...puOwned(), ...puUnz(), v("sorted", "Vec<(&str, u32)>", "own", null, "h13")])], [...puAfter(), puNames(), puScores(), hp("h13", "[(&str, u32); 3]", '[("ann", 90), ("bob", 72), ("cy", 85)]', "len 3 · sorted")],
          { o: '[("ann", 90), ("bob", 72), ("cy", 85)]' }),
        S(21, [f("main", [v("short", "Vec<String>", "dropped"), v("long", "Vec<String>", "dropped"), v("names", "Vec<&str>", "dropped"), v("scores", "Vec<u32>", "dropped"), v("sorted", "Vec<(&str, u32)>", "dropped")])],
          [hp("h2", "heap bytes", '"fig"', "len 3", "freed"), hp("h3", "heap bytes", '"banana"', "len 6", "freed"), hp("h4", "heap bytes", '"kiwi"', "len 4", "freed"), puOwnShort("freed"), puOwnLong("freed"), puNames("freed"), puScores("freed"), hp("h13", "[(&str, u32); 3]", '[("ann", 90), ("bob", 72), ("cy", 85)]', "len 3 · sorted", "freed")],
          { n: "Everything is dropped. `short` and `long` free their Strings, then their own buffers." }),
      ],
    },
    {
      id: "broken", name: "Wrong type",
      code: `fn main() {
    let words = vec![String::from("fig"), String::from("banana"), String::from("kiwi")];
    let (short, long): (Vec<String>, Vec<String>) =
        words.iter().partition(|w| w.len() < 5);
    println!("{short:?} {long:?}");
}`,
      err: {
        kind: "compile", lines: [4],
        text: `error[E0277]: the trait bound \`String: Copy\` is not satisfied
 --> src/main.rs:4:22
  |
4 |         words.iter().partition(|w| w.len() < 5);
  |                      ^^^^^^^^^ the trait \`Copy\` is not implemented for \`String\`
  |
  = note: required for \`Vec<String>\` to implement \`Extend<&String>\``,
      },
      steps: [
        S(2, [f("main", [puWords()])], [puWBuf(), ...puStrs()]),
        S(4, [f("main", [puWords(), v("short", "Vec<String>", "bad", "wants owned Strings"), v("long", "Vec<String>", "bad", "wants owned Strings")])], [puWBuf(), ...puStrs()],
          { n: "`iter()` yields `&String`, but the annotation asks for `Vec<String>`. `partition` needs `Vec<String>: Extend<&String>`. That impl exists only for `Copy` types: it would copy each value out of the reference. A `String` owns heap memory, so a bitwise copy would mean two owners of one buffer." }),
        S(4, [f("main", [puWords(), v("short", "Vec<String>", "bad", "wants owned Strings"), v("long", "Vec<String>", "bad", "wants owned Strings")])], [puWBuf(), ...puStrs()],
          { n: "Fixes: annotate `Vec<&String>` to borrow, call `into_iter()` to move the Strings out, or add `.cloned()` before `partition` to make new copies on purpose." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ take-while */
const TW_TEXT = hp("s1", "str (static)", "\"# notes\\n# v2\\nalpha\\nbeta\\n\\ngamma\"", "static memory · 30 bytes");
const twText = v("text", "&str", "ref", null, "s1");
const twBody = v("body", "Vec<&str>", "own", null, "h1");
const twBodyHeap = (val, s) => hp("h1", "[&str]", val, "slices into text", s);
const twSizes = v("sizes", "[i32; 3]", "val", "[3, 5, 2]");
const twSkip = (l) => f("skip_while |l|", [v("l", "&&str", "ref", l)]);
const twTake = (l) => f("take_while |l|", [v("l", "&&str", "ref", l)]);
const twBuilt = (val) => hp("h1", "[&str]", val, "collect's buffer · slices into text");
const twScan = (sum, x) => f("scan |sum, &x|", [v("sum", "&mut i32", "mut", sum), v("x", "i32", "val", x)]);
const twNums = v("nums", "[i32; 6]", "val", "[1, 2, 3, 10, 4, 5]");
const twIt = (at, st = "ref") => v("it", "slice::Iter<i32>", st, at, "@nums");
const twItMoved = v("it", "slice::Iter<i32>", "moved", "moved → copied()");

RF.lab({
  id: "take-while", cat: "closures", title: "take_while, skip_while and scan: stopping early",
  q: "`text.lines().take_while(|l| !l.is_empty())` runs on `\"alpha\", \"beta\", \"\", \"gamma\"`. How many times is the closure called?",
  opts: ["4 times: once per line, then the results are filtered", "3 times: it stops at the blank line and never looks at `\"gamma\"`", "2 times: only for the lines it keeps"],
  ans: 1,
  why: "`take_while` pulls one item at a time. It calls the closure for `\"alpha\"` and `\"beta\"` (true), then for `\"\"` (false). On the first `false` it returns `None` for good and stops pulling, so `\"gamma\"` is never read. Unlike `filter`, it doesn't skip and carry on.",
  key: "`take_while` stops at the first `false`, `skip_while` drops items until the first `false` and then passes everything, `scan` carries state from item to item.",
  explain: `<p>Iterators are pulled one item at a time (see Iterators are lazy), and these three adapters decide what to do with each pull:</p>
<ul><li><code>skip_while(p)</code>: throws items away while <code>p</code> is true. After the first <code>false</code> it lets everything through and <b>never calls <code>p</code> again</b>, even if a later line starts with <code>#</code>. Good for skipping a header.</li><li><code>take_while(p)</code>: passes items while <code>p</code> is true. At the first <code>false</code> it ends the iteration. Nothing after that is read: the <code>println!</code> inside each closure proves <code>"gamma"</code> is never looked at.</li><li><code>scan(init, f)</code>: like <code>fold</code>, but it yields after every item. <code>f</code> gets <code>&amp;mut</code> to the running state, so a running total is <code>*sum += x; Some(*sum)</code>. Returning <code>None</code> would stop the iteration.</li></ul>
<p>The catch, in the <b>Lost item</b> variant: to decide that it should stop, <code>take_while</code> has to take the failing item out of the iterator first. If you keep using the same iterator through <code>by_ref()</code>, that item is gone. It isn't in the first half or the second. When you need it, use <code>peekable()</code> with <code>next_if</code>, which only takes an item if it matches.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let text = "# notes\\n# v2\\nalpha\\nbeta\\n\\ngamma";
    let body: Vec<&str> = text
        .lines()
        .skip_while(|l| {
            println!("skip? {l:?}");
            l.starts_with('#')
        })
        .take_while(|l| {
            println!("take? {l:?}");
            !l.is_empty()
        })
        .collect();
    println!("body = {body:?}");
    let sizes = [3, 5, 2];
    let totals: Vec<i32> = sizes
        .iter()
        .scan(0, |sum, &x| {
            *sum += x;
            Some(*sum)
        })
        .collect();
    println!("totals = {totals:?}");
}`,
      steps: [
        S(2, [f("main", [twText])], [TW_TEXT],
          { n: "Six lines in one string literal: two header lines, two body lines, a blank line, then `gamma`." }),
        S(3, [f("main", [twText])], [TW_TEXT],
          { n: "`lines`, `skip_while` and `take_while` only build adapter structs. No closure has run yet. `collect` on line 13 starts pulling." }),
        S(6, [f("main", [twText]), twSkip("\"# notes\"")], [TW_TEXT],
          { o: "skip? \"# notes\"", n: "`collect` asks `take_while` for an item, which asks `skip_while`, which asks `lines`. The first line reaches the `skip_while` closure." }),
        S(7, [f("main", [twText]), twSkip("\"# notes\"")], [TW_TEXT],
          { n: "It starts with `#`: `true`, so `skip_while` drops it and pulls the next line." }),
        S(6, [f("main", [twText]), twSkip("\"# v2\"")], [TW_TEXT],
          { o: "skip? \"# v2\"", n: "Also a header: dropped." }),
        S(6, [f("main", [twText]), twSkip("\"alpha\"")], [TW_TEXT],
          { o: "skip? \"alpha\"" }),
        S(7, [f("main", [twText]), twSkip("\"alpha\"")], [TW_TEXT],
          { n: "`false`: skipping is over. `skip_while` passes `\"alpha\"` up and will never call this closure again." }),
        S(10, [f("main", [twText]), twTake("\"alpha\"")], [TW_TEXT],
          { o: "take? \"alpha\"", n: "Now the same item goes through the `take_while` closure." }),
        S(11, [f("main", [twText]), twTake("\"alpha\"")], [TW_TEXT, twBuilt("[\"alpha\"]")],
          { n: "Not empty: `true`. `collect` stores the slice. It points into the literal, no text is copied." }),
        S(10, [f("main", [twText]), twTake("\"beta\"")], [TW_TEXT, twBuilt("[\"alpha\", \"beta\"]")],
          { o: "take? \"beta\"", n: "`skip_while` passes `\"beta\"` straight through without a `skip?` line." }),
        S(10, [f("main", [twText]), twTake("\"\"")], [TW_TEXT, twBuilt("[\"alpha\", \"beta\"]")],
          { o: "take? \"\"" }),
        S(11, [f("main", [twText]), twTake("\"\"")], [TW_TEXT, twBuilt("[\"alpha\", \"beta\"]")],
          { n: "The blank line gives `false`. `take_while` returns `None` and stops for good. `\"gamma\"` is never read: no `take?` line will ever print it." }),
        S(14, [f("main", [twText, twBody])], [TW_TEXT, twBodyHeap("[\"alpha\", \"beta\"]")],
          { o: "body = [\"alpha\", \"beta\"]" }),
        S(15, [f("main", [twText, twBody, twSizes])], [TW_TEXT, twBodyHeap("[\"alpha\", \"beta\"]")],
          { n: "Now a running total. `scan` starts with state `0` and hands the closure `&mut` to it." }),
        S(20, [f("main", [twText, twBody, twSizes]), twScan("0 → 3", "3")], [TW_TEXT, twBodyHeap("[\"alpha\", \"beta\"]")],
          { n: "`*sum += 3` changes the state inside the `Scan` adapter, then `Some(3)` is yielded." }),
        S(20, [f("main", [twText, twBody, twSizes]), twScan("3 → 8", "5")], [TW_TEXT, twBodyHeap("[\"alpha\", \"beta\"]")],
          { n: "The state survives between calls: 3 + 5 = 8." }),
        S(20, [f("main", [twText, twBody, twSizes]), twScan("8 → 10", "2")], [TW_TEXT, twBodyHeap("[\"alpha\", \"beta\"]")],
          { n: "8 + 2 = 10. `fold` would only give you this last number, `scan` gives every step." }),
        S(23, [f("main", [twText, twBody, twSizes, v("totals", "Vec<i32>", "own", null, "h2")])], [TW_TEXT, twBodyHeap("[\"alpha\", \"beta\"]"), hp("h2", "[i32]", "[3, 8, 10]", "len 3")],
          { o: "totals = [3, 8, 10]" }),
        S(24, [f("main", [twText, v("body", "Vec<&str>", "dropped"), twSizes, v("totals", "Vec<i32>", "dropped")])], [TW_TEXT, twBodyHeap("[\"alpha\", \"beta\"]", "freed"), hp("h2", "[i32]", "[3, 8, 10]", "len 3", "freed")],
          { n: "Both Vecs free their buffers. The literal stays in static memory." }),
      ],
    },
    {
      id: "lost", name: "Lost item",
      code: `fn main() {
    let nums = [1, 2, 3, 10, 4, 5];
    let mut it = nums.iter();
    let small: Vec<i32> = it
        .by_ref()
        .take_while(|&&n| {
            println!("take? {n}");
            n < 5
        })
        .copied()
        .collect();
    println!("small = {small:?}");
    let rest: Vec<i32> = it.copied().collect();
    println!("rest = {rest:?}");
}`,
      err: {
        kind: "note", lines: [6, 13],
        text: `note: "rest = [4, 5]": the 10 is in neither Vec.
      take_while had to call next() to get the 10 before it could test it.
      When the test fails, take_while drops that item: it can't put it back.`,
      },
      steps: [
        S(2, [f("main", [twNums])], [],
          { n: "Six `i32`s in an array on the stack. The plan: take the small numbers first, then handle the rest." }),
        S(3, [f("main", [twNums, twIt("→ nums[0]")])], [],
          { n: "`it` is a slice iterator: a pointer to the next item and one to the end." }),
        S(5, [f("main", [twNums, twIt("→ nums[0] · lent out", "mut")])], [],
          { n: "`by_ref()` lends `&mut it` to the chain, so `it` can be used again after `collect`." }),
        S(7, [f("main", [twNums, twIt("→ nums[1]", "mut")]), f("take_while |&&n|", [v("n", "i32", "val", "1")])], [],
          { o: "take? 1", n: "`take_while` calls `it.next()`, which moves `it` past the 1, then tests it." }),
        S(7, [f("main", [twNums, twIt("→ nums[2]", "mut")]), f("take_while |&&n|", [v("n", "i32", "val", "2")])], [],
          { o: "take? 2" }),
        S(7, [f("main", [twNums, twIt("→ nums[3]", "mut")]), f("take_while |&&n|", [v("n", "i32", "val", "3")])], [],
          { o: "take? 3" }),
        S(7, [f("main", [twNums, twIt("→ nums[4]", "mut")]), f("take_while |&&n|", [v("n", "i32", "val", "10")])], [],
          { o: "take? 10", n: "To test the 10, `take_while` had to pull it out first. `it` already points past it, at the 4." }),
        S(8, [f("main", [twNums, twIt("→ nums[4]", "mut")]), f("take_while |&&n|", [v("n", "i32", "bad", "10 (dropped)")])], [],
          { n: "`10 < 5` is `false`. `take_while` ends the iteration and throws the 10 away. There's no way to push it back into `it`." }),
        S(12, [f("main", [twNums, twIt("→ nums[4]"), v("small", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32]", "[1, 2, 3]", "len 3")],
          { o: "small = [1, 2, 3]" }),
        S(13, [f("main", [twNums, twItMoved, v("small", "Vec<i32>", "own", null, "h1"), v("rest", "Vec<i32>", "own", null, "h2")])], [hp("h1", "[i32]", "[1, 2, 3]", "len 3"), hp("h2", "[i32]", "[4, 5]", "len 2")],
          { n: "`copied()` takes `it` by value, so `it` is moved into this chain. It carries on from where it was: the 4. The 10 was consumed by the first chain and is in neither Vec." }),
        S(14, [f("main", [twNums, twItMoved, v("small", "Vec<i32>", "own", null, "h1"), v("rest", "Vec<i32>", "own", null, "h2")])], [hp("h1", "[i32]", "[1, 2, 3]", "len 3"), hp("h2", "[i32]", "[4, 5]", "len 2")],
          { o: "rest = [4, 5]", n: "Fix: `let mut it = nums.iter().peekable();` then `while let Some(n) = it.next_if(|&&n| n < 5)`. `next_if` only takes an item when the test passes, so the 10 stays for later." }),
        S(15, [f("main", [twNums, twItMoved, v("small", "Vec<i32>", "dropped"), v("rest", "Vec<i32>", "dropped")])], [hp("h1", "[i32]", "[1, 2, 3]", "len 3", "freed"), hp("h2", "[i32]", "[4, 5]", "len 2", "freed")]),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ flat-map */
const fmGrid = (s = "own") => s === "own" ? v("grid", "Vec<Vec<i32>>", "own", null, "h1") : v("grid", "Vec<Vec<i32>>", s);
const fmGridHeap = (s = "live") => [
  hp("h1", "[Vec<i32>; 3]", "[●, ●, (empty)]", "len 3 · outer Vec", s, s === "live" ? "h2 h3" : undefined),
  hp("h2", "[i32; 2]", "[1, 2]", "len 2", s),
  hp("h3", "[i32; 1]", "[3]", "len 1", s),
];
const fmFlat = (s = "own") => s === "own" ? v("flat", "Vec<i32>", "own", null, "h4") : v("flat", "Vec<i32>", s);
const fmFlatHeap = (s = "live") => hp("h4", "[i32; 3]", "[1, 2, 3]", "len 3 · one flat buffer", s);
const fmWords = () => v("words", "[&str; 2]", "val", '["hi", "yo"]');
const fmIt = (val) => v("(iter)", "FlatMap<..>", "val", val);
const fmBase = () => [fmGrid(), fmFlat(), fmWords()];
const fmBaseHeap = () => [...fmGridHeap(), fmFlatHeap()];
const fmClo = (w) => f("closure |w|", [v("w", "&&str", "ref", w, "@main.words")]);

RF.lab({
  id: "flat-map", cat: "closures", title: "flatten and flat_map: one level of nesting gone",
  q: "`words` is `[\"hi\", \"yo\"]`. The `flat_map` closure prints `open {w}`, and `inspect` prints each char. What prints first?",
  opts: ["`open hi`, `open yo`, then `got h`, `got i`, `got y`, `got o`", "`open hi`, `got h`, `got i`, then `open yo`, `got y`, `got o`", "`got h`, `got i`, `got y`, `got o`, then both `open` lines"],
  ans: 1,
  why: "`flat_map` is lazy like every adapter. It holds one inner iterator at a time. It calls the closure for `\"hi\"` only when it needs an item, drains that `Chars` completely, and only when it returns `None` pulls `\"yo\"` from the outer iterator.",
  key: "`flatten` removes one level of nesting from an iterator of iterables. `flat_map(f)` is `map(f).flatten()`. Each inner iterator is created when needed and drained before the next.",
  explain: `<p><code>flatten()</code> works on an iterator whose items are themselves iterable: a <code>Vec&lt;Vec&lt;i32&gt;&gt;</code>, an iterator of <code>&amp;str</code> turned into <code>Chars</code>, an iterator of <code>Option</code>s. It yields the inner items one by one, so nesting goes down one level. <code>flat_map(f)</code> is the same as <code>map(f).flatten()</code>.</p>
<ul><li>Internally it keeps the outer iterator and at most one <b>front</b> inner iterator. <code>next()</code> asks the front one first. Only when that returns <code>None</code> does it take the next outer item and build a new inner iterator.</li>
<li>Empty inner collections contribute nothing: <code>vec![]</code> in the grid just disappears.</li>
<li><code>Option</code> is iterable with zero or one items. So <code>flat_map(|s| s.parse().ok())</code> skips the <code>None</code>s, exactly like <code>filter_map</code>. Prefer <code>filter_map</code> when the closure returns an <code>Option</code>: it says what you mean.</li></ul>
<p>The items must actually be iterable. The <b>Not nested</b> variant calls <code>flatten()</code> on plain <code>i32</code>s, and the compiler refuses. For laziness in general, see <b>Iterators are lazy</b>. For <code>Option&lt;Option&lt;T&gt;&gt;</code>, see <b>Option&lt;Result&gt; and Result&lt;Option&gt;: transpose and flatten</b>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let grid = vec![vec![1, 2], vec![3], vec![]];
    let flat: Vec<i32> = grid.iter().flatten().copied().collect();
    println!("{:?}", flat);

    let words = ["hi", "yo"];
    let letters: String = words
        .iter()
        .flat_map(|w| {
            println!("open {w}");
            w.chars()
        })
        .inspect(|c| println!("  got {c}"))
        .collect();
    println!("{letters}");

    let raw = ["4", "x", "7"];
    let a: Vec<i32> = raw.iter().flat_map(|s| s.parse::<i32>().ok()).collect();
    let b: Vec<i32> = raw.iter().filter_map(|s| s.parse::<i32>().ok()).collect();
    println!("{:?} {:?}", a, b);
}`,
      steps: [
        S(2, [f("main", [fmGrid()])], fmGridHeap(),
          { n: "Three allocations: the outer buffer of three `Vec` headers, and the buffers of `[1, 2]` and `[3]`. The empty `vec![]` doesn't allocate." }),
        S(3, [f("main", [fmGrid(), fmFlat()])], fmBaseHeap(),
          { n: "`grid.iter()` yields `&Vec<i32>`. A `&Vec<i32>` is iterable, so `flatten()` walks `[1, 2]`, then `[3]`, then nothing. `copied()` turns `&i32` into `i32`, and `collect` builds one flat buffer." }),
        S(4, [f("main", [fmGrid(), fmFlat()])], fmBaseHeap(), { o: "[1, 2, 3]" }),
        S(6, [f("main", fmBase())], fmBaseHeap(),
          { n: "An array of two `&str`, on the stack. The text itself is in static memory." }),
        S(10, [fmClo('"hi"'), f("main", [...fmBase(), fmIt("outer at \"hi\" · front: none")], { l: 14 })], fmBaseHeap(),
          { o: "open hi", n: "Nothing ran until `collect` asked for the first item. `FlatMap` has no front iterator yet, so it takes `\"hi\"` from the outer iterator and calls the closure." }),
        S(11, [fmClo('"hi"'), f("main", [...fmBase(), fmIt("outer at \"hi\" · front: none")], { l: 14 })], fmBaseHeap(),
          { n: "The closure returns `w.chars()`, an iterator over `\"hi\"`. It becomes the front iterator. No chars have been read yet." }),
        S(13, [f("main", [...fmBase(), fmIt("front: Chars(\"hi\") · next 'h'")])], fmBaseHeap(),
          { o: "  got h", n: "`next()` asks the front iterator first. It yields `'h'`, which goes through `inspect` and into the `String`." }),
        S(13, [f("main", [...fmBase(), fmIt("front: Chars(\"hi\") · next 'i'")])], fmBaseHeap(),
          { o: "  got i", n: "Still the same front iterator. The outer iterator hasn't moved: `\"yo\"` hasn't been touched." }),
        S(10, [fmClo('"yo"'), f("main", [...fmBase(), fmIt("front: drained, dropped · outer at \"yo\"")], { l: 14 })], fmBaseHeap(),
          { o: "open yo", n: "The front `Chars` returned `None`, so it's dropped. Only now does `FlatMap` pull `\"yo\"` and call the closure a second time." }),
        S(13, [f("main", [...fmBase(), fmIt("front: Chars(\"yo\") · next 'y'")])], fmBaseHeap(), { o: "  got y" }),
        S(13, [f("main", [...fmBase(), fmIt("front: Chars(\"yo\") · next 'o'")])], fmBaseHeap(), { o: "  got o" }),
        S(14, [f("main", [...fmBase(), v("letters", "String", "own", null, "h5")])], [...fmBaseHeap(), hp("h5", "heap bytes", '"hiyo"', "len 4")],
          { n: "The front iterator ran dry and the outer one has nothing left, so `next()` returns `None` and `collect` finishes." }),
        S(15, [f("main", [...fmBase(), v("letters", "String", "own", null, "h5")])], [...fmBaseHeap(), hp("h5", "heap bytes", '"hiyo"', "len 4")], { o: "hiyo" }),
        S(18, [f("main", [...fmBase(), v("letters", "String", "own", null, "h5"), v("raw", "[&str; 3]", "val", '["4", "x", "7"]'), v("a", "Vec<i32>", "own", null, "h6")])],
          [...fmBaseHeap(), hp("h5", "heap bytes", '"hiyo"', "len 4"), hp("h6", "[i32; 2]", "[4, 7]", "len 2")],
          { n: "The closure returns `Option<i32>`. `Some(4)` is an iterator with one item, `None` (from `\"x\"`) one with zero. Flattening keeps the 4 and the 7 and skips the failure." }),
        S(19, [f("main", [...fmBase(), v("letters", "String", "own", null, "h5"), v("raw", "[&str; 3]", "val", '["4", "x", "7"]'), v("a", "Vec<i32>", "own", null, "h6"), v("b", "Vec<i32>", "own", null, "h7")])],
          [...fmBaseHeap(), hp("h5", "heap bytes", '"hiyo"', "len 4"), hp("h6", "[i32; 2]", "[4, 7]", "len 2"), hp("h7", "[i32; 2]", "[4, 7]", "len 2")],
          { n: "`filter_map` gives the same result. It's the clearer name when the closure returns an `Option`." }),
        S(20, [f("main", [...fmBase(), v("letters", "String", "own", null, "h5"), v("raw", "[&str; 3]", "val", '["4", "x", "7"]'), v("a", "Vec<i32>", "own", null, "h6"), v("b", "Vec<i32>", "own", null, "h7")])],
          [...fmBaseHeap(), hp("h5", "heap bytes", '"hiyo"', "len 4"), hp("h6", "[i32; 2]", "[4, 7]", "len 2"), hp("h7", "[i32; 2]", "[4, 7]", "len 2")],
          { o: "[4, 7] [4, 7]" }),
        S(21, [f("main", [fmGrid("dropped"), fmFlat("dropped"), v("words", "[&str; 2]", "dropped"), v("letters", "String", "dropped"), v("raw", "[&str; 3]", "dropped"), v("a", "Vec<i32>", "dropped"), v("b", "Vec<i32>", "dropped")])],
          [...fmGridHeap("freed"), fmFlatHeap("freed"), hp("h5", "heap bytes", '"hiyo"', "len 4", "freed"), hp("h6", "[i32; 2]", "[4, 7]", "len 2", "freed"), hp("h7", "[i32; 2]", "[4, 7]", "len 2", "freed")],
          { n: "Everything is dropped in reverse order. Dropping `grid` frees the inner buffers and then the outer one." }),
      ],
    },
    {
      id: "not-nested", name: "Not nested",
      code: `fn main() {
    let nums: Vec<i32> = vec![1, 2, 3];
    let flat: Vec<i32> = nums.into_iter().flatten().collect();
    println!("{:?}", flat);
}`,
      err: {
        kind: "compile", lines: [3],
        text: `error[E0277]: \`i32\` is not an iterator
 --> src/main.rs:3:43
  |
3 |     let flat: Vec<i32> = nums.into_iter().flatten().collect();
  |                                           ^^^^^^^ \`i32\` is not an iterator
  |
  = help: the trait \`Iterator\` is not implemented for \`i32\`
  = note: required for \`i32\` to implement \`IntoIterator\`

error[E0599]: the method \`collect\` exists for struct \`Flatten<std::vec::IntoIter<i32>>\`, but its trait bounds were not satisfied
 --> src/main.rs:3:53
  |
3 |     let flat: Vec<i32> = nums.into_iter().flatten().collect();
  |                                                     ^^^^^^^ method cannot be called on \`Flatten<std::vec::IntoIter<i32>>\` due to unsatisfied trait bounds`,
      },
      steps: [
        S(2, [f("main", [v("nums", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { n: "A flat `Vec<i32>`. There's no nesting to remove." }),
        S(3, [f("main", [v("nums", "Vec<i32>", "own", null, "h1"), v("flat", "Vec<i32>", "bad", "flatten() on i32 items")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { n: "`flatten()` requires each item to be `IntoIterator`, so it can turn it into an inner iterator. An `i32` isn't: there is nothing inside a number to iterate. That's E0277. Because `Flatten` is then not an `Iterator`, `collect` doesn't exist on it either, which is E0599. Drop the `flatten()`, or use it on a `Vec<Vec<i32>>`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ fn-pointers */
const fpMain = (l, vars) => f("main", vars, { l });
const fpOpFn = v("op", "fn(i32) -> i32", "val", "double  · 8 bytes");
const fpOpCl = v("op", "fn(i32) -> i32", "val", "|x| x + 100  · 8 bytes");
const fpTable = v("table", "[(&str, fn(i32, i32) -> i32); 3]", "val", '[("add", add), ("sub", |a, b| a - b), ("max", |a, b| ..)]  · 3 × 24 bytes');
const fpRow = (name, fn) => [fpOpCl, fpTable, v("name", "&str", "val", `"${name}"`), v("f", "fn(i32, i32) -> i32", "val", `${fn}  · 8 bytes`)];
RF.lab({
  id: "fn-pointers", cat: "closures", title: "Function pointers vs closures: fn(i32) -> i32",
  q: "`let mut op: fn(i32) -> i32 = double;` compiles. Which of these can you assign to `op` next?",
  opts: ["Any closure that takes an `i32` and returns an `i32`", "Only closures that capture nothing, like `|x| x + 100`", "Only named functions: closures are never `fn` pointers"],
  ans: 1,
  why: "`fn(i32) -> i32` is a plain code address, 8 bytes. A closure that captures nothing has no data to carry, so the compiler can turn it into a function and hand out its address. A closure that captures `offset` needs somewhere to keep `offset`, and a bare code address has no room for it (E0308).",
  key: "`fn(..)` is an 8-byte code pointer: named functions and capture-free closures coerce to it. Anything that captures needs `impl Fn`, a generic or `Box<dyn Fn>`.",
  explain: `<p><code>fn(i32) -&gt; i32</code> (lower-case <code>fn</code>) is a type: the address of some code that takes an <code>i32</code> and returns one. It's 8 bytes on 64-bit, it's <code>Copy</code>, and every value of it has the same type, so you can store them in arrays, struct fields and <code>Vec</code>s without boxing.</p>
<ul><li>A named function like <code>double</code> coerces to it.</li>
<li>A closure that captures nothing coerces to it too: it's just a function without a name.</li>
<li>A closure that captures cannot. Its captures live in the closure's own struct (see <b>A closure is a struct: what it captures decides its size</b>), and a code address has nowhere to put them.</li></ul>
<p>The table of operations works because <code>add</code> and both closures fit the same pointer type. That's handy for dispatch tables, callbacks into C, and simple plugin lists.</p>
<p>When you need captures, take <code>impl Fn(i32) -&gt; i32</code> or a generic <code>F: Fn(i32) -&gt; i32</code> instead. Those accept named functions, capture-free closures <i>and</i> capturing ones, and each call is a direct call. <b>Fn, FnMut and FnOnce</b> covers which trait to ask for. Every <code>fn</code> pointer implements all three, so a function that takes <code>impl Fn</code> accepts a <code>fn</code> pointer as well.</p>`,
  variants: [
    {
      id: "works", name: "fn pointers",
      code: `fn double(x: i32) -> i32 {
    x * 2
}

fn add(a: i32, b: i32) -> i32 {
    a + b
}

fn main() {
    let mut op: fn(i32) -> i32 = double;
    println!("double: {}", op(5));
    op = |x| x + 100;
    println!("closure: {}", op(5));
    println!("size: {} bytes", std::mem::size_of::<fn(i32) -> i32>());

    let table: [(&str, fn(i32, i32) -> i32); 3] = [
        ("add", add),
        ("sub", |a, b| a - b),
        ("max", |a, b| if a > b { a } else { b }),
    ];
    for (name, f) in table {
        println!("{name}(7, 3) = {}", f(7, 3));
    }
}`,
      steps: [
        S(10, [fpMain(10, [fpOpFn])], [],
          { n: "`op` holds the address of `double`'s code. That's all a `fn` pointer is: 8 bytes, no captured data." }),
        S(2, [fpMain(11, [fpOpFn]), f("double", [v("x", "i32", "val", "5")], { l: 2 })], [],
          { n: "Calling `op(5)` jumps to whatever code `op` points at. Here that's `double`." }),
        S(11, [fpMain(11, [fpOpFn])], [], { o: "double: 10" }),
        S(12, [fpMain(12, [fpOpCl])], [],
          { n: "`|x| x + 100` uses no outside variables. The compiler makes it a hidden function and stores that function's address in `op`. Same type, same 8 bytes." }),
        S(13, [fpMain(13, [fpOpCl])], [], { o: "closure: 105" }),
        S(14, [fpMain(14, [fpOpCl])], [],
          { o: "size: 8 bytes", n: "A `fn` pointer is one machine address. It never grows, because it never carries data." }),
        S(20, [fpMain(20, [fpOpCl, fpTable])], [],
          { n: "Each row is a `&str` (16 bytes) plus a `fn` pointer (8). A named function and two closures sit in one array because all three coerce to `fn(i32, i32) -> i32`. No `Box`, no heap." }),
        S(22, [fpMain(22, fpRow("add", "add"))], [], { o: "add(7, 3) = 10", n: "Row 0 points at the named function `add`." }),
        S(22, [fpMain(22, fpRow("sub", "|a, b| a - b"))], [], { o: "sub(7, 3) = 4", n: "Row 1 points at the first closure's code." }),
        S(22, [fpMain(22, fpRow("max", "|a, b| if a > b { a } else { b }"))], [], { o: "max(7, 3) = 7" }),
        S(24, [fpMain(24, [fpOpCl, fpTable])], [], { n: "Nothing to free: the table, its strings and its pointers are all stack values or static data." }),
      ],
    },
    {
      id: "captures", name: "Closure that captures",
      code: `fn double(x: i32) -> i32 {
    x * 2
}

fn main() {
    let mut op: fn(i32) -> i32 = double;
    println!("double: {}", op(5));
    let offset = 100;
    op = |x| x + offset;
    println!("closure: {}", op(5));
}`,
      err: {
        kind: "compile", lines: [9],
        text: `error[E0308]: mismatched types
 --> src/main.rs:9:10
  |
9 |     op = |x| x + offset;
  |          ^^^^^^^^^^^^^^ expected fn pointer, found closure
  |
  = note: expected fn pointer \`fn(i32) -> i32\`
                found closure \`{closure@src/main.rs:9:10: 9:13}\`
note: closures can only be coerced to \`fn\` types if they do not capture any variables
 --> src/main.rs:9:18
  |
9 |     op = |x| x + offset;
  |                  ^^^^^^ \`offset\` captured here`,
      },
      steps: [
        S(6, [fpMain(6, [fpOpFn])], [], { n: "Same start: `op` is an 8-byte pointer to `double`." }),
        S(8, [fpMain(8, [fpOpFn, v("offset", "i32", "val", "100")])], []),
        S(9, [fpMain(9, [v("op", "fn(i32) -> i32", "bad", "{ offset: &i32 } won't fit"), v("offset", "i32", "val", "100")])], [],
          { n: "This closure reads `offset`, so it's a struct with a `&i32` field. A `fn` pointer is only a code address, with no room for that field, so rustc refuses (E0308). Take `impl Fn(i32) -> i32` or `Box<dyn Fn(i32) -> i32>` instead, or pass `offset` as a parameter." }),
      ],
    },
  ],
});
}
