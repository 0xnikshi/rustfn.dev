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

/* ------------------------------------------------------------------ partial move */
RF.lab({
  id: "partial-move", cat: "ownership", title: "Moving out of structs and Options",
  q: "`if let Some(nick) = u.nick` moves the `String` out of `u.nick`. Can you still print `{u:?}` afterwards?",
  opts: ["Yes, only one field was moved", "No: `u` is partially moved, so it can't be used as a whole", "Yes, the `if let` gives the `String` back at `}`"],
  ans: 1,
  why: "Moving one field out leaves a hole in the struct. The other fields can still be used one by one, but anything that needs the whole value, like `{u:?}`, a function call or a method on `&self`, is error E0382.",
  key: "A field can be moved out on its own, which is a partial move. After that the struct is only usable field by field. Borrow the field instead with `&`, `.as_ref()` or `ref`.",
  explain: `<p>A struct is just its fields laid out side by side. Each <code>String</code> field owns its own heap buffer, so the compiler tracks ownership <b>per field</b>. Moving <code>u.name</code> out is allowed and hands that buffer to a new owner, while <code>u.nick</code> stays valid.</p>
<p>Matching on <code>u.nick</code> by value has the same effect: the pattern <code>Some(nick)</code> moves the inner <code>String</code> into <code>nick</code>. In the <b>Broken</b> variant, <code>nick</code> is dropped at the end of the <code>if let</code>, so the buffer is already freed when <code>{u:?}</code> would read it.</p>
<p>Fixes, from cheapest to most expensive:</p>
<ul><li>Borrow: <code>&amp;u.name</code>, <code>u.nick.as_ref()</code> (turns <code>&amp;Option&lt;String&gt;</code> into <code>Option&lt;&amp;String&gt;</code>), <code>if let Some(nick) = &amp;u.nick</code>, or <code>Some(ref nick)</code> in the pattern.</li><li>Copy: <code>u.nick.clone()</code> allocates a second buffer.</li><li>Take it for good: see <code>mem::take</code> in the next lab.</li></ul>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `#[derive(Debug)]
struct User {
    name: String,
    nick: Option<String>,
}

fn main() {
    let u = User { name: String::from("ferris"), nick: Some(String::from("crab")) };
    if let Some(nick) = u.nick.as_ref() {
        println!("{} aka {nick}", u.name);
    }
    println!("{u:?}");
}`,
      steps: [
        S(8, [f("main", [v("u.name", "String", "own", null, "h1"), v("u.nick", "Option<String>", "own", "Some", "h2")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4")],
          { n: "`u` lives on the stack. Each field is shown on its own row, and each `String` field owns its own heap buffer." }),
        S(9, [f("main", [v("u.name", "String", "own", null, "h1"), v("u.nick", "Option<String>", "own", "Some", "h2"), v("nick", "&String", "ref", "&u.nick.0", "@main.u.nick")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4")],
          { n: "`as_ref()` turns `&Option<String>` into `Option<&String>`. `nick` is a reference to the `String` inside `u.nick`, so nothing moves." }),
        S(10, [f("main", [v("u.name", "String", "own", null, "h1"), v("u.nick", "Option<String>", "own", "Some", "h2"), v("nick", "&String", "ref", "&u.nick.0", "@main.u.nick")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4")],
          { o: "ferris aka crab", n: "`u.name` is only read by `println!`, which borrows it." }),
        S(11, [f("main", [v("u.name", "String", "own", null, "h1"), v("u.nick", "Option<String>", "own", "Some", "h2"), v("nick", "&String", "end", "borrow over")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4")],
          { n: "The `if let` block ends. Dropping a reference frees nothing." }),
        S(12, [f("main", [v("u.name", "String", "own", null, "h1"), v("u.nick", "Option<String>", "own", "Some", "h2")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4")],
          { o: 'User { name: "ferris", nick: Some("crab") }', n: "Both fields are still in place, so the whole struct can be used." }),
        S(13, [f("main", [v("u.name", "String", "dropped"), v("u.nick", "Option<String>", "dropped")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6", "freed"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4", "freed")],
          { n: "Dropping `u` drops each field in declaration order, which frees both buffers." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `#[derive(Debug)]
struct User {
    name: String,
    nick: Option<String>,
}

fn main() {
    let u = User { name: String::from("ferris"), nick: Some(String::from("crab")) };
    if let Some(nick) = u.nick {
        println!("aka {nick}");
    }
    println!("{u:?}");
}`,
      err: {
        kind: "compile", lines: [12],
        text: `error[E0382]: borrow of partially moved value: \`u\`
  --> src/main.rs:12:16
   |
9  |     if let Some(nick) = u.nick {
   |                 ---- value partially moved here
...
12 |     println!("{u:?}");
   |                ^ value borrowed here after partial move
   |
   = note: partial move occurs because value has type \`String\`, which does not implement the \`Copy\` trait
help: borrow this binding in the pattern to avoid moving the value
   |
9  |     if let Some(ref nick) = u.nick {
   |                 +++`,
      },
      steps: [
        S(8, [f("main", [v("u.name", "String", "own", null, "h1"), v("u.nick", "Option<String>", "own", "Some", "h2")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4")]),
        S(9, [f("main", [v("u.name", "String", "own", null, "h1"), v("u.nick", "Option<String>", "moved", "moved → nick"), v("nick", "String", "own", null, "h2")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4")],
          { n: "The pattern `Some(nick)` binds by value, so the `String` inside `u.nick` moves into `nick`. The buffer changes owner." }),
        S(10, [f("main", [v("u.name", "String", "own", null, "h1"), v("u.nick", "Option<String>", "moved", "moved → nick"), v("nick", "String", "own", null, "h2")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4")]),
        S(11, [f("main", [v("u.name", "String", "own", null, "h1"), v("u.nick", "Option<String>", "moved", "moved → nick"), v("nick", "String", "dropped")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4", "freed")],
          { n: "`nick` goes out of scope at the end of the block and frees the buffer it took from `u`." }),
        S(12, [f("main", [v("u.name", "String", "own", null, "h1"), v("u.nick", "Option<String>", "bad", "partially moved")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4", "freed")],
          { n: "`{u:?}` needs all of `u`, but `u.nick` has a hole in it. That's error E0382. Fix: `Some(ref nick)`, `&u.nick` or `u.nick.as_ref()`." }),
      ],
    },
    {
      id: "field", name: "Partial move",
      code: `#[derive(Debug)]
struct User {
    name: String,
    nick: Option<String>,
}

fn main() {
    let u = User { name: String::from("ferris"), nick: Some(String::from("crab")) };
    let name = u.name;
    println!("{name} aka {:?}", u.nick);
}`,
      steps: [
        S(8, [f("main", [v("u.name", "String", "own", null, "h1"), v("u.nick", "Option<String>", "own", "Some", "h2")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4")]),
        S(9, [f("main", [v("u.name", "String", "moved", "moved → name"), v("u.nick", "Option<String>", "own", "Some", "h2"), v("name", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4")],
          { n: "Only `u.name` moves. Its buffer now belongs to `name`, and `u.nick` is untouched." }),
        S(10, [f("main", [v("u.name", "String", "moved", "moved → name"), v("u.nick", "Option<String>", "own", "Some", "h2"), v("name", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4")],
          { o: 'ferris aka Some("crab")', n: "Using a field that wasn't moved is fine. Only uses of the whole `u` are rejected." }),
        S(11, [f("main", [v("u.name", "String", "moved", "moved → name"), v("u.nick", "Option<String>", "own", "Some", "h2"), v("name", "String", "dropped")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6", "freed"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4")],
          { n: "`name` is dropped first because it was declared last. It frees the buffer that used to be `u.name`'s." }),
        S(11, [f("main", [v("u.name", "String", "moved", "moved → name"), v("u.nick", "Option<String>", "dropped"), v("name", "String", "dropped")])], [hp("h1", "heap bytes", '"ferris"', "len 6 · cap 6", "freed"), hp("h2", "heap bytes", '"crab"', "len 4 · cap 4", "freed")],
          { n: "Then `u` is dropped field by field. Rust only drops `u.nick`, because `u.name` was moved out." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ mem::take */
RF.lab({
  id: "mem-take", cat: "ownership", title: "mem::take and mem::replace",
  q: "`flush` gets `b: &mut Buffer`. Can it return `b.data`, a `String`, by value?",
  opts: ["Yes, `&mut` gives full access to the value", "No, not directly: it must leave a valid `String` behind, for example with `mem::take`", "Only if `Buffer` derives `Clone`"],
  ans: 1,
  why: "Through `&mut` you may change the value but not leave it empty, because the owner will still use and drop it later. `mem::take(&mut b.data)` moves the `String` out and puts `String::new()` in its place in one step.",
  key: "You can't move out of a `&mut T`. You can swap: `mem::take` leaves `Default::default()` behind, and `mem::replace` leaves a value you choose.",
  explain: `<p>A <code>&amp;mut</code> borrow is temporary. When <code>flush</code> returns, <code>main</code> still owns <code>b</code> and will drop it at the end of its scope. If <code>flush</code> could move <code>b.data</code> out, <code>main</code> would be left holding a field with no valid value, and dropping it would free the buffer a second time. That's error E0507.</p>
<p><code>std::mem::take</code> and <code>std::mem::replace</code> avoid the hole: they write a new value into the place and hand you the old one.</p>
<ul><li><code>mem::take(&amp;mut x)</code> leaves <code>Default::default()</code>. For a <code>String</code> that's <code>String::new()</code>, which doesn't allocate, so the swap is cheap.</li><li><code>mem::replace(&amp;mut x, v)</code> leaves <code>v</code>, for types without a <code>Default</code> or when you want something else.</li><li><code>Option::take()</code> is the same idea for <code>Option</code>: it leaves <code>None</code>.</li></ul>
<p>Watch the <b>Memory</b> tab: the heap buffer never moves or gets copied. Only the 24-byte header changes owner.</p>`,
  variants: [
    {
      id: "works", name: "mem::take",
      code: `use std::mem;

struct Buffer {
    data: String,
}

fn flush(b: &mut Buffer) -> String {
    mem::take(&mut b.data)
}

fn main() {
    let mut b = Buffer { data: String::from("log") };
    let out = flush(&mut b);
    println!("{out} / {:?}", b.data);
}`,
      steps: [
        S(12, [f("main", [v("b.data", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3")],
          { n: "`b` owns the buffer through its `data` field." }),
        S(8, [f("flush", [v("b", "&mut Buffer", "mut", "&mut b", "@main.b.data")]), f("main", [v("b.data", "String", "own", null, "h1"), v("out", "String", "uninit")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3")],
          { n: "`flush` has exclusive access to `b`, but `main` is still the owner." }),
        S(8, [f("flush", [v("b", "&mut Buffer", "mut", "&mut b", "@main.b.data"), v("taken", "String", "own", null, "h1")]), f("main", [v("b.data", "String", "own", '"" (no heap)'), v("out", "String", "uninit")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3")],
          { n: "`mem::take` swaps in `String::new()`, which has no heap buffer, and returns the old `String`. `b.data` is never left empty." }),
        S(13, [f("main", [v("b.data", "String", "own", '"" (no heap)'), v("out", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3")],
          { n: "The returned `String` moves into `out`. The buffer was never copied, only its header changed owner." }),
        S(14, [f("main", [v("b.data", "String", "own", '"" (no heap)'), v("out", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3")],
          { o: 'log / ""' }),
        S(15, [f("main", [v("b.data", "String", "own", '"" (no heap)'), v("out", "String", "dropped")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3", "freed")],
          { n: "`out` is dropped first and frees the buffer." }),
        S(15, [f("main", [v("b.data", "String", "dropped"), v("out", "String", "dropped")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3", "freed")],
          { n: "Then `b` is dropped. Its empty `String` has nothing to free." }),
      ],
    },
    {
      id: "replace", name: "mem::replace",
      code: `use std::mem;

struct Buffer {
    data: String,
}

fn flush(b: &mut Buffer) -> String {
    mem::replace(&mut b.data, String::from("new"))
}

fn main() {
    let mut b = Buffer { data: String::from("log") };
    let out = flush(&mut b);
    println!("{out} / {:?}", b.data);
}`,
      steps: [
        S(12, [f("main", [v("b.data", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3")]),
        S(8, [f("flush", [v("b", "&mut Buffer", "mut", "&mut b", "@main.b.data")]), f("main", [v("b.data", "String", "own", null, "h1"), v("out", "String", "uninit")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3"), hp("h2", "heap bytes", '"new"', "len 3 · cap 3")],
          { n: "The replacement `String::from(\"new\")` is built first. It's a second allocation." }),
        S(8, [f("flush", [v("b", "&mut Buffer", "mut", "&mut b", "@main.b.data"), v("old", "String", "own", null, "h1")]), f("main", [v("b.data", "String", "own", null, "h2"), v("out", "String", "uninit")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3"), hp("h2", "heap bytes", '"new"', "len 3 · cap 3")],
          { n: "`mem::replace` writes the new value into `b.data` and returns the old one." }),
        S(13, [f("main", [v("b.data", "String", "own", null, "h2"), v("out", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3"), hp("h2", "heap bytes", '"new"', "len 3 · cap 3")]),
        S(14, [f("main", [v("b.data", "String", "own", null, "h2"), v("out", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3"), hp("h2", "heap bytes", '"new"', "len 3 · cap 3")],
          { o: 'log / "new"' }),
        S(15, [f("main", [v("b.data", "String", "own", null, "h2"), v("out", "String", "dropped")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3", "freed"), hp("h2", "heap bytes", '"new"', "len 3 · cap 3")]),
        S(15, [f("main", [v("b.data", "String", "dropped"), v("out", "String", "dropped")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3", "freed"), hp("h2", "heap bytes", '"new"', "len 3 · cap 3", "freed")],
          { n: "Each buffer has exactly one owner, so each is freed exactly once." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `struct Buffer {
    data: String,
}

fn flush(b: &mut Buffer) -> String {
    b.data
}

fn main() {
    let mut b = Buffer { data: String::from("log") };
    let out = flush(&mut b);
    println!("{out} / {:?}", b.data);
}`,
      err: {
        kind: "compile", lines: [6],
        text: `error[E0507]: cannot move out of \`b.data\` which is behind a mutable reference
 --> src/main.rs:6:5
  |
6 |     b.data
  |     ^^^^^^ move occurs because \`b.data\` has type \`String\`, which does not implement the \`Copy\` trait
  |
help: consider cloning the value if the performance cost is acceptable
  |
6 |     b.data.clone()
  |           ++++++++`,
      },
      steps: [
        S(10, [f("main", [v("b.data", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3")]),
        S(6, [f("flush", [v("b", "&mut Buffer", "mut", "&mut b", "@main.b.data"), v("ret", "String", "own", null, "h1")]), f("main", [v("b.data", "String", "bad", "moved out?", "h1"), v("out", "String", "uninit")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3")],
          { n: "Hypothetically: the header is copied out, but `main` still owns `b` and expects `b.data` to be valid." }),
        S(13, [f("main", [v("b.data", "String", "bad", "double free", "h1"), v("out", "String", "dropped")])], [hp("h1", "heap bytes", '"log"', "len 3 · cap 3", "freed")],
          { n: "At the end of `main`, `out` frees the buffer, then dropping `b` would free it again. rustc rejects the move with E0507. Fix: `mem::take(&mut b.data)`." }),
      ],
    },
  ],
});


{
/* ------------------------------------------------------------------ panic runs Drop */
const PD_HEAD = `struct Noisy(&'static str);

impl Drop for Noisy {
    fn drop(&mut self) {
        println!("drop {}", self.0);
    }
}

fn work(v: &[i32]) -> i32 {
    let _a = Noisy("a");
    let _b = Noisy("b");
    println!("reading v[5]");
    v[5]
}
`;
const pdVec = (s) => hp("h1", "[i32; 3]", "[1, 2, 3]", "len 3 · cap 3", s);
const pdM = (extra = []) => [v("_m", "Noisy", "val", 'Noisy("main")'), v("v", "Vec<i32>", "own", null, "h1"), ...extra];
const pdWork = (a, b, l, st) => f("work", [v("v", "&[i32]", "ref", "len 3", "h1"), a ? v("_a", "Noisy", "val", 'Noisy("a")') : v("_a", "Noisy", "dropped"), b ? v("_b", "Noisy", "val", 'Noisy("b")') : v("_b", "Noisy", "dropped")], { l, st });
const pdDrop = (to) => f("drop", [v("self", "&mut Noisy", "mut", null, to)], { l: 5 });

RF.lab({
  id: "panic-drop", cat: "ownership", title: "A panic still runs Drop",
  q: "`work` panics on `v[5]` while `_a` and `_b` are alive, and `main` holds `_m`. What does stdout show after `reading v[5]`?",
  opts: ["Nothing more: a panic stops the program on the spot", "drop b, drop a, drop main", "drop a, drop b, drop main"],
  ans: 1,
  why: "A panic unwinds the stack: it leaves each function as if it had returned, running the destructors of everything still alive. Within a frame that's reverse declaration order, so `_b` before `_a`, then `main`'s locals on the way out. Only then does the process exit with code 101.",
  key: "Panics unwind and run `Drop` for every live value, so locks are released and buffers freed. `catch_unwind` can stop the unwinding; `panic = \"abort\"` skips it.",
  explain: `<p>Indexing past the end of a slice panics. The panic message goes to <b>stderr</b>, then Rust <b>unwinds</b>: it walks back up the call stack frame by frame, dropping each live local in reverse order, exactly as a normal <code>}</code> would (see <b>Drop order</b>). <code>v</code>'s buffer is freed the same way, silently.</p>
<ul><li>This is why RAII is reliable: a <code>MutexGuard</code>, a file or a temp directory guard is cleaned up even when the code panics.</li><li><code>std::panic::catch_unwind</code> stops the unwinding at a boundary and returns <code>Err</code> with the panic payload. Everything above it was dropped, and the program carries on. See the <b>catch_unwind</b> variant. It's meant for boundaries like thread pools and FFI, not normal error handling: use <code>Result</code> for that.</li></ul>
<p>With <code>panic = "abort"</code> in <code>[profile.release]</code> of <code>Cargo.toml</code>, a panic kills the process right after the message. No unwinding, so none of the <code>drop</code> lines would print, and <code>catch_unwind</code> can't catch anything.</p>`,
  variants: [
    {
      id: "panic", name: "Panics",
      code: PD_HEAD + `
fn main() {
    let _m = Noisy("main");
    let v = vec![1, 2, 3];
    let n = work(&v);
    println!("got {n}");
}`,
      err: {
        kind: "panic", lines: [13],
        text: `thread 'main' panicked at src/main.rs:13:5:
index out of bounds: the len is 3 but the index is 5
note: run with \`RUST_BACKTRACE=1\` environment variable to display a backtrace`,
      },
      steps: [
        S(17, [f("main", [v("_m", "Noisy", "val", 'Noisy("main")')])], [],
          { n: "`Noisy` prints when it's dropped, so stdout shows exactly when each destructor runs." }),
        S(18, [f("main", pdM())], [pdVec()]),
        S(10, [f("work", [v("v", "&[i32]", "ref", "len 3", "h1"), v("_a", "Noisy", "val", 'Noisy("a")')], { l: 10 }), f("main", pdM([v("n", "i32", "uninit")]))], [pdVec()],
          { n: "`work` borrows the Vec's elements as a slice of length 3." }),
        S(12, [pdWork(true, true, 12), f("main", pdM([v("n", "i32", "uninit")]))], [pdVec()],
          { o: "reading v[5]", n: "Three `Noisy` values are alive: `_a` and `_b` in `work`, `_m` in `main`." }),
        S(13, [pdWork(true, true, 13, "killed"), f("main", pdM([v("n", "i32", "uninit")]))], [pdVec()],
          { n: "Index 5 is past the end of a length-3 slice, so the bounds check panics. The message goes to stderr. Then unwinding starts, from the innermost frame." }),
        S(5, [pdDrop("@work._b"), pdWork(true, true, 13, "killed"), f("main", pdM([v("n", "i32", "uninit")]))], [pdVec()],
          { o: "drop b", n: "Leaving `work`: the newest local, `_b`, is dropped first, just like at a normal `}`." }),
        S(5, [pdDrop("@work._a"), pdWork(true, false, 13, "killed"), f("main", pdM([v("n", "i32", "uninit")]))], [pdVec()],
          { o: "drop a" }),
        S(19, [f("main", [v("_m", "Noisy", "val", 'Noisy("main")'), v("v", "Vec<i32>", "dropped"), v("n", "i32", "uninit", "never assigned")], { st: "killed", l: 19 })], [pdVec("freed")],
          { n: "`work`'s frame is gone and the panic keeps unwinding through `main`. `n` was never assigned. `v` is dropped next and frees its buffer, without printing." }),
        S(5, [pdDrop("@main._m"), f("main", [v("_m", "Noisy", "val", 'Noisy("main")'), v("v", "Vec<i32>", "dropped"), v("n", "i32", "uninit", "never assigned")], { st: "killed", l: 19 })], [pdVec("freed")],
          { o: "drop main", n: "The last live value, `_m`, is dropped." }),
        S(19, [f("main", [v("_m", "Noisy", "dropped"), v("v", "Vec<i32>", "dropped"), v("n", "i32", "uninit", "never assigned")], { st: "killed" })], [pdVec("freed")],
          { n: "Line 20 never runs. Every destructor ran, the stack is empty, and the process exits with code 101." }),
      ],
    },
    {
      id: "catch", name: "catch_unwind",
      code: PD_HEAD + `
fn main() {
    let _m = Noisy("main");
    let v = vec![1, 2, 3];
    let r = std::panic::catch_unwind(|| work(&v));
    println!("recovered: {}", r.is_err());
    println!("v still has {} items", v.len());
}`,
      steps: [
        S(18, [f("main", pdM())], [pdVec()]),
        S(12, [pdWork(true, true, 12), f("catch_unwind", [], { l: 19 }), f("main", pdM([v("r", "Result<i32, _>", "uninit")]))], [pdVec()],
          { o: "reading v[5]", n: "`catch_unwind` runs the closure, which calls `work`. It also marks a point where unwinding will stop." }),
        S(13, [pdWork(true, true, 13, "killed"), f("catch_unwind", [], { l: 19 }), f("main", pdM([v("r", "Result<i32, _>", "uninit")]))], [pdVec()],
          { n: "Same panic. The message is still printed to stderr by the panic hook, even though it will be caught." }),
        S(5, [pdDrop("@work._b"), pdWork(true, true, 13, "killed"), f("catch_unwind", [], { l: 19 }), f("main", pdM([v("r", "Result<i32, _>", "uninit")]))], [pdVec()],
          { o: "drop b" }),
        S(5, [pdDrop("@work._a"), pdWork(true, false, 13, "killed"), f("catch_unwind", [], { l: 19 }), f("main", pdM([v("r", "Result<i32, _>", "uninit")]))], [pdVec()],
          { o: "drop a", n: "`work`'s locals are dropped as before." }),
        S(19, [f("main", pdM([v("r", "Result<i32, _>", "own", "Err(payload)", "h2")]))], [pdVec(), hp("h2", "Box<dyn Any + Send>", "panic payload", "the panic message")],
          { n: "Unwinding stops at `catch_unwind`, which returns `Err` holding the panic payload in a `Box`. `main` was never unwound, so `_m` and `v` are untouched." }),
        S(20, [f("main", pdM([v("r", "Result<i32, _>", "own", "Err(payload)", "h2")]))], [pdVec(), hp("h2", "Box<dyn Any + Send>", "panic payload", "the panic message")],
          { o: "recovered: true" }),
        S(21, [f("main", pdM([v("r", "Result<i32, _>", "own", "Err(payload)", "h2")]))], [pdVec(), hp("h2", "Box<dyn Any + Send>", "panic payload", "the panic message")],
          { o: "v still has 3 items", n: "`v` still owns its buffer: only the frames above `catch_unwind` were unwound." }),
        S(22, [f("main", [v("_m", "Noisy", "dropped"), v("v", "Vec<i32>", "dropped"), v("r", "Result<i32, _>", "dropped")], { st: "done" })], [pdVec("freed"), hp("h2", "Box<dyn Any + Send>", "panic payload", "the panic message", "freed")],
          { o: "drop main", n: "`main` ends normally: `r`, `v` and `_m` are dropped in reverse order, and the process exits with code 0." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ STRUCT UPDATE */
const suHeap = (s = {}) => [
  hp("h1", "heap bytes", '"a"', "len 1 · cap 1", s.h1 || "live"),
  hp("h2", "[String; 1]", "[●]", "len 1 · cap 1", s.h2 || "live", "h3"),
  hp("h3", "heap bytes", '"fast"', "len 4 · cap 4", s.h2 || "live"),
  ...(s.b ? [hp("h4", "heap bytes", '"b"', "len 1 · cap 1", s.b)] : []),
];
const suA = (tags) => [v("a.name", "String", "own", null, "h1"), v("a.retries", "u32", "val", "3"), tags];
const suTagsOwn = v("a.tags", "Vec<String>", "own", null, "h2");
const suTagsMoved = v("a.tags", "Vec<String>", "moved", "moved → b.tags");
const suB = [v("b.name", "String", "own", null, "h4"), v("b.retries", "u32", "val", "3 (copied)"), v("b.tags", "Vec<String>", "own", null, "h2")];
const suBDropped = [v("b.name", "String", "dropped"), v("b.retries", "u32", "dropped"), v("b.tags", "Vec<String>", "dropped")];

RF.lab({
  id: "struct-update", cat: "ownership", title: "Struct update syntax: ..base moves fields",
  q: "`let b = Config { name: String::from(\"b\"), ..a };` fills `retries: u32` and `tags: Vec<String>` from `a`. Can you still print `{a:?}` afterwards?",
  opts: ["Yes: `..a` copies the fields it needs", "No: `a.tags` was moved into `b`, so `a` is partially moved", "Yes, because `b` sets its own `name`"],
  ans: 1,
  why: "`..a` is shorthand for `retries: a.retries, tags: a.tags`. Each field is moved or copied by its own type: `u32` is `Copy`, so `a.retries` stays valid, but `Vec<String>` is not, so `a.tags` moves into `b`. `a.name` was never touched. `{a:?}` needs all of `a`, so it is error E0382.",
  key: "`..base` moves each remaining field on its own. `Copy` fields are copied, the rest move, and the base is left partially moved. Use `..base.clone()` if you still need the base.",
  explain: `<p>Struct update syntax looks like it copies a struct, but it is just a list of field moves. <code>Config { name: String::from("b"), ..a }</code> means: take <code>name</code> from here, and every field not listed from <code>a</code>. Each of those is a plain <code>a.field</code> expression, so it follows the same rules as <b>Moving out of structs and Options</b>.</p>
<p>Watch the <b>Memory</b> tab at line 10. The heap buffer behind <code>tags</code> does not move or get copied. Only the 24-byte <code>Vec</code> header on the stack is copied into <code>b</code>, and the owner arrow switches from <code>a.tags</code> to <code>b.tags</code>. <code>a.retries</code> is a <code>u32</code>, so it is copied and both structs have a valid <code>3</code>.</p>
<p>Afterwards <code>a</code> is usable field by field: <code>a.name</code> and <code>a.retries</code> are fine, <code>a.tags</code> and the whole <code>a</code> are not. If you need all of <code>a</code> later, write <code>..a.clone()</code>. That clones every field, including a <code>name</code> that is then thrown away, so it costs a few extra allocations.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `#[derive(Debug)]
struct Config {
    name: String,
    retries: u32,
    tags: Vec<String>,
}

fn main() {
    let a = Config { name: String::from("a"), retries: 3, tags: vec![String::from("fast")] };
    let b = Config { name: String::from("b"), ..a };
    println!("a: {} {}", a.name, a.retries);
    println!("b: {} {} {:?}", b.name, b.retries, b.tags);
}`,
      steps: [
        S(9, [f("main", suA(suTagsOwn))], suHeap(),
          { n: "`a` has three fields. `a.name` owns a buffer, `a.retries` is a plain number, and `a.tags` owns a buffer of `String`s, each with its own bytes." }),
        S(10, [f("main", [...suA(suTagsMoved), ...suB])], suHeap({ b: "live" }),
          { n: "`..a` means `retries: a.retries, tags: a.tags`. The `u32` is copied. The `Vec` header is moved: its buffer stays where it is, and now `b.tags` owns it." }),
        S(11, [f("main", [...suA(suTagsMoved), ...suB])], suHeap({ b: "live" }),
          { o: "a: a 3", n: "`a.name` was never part of the update, and `a.retries` was copied. Both are still valid." }),
        S(12, [f("main", [...suA(suTagsMoved), ...suB])], suHeap({ b: "live" }),
          { o: 'b: b 3 ["fast"]' }),
        S(13, [f("main", [...suA(suTagsMoved), ...suBDropped])], suHeap({ b: "freed", h2: "freed" }),
          { n: "`b` was declared last, so it is dropped first. It frees its own name and the tags buffer it took from `a`." }),
        S(13, [f("main", [v("a.name", "String", "dropped"), v("a.retries", "u32", "dropped"), suTagsMoved, ...suBDropped])], suHeap({ b: "freed", h2: "freed", h1: "freed" }),
          { n: "Then `a` is dropped field by field. `a.tags` was moved out, so only `a.name` frees anything." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `#[derive(Debug)]
struct Config {
    name: String,
    retries: u32,
    tags: Vec<String>,
}

fn main() {
    let a = Config { name: String::from("a"), retries: 3, tags: vec![String::from("fast")] };
    let b = Config { name: String::from("b"), ..a };
    println!("{b:?}");
    println!("{a:?}");
}`,
      err: {
        kind: "compile", lines: [12],
        text: `error[E0382]: borrow of partially moved value: \`a\`
  --> src/main.rs:12:16
   |
10 |     let b = Config { name: String::from("b"), ..a };
   |             --------------------------------------- value partially moved here
11 |     println!("{b:?}");
12 |     println!("{a:?}");
   |                ^ value borrowed here after partial move
   |
   = note: partial move occurs because \`a.tags\` has type \`Vec<String>\`, which does not implement the \`Copy\` trait`,
      },
      steps: [
        S(9, [f("main", suA(suTagsOwn))], suHeap()),
        S(10, [f("main", [...suA(suTagsMoved), ...suB])], suHeap({ b: "live" }),
          { n: "Same move as before: the tags buffer now belongs to `b.tags`, and `a.tags` is empty." }),
        S(11, [f("main", [...suA(suTagsMoved), ...suB])], suHeap({ b: "live" }),
          { n: "Printing `b` is fine: it owns all three of its fields." }),
        S(12, [f("main", [...suA(v("a.tags", "Vec<String>", "bad", "moved → b.tags")), ...suB])], suHeap({ b: "live" }),
          { n: "`{a:?}` borrows all of `a`, including `a.tags`, which no longer owns anything. rustc reports E0382 and points at the `..a` line as the partial move." }),
      ],
    },
    {
      id: "clone", name: "..a.clone()",
      code: `#[derive(Debug, Clone)]
struct Config {
    name: String,
    retries: u32,
    tags: Vec<String>,
}

fn main() {
    let a = Config { name: String::from("a"), retries: 3, tags: vec![String::from("fast")] };
    let b = Config { name: String::from("b"), ..a.clone() };
    println!("b: {} {} {:?}", b.name, b.retries, b.tags);
    println!("{a:?}");
}`,
      steps: [
        S(9, [f("main", suA(suTagsOwn))], suHeap()),
        S(10, [f("main", [...suA(suTagsOwn), v("tmp.name", "String", "own", null, "h5"), v("tmp.retries", "u32", "val", "3"), v("tmp.tags", "Vec<String>", "own", null, "h6")])],
          [...suHeap(), hp("h5", "heap bytes", '"a"', "len 1 · cap 1 (clone)"), hp("h6", "[String; 1]", "[●]", "len 1 · cap 1 (clone)", "live", "h7"), hp("h7", "heap bytes", '"fast"', "len 4 · cap 4 (clone)")],
          { n: "`a.clone()` runs first and builds a whole temporary `Config` with its own buffers: three new allocations." }),
        S(10, [f("main", [...suA(suTagsOwn), v("b.name", "String", "own", null, "h4"), v("b.retries", "u32", "val", "3 (copied)"), v("b.tags", "Vec<String>", "own", null, "h6"), v("tmp.name", "String", "dropped")])],
          [...suHeap({ b: "live" }), hp("h5", "heap bytes", '"a"', "len 1 · cap 1 (clone)", "freed"), hp("h6", "[String; 1]", "[●]", "len 1 · cap 1 (clone)", "live", "h7"), hp("h7", "heap bytes", '"fast"', "len 4 · cap 4 (clone)")],
          { n: "`b` takes `retries` and `tags` from the temporary, not from `a`. The temporary's `name` was not needed, so it is dropped at the end of the statement." }),
        S(11, [f("main", [...suA(suTagsOwn), v("b.name", "String", "own", null, "h4"), v("b.retries", "u32", "val", "3 (copied)"), v("b.tags", "Vec<String>", "own", null, "h6")])],
          [...suHeap({ b: "live" }), hp("h6", "[String; 1]", "[●]", "len 1 · cap 1 (clone)", "live", "h7"), hp("h7", "heap bytes", '"fast"', "len 4 · cap 4 (clone)")],
          { o: 'b: b 3 ["fast"]' }),
        S(12, [f("main", [...suA(suTagsOwn), v("b.name", "String", "own", null, "h4"), v("b.retries", "u32", "val", "3 (copied)"), v("b.tags", "Vec<String>", "own", null, "h6")])],
          [...suHeap({ b: "live" }), hp("h6", "[String; 1]", "[●]", "len 1 · cap 1 (clone)", "live", "h7"), hp("h7", "heap bytes", '"fast"', "len 4 · cap 4 (clone)")],
          { o: 'Config { name: "a", retries: 3, tags: ["fast"] }', n: "`a` was only borrowed by `clone`, so it is still whole and `{a:?}` compiles." }),
        S(13, [f("main", [v("a.name", "String", "dropped"), v("a.retries", "u32", "dropped"), v("a.tags", "Vec<String>", "dropped"), ...suBDropped])],
          [...suHeap({ b: "freed", h1: "freed", h2: "freed" }), hp("h6", "[String; 1]", "[●]", "len 1 · cap 1 (clone)", "freed", "h7"), hp("h7", "heap bytes", '"fast"', "len 4 · cap 4 (clone)", "freed")],
          { n: "`b` and `a` each own their own buffers, so each frees its own." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ move out of index */
RF.lab({
  id: "move-out-of-index", cat: "ownership", title: "Moving a String out of a Vec by index",
  q: "`names` is a `Vec<String>`. Does `let first = names[0];` compile?",
  opts: ["Yes, `first` takes the `String` and `names[0]` becomes empty", "No: E0507, you can't move out of an index", "Yes, it copies the `String`"],
  ans: 1,
  why: "`names[0]` is a place inside the Vec's buffer, reached through a borrow of `names`. Moving the `String` out would leave a hole that `names` would still drop later, a double free. Borrow it with `&names[0]`, clone it, or use a method that removes it properly.",
  key: "Indexing gives you a place you can borrow, not a value you can move. To take ownership, remove the element with a method like `swap_remove`, `remove` or `mem::take`.",
  explain: `<p><code>names[0]</code> is short for <code>*names.index(0)</code>: it goes through a <code>&amp;</code> borrow of the Vec. For a <code>Copy</code> type like <code>i32</code>, <code>let x = v[0];</code> just copies the bits. A <code>String</code> isn't <code>Copy</code>, so the same line would be a move, and you can't move out of something you only borrowed. That is E0507.</p>
<p>If the move were allowed, the <code>String</code> header would exist twice: once in <code>first</code> and once still in the Vec's buffer. Both would free <code>"Ferris"</code>.</p>
<ul><li><code>&amp;names[0]</code>: borrow it. Nothing moves.</li><li><code>names[0].clone()</code>: a second, independent buffer.</li><li><code>names.swap_remove(0)</code> or <code>names.remove(0)</code>: take it out, and the Vec gets shorter.</li><li><code>std::mem::take(&amp;mut names[0])</code>: take it and leave an empty <code>String</code> in its place (see the <b>mem::take and mem::replace</b> lab).</li></ul>`,
  variants: [
    {
      id: "works", name: "Borrow or clone",
      code: `fn main() {
    let names = vec![String::from("Ferris"), String::from("Corro")];
    let first = &names[0];
    let copy = names[1].clone();
    println!("{first} {copy}");
    println!("{names:?}");
}`,
      steps: [
        S(2, [f("main", [v("names", "Vec<String>", "own", null, "h1")])],
          [hp("h1", "[String; 2]", "[●, ●]", "len 2 · cap 2", "live", "h2 h3"), hp("h2", "heap bytes", '"Ferris"', "len 6 · cap 6"), hp("h3", "heap bytes", '"Corro"', "len 5 · cap 5")],
          { n: "The Vec's buffer holds two `String` headers. Each header owns its own bytes, so there are three allocations." }),
        S(3, [f("main", [v("names", "Vec<String>", "own", null, "h1"), v("first", "&String", "ref", null, "h1")])],
          [hp("h1", "[String; 2]", "[●, ●]", "len 2 · cap 2", "live", "h2 h3"), hp("h2", "heap bytes", '"Ferris"', "len 6 · cap 6"), hp("h3", "heap bytes", '"Corro"', "len 5 · cap 5")],
          { n: "`&names[0]` points at the first header inside the Vec's buffer. The Vec still owns it." }),
        S(4, [f("main", [v("names", "Vec<String>", "own", null, "h1"), v("first", "&String", "ref", null, "h1"), v("copy", "String", "own", null, "h4")])],
          [hp("h1", "[String; 2]", "[●, ●]", "len 2 · cap 2", "live", "h2 h3"), hp("h2", "heap bytes", '"Ferris"', "len 6 · cap 6"), hp("h3", "heap bytes", '"Corro"', "len 5 · cap 5"), hp("h4", "heap bytes", '"Corro"', "len 5 · cap 5")],
          { n: "`.clone()` allocates a new buffer and copies the 5 bytes. `copy` owns it, and `names[1]` keeps its own." }),
        S(5, [f("main", [v("names", "Vec<String>", "own", null, "h1"), v("first", "&String", "ref", null, "h1"), v("copy", "String", "own", null, "h4")])],
          [hp("h1", "[String; 2]", "[●, ●]", "len 2 · cap 2", "live", "h2 h3"), hp("h2", "heap bytes", '"Ferris"', "len 6 · cap 6"), hp("h3", "heap bytes", '"Corro"', "len 5 · cap 5"), hp("h4", "heap bytes", '"Corro"', "len 5 · cap 5")],
          { o: "Ferris Corro", n: "Last use of `first`. Its borrow ends here." }),
        S(6, [f("main", [v("names", "Vec<String>", "own", null, "h1"), v("first", "&String", "end", "borrow over"), v("copy", "String", "own", null, "h4")])],
          [hp("h1", "[String; 2]", "[●, ●]", "len 2 · cap 2", "live", "h2 h3"), hp("h2", "heap bytes", '"Ferris"', "len 6 · cap 6"), hp("h3", "heap bytes", '"Corro"', "len 5 · cap 5"), hp("h4", "heap bytes", '"Corro"', "len 5 · cap 5")],
          { o: '["Ferris", "Corro"]', n: "`names` is complete: nothing was moved out of it." }),
        S(7, [f("main", [v("names", "Vec<String>", "dropped"), v("first", "&String", "end", "borrow over"), v("copy", "String", "dropped")])],
          [hp("h1", "[String; 2]", "[●, ●]", "len 2 · cap 2", "freed"), hp("h2", "heap bytes", '"Ferris"', "len 6 · cap 6", "freed"), hp("h3", "heap bytes", '"Corro"', "len 5 · cap 5", "freed"), hp("h4", "heap bytes", '"Corro"', "len 5 · cap 5", "freed")],
          { n: "`copy` is dropped first and frees its buffer. Then `names` drops each `String` in it, then its own buffer. Four allocations, four frees." }),
      ],
    },
    {
      id: "take", name: "Take it out",
      code: `fn main() {
    let mut names = vec![
        String::from("Ferris"),
        String::from("Corro"),
        String::from("Rusty"),
    ];
    let first = names.swap_remove(0);
    println!("{first} | {names:?}");
    let second = std::mem::take(&mut names[0]);
    println!("{second} | {names:?}");
}`,
      steps: [
        S(2, [f("main", [v("names", "Vec<String>", "own", null, "h1")])],
          [hp("h1", "[String; 3]", "[●, ●, ●]", "len 3 · cap 3", "live", "h2 h3 h4"), hp("h2", "heap bytes", '"Ferris"', "len 6 · cap 6"), hp("h3", "heap bytes", '"Corro"', "len 5 · cap 5"), hp("h4", "heap bytes", '"Rusty"', "len 5 · cap 5")],
          { n: "Three `String` headers in the Vec's buffer, each owning its bytes." }),
        S(7, [f("main", [v("names", "Vec<String>", "own", null, "h1"), v("first", "String", "own", null, "h2")])],
          [hp("h1", "[String; 3]", "[●, ●, _]", "len 2 · cap 3", "live", "h4 h3"), hp("h2", "heap bytes", '"Ferris"', "len 6 · cap 6"), hp("h3", "heap bytes", '"Corro"', "len 5 · cap 5"), hp("h4", "heap bytes", '"Rusty"', "len 5 · cap 5")],
          { n: "`swap_remove(0)` moves the `Ferris` header out to `first`, then moves the last header (`Rusty`) into slot 0 and sets len to 2. No hole is left behind, and no string bytes are copied." }),
        S(8, [f("main", [v("names", "Vec<String>", "own", null, "h1"), v("first", "String", "own", null, "h2")])],
          [hp("h1", "[String; 3]", "[●, ●, _]", "len 2 · cap 3", "live", "h4 h3"), hp("h2", "heap bytes", '"Ferris"', "len 6 · cap 6"), hp("h3", "heap bytes", '"Corro"', "len 5 · cap 5"), hp("h4", "heap bytes", '"Rusty"', "len 5 · cap 5")],
          { o: 'Ferris | ["Rusty", "Corro"]', n: "The order changed: `swap_remove` is O(1) because it doesn't shift. `remove(0)` keeps the order but shifts every element left." }),
        S(9, [f("main", [v("names", "Vec<String>", "own", null, "h1"), v("first", "String", "own", null, "h2"), v("second", "String", "own", null, "h4")])],
          [hp("h1", "[String; 3]", '["", ●, _]', "len 2 · cap 3", "live", "h3"), hp("h2", "heap bytes", '"Ferris"', "len 6 · cap 6"), hp("h3", "heap bytes", '"Corro"', "len 5 · cap 5"), hp("h4", "heap bytes", '"Rusty"', "len 5 · cap 5")],
          { n: "`mem::take` moves the `Rusty` header out through `&mut names[0]` and writes `String::new()` in its place. An empty `String` doesn't allocate, so slot 0 owns nothing." }),
        S(10, [f("main", [v("names", "Vec<String>", "own", null, "h1"), v("first", "String", "own", null, "h2"), v("second", "String", "own", null, "h4")])],
          [hp("h1", "[String; 3]", '["", ●, _]', "len 2 · cap 3", "live", "h3"), hp("h2", "heap bytes", '"Ferris"', "len 6 · cap 6"), hp("h3", "heap bytes", '"Corro"', "len 5 · cap 5"), hp("h4", "heap bytes", '"Rusty"', "len 5 · cap 5")],
          { o: 'Rusty | ["", "Corro"]', n: "The Vec still has 2 elements. One of them is now empty." }),
        S(11, [f("main", [v("names", "Vec<String>", "dropped"), v("first", "String", "dropped"), v("second", "String", "dropped")])],
          [hp("h1", "[String; 3]", '["", ●, _]', "len 2 · cap 3", "freed"), hp("h2", "heap bytes", '"Ferris"', "len 6 · cap 6", "freed"), hp("h3", "heap bytes", '"Corro"', "len 5 · cap 5", "freed"), hp("h4", "heap bytes", '"Rusty"', "len 5 · cap 5", "freed")],
          { n: "`second`, `first` and `names` are dropped in reverse order. Each buffer has exactly one owner, so each is freed once." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let names = vec![String::from("Ferris"), String::from("Corro")];
    let first = names[0];
    println!("{first}");
}`,
      err: {
        kind: "compile", lines: [3],
        text: `error[E0507]: cannot move out of index of \`Vec<String>\`
 --> src/main.rs:3:17
  |
3 |     let first = names[0];
  |                 ^^^^^^^^ move occurs because value has type \`String\`, which does not implement the \`Copy\` trait
  |
help: consider borrowing here
  |
3 |     let first = &names[0];
  |                 +
help: consider cloning the value if the performance cost is acceptable
  |
3 |     let first = names[0].clone();
  |                         ++++++++`,
      },
      steps: [
        S(2, [f("main", [v("names", "Vec<String>", "own", null, "h1")])],
          [hp("h1", "[String; 2]", "[●, ●]", "len 2 · cap 2", "live", "h2 h3"), hp("h2", "heap bytes", '"Ferris"', "len 6 · cap 6"), hp("h3", "heap bytes", '"Corro"', "len 5 · cap 5")],
          { n: "`names` owns its buffer, and each `String` in it owns its bytes." }),
        S(3, [f("main", [v("names", "Vec<String>", "own", null, "h1"), v("first", "String", "bad", "same header as names[0]", "h2")])],
          [hp("h1", "[String; 2]", "[●, ●]", "len 2 · cap 2", "live", "h2 h3"), hp("h2", "heap bytes", '"Ferris"', "len 6 · cap 6"), hp("h3", "heap bytes", '"Corro"', "len 5 · cap 5")],
          { n: "Hypothetically: the header is copied into `first`, but the Vec has no way to mark slot 0 as moved. Now two owners point at `\"Ferris\"`." }),
        S(4, [f("main", [v("names", "Vec<String>", "own", null, "h1"), v("first", "String", "bad", "same header as names[0]", "h2")])],
          [hp("h1", "[String; 2]", "[●, ●]", "len 2 · cap 2", "live", "h2 h3"), hp("h2", "heap bytes", '"Ferris"', "len 6 · cap 6", "zombie"), hp("h3", "heap bytes", '"Corro"', "len 5 · cap 5")],
          { n: "At the end of `main`, `first` would free `\"Ferris\"` and then `names` would free it again: a double free. rustc rejects line 3 with E0507 and suggests `&names[0]`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ move-in-loop */
const MIL_S = (s = "live") => hp("h1", "heap bytes", '"hi"', "len 2 · cap 2", s);
RF.lab({
  id: "move-in-loop", cat: "ownership", title: "Moved in a previous iteration of the loop",
  q: "`s` is a `String` created before `for i in 0..3`. Does `consume(s)` inside the loop body compile?",
  opts: ["Yes, each iteration gets the same `s` again", "No: the first iteration moves `s`, so the second has nothing left to move", "Yes, the loop body is a new scope with its own copy of `s`"],
  ans: 1,
  why: "The loop body runs three times, but `s` exists once, outside it. The first `consume(s)` moves the `String` into the function, which frees it on return. On the second iteration `s` is already moved, so rustc reports E0382 and says the value was moved in a previous iteration.",
  key: "A value declared outside a loop can be moved at most once. Inside the loop, borrow it (`&s`), clone it, or create a fresh value each iteration.",
  explain: `<p>The borrow checker treats a loop as a path that can come back to its start. A move on line 8 flows around the back edge to line 8 again, where <code>s</code> is already gone. That's why the error says <i>in previous iteration of loop</i> even though there's only one call in the source.</p>
<p>Ways out, depending on what the function needs:</p>
<ul><li><b>Borrow</b>: if it only reads, take <code>&amp;str</code> and pass <code>&amp;s</code>. One heap buffer, used three times.</li><li><b>Clone</b>: if it must own a <code>String</code>, pass <code>s.clone()</code>. Each iteration allocates a copy that the function frees, and the original stays.</li><li><b>Fresh value</b>: create the <code>String</code> inside the loop (<code>let s = format!("item {i}");</code>), so each iteration has its own to give away.</li></ul>
<p>If you really want to give the value away once, on some iteration, keep it in an <code>Option&lt;String&gt;</code> and call <code>opt.take()</code>: the first call gets <code>Some</code>, later ones get <code>None</code>. See <b>mem::take and mem::replace</b>.</p>`,
  variants: [
    {
      id: "borrow", name: "Borrow",
      code: `fn count(s: &str) -> usize {
    s.len()
}

fn main() {
    let s = String::from("hi");
    for i in 0..3 {
        let n = count(&s);
        println!("{i}: {n}");
    }
    println!("still have {s}");
}`,
      steps: [
        S(6, [f("main", [v("s", "String", "own", null, "h1")])], [MIL_S()],
          { n: "One `String`, one heap buffer." }),
        S(2, [f("count", [v("s", "&str", "ref", null, "h1")]), f("main", [v("s", "String", "own", null, "h1"), v("i", "i32", "val", "0")])], [MIL_S()],
          { n: "Iteration 0: `count` gets a borrow of the bytes. `main` still owns them." }),
        S(9, [f("main", [v("s", "String", "own", null, "h1"), v("i", "i32", "val", "0"), v("n", "usize", "val", "2")])], [MIL_S()],
          { o: "0: 2", n: "The borrow ended when `count` returned. `s` is intact for the next iteration." }),
        S(9, [f("main", [v("s", "String", "own", null, "h1"), v("i", "i32", "val", "1"), v("n", "usize", "val", "2")])], [MIL_S()],
          { o: "1: 2", n: "Iteration 1 borrows the same buffer again." }),
        S(9, [f("main", [v("s", "String", "own", null, "h1"), v("i", "i32", "val", "2"), v("n", "usize", "val", "2")])], [MIL_S()],
          { o: "2: 2", n: "Three calls, one allocation." }),
        S(11, [f("main", [v("s", "String", "own", null, "h1")])], [MIL_S()], { o: "still have hi" }),
        S(12, [f("main", [v("s", "String", "dropped")])], [MIL_S("freed")]),
      ],
    },
    {
      id: "clone", name: "Clone",
      code: `fn consume(s: String) -> usize {
    s.len()
}

fn main() {
    let s = String::from("hi");
    for i in 0..3 {
        let n = consume(s.clone());
        println!("{i}: {n}");
    }
    println!("still have {s}");
}`,
      steps: [
        S(6, [f("main", [v("s", "String", "own", null, "h1")])], [MIL_S()]),
        S(2, [f("consume", [v("s", "String", "own", null, "h2")]), f("main", [v("s", "String", "own", null, "h1"), v("i", "i32", "val", "0")])], [MIL_S(), hp("h2", "heap bytes", '"hi"', "clone #1")],
          { n: "Iteration 0: `s.clone()` allocates a second buffer, and that copy is what moves into `consume`." }),
        S(3, [f("consume", [v("s", "String", "dropped")]), f("main", [v("s", "String", "own", null, "h1"), v("i", "i32", "val", "0")])], [MIL_S(), hp("h2", "heap bytes", '"hi"', "clone #1", "freed")],
          { n: "`consume` owns the clone and frees it when it returns. The original is untouched." }),
        S(9, [f("main", [v("s", "String", "own", null, "h1"), v("i", "i32", "val", "0"), v("n", "usize", "val", "2")])], [MIL_S()], { o: "0: 2" }),
        S(9, [f("main", [v("s", "String", "own", null, "h1"), v("i", "i32", "val", "1"), v("n", "usize", "val", "2")])], [MIL_S()],
          { o: "1: 2", n: "Iteration 1 allocates and frees clone #2." }),
        S(9, [f("main", [v("s", "String", "own", null, "h1"), v("i", "i32", "val", "2"), v("n", "usize", "val", "2")])], [MIL_S()],
          { o: "2: 2", n: "And clone #3. Three extra allocations, compared with none in the Borrow variant." }),
        S(11, [f("main", [v("s", "String", "own", null, "h1")])], [MIL_S()], { o: "still have hi" }),
        S(12, [f("main", [v("s", "String", "dropped")])], [MIL_S("freed")]),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn consume(s: String) -> usize {
    s.len()
}

fn main() {
    let s = String::from("hi");
    for i in 0..3 {
        let n = consume(s);
        println!("{i}: {n}");
    }
}`,
      err: {
        kind: "compile", lines: [8],
        text: `error[E0382]: use of moved value: \`s\`
 --> src/main.rs:8:25
  |
6 |     let s = String::from("hi");
  |         - move occurs because \`s\` has type \`String\`, which does not implement the \`Copy\` trait
7 |     for i in 0..3 {
  |     ------------- inside of this loop
8 |         let n = consume(s);
  |                         ^ value moved here, in previous iteration of loop`,
      },
      steps: [
        S(6, [f("main", [v("s", "String", "own", null, "h1")])], [MIL_S()]),
        S(2, [f("consume", [v("s", "String", "own", null, "h1")]), f("main", [v("s", "String", "moved", "moved → consume"), v("i", "i32", "val", "0")])], [MIL_S()],
          { n: "Iteration 0 on its own is fine: `s` moves into `consume`." }),
        S(3, [f("consume", [v("s", "String", "dropped")]), f("main", [v("s", "String", "moved", "moved → consume"), v("i", "i32", "val", "0")])], [MIL_S("freed")],
          { n: "`consume` returns and frees the buffer. `main`'s `s` is an empty, moved-from slot." }),
        S(8, [f("main", [v("s", "String", "bad", "moved in iteration 0"), v("i", "i32", "val", "1")])], [MIL_S("freed")],
          { n: "Iteration 1 reaches line 8 again and would move `s` a second time, handing `consume` a freed buffer. rustc follows the loop's back edge and rejects this at compile time." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ assign-drop */
const adNoisy = `struct Noisy(String);

impl Drop for Noisy {
    fn drop(&mut self) {
        println!("drop {}", self.0);
    }
}

fn noisy(s: &str) -> Noisy {
    Noisy(s.to_string())
}
`;
const adBuf = (id, text, s = "live", m) => hp(id, "heap bytes", `"${text}"`, m || `String buffer · len ${text.length} · cap ${text.length}`, s);
const adOwn = (n, id, text) => v(n, "Noisy", "own", `Noisy("${text}")`, id);
const adDrop = (target) => f("Noisy::drop", [v("self", "&mut Noisy", "mut", null, target)], { l: 5 });

RF.lab({
  id: "assign-drop", cat: "ownership", title: "Assigning drops the old value",
  q: "`let mut a = noisy(\"first\"); a = noisy(\"second\");` When is `\"first\"` dropped?",
  opts: ["At the end of `main`, along with everything else", "Right at the assignment line, before the next line runs", "Never: overwriting a value leaks it"],
  ans: 1,
  why: "Assignment to a variable that holds a value first drops the old value, then moves the new one in. So `drop first` prints during line 20, and the old `String` buffer is freed right there. Only one value can live in `a`, so the old one can't wait until the end of scope.",
  key: "`x = new` drops the old value of `x` on the spot. If `x` was moved out, there is nothing to drop. `*r = new` through a `&mut` drops the old value too.",
  explain: `<p>A variable owns at most one value. When you assign a new one, the old value has to go, so the compiler inserts a drop <i>before</i> it writes the new value. In the Memory view, watch line 20: <code>Noisy::drop</code> runs, the <code>"first"</code> buffer is freed, and only then does <code>a</code> point to the <code>"second"</code> buffer. The right-hand side is evaluated first, so for a moment both buffers exist.</p>
<ul><li><b>Moved-from variable</b>: after <code>let b = a;</code>, <code>a</code> owns nothing. <code>a = noisy("third")</code> just fills it, with no drop. When the compiler can't tell statically whether a variable still owns a value, it uses the same hidden drop flag described in <b>Drop flags</b>.</li><li><b>Through a reference</b>: <code>*slot = new</code> drops the value behind the <code>&amp;mut</code> first. That's how <code>replace</code> on line 14 gets rid of <code>"third"</code> even though it doesn't own <code>a</code>.</li></ul>
<p>The <b>let _</b> variant shows the other surprise: a plain <code>_</code> pattern never binds, so <code>let _ = noisy("temp")</code> is dropped at once, while <code>let _ = kept;</code> doesn't move <code>kept</code> at all. With a lock, <code>let _ = m.lock().unwrap();</code> unlocks immediately; <code>let _guard = ...</code> holds the lock until the end of the scope.</p>`,
  variants: [
    {
      id: "works", name: "Assignment",
      code: `${adNoisy}
fn replace(slot: &mut Noisy, new: Noisy) {
    *slot = new;
}

fn main() {
    let mut a = noisy("first");
    println!("a = {}", a.0);
    a = noisy("second");
    println!("a = {}", a.0);
    let b = a;
    a = noisy("third");
    println!("a = {}, b = {}", a.0, b.0);
    replace(&mut a, noisy("fourth"));
    println!("end of main: a = {}", a.0);
}`,
      steps: [
        S(18, [f("main", [adOwn("a", "h1", "first")])], [adBuf("h1", "first")],
          { n: "`Noisy` wraps a `String`, so each value owns a heap buffer. `a` owns the `\"first\"` buffer." }),
        S(19, [f("main", [adOwn("a", "h1", "first")])], [adBuf("h1", "first")], { o: "a = first" }),
        S(20, [f("main", [adOwn("a", "h1", "first")])], [adBuf("h1", "first"), adBuf("h2", "second", "live", "new value, not in `a` yet")],
          { n: "The right-hand side runs first: `noisy(\"second\")` allocates a new buffer. `a` still holds the old value." }),
        S(5, [adDrop("@main.a"), f("main", [adOwn("a", "h1", "first")], { l: 20 })], [adBuf("h1", "first"), adBuf("h2", "second", "live", "new value, not in `a` yet")],
          { o: "drop first", n: "Before writing, the assignment drops the old value of `a`. This is still line 20: the next line hasn't run." }),
        S(20, [f("main", [adOwn("a", "h2", "second")])], [adBuf("h1", "first", "freed", "old buffer"), adBuf("h2", "second")],
          { n: "After `Noisy::drop`, its `String` field is dropped and the `\"first\"` buffer is freed. Then the new value is moved into `a`." }),
        S(21, [f("main", [adOwn("a", "h2", "second")])], [adBuf("h2", "second")], { o: "a = second" }),
        S(22, [f("main", [v("a", "Noisy", "moved"), adOwn("b", "h2", "second")])], [adBuf("h2", "second")],
          { n: "`let b = a;` moves the value. `a` is now an empty slot: it owns nothing." }),
        S(23, [f("main", [adOwn("a", "h3", "third"), adOwn("b", "h2", "second")])], [adBuf("h2", "second"), adBuf("h3", "third")],
          { n: "Assigning to a moved-from variable drops nothing: there is no old value. No `drop` line is printed. The compiler knows this statically here; when it can't, a hidden drop flag decides (see **Drop flags**)." }),
        S(24, [f("main", [adOwn("a", "h3", "third"), adOwn("b", "h2", "second")])], [adBuf("h2", "second"), adBuf("h3", "third")],
          { o: "a = third, b = second" }),
        S(25, [f("main", [adOwn("a", "h3", "third"), adOwn("b", "h2", "second")])], [adBuf("h2", "second"), adBuf("h3", "third"), adBuf("h4", "fourth", "live", "argument `new`")],
          { n: "The arguments are evaluated first: `noisy(\"fourth\")` allocates, then `replace` is called with `&mut a`." }),
        S(14, [f("replace", [v("slot", "&mut Noisy", "mut", null, "@main.a"), adOwn("new", "h4", "fourth")]), f("main", [adOwn("a", "h3", "third"), adOwn("b", "h2", "second")], { l: 25 })], [adBuf("h2", "second"), adBuf("h3", "third"), adBuf("h4", "fourth")],
          { n: "`replace` doesn't own `a`, it only has `slot: &mut Noisy`. But `*slot = new` is still an assignment, so the old value behind the reference is dropped first." }),
        S(5, [adDrop("@main.a"), f("replace", [v("slot", "&mut Noisy", "mut", null, "@main.a"), adOwn("new", "h4", "fourth")], { l: 14 }), f("main", [adOwn("a", "h3", "third"), adOwn("b", "h2", "second")], { l: 25 })], [adBuf("h2", "second"), adBuf("h3", "third"), adBuf("h4", "fourth")],
          { o: "drop third" }),
        S(14, [f("replace", [v("slot", "&mut Noisy", "mut", null, "@main.a"), v("new", "Noisy", "moved")]), f("main", [adOwn("a", "h4", "fourth"), adOwn("b", "h2", "second")], { l: 25 })], [adBuf("h2", "second"), adBuf("h3", "third", "freed", "old buffer"), adBuf("h4", "fourth")],
          { n: "The `\"third\"` buffer is freed and `new` is moved into `main`'s `a`. `new` is now moved-from, so `replace` drops nothing when it returns." }),
        S(26, [f("main", [adOwn("a", "h4", "fourth"), adOwn("b", "h2", "second")])], [adBuf("h2", "second"), adBuf("h4", "fourth")],
          { o: "end of main: a = fourth" }),
        S(5, [adDrop("@main.b"), f("main", [adOwn("a", "h4", "fourth"), adOwn("b", "h2", "second")], { l: 27 })], [adBuf("h2", "second"), adBuf("h4", "fourth")],
          { o: "drop second", n: "End of scope: locals drop in reverse order, so `b` goes first." }),
        S(5, [adDrop("@main.a"), f("main", [adOwn("a", "h4", "fourth"), v("b", "Noisy", "dropped")], { l: 27 })], [adBuf("h2", "second", "freed"), adBuf("h4", "fourth")],
          { o: "drop fourth" }),
        S(27, [f("main", [v("a", "Noisy", "dropped"), v("b", "Noisy", "dropped")])], [adBuf("h2", "second", "freed"), adBuf("h4", "fourth", "freed")],
          { n: "Four values were created and each was dropped exactly once: two by assignment, two at the end of scope." }),
      ],
    },
    {
      id: "let-underscore", name: "let _ vs let _x",
      code: `${adNoisy}
fn main() {
    let _ = noisy("temp");
    println!("after let _");
    let _guard = noisy("guard");
    println!("after let _guard");
    let kept = noisy("kept");
    let _ = kept;
    println!("kept is still {}", kept.0);
    println!("end of main");
}`,
      err: {
        kind: "note", lines: [14, 19],
        text: `note: "drop temp" prints before "after let _".
      A plain _ pattern binds nothing, so the new value is a temporary
      and is dropped at the end of line 14. _guard is a real binding and
      lives to the end of main. And let _ = kept; moves nothing at all:
      kept is still usable on line 20.`,
      },
      steps: [
        S(14, [f("main", [])], [adBuf("h1", "temp", "live", "temporary · no owner")],
          { n: "`noisy(\"temp\")` creates a value, and the pattern `_` doesn't bind it. Nothing owns it, so it's a temporary that dies at the end of this statement." }),
        S(5, [f("Noisy::drop", [v("self", "&mut Noisy", "mut", "→ the temporary")], { l: 5 }), f("main", [], { l: 14 })], [adBuf("h1", "temp", "live", "temporary · no owner")],
          { o: "drop temp", n: "Still line 14. The temporary is dropped at the `;`." }),
        S(15, [f("main", [])], [adBuf("h1", "temp", "freed")], { o: "after let _" }),
        S(16, [f("main", [adOwn("_guard", "h2", "guard")])], [adBuf("h2", "guard")],
          { n: "`_guard` is a real variable. The leading underscore only silences the unused-variable warning. It lives to the end of `main`." }),
        S(17, [f("main", [adOwn("_guard", "h2", "guard")])], [adBuf("h2", "guard")], { o: "after let _guard" }),
        S(18, [f("main", [adOwn("_guard", "h2", "guard"), adOwn("kept", "h3", "kept")])], [adBuf("h2", "guard"), adBuf("h3", "kept")]),
        S(19, [f("main", [adOwn("_guard", "h2", "guard"), adOwn("kept", "h3", "kept")])], [adBuf("h2", "guard"), adBuf("h3", "kept")],
          { n: "`let _ = kept;` looks like a move, but `_` never binds, so nothing is moved and nothing is dropped. `kept` still owns its buffer." }),
        S(20, [f("main", [adOwn("_guard", "h2", "guard"), adOwn("kept", "h3", "kept")])], [adBuf("h2", "guard"), adBuf("h3", "kept")],
          { o: "kept is still kept", n: "Proof: `kept` is still usable. With `let _x = kept;` this line would be error E0382." }),
        S(21, [f("main", [adOwn("_guard", "h2", "guard"), adOwn("kept", "h3", "kept")])], [adBuf("h2", "guard"), adBuf("h3", "kept")], { o: "end of main" }),
        S(5, [adDrop("@main.kept"), f("main", [adOwn("_guard", "h2", "guard"), adOwn("kept", "h3", "kept")], { l: 22 })], [adBuf("h2", "guard"), adBuf("h3", "kept")],
          { o: "drop kept", n: "Reverse declaration order: `kept` first." }),
        S(5, [adDrop("@main._guard"), f("main", [adOwn("_guard", "h2", "guard"), v("kept", "Noisy", "dropped")], { l: 22 })], [adBuf("h2", "guard"), adBuf("h3", "kept", "freed")],
          { o: "drop guard", n: "`_guard` was held for the whole of `main`. For a `MutexGuard`, that's how long the lock stays locked." }),
        S(22, [f("main", [v("_guard", "Noisy", "dropped"), v("kept", "Noisy", "dropped")])], [adBuf("h2", "guard", "freed"), adBuf("h3", "kept", "freed")]),
      ],
    },
  ],
});
}
