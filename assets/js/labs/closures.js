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
          { n: "The next `next()` returns `None`, so `collect` stops and hands the new Vec to `doubled`. `v` is untouched: `iter()` only borrowed it." }),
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
          { n: "The next iteration would read freed memory. Even without reallocation, the loop would never end, since every pass adds an element. Fix: push into a second Vec and `extend` after the loop." }),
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
