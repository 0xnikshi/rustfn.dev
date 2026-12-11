RF.category("ownership", "Ownership", "Every value has one owner. When the owner goes away, so does the value.", "box");

/* ------------------------------------------------------------------ move */
RF.lab({
  id: "move", cat: "ownership", title: "Move semantics",
  q: 'After `let b = a;`, how many heap buffers hold "crab"?',
  opts: ["Two: `b` gets its own copy", "One: `b` takes ownership and `a` becomes unusable", "One: `a` and `b` share it, and both stay usable"],
  ans: 1,
  why: "Assigning a `String` moves it. Rust copies the stack header (pointer, length, capacity) and treats `a` as uninitialized. The heap bytes are not copied, and only `b` will free them.",
  key: "A move copies the stack header and transfers responsibility for the heap data. The old variable is not freed. It just can't be used anymore.",
  explain: `<p>A <code>String</code> is three words on the stack: a <b>pointer</b> to heap bytes, a <b>length</b> and a <b>capacity</b>. After <code>let b = a;</code> both variables would hold the same pointer. If both were usable, both would free the same buffer at the end of <code>main</code>, which is a <b>double free</b>.</p>
<p>Rust avoids this by <b>moving</b> ownership. After the assignment, <code>a</code> is statically uninitialized. The compiler rejects any read of it, and no drop code runs for it.</p>
<ul><li>Moves are always cheap. They never touch the heap.</li><li>Use <code>.clone()</code> when you really need two independent buffers.</li></ul>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let a = String::from("crab");
    let b = a;
    println!("{b}");
}`,
      steps: [
        S(2, [f("main", [v("a", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"crab"', "len 4 · cap 4")],
          { n: "`String::from` allocates 4 bytes on the heap. `a` lives on the stack and holds a pointer, a length and a capacity." }),
        S(3, [f("main", [v("a", "String", "moved", "moved → b"), v("b", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"crab"', "len 4 · cap 4")],
          { n: "The move copies the 24-byte header from `a` into `b`. The heap bytes stay where they are. `a` is now unusable." }),
        S(4, [f("main", [v("a", "String", "moved", "moved → b"), v("b", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"crab"', "len 4 · cap 4")],
          { o: "crab", n: "`println!` borrows `b` to format it. Ownership doesn't change." }),
        S(5, [f("main", [v("a", "String", "moved", "moved → b"), v("b", "String", "dropped")])], [hp("h1", "heap bytes", '"crab"', "len 4 · cap 4", "freed")],
          { n: "At `}` Rust drops `b`, which frees the buffer. `a` was moved from, so nothing is dropped for it. The buffer is freed exactly once." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let a = String::from("crab");
    let b = a;
    println!("{a} {b}");
}`,
      err: {
        kind: "compile", lines: [4],
        text: `error[E0382]: borrow of moved value: \`a\`
 --> src/main.rs:4:15
  |
2 |     let a = String::from("crab");
  |         - move occurs because \`a\` has type \`String\`, which does not implement the \`Copy\` trait
3 |     let b = a;
  |             - value moved here
4 |     println!("{a} {b}");
  |               ^^^ value borrowed here after move
  |
help: consider cloning the value if the performance cost is acceptable
  |
3 |     let b = a.clone();
  |              ++++++++`,
      },
      steps: [
        S(2, [f("main", [v("a", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"crab"', "len 4 · cap 4")],
          { n: "`a` owns the heap buffer." }),
        S(3, [f("main", [v("a", "String", "moved", "moved → b"), v("b", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"crab"', "len 4 · cap 4")],
          { n: "Ownership moves to `b`. From here on the borrow checker treats `a` as uninitialized." }),
        S(4, [f("main", [v("a", "String", "bad", "used after move"), v("b", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"crab"', "len 4 · cap 4")],
          { n: "Reading `a` here would be a use after move. rustc rejects the program, so none of it ever runs." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ copy */
RF.lab({
  id: "copy", cat: "ownership", title: "Copy vs move",
  q: "After both assignments, which variables can still be used?",
  opts: ["`x`, `y`, `s` and `t`", "`x`, `y` and `t`", "Only `y` and `t`"],
  ans: 1,
  why: "`i32` is `Copy`: it lives entirely on the stack, so assigning it duplicates the bits and both copies stay valid. `String` owns heap memory, so it isn't `Copy` and assigning it moves it.",
  key: "Types that are `Copy` are duplicated on assignment. Every other type is moved.",
  explain: `<p>A type can be <code>Copy</code> only if copying its bytes produces a fully independent value. Integers, floats, <code>bool</code>, <code>char</code>, shared references <code>&amp;T</code>, and tuples or arrays of <code>Copy</code> types all qualify.</p>
<p><code>String</code>, <code>Vec</code> and <code>Box</code> own a heap allocation. Copying their bytes would create two owners of the same buffer, so these types implement <code>Drop</code>, can never be <code>Copy</code>, and are moved instead.</p>
<p>Your own structs can be <code>Copy</code> with <code>#[derive(Clone, Copy)]</code> if all of their fields are <code>Copy</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let x: i32 = 7;
    let y = x;
    let s = String::from("hi");
    let t = s;
    println!("{x} {y} {t}");
}`,
      steps: [
        S(2, [f("main", [v("x", "i32", "val", "7")])], [], { n: "`x` is a plain 4-byte integer on the stack. There's no heap allocation." }),
        S(3, [f("main", [v("x", "i32", "val", "7"), v("y", "i32", "val", "7")])], [], { n: "`i32` is `Copy`, so `y` gets its own copy of the bits. `x` is still fully usable." }),
        S(4, [f("main", [v("x", "i32", "val", "7"), v("y", "i32", "val", "7"), v("s", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")],
          { n: "`s` owns a heap buffer." }),
        S(5, [f("main", [v("x", "i32", "val", "7"), v("y", "i32", "val", "7"), v("s", "String", "moved", "moved → t"), v("t", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")],
          { n: "`String` is not `Copy`, so this is a move. `s` is now unusable." }),
        S(6, [f("main", [v("x", "i32", "val", "7"), v("y", "i32", "val", "7"), v("s", "String", "moved", "moved → t"), v("t", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")],
          { o: "7 7 hi", n: "`x`, `y` and `t` are all valid here." }),
        S(7, [f("main", [v("x", "i32", "dropped"), v("y", "i32", "dropped"), v("s", "String", "moved", "moved → t"), v("t", "String", "dropped")])], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2", "freed")],
          { n: "Only `t` runs drop code. The integers are simply popped off the stack." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let x: i32 = 7;
    let y = x;
    let s = String::from("hi");
    let t = s;
    println!("{x} {y} {s}");
}`,
      err: {
        kind: "compile", lines: [6],
        text: `error[E0382]: borrow of moved value: \`s\`
 --> src/main.rs:6:23
  |
4 |     let s = String::from("hi");
  |         - move occurs because \`s\` has type \`String\`, which does not implement the \`Copy\` trait
5 |     let t = s;
  |             - value moved here
6 |     println!("{x} {y} {s}");
  |                       ^^^ value borrowed here after move`,
      },
      steps: [
        S(3, [f("main", [v("x", "i32", "val", "7"), v("y", "i32", "val", "7")])], [], { n: "Copying `x` into `y` is fine. Both stay valid." }),
        S(5, [f("main", [v("x", "i32", "val", "7"), v("y", "i32", "val", "7"), v("s", "String", "moved", "moved → t"), v("t", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")],
          { n: "`s` moves into `t`." }),
        S(6, [f("main", [v("x", "i32", "val", "7"), v("y", "i32", "val", "7"), v("s", "String", "bad", "used after move"), v("t", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")],
          { n: "Using `x` again is fine, but `s` was moved. That's error E0382." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ clone */
RF.lab({
  id: "clone", cat: "ownership", title: "Clone",
  q: "After `let b = a.clone();`, how many heap allocations exist?",
  opts: ["One, shared by both", "Two independent ones", "Zero: a `Vec` this small lives on the stack"],
  ans: 1,
  why: "`Vec::clone` allocates a new buffer and copies every element into it. `a` and `b` are fully independent owners and each one frees its own buffer.",
  key: "`.clone()` makes the expensive copy explicit: a new allocation plus an element-by-element copy.",
  explain: `<p>Rust never deep-copies behind your back. <code>Clone</code> is an ordinary trait method that you call explicitly, so every allocation is visible in the code.</p>
<p>At the end of <code>main</code>, locals are dropped in <b>reverse order of declaration</b>: <code>b</code> first, then <code>a</code>. Each drop frees its own buffer.</p>
<p>If you clone just to get past the borrow checker, a reference (<code>&amp;a</code>) is often the cheaper fix. You'll see that in the Borrowing labs.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let a = vec![1, 2, 3];
    let b = a.clone();
    println!("{a:?} {b:?}");
}`,
      steps: [
        S(2, [f("main", [v("a", "Vec<i32>", "own", null, "h1")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { n: "`vec!` allocates room for three `i32`s (12 bytes) on the heap." }),
        S(3, [f("main", [v("a", "Vec<i32>", "own", null, "h1"), v("b", "Vec<i32>", "own", null, "h2")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { n: "`clone` makes a second allocation and copies the elements. Two owners, two buffers." }),
        S(4, [f("main", [v("a", "Vec<i32>", "own", null, "h1"), v("b", "Vec<i32>", "own", null, "h2")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3")],
          { o: "[1, 2, 3] [1, 2, 3]", n: "Both are usable because neither was moved." }),
        S(5, [f("main", [v("a", "Vec<i32>", "own", null, "h1"), v("b", "Vec<i32>", "dropped")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3", "freed")],
          { n: "Drops run in reverse declaration order, so `b` goes first and frees its buffer." }),
        S(5, [f("main", [v("a", "Vec<i32>", "dropped"), v("b", "Vec<i32>", "dropped")])], [hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3", "freed"), hp("h2", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3", "freed")],
          { n: "Then `a` frees the original buffer." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ drop order */
RF.lab({
  id: "drop-order", cat: "ownership", title: "Drop order",
  q: 'What gets printed after "end of main"?',
  opts: ["drop a, drop b, drop d", "drop d, drop b, drop a", "Nothing: memory is freed silently"],
  ans: 1,
  why: "Locals are dropped in reverse order of declaration when their scope ends. `_c` was dropped earlier, at the end of its inner block.",
  key: "Scopes end at `}`. Values are dropped in reverse declaration order, and `let _ = …` drops immediately.",
  explain: `<p><code>Drop::drop</code> runs exactly once for each owned value, at a point you can predict from the source. This is <b>RAII</b>: file handles, locks and sockets are released by the same mechanism.</p>
<ul><li>Inner blocks end first, so <code>_c</code> is dropped at line 14.</li><li>At the end of <code>main</code>, <code>_d</code>, <code>_b</code> and <code>_a</code> are dropped, newest first.</li><li>A pattern of plain <code>_</code> doesn't bind the value at all, so it's dropped at the end of the statement. Try the <b>Gotcha</b> variant.</li></ul>
<p>A name that starts with an underscore, like <code>_guard</code>, <i>does</i> bind the value. It only silences the "unused variable" warning.</p>`,
  variants: [
    {
      id: "works", name: "Scopes",
      code: `struct Noisy(&'static str);

impl Drop for Noisy {
    fn drop(&mut self) {
        println!("drop {}", self.0);
    }
}

fn main() {
    let _a = Noisy("a");
    let _b = Noisy("b");
    {
        let _c = Noisy("c");
    }
    let _d = Noisy("d");
    println!("end of main");
}`,
      steps: [
        S(10, [f("main", [v("_a", "Noisy", "val", 'Noisy("a")')])], [], { n: "`Noisy` just holds a `&'static str`, so nothing is on the heap. We only care about when `drop` runs." }),
        S(11, [f("main", [v("_a", "Noisy", "val", 'Noisy("a")'), v("_b", "Noisy", "val", 'Noisy("b")')])], []),
        S(13, [f("main", [v("_a", "Noisy", "val", 'Noisy("a")'), v("_b", "Noisy", "val", 'Noisy("b")'), v("_c", "Noisy", "val", 'Noisy("c")')])], [], { n: "`_c` belongs to the inner block." }),
        S(5, [f("drop", [v("self", "&mut Noisy", "mut", null, "@main._c")], { l: 5 }), f("main", [v("_a", "Noisy", "val", 'Noisy("a")'), v("_b", "Noisy", "val", 'Noisy("b")'), v("_c", "Noisy", "val", 'Noisy("c")')])], [],
          { o: "drop c", n: "Line 14 closes the block, so Rust calls `Noisy::drop(&mut _c)`." }),
        S(15, [f("main", [v("_a", "Noisy", "val", 'Noisy("a")'), v("_b", "Noisy", "val", 'Noisy("b")'), v("_c", "Noisy", "dropped"), v("_d", "Noisy", "val", 'Noisy("d")')])], []),
        S(16, [f("main", [v("_a", "Noisy", "val", 'Noisy("a")'), v("_b", "Noisy", "val", 'Noisy("b")'), v("_c", "Noisy", "dropped"), v("_d", "Noisy", "val", 'Noisy("d")')])], [], { o: "end of main" }),
        S(17, [f("main", [v("_a", "Noisy", "val", 'Noisy("a")'), v("_b", "Noisy", "val", 'Noisy("b")'), v("_c", "Noisy", "dropped"), v("_d", "Noisy", "dropped")])], [], { o: "drop d", n: "At `}` the newest local is dropped first." }),
        S(17, [f("main", [v("_a", "Noisy", "val", 'Noisy("a")'), v("_b", "Noisy", "dropped"), v("_c", "Noisy", "dropped"), v("_d", "Noisy", "dropped")])], [], { o: "drop b" }),
        S(17, [f("main", [v("_a", "Noisy", "dropped"), v("_b", "Noisy", "dropped"), v("_c", "Noisy", "dropped"), v("_d", "Noisy", "dropped")])], [], { o: "drop a", n: "The first local declared is the last one dropped." }),
      ],
    },
    {
      id: "gotcha", name: "Gotcha: let _",
      code: `struct Noisy(&'static str);

impl Drop for Noisy {
    fn drop(&mut self) {
        println!("drop {}", self.0);
    }
}

fn main() {
    let _ = Noisy("a");
    let _b = Noisy("b");
    println!("end of main");
}`,
      steps: [
        S(10, [f("main", [v("_", "Noisy", "dropped", "never bound")])], [], { o: "drop a", n: "A plain `_` pattern never binds the value. It's a temporary, dropped at the end of this statement." }),
        S(11, [f("main", [v("_b", "Noisy", "val", 'Noisy("b")')])], [], { n: "`_b` is a real binding. The leading underscore only silences the unused-variable lint." }),
        S(12, [f("main", [v("_b", "Noisy", "val", 'Noisy("b")')])], [], { o: "end of main" }),
        S(13, [f("main", [v("_b", "Noisy", "dropped")])], [], { o: "drop b", n: "This is why `let _ = mutex.lock();` unlocks immediately, while `let _guard = mutex.lock();` holds the lock until the end of the scope." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ functions */
RF.lab({
  id: "fn-ownership", cat: "ownership", title: "Ownership and functions",
  q: "Can `main` still use `s` after calling `consume(s)`?",
  opts: ["Yes, `consume` only read it", "No: `s` moved into `consume` and was freed when it returned", "Yes, Rust copies `String` arguments"],
  ans: 1,
  why: "Passing a value works like assigning it. `consume(s)` moves the `String` into the parameter, and the buffer is freed when `consume` returns. `borrow(&s)` only lends it.",
  key: "Function parameters take ownership unless they're references. Use `&T` to lend, `&mut T` to lend for mutation, and `T` to give away.",
  explain: `<p>Every function signature says what happens to ownership:</p>
<ul><li><code>fn borrow(s: &amp;String)</code> takes a temporary shared borrow. The caller keeps ownership.</li><li><code>fn consume(s: String)</code> takes ownership. The value is dropped when the function returns, unless it's returned or stored somewhere.</li></ul>
<p>Watch the <b>Timeline</b> tab: <code>borrow.s</code> is an &amp; lane that exists only during the call, while <code>main.s</code> goes from owner to moved at line 13.</p>
<p>In real code, a parameter would usually be <code>&amp;str</code> rather than <code>&amp;String</code>, because it accepts more types.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn consume(s: String) -> usize {
    s.len()
}

fn borrow(s: &String) -> usize {
    s.len()
}

fn main() {
    let s = String::from("ferris");
    let n = borrow(&s);
    println!("{s} has {n} bytes");
    let m = consume(s);
    println!("consumed {m} bytes");
}`,
      steps: [
        S(10, [f("main", [v("s", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")]),
        S(6, [f("borrow", [v("s", "&String", "ref", null, "@main.s")]), f("main", [v("s", "String", "own", null, "h1"), v("n", "usize", "uninit")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "`borrow` gets a reference, an arrow to `main`'s `s`. It can read the string but doesn't own it." }),
        S(11, [f("main", [v("s", "String", "own", null, "h1"), v("n", "usize", "val", "6")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "`borrow` returns and its frame is popped. The borrow ends and `s` is untouched." }),
        S(12, [f("main", [v("s", "String", "own", null, "h1"), v("n", "usize", "val", "6")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")], { o: "ferris has 6 bytes" }),
        S(2, [f("consume", [v("s", "String", "own", null, "h1")]), f("main", [v("s", "String", "moved", "moved → consume"), v("n", "usize", "val", "6"), v("m", "usize", "uninit")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "The `String` header moves into `consume`'s parameter. `consume` is now the owner." }),
        S(3, [f("consume", [v("s", "String", "dropped")]), f("main", [v("s", "String", "moved", "moved → consume"), v("n", "usize", "val", "6"), v("m", "usize", "uninit")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6", "freed")],
          { n: "`consume` ends and drops its parameter, which frees the buffer, even though `main` created it." }),
        S(13, [f("main", [v("s", "String", "moved", "moved → consume"), v("n", "usize", "val", "6"), v("m", "usize", "val", "6")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6", "freed")]),
        S(14, [f("main", [v("s", "String", "moved", "moved → consume"), v("n", "usize", "val", "6"), v("m", "usize", "val", "6")])], [], { o: "consumed 6 bytes" }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn consume(s: String) -> usize {
    s.len()
}

fn main() {
    let s = String::from("ferris");
    let m = consume(s);
    println!("consumed {m} bytes");
    println!("{s}");
}`,
      err: {
        kind: "compile", lines: [9],
        text: `error[E0382]: borrow of moved value: \`s\`
 --> src/main.rs:9:15
  |
6 |     let s = String::from("ferris");
  |         - move occurs because \`s\` has type \`String\`, which does not implement the \`Copy\` trait
7 |     let m = consume(s);
  |                     - value moved here
8 |     println!("consumed {m} bytes");
9 |     println!("{s}");
  |               ^^^ value borrowed here after move
  |
note: consider changing this parameter type in function \`consume\` to borrow instead if owning the value isn't necessary
 --> src/main.rs:1:15
  |
1 | fn consume(s: String) -> usize {
  |    -------    ^^^^^^ this parameter takes ownership of the value
  |    |
  |    in this function`,
      },
      steps: [
        S(6, [f("main", [v("s", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")]),
        S(2, [f("consume", [v("s", "String", "own", null, "h1")]), f("main", [v("s", "String", "moved", "moved → consume"), v("m", "usize", "uninit")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6")],
          { n: "Ownership goes into `consume`." }),
        S(7, [f("main", [v("s", "String", "moved", "moved → consume"), v("m", "usize", "val", "6")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6", "freed")],
          { n: "`consume` dropped the buffer when it returned." }),
        S(9, [f("main", [v("s", "String", "bad", "used after move"), v("m", "usize", "val", "6")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6", "freed")],
          { n: "If this compiled, `s` would point to freed memory. Fix it by making `consume` take `&String`." }),
      ],
    },
  ],
});
