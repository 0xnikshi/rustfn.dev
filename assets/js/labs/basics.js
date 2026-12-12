RF.category("basics", "Foundations", "Mutability, strings and collections: the everyday rules the rest of Rust builds on.", "flask");

{
/* ------------------------------------------------------------------ mutability and shadowing */
RF.lab({
  id: "mut-shadow", cat: "basics", title: "Mutability and shadowing",
  q: "`let x = 5; let x = x + 1;` compiles without `mut`. Why?",
  opts: ["The second `let` changes `x` in place, and `let` is allowed to do that", "The second `let` creates a new variable that hides the first one", "Integers are always mutable in Rust"],
  ans: 1,
  why: "Every `let` creates a new variable. Reusing a name is called *shadowing*: the old variable isn't changed, the name now refers to a new one. Assigning with `x = 6` is different: it writes into the existing variable, and that needs `let mut`.",
  key: "Variables are immutable unless declared `let mut`. A second `let` with the same name makes a new variable, which may even have a new type.",
  explain: `<p>In Rust a variable can't change after it's set, unless you say so with <code>let mut</code>. The <b>Broken</b> variant writes <code>x = 6</code> to an immutable <code>x</code>, and rustc rejects it with E0384. Its help text suggests the fix: <code>let mut x = 5;</code>.</p>
<p>The <b>Shadowing</b> variant never assigns. Each <code>let x</code> creates a new slot in the frame, labelled <code>x (1)</code>, <code>x (2)</code> and so on. The old one is still there but can no longer be named. Shadowing inside a <code>{ }</code> block ends with the block, so the outer <code>x</code> comes back.</p>
<ul><li>Use <code>let mut</code> when one value changes over time, like a counter.</li><li>Use shadowing to transform a value step by step, or to change its type: <code>let spaces = spaces.len();</code> turns a <code>&amp;str</code> into a <code>usize</code>. <code>let mut</code> can't do that, because a variable's type never changes.</li></ul>`,
  variants: [
    {
      id: "works", name: "let mut",
      code: `fn main() {
    let mut x = 5;
    println!("x = {x}");
    x = 6;
    println!("x = {x}");
}`,
      steps: [
        S(2, [f("main", [v("x", "i32", "val", "5")])], [],
          { n: "`let mut` declares `x` as mutable. It is a 4-byte slot in `main`'s stack frame." }),
        S(3, [f("main", [v("x", "i32", "val", "5")])], [], { o: "x = 5" }),
        S(4, [f("main", [v("x", "i32", "val", "6")])], [],
          { n: "Assignment writes 6 into the same slot. There is still only one `x`." }),
        S(5, [f("main", [v("x", "i32", "val", "6")])], [], { o: "x = 6" }),
        S(6, [f("main", [v("x", "i32", "end", "6")])], [],
          { n: "`main` returns and its frame, with `x`, goes away." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let x = 5;
    println!("x = {x}");
    x = 6;
    println!("x = {x}");
}`,
      err: {
        kind: "compile", lines: [4],
        text: `error[E0384]: cannot assign twice to immutable variable \`x\`
 --> src/main.rs:4:5
  |
2 |     let x = 5;
  |         - first assignment to \`x\`
3 |     println!("x = {x}");
4 |     x = 6;
  |     ^^^^^ cannot assign twice to immutable variable
  |
help: consider making this binding mutable
  |
2 |     let mut x = 5;
  |         +++`,
      },
      steps: [
        S(2, [f("main", [v("x", "i32", "val", "5")])], [],
          { n: "No `mut`, so `x` is immutable: it keeps the value 5 for its whole life." }),
        S(4, [f("main", [v("x", "i32", "bad", "5, can't be assigned")])], [],
          { n: "`x = 6` tries to write into that slot. rustc refuses with E0384 and suggests `let mut x`. The program never runs." }),
      ],
    },
    {
      id: "shadow", name: "Shadowing",
      code: `fn main() {
    let x = 5;
    let x = x + 1;
    {
        let x = x * 2;
        println!("inner x = {x}");
    }
    println!("outer x = {x}");
    let spaces = "   ";
    let spaces = spaces.len();
    println!("spaces = {spaces}");
}`,
      steps: [
        S(2, [f("main", [v("x (1)", "i32", "val", "5")])], [],
          { n: "The first `x`, labelled `x (1)` here so you can tell the variables apart." }),
        S(3, [f("main", [v("x (1)", "i32", "end", "5 · shadowed"), v("x (2)", "i32", "val", "6")])], [],
          { n: "The right side reads the old `x` (5). Then `let` makes a **new** variable `x (2)` = 6. `x (1)` isn't changed, it just can't be named any more. No `mut` needed." }),
        S(5, [f("main", [v("x (1)", "i32", "end", "5 · shadowed"), v("x (2)", "i32", "end", "6 · shadowed"), v("x (3)", "i32", "val", "12")])], [],
          { n: "Inside the block, a third `x` shadows the second: 6 * 2 = 12." }),
        S(6, [f("main", [v("x (1)", "i32", "end", "5 · shadowed"), v("x (2)", "i32", "end", "6 · shadowed"), v("x (3)", "i32", "val", "12")])], [],
          { o: "inner x = 12" }),
        S(7, [f("main", [v("x (1)", "i32", "end", "5 · shadowed"), v("x (2)", "i32", "val", "6"), v("x (3)", "i32", "end", "block ended")])], [],
          { n: "The block ends and `x (3)` goes out of scope. The name `x` refers to `x (2)` again, still 6." }),
        S(8, [f("main", [v("x (1)", "i32", "end", "5 · shadowed"), v("x (2)", "i32", "val", "6"), v("x (3)", "i32", "end", "block ended")])], [],
          { o: "outer x = 6", n: "If line 5 had mutated `x`, this would print 12. Shadowing left the outer `x` alone." }),
        S(9, [f("main", [v("x (1)", "i32", "end", "5 · shadowed"), v("x (2)", "i32", "val", "6"), v("spaces (1)", "&str", "ref", '"   "')])], [],
          { n: "`spaces` is a `&str`: a pointer and length to three space characters stored in the program binary." }),
        S(10, [f("main", [v("x (1)", "i32", "end", "5 · shadowed"), v("x (2)", "i32", "val", "6"), v("spaces (1)", "&str", "end", "shadowed"), v("spaces (2)", "usize", "val", "3")])], [],
          { n: "Same name, **different type**: the new `spaces` is a `usize`. With `let mut spaces`, assigning `spaces = spaces.len()` would be a type error (E0308)." }),
        S(11, [f("main", [v("x (1)", "i32", "end", "5 · shadowed"), v("x (2)", "i32", "val", "6"), v("spaces (1)", "&str", "end", "shadowed"), v("spaces (2)", "usize", "val", "3")])], [],
          { o: "spaces = 3" }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ String, &str and UTF-8 */
const H = (s) => hp("h1", "[u8; 6]", "[104 | 195 169 | 108 | 108 | 111]", "len 6 · cap 6 · h | é | l | l | o", s);
RF.lab({
  id: "string-utf8", cat: "basics", title: "String, &str and UTF-8",
  q: "What does `\"héllo\".len()` return?",
  opts: ["5, the number of letters", "6, the number of bytes", "10, two bytes per character"],
  ans: 1,
  why: "Rust strings are UTF-8. `h`, `l`, `l` and `o` take one byte each, but `é` takes two (195 169). `len()` counts bytes, so it returns 6. To count characters, use `.chars().count()`, which returns 5.",
  key: "A `String` is a UTF-8 byte buffer on the heap. `len()` and slice ranges work in bytes, not characters.",
  explain: `<p>A <code>String</code> owns a heap buffer of UTF-8 bytes, plus its length and capacity. A <code>&amp;str</code> borrows some of those bytes: it is a pointer and a length, with no capacity because it can't grow. <code>&amp;s</code> turns a <code>&amp;String</code> into a <code>&amp;str</code> automatically.</p>
<p>UTF-8 uses 1 to 4 bytes per character. Watch the <b>Memory</b> tab: <code>é</code> is two bytes, 195 and 169. So byte index 1 is the middle of nothing useful, and "character number 2" can't be found without walking from the start.</p>
<ul><li>That's why <code>s[0]</code> doesn't compile (<b>Index</b> variant): Rust won't pretend that a byte is a character.</li><li>Ranges like <code>&amp;s[0..3]</code> do compile, but they count bytes, and a range that cuts a character in half panics at runtime (<b>Bad slice</b> variant).</li><li>Use <code>.chars()</code> for characters and <code>.bytes()</code> or <code>.as_bytes()</code> for raw bytes.</li></ul>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let s = String::from("héllo");
    let t: &str = &s;
    println!("bytes: {}", s.len());
    println!("chars: {}", t.chars().count());
    println!("{:?}", s.as_bytes());
    let first = t.chars().next().unwrap();
    println!("first char: {first}");
    println!("first 3 bytes: {}", &t[0..3]);
}`,
      steps: [
        S(2, [f("main", [v("s", "String", "own", "ptr · len 6 · cap 6", "h1")])], [H()],
          { n: "`String::from` copies the text into a new heap buffer. Five characters, but six bytes: `é` is encoded as 195 169." }),
        S(3, [f("main", [v("s", "String", "own", "ptr · len 6 · cap 6", "h1"), v("t", "&str", "ref", "ptr · len 6", "h1")])], [H()],
          { n: "`t` borrows the same bytes. A `&str` is just a pointer and a length: 16 bytes on the stack, no allocation." }),
        S(4, [f("main", [v("s", "String", "own", "ptr · len 6 · cap 6", "h1"), v("t", "&str", "ref", "ptr · len 6", "h1")])], [H()],
          { o: "bytes: 6", n: "`len()` reads the stored length, which is in bytes." }),
        S(5, [f("main", [v("s", "String", "own", "ptr · len 6 · cap 6", "h1"), v("t", "&str", "ref", "ptr · len 6", "h1")])], [H()],
          { o: "chars: 5", n: "`chars()` decodes the UTF-8 from the start and yields 5 `char`s. This walks the whole string." }),
        S(6, [f("main", [v("s", "String", "own", "ptr · len 6 · cap 6", "h1"), v("t", "&str", "ref", "ptr · len 6", "h1")])], [H()],
          { o: "[104, 195, 169, 108, 108, 111]", n: "The raw bytes, exactly as they sit in the heap buffer." }),
        S(7, [f("main", [v("s", "String", "own", "ptr · len 6 · cap 6", "h1"), v("t", "&str", "ref", "ptr · len 6", "h1"), v("first", "char", "val", "'h'")])], [H()],
          { n: "A `char` is a 4-byte Unicode value, copied out of the string. It doesn't borrow anything." }),
        S(8, [f("main", [v("s", "String", "own", "ptr · len 6 · cap 6", "h1"), v("t", "&str", "ref", "ptr · len 6", "h1"), v("first", "char", "val", "'h'")])], [H()],
          { o: "first char: h" }),
        S(9, [f("main", [v("s", "String", "own", "ptr · len 6 · cap 6", "h1"), v("t", "&str", "ref", "ptr · len 6", "h1"), v("first", "char", "val", "'h'")])], [H()],
          { o: "first 3 bytes: hé", n: "`0..3` is a byte range. It ends right after `é`, on a character boundary, so the slice is valid: `h` plus both bytes of `é`." }),
        S(10, [f("main", [v("s", "String", "dropped"), v("t", "&str", "end"), v("first", "char", "dropped")])], [H("freed")],
          { n: "`s` owns the buffer, so dropping `s` frees it. `t` was only a borrow and frees nothing." }),
      ],
    },
    {
      id: "index", name: "Index",
      code: `fn main() {
    let s = String::from("héllo");
    let c = s[0];
    println!("{c}");
}`,
      err: {
        kind: "compile", lines: [3],
        text: `error[E0277]: the type \`str\` cannot be indexed by \`{integer}\`
 --> src/main.rs:3:15
  |
3 |     let c = s[0];
  |               ^ string indices are ranges of \`usize\`
  |
  = help: the trait \`SliceIndex<str>\` is not implemented for \`{integer}\`
  = note: you can use \`.chars().nth()\` or \`.bytes().nth()\``,
      },
      steps: [
        S(2, [f("main", [v("s", "String", "own", "ptr · len 6 · cap 6", "h1")])], [H()]),
        S(3, [f("main", [v("s", "String", "own", "ptr · len 6 · cap 6", "h1"), v("c", "?", "bad", "byte or char?")])], [H()],
          { n: "Should `s[0]` be the byte 104 or the character `h`? For index 1 the byte would be half of `é`. Rust refuses to guess: `str` has no integer indexing. The error says `str` because `String` forwards indexing to `str`." }),
      ],
    },
    {
      id: "slice-panic", name: "Bad slice",
      code: `fn main() {
    let s = String::from("héllo");
    println!("bytes: {}", s.len());
    let part = &s[0..2];
    println!("{part}");
}`,
      err: {
        kind: "panic", lines: [4],
        text: `thread 'main' panicked at src/main.rs:4:18:
end byte index 2 is not a char boundary; it is inside 'é' (bytes 1..3 of string)
note: run with \`RUST_BACKTRACE=1\` environment variable to display a backtrace`,
      },
      steps: [
        S(2, [f("main", [v("s", "String", "own", "ptr · len 6 · cap 6", "h1")])], [H()]),
        S(3, [f("main", [v("s", "String", "own", "ptr · len 6 · cap 6", "h1")])], [H()], { o: "bytes: 6" }),
        S(4, [f("main", [v("s", "String", "own", "ptr · len 6 · cap 6", "h1"), v("part", "&str", "bad", "bytes 0..2 = [104 | 195]", "h1")])], [H()],
          { n: "This compiles: byte ranges are allowed. But byte 2 is in the middle of `é` (bytes 1..3). A `&str` must always be valid UTF-8, so the slice checks the boundary at runtime." }),
        S(4, [f("main", [v("s", "String", "dropped"), v("part", "&str", "uninit", "never created")], { st: "killed" })], [H("freed")],
          { n: "The check fails and the program panics. Unwinding drops `s` and frees its buffer. Line 5 never runs, and the process exits with code 101." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ HashMap and entry */
const T = (val, meta, s) => hp("h1", "hash table", val, meta, s);
RF.lab({
  id: "hashmap-entry", cat: "basics", title: "HashMap and the entry API",
  q: "What does `*counts.entry(w).or_insert(0) += 1` do when `w` is already in the map?",
  opts: ["It resets the count to 0, then adds 1", "It adds 1 to the existing count", "It panics because the key already exists"],
  ans: 1,
  why: "`entry(w)` looks the key up once. If it's there, `or_insert` ignores the 0 and returns a `&mut` to the existing value. If not, it inserts 0 first. Either way you get a `&mut i32`, and `*... += 1` adds to it.",
  key: "`entry(key).or_insert(default)` gives you a `&mut` to the value, inserting the default only when the key is missing.",
  explain: `<p>A <code>HashMap</code> stores its key-value pairs in one table on the heap. <code>HashMap::new()</code> doesn't allocate: the table appears on the first insert and grows when it fills up. When it grows, every entry moves to a new allocation.</p>
<p>The <b>entry API</b> does "insert if missing, then update" with one lookup. Without it you'd write <code>get</code>, then <code>insert</code>, hashing the key twice.</p>
<p>The iteration order of a <code>HashMap</code> is not the insertion order, and it changes from run to run because the hasher is seeded randomly. To print in a stable order, sort the keys first, as the <b>Works</b> variant does, or use a <code>BTreeMap</code>, which keeps its keys sorted.</p>
<p>In the <b>Broken</b> variant, <code>apples</code> is a reference into the table. <code>insert</code> needs <code>&amp;mut stock</code> and might move the table, so rustc rejects it (E0502). Fix it by copying the value out: <code>let apples = *stock.get("apple").unwrap();</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::collections::HashMap;

fn main() {
    let text = "red blue red green red";
    let mut counts = HashMap::new();
    for w in text.split_whitespace() {
        *counts.entry(w).or_insert(0) += 1;
    }
    let mut words: Vec<&str> = counts.keys().copied().collect();
    words.sort();
    for w in words {
        println!("{w}: {}", counts[w]);
    }
}`,
      steps: (() => {
        const text = v("text", "&str", "ref", '"red blue red green red"');
        const M = (to) => v("counts", "HashMap<&str, i32>", "own", "3 entries", to);
        const full = T('{ red: 3, blue: 1, green: 1 }', "3 entries · stored in hash order");
        const W = (val, s = "live") => hp("h2", "[&str; 4]", val, "len 3 · cap 4 · one spare slot", s);
        return [
          S(4, [f("main", [text])], [],
            { n: "A string literal lives in the program binary, not on the heap. `text` is a `&str` pointing at it." }),
          S(5, [f("main", [text, v("counts", "HashMap<&str, i32>", "own", "empty · no allocation")])], [],
            { n: "`HashMap::new()` doesn't allocate anything yet. The key and value types are inferred from the inserts below." }),
          S(7, [f("main", [text, v("counts", "HashMap<&str, i32>", "own", "1 entry", "h1"), v("w", "&str", "ref", '"red"')])], [T("{ red: 1 }", "1 entry · first insert allocated the table")],
            { n: "`\"red\"` is missing, so `or_insert(0)` inserts 0 and returns `&mut` to it. `+= 1` makes it 1. This first insert allocates the table." }),
          S(7, [f("main", [text, v("counts", "HashMap<&str, i32>", "own", "2 entries", "h1"), v("w", "&str", "ref", '"blue"')])], [T("{ red: 1, blue: 1 }", "2 entries")],
            { n: "`\"blue\"` is new too: inserted with 0, then incremented to 1." }),
          S(7, [f("main", [text, v("counts", "HashMap<&str, i32>", "own", "2 entries", "h1"), v("w", "&str", "ref", '"red"')])], [T("{ red: 2, blue: 1 }", "2 entries")],
            { n: "`\"red\"` is already there. `or_insert` ignores the 0 and returns `&mut` to the existing 1, which becomes 2." }),
          S(7, [f("main", [text, v("counts", "HashMap<&str, i32>", "own", "3 entries", "h1"), v("w", "&str", "ref", '"green"')])], [T("{ red: 2, blue: 1, green: 1 }", "3 entries")]),
          S(7, [f("main", [text, M("h1"), v("w", "&str", "ref", '"red"')])], [full],
            { n: "Third `\"red\"`: 2 becomes 3. The keys are `&str`s borrowing from `text`, so no strings were copied." }),
          S(9, [f("main", [text, M("h1"), v("words", "Vec<&str>", "own", null, "h2")])], [full, W("[red, blue, green, _] in some order")],
            { n: "`keys()` visits the table in hash order, which can differ on every run. Printing in that order would give unpredictable output. `collect` reserves at least 4 slots here, so there is one spare." }),
          S(10, [f("main", [text, M("h1"), v("words", "Vec<&str>", "own", null, "h2")])], [full, W("[blue, green, red, _]")],
            { n: "Sorting the keys gives a fixed order, whatever the hasher did." }),
          S(12, [f("main", [text, M("h1"), v("words", "Vec<&str>", "moved", "into the loop"), v("w", "&str", "ref", '"blue"')])], [full, W("[blue, green, red, _]")],
            { o: "blue: 1", n: "`counts[w]` looks up the key and returns its value. It would panic if the key were missing." }),
          S(12, [f("main", [text, M("h1"), v("words", "Vec<&str>", "moved", "into the loop"), v("w", "&str", "ref", '"green"')])], [full, W("[blue, green, red, _]")],
            { o: "green: 1" }),
          S(12, [f("main", [text, M("h1"), v("words", "Vec<&str>", "moved", "into the loop"), v("w", "&str", "ref", '"red"')])], [full, W("[blue, green, red, _]")],
            { o: "red: 3" }),
          S(14, [f("main", [text, v("counts", "HashMap<&str, i32>", "dropped"), v("words", "Vec<&str>", "moved")])],
            [T('{ red: 3, blue: 1, green: 1 }', "3 entries", "freed"), W("[blue, green, red, _]", "freed")],
            { n: "The loop dropped the `Vec` when it finished, and `counts` frees its table at the end of `main`. `text` is static and stays." }),
        ];
      })(),
    },
    {
      id: "broken", name: "Broken",
      code: `use std::collections::HashMap;

fn main() {
    let mut stock = HashMap::new();
    stock.insert("apple", 3);
    let apples = stock.get("apple").unwrap();
    stock.insert("pear", 5);
    println!("apples: {apples}");
}`,
      err: {
        kind: "compile", lines: [7],
        text: `error[E0502]: cannot borrow \`stock\` as mutable because it is also borrowed as immutable
 --> src/main.rs:7:5
  |
6 |     let apples = stock.get("apple").unwrap();
  |                  ----- immutable borrow occurs here
7 |     stock.insert("pear", 5);
  |     ^^^^^^^^^^^^^^^^^^^^^^^ mutable borrow occurs here
8 |     println!("apples: {apples}");
  |                        ------ immutable borrow later used here`,
      },
      steps: [
        S(4, [f("main", [v("stock", "HashMap<&str, i32>", "own", "empty · no allocation")])], []),
        S(5, [f("main", [v("stock", "HashMap<&str, i32>", "own", "1 entry", "h1")])], [T("{ apple: 3 }", "1 entry")]),
        S(6, [f("main", [v("stock", "HashMap<&str, i32>", "own", "1 entry", "h1"), v("apples", "&i32", "ref", "3", "h1")])], [T("{ apple: 3 }", "1 entry")],
          { n: "`get` returns `Option<&i32>`. After `unwrap`, `apples` points at the 3 **inside the table**." }),
        S(7, [f("main", [v("stock", "HashMap<&str, i32>", "own", "2 entries", "h1"), v("apples", "&i32", "bad", "may dangle", "h1")])], [T("{ apple: 3, pear: 5 }", "2 entries")],
          { n: "`insert` needs `&mut stock`. When the table is full, `insert` allocates a bigger one and moves every entry, which would leave `apples` pointing at freed memory. The borrow checker looks at types, not at how full the table is, so it rejects this." }),
        S(8, [f("main", [v("stock", "HashMap<&str, i32>", "own", "2 entries", "h1"), v("apples", "&i32", "bad", "may dangle", "h1")])], [T("{ apple: 3, pear: 5 }", "2 entries")],
          { n: "This use keeps the `&` borrow alive across line 7. Move this line above the `insert`, or copy the value out with `*`, and it compiles." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ macro-rules */
const mrV = (s, val, to) => v("v", "Vec<i32>", s, val, to);
const mrMv = (s, val, to) => v("v (macro)", "Vec<i32>", s, val, to);
const mrHeap = (val, len, s = "live") => [hp("h1", "[i32]", val, `len ${len}`, s)];
const MR_WORKS = `macro_rules! my_vec {
    ($($x:expr),*) => {{
        let mut v = Vec::new();
        $(v.push($x);)*
        v
    }};
}

macro_rules! double {
    ($e:expr) => {
        $e + $e
    };
}

fn noisy(n: i32) -> i32 {
    println!("noisy({n})");
    n
}

fn main() {
    let v = my_vec![10, 20, 30];
    println!("{v:?}");
    let d = double!(noisy(4));
    println!("d = {d}");
}`;
RF.lab({
  id: "macro-rules", cat: "basics", title: "macro_rules!: code that writes code",
  q: "`double!` is `($e:expr) => { $e + $e }`, and `noisy(4)` prints a line and returns 4. How many lines does `double!(noisy(4))` print?",
  opts: ["One: the argument is evaluated once, like a function argument", "Two: the macro pastes `noisy(4)` in twice, and each copy runs", "None: macros run at compile time, so `noisy` never runs"],
  ans: 1,
  why: "A macro doesn't receive values, it receives code. `double!(noisy(4))` is replaced by `noisy(4) + noisy(4)` before the program is compiled, so the call happens twice at run time.",
  key: "`macro_rules!` matches the tokens you pass against patterns and pastes in a template, at compile time. `$x` is pasted as code, so it's evaluated once per use.",
  explain: `<p>A <code>macro_rules!</code> macro is a list of rules: <code>(pattern) =&gt; { template }</code>. The compiler matches the tokens inside <code>my_vec![...]</code> against each pattern in turn, and replaces the call with the first matching template. <code>$x:expr</code> matches one expression. <code>$( ... ),*</code> matches it zero or more times, separated by commas, and <code>$( ... )*</code> in the template repeats once per match. So <code>my_vec![10, 20, 30]</code> becomes:</p>
<p><code>{ let mut v = Vec::new(); v.push(10); v.push(20); v.push(30); v }</code></p>
<p>All of that happens before the program runs. At run time there is no macro and no macro frame: the pushes execute inside <code>main</code>, as if you had typed them there. The <code>v</code> inside the macro is a separate variable from <code>main</code>'s <code>v</code>, because local names in a macro are <b>hygienic</b> and can't clash with the caller's.</p>
<ul><li><code>double!(noisy(4))</code> becomes <code>noisy(4) + noisy(4)</code>, so <code>noisy</code> prints twice. A function <code>fn double(x: i32)</code> would evaluate its argument once. To get that from a macro, bind it first: <code>{ let x = $e; x + x }</code>.</li><li>The <b>Broken</b> variant calls <code>my_vec![0; 3]</code>. No rule accepts <code>;</code>, so the call is rejected. The standard <code>vec!</code> has a second rule, <code>($elem:expr; $n:expr)</code>, for exactly that syntax.</li></ul>`,
  variants: [
    {
      id: "works", name: "Works",
      code: MR_WORKS,
      steps: [
        S(21, [f("main", [mrV("uninit")])], [],
          { n: "By the time the program runs, `my_vec![10, 20, 30]` is gone. The compiler matched `10`, `20` and `30` as three `$x`s and pasted in the template: `{ let mut v = Vec::new(); v.push(10); v.push(20); v.push(30); v }`." }),
        S(3, [f("main", [mrV("uninit"), mrMv("own", "empty")])], [],
          { n: "This line of the template runs inside `main`'s frame: there is no frame for `my_vec`. `Vec::new()` doesn't allocate yet. The macro's `v` is a separate variable from `main`'s `v`: names inside a macro are hygienic." }),
        S(4, [f("main", [mrV("uninit"), mrMv("own", null, "h1")])], mrHeap("[10]", 1),
          { n: "The first copy of the repeated `v.push($x);`, with `$x` = `10`." }),
        S(4, [f("main", [mrV("uninit"), mrMv("own", null, "h1")])], mrHeap("[10, 20]", 2),
          { n: "The second copy, `v.push(20);`." }),
        S(4, [f("main", [mrV("uninit"), mrMv("own", null, "h1")])], mrHeap("[10, 20, 30]", 3),
          { n: "The third copy. `$( ... )*` repeated once per matched expression." }),
        S(21, [f("main", [mrV("own", null, "h1"), mrMv("moved", "moved → v")])], mrHeap("[10, 20, 30]", 3),
          { n: "The block's last expression is `v`, so the Vec moves out of the block into `main`'s `v`." }),
        S(22, [f("main", [mrV("own", null, "h1")])], mrHeap("[10, 20, 30]", 3), { o: "[10, 20, 30]" }),
        S(23, [f("main", [mrV("own", null, "h1"), v("d", "i32", "uninit")])], mrHeap("[10, 20, 30]", 3),
          { n: "`double!(noisy(4))` was expanded to `noisy(4) + noisy(4)`. `$e` stands for the code `noisy(4)`, not for its value." }),
        S(16, [f("noisy", [v("n", "i32", "val", "4")]), f("main", [mrV("own", null, "h1"), v("d", "i32", "uninit")])], mrHeap("[10, 20, 30]", 3),
          { o: "noisy(4)", n: "The first copy of `$e` runs." }),
        S(16, [f("noisy", [v("n", "i32", "val", "4")]), f("main", [mrV("own", null, "h1"), v("d", "i32", "uninit")])], mrHeap("[10, 20, 30]", 3),
          { o: "noisy(4)", n: "And the second copy runs too. A function call would have evaluated `noisy(4)` once. If the argument had side effects, like reading input, they now happen twice." }),
        S(24, [f("main", [mrV("own", null, "h1"), v("d", "i32", "val", "8")])], mrHeap("[10, 20, 30]", 3), { o: "d = 8" }),
        S(25, [f("main", [mrV("dropped"), v("d", "i32", "val", "8")])], mrHeap("[10, 20, 30]", 3, "freed"),
          { n: "The Vec the macro built is an ordinary Vec, freed when `v` goes out of scope." }),
      ],
    },
    {
      id: "broken", name: "No matching rule",
      code: MR_WORKS.replace("my_vec![10, 20, 30]", "my_vec![0; 3]"),
      err: {
        kind: "compile", lines: [21],
        text: `error: no rules expected \`;\`
  --> src/main.rs:21:22
   |
 1 | macro_rules! my_vec {
   | ------------------- when calling this macro
...
21 |     let v = my_vec![0; 3];
   |                      ^ no rules expected this token in macro call
   |
   = note: while trying to match \`,\``,
      },
      steps: [
        S(21, [f("main", [mrV("bad", "my_vec![0; 3]?")])], [],
          { n: "The only rule is `$($x:expr),*`: expressions separated by commas. The matcher takes `0` as the first `$x`, then expects `,` or the end of the input, and finds `;`. No rule matches, so nothing is expanded. This error has no `E` code: it comes from the macro matcher, not the type checker." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ integer overflow */
RF.lab({
  id: "integer-overflow", cat: "basics", title: "Integer overflow: checked, wrapping, saturating",
  q: "`a` is a `u8` holding 250. What does `a.wrapping_add(10)` return?",
  opts: ["260", "4", "255"],
  ans: 1,
  why: "A `u8` holds 0 to 255. 250 + 10 is 260, which needs a ninth bit. `wrapping_add` throws that bit away: 260 - 256 = 4. `saturating_add` would give 255, and `checked_add` gives `None`.",
  key: "Integers have a fixed range. Pick the overflow behaviour you want: `checked_*` (an `Option`), `wrapping_*` (modulo) or `saturating_*` (clamp).",
  explain: `<p>A <code>u8</code> is one byte: 8 bits, so it can hold 2<sup>8</sup> = 256 values, 0 to 255. The sum 250 + 10 = 260 doesn't fit. In binary it is <code>1_0000_0100</code>, nine bits long.</p>
<ul><li><code>checked_add</code> returns <code>Option&lt;u8&gt;</code>: <code>Some(sum)</code> if it fits, <code>None</code> if not. You decide what to do.</li><li><code>wrapping_add</code> keeps the low 8 bits, <code>0000_0100</code> = 4. That is arithmetic modulo 256.</li><li><code>saturating_add</code> clamps to the nearest limit, here 255.</li></ul>
<p>Plain <code>a + 10</code> depends on the build: in a debug build it panics with "attempt to add with overflow", and in a release build it silently wraps to 4. The explicit methods say what you mean and behave the same in both.</p>
<p>The <b>Panics</b> variant uses <code>checked_add(..).expect(..)</code>: it treats overflow as a bug and stops the program with your message.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let a: u8 = 250;
    println!("u8 range: {}..={}", u8::MIN, u8::MAX);
    println!("checked:    {:?}", a.checked_add(10));
    println!("wrapping:   {}", a.wrapping_add(10));
    println!("saturating: {}", a.saturating_add(10));
    println!("fits:       {:?}", a.checked_add(5));
}`,
      steps: [
        S(2, [f("main", [v("a", "u8", "val", "250 = 1111_1010")])], [],
          { n: "`a` is one byte on the stack. 250 is close to the top of the range." }),
        S(3, [f("main", [v("a", "u8", "val", "250 = 1111_1010")])], [],
          { o: "u8 range: 0..=255", n: "8 bits give 256 values: 0 to 255." }),
        S(4, [f("main", [v("a", "u8", "val", "250 = 1111_1010")])], [],
          { o: "checked:    None", n: "250 + 10 = 260 doesn't fit in a `u8`, so `checked_add` returns `None` instead of a wrong number." }),
        S(5, [f("main", [v("a", "u8", "val", "250 = 1111_1010")])], [],
          { o: "wrapping:   4", n: "260 is `1_0000_0100` in binary. `wrapping_add` drops the ninth bit and keeps `0000_0100`, which is 4." }),
        S(6, [f("main", [v("a", "u8", "val", "250 = 1111_1010")])], [],
          { o: "saturating: 255", n: "`saturating_add` stops at the limit: 255." }),
        S(7, [f("main", [v("a", "u8", "val", "250 = 1111_1010")])], [],
          { o: "fits:       Some(255)", n: "250 + 5 = 255 fits exactly, so `checked_add` returns `Some(255)`. `a` itself never changed: these methods return new values." }),
      ],
    },
    {
      id: "panics", name: "Panics",
      code: `fn main() {
    let stock: u8 = 250;
    let incoming: u8 = 10;
    println!("stock {stock}, incoming {incoming}");
    let total = stock.checked_add(incoming).expect("stock overflowed u8");
    println!("total {total}");
}`,
      err: {
        kind: "panic", lines: [5],
        text: `thread 'main' panicked at src/main.rs:5:45:
stock overflowed u8
note: run with \`RUST_BACKTRACE=1\` environment variable to display a backtrace`,
      },
      steps: [
        S(3, [f("main", [v("stock", "u8", "val", "250"), v("incoming", "u8", "val", "10")])], []),
        S(4, [f("main", [v("stock", "u8", "val", "250"), v("incoming", "u8", "val", "10")])], [],
          { o: "stock 250, incoming 10" }),
        S(5, [f("main", [v("stock", "u8", "val", "250"), v("incoming", "u8", "val", "10"), v("total", "u8", "bad", "None")])], [],
          { n: "`checked_add` returns `None` because 260 doesn't fit. `expect` on a `None` panics with your message." }),
        S(5, [f("main", [v("stock", "u8", "val", "250"), v("incoming", "u8", "val", "10"), v("total", "u8", "uninit", "never assigned")], { st: "killed" })], [],
          { n: "The panic unwinds `main`. Line 6 never runs. Unlike plain `+`, this panics the same way in debug and release builds." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ const-static */
const csStat = (n, s = "live") => hp("s1", "static VISITS: AtomicU32", `${n}`, "static memory · one fixed address · never freed", s);
const csBuf = (s = "live") => hp("h1", "[u32; 4]", "[7, _, _, _]", "len 1 · cap 4 · a's own buffer", s);

RF.lab({
  id: "const-static", cat: "basics", title: "const vs static: copied in, or one fixed place",
  q: "`const START: Vec<u32> = Vec::new();`. After `let mut a = START; a.push(7); let b = START;`, what is `b`?",
  opts: ["`[7]`: `a` and `b` both read the same `START`", "`[]`: every use of a const is a fresh value", "Compile error: `START` was moved into `a`"],
  ans: 1,
  why: "A `const` has no memory location of its own. The compiler pastes its value in at each use, so `let b = START;` builds a brand-new empty `Vec`. `a.push(7)` changed `a`'s copy only.",
  key: "`const` is inlined at every use (a new value each time). `static` is one place in memory for the whole program, with a `'static` address.",
  explain: `<p>A <code>const</code> is a named value, not a variable. Each time you write <code>START</code>, the compiler puts a fresh <code>Vec::new()</code> there. Nothing is shared and nothing is moved, which is why <code>START</code> can be used twice even though <code>Vec</code> isn't <code>Copy</code>.</p>
<p>A <code>static</code> is a single location that exists for the whole run of the program. Every use of <code>VISITS</code> touches the same 4 bytes, and <code>&amp;VISITS</code> is a <code>&amp;'static AtomicU32</code> you can keep forever or hand to other threads.</p>
<ul><li>A plain <code>static</code> is read-only. The <b>Broken</b> variant tries <code>LIMIT = 4;</code> and gets E0594.</li><li>To change a global, put a type in it that changes through <code>&amp;</code>, like the atomic here. Why not <code>static mut</code> is covered in <b>static mut: why it's discouraged, and what to use instead</b>.</li></ul>
<p>Rule of thumb: use <code>const</code> for numbers, strings and settings. Use <code>static</code> when you need one shared place, like a counter or a lazily built table (see <b>OnceLock and LazyLock</b>).</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::sync::atomic::{AtomicU32, Ordering};

const START: Vec<u32> = Vec::new();
static VISITS: AtomicU32 = AtomicU32::new(0);

fn visit() -> u32 {
    VISITS.fetch_add(1, Ordering::Relaxed) + 1
}

fn main() {
    let mut a = START;
    a.push(7);
    let b = START;
    println!("a = {a:?}, b = {b:?}");
    visit();
    let n = visit();
    println!("visits: {n}");
    let r: &'static AtomicU32 = &VISITS;
    println!("through r: {}", r.load(Ordering::Relaxed));
}`,
      steps: [
        S(11, [f("main", [v("a", "Vec<u32>", "own", "len 0 · cap 0 · no buffer")])], [csStat(0)],
          { n: "`START` is a `const`, so the compiler pastes `Vec::new()` right here. `a` is a brand-new empty `Vec`. `Vec::new()` doesn't allocate, so the heap is still empty. `VISITS` already sits in static memory, set to 0 before `main` started." }),
        S(12, [f("main", [v("a", "Vec<u32>", "own", null, "h1")])], [csBuf(), csStat(0)],
          { n: "The first `push` allocates a buffer for 4 `u32`s. It belongs to `a` alone. `START` has no memory to change: it is just a recipe." }),
        S(13, [f("main", [v("a", "Vec<u32>", "own", null, "h1"), v("b", "Vec<u32>", "own", "len 0 · cap 0 · no buffer")])], [csBuf(), csStat(0)],
          { n: "Another use of `START`, another fresh `Vec::new()`. `b` is empty and has nothing to do with `a`. `START` wasn't moved into `a`, because there was nothing to move." }),
        S(14, [f("main", [v("a", "Vec<u32>", "own", null, "h1"), v("b", "Vec<u32>", "own", "len 0 · cap 0 · no buffer")])], [csBuf(), csStat(0)],
          { o: "a = [7], b = []" }),
        S(7, [f("visit", []), f("main", [v("a", "Vec<u32>", "own", null, "h1"), v("b", "Vec<u32>", "own", "len 0 · cap 0 · no buffer")])], [csBuf(), csStat(1)],
          { n: "`visit` reaches the one and only `VISITS`. `fetch_add` changes it in place, from 0 to 1. No `mut` is needed: an atomic can be updated through a shared reference." }),
        S(7, [f("visit", []), f("main", [v("a", "Vec<u32>", "own", null, "h1"), v("b", "Vec<u32>", "own", "len 0 · cap 0 · no buffer"), v("n", "u32", "uninit")])], [csBuf(), csStat(2)],
          { n: "Second call, same location: 1 becomes 2. `fetch_add` returns the old value (1), and `visit` adds 1 to it." }),
        S(16, [f("main", [v("a", "Vec<u32>", "own", null, "h1"), v("b", "Vec<u32>", "own", "len 0 · cap 0 · no buffer"), v("n", "u32", "val", "2")])], [csBuf(), csStat(2)]),
        S(17, [f("main", [v("a", "Vec<u32>", "own", null, "h1"), v("b", "Vec<u32>", "own", "len 0 · cap 0 · no buffer"), v("n", "u32", "val", "2")])], [csBuf(), csStat(2)],
          { o: "visits: 2", n: "The count survived between calls because it lives in static memory, not in `visit`'s frame." }),
        S(18, [f("main", [v("a", "Vec<u32>", "own", null, "h1"), v("b", "Vec<u32>", "own", "len 0 · cap 0 · no buffer"), v("n", "u32", "val", "2"), v("r", "&'static AtomicU32", "ref", null, "s1")])], [csBuf(), csStat(2)],
          { n: "A static has a real address that is valid for the whole program, so `&VISITS` is `&'static`. `&START` can't be `'static`: a `Vec` has a destructor, so each use is a fresh temporary that dies at the end of its statement. A plain number const like `const N: u32 = 3;` is different: the compiler promotes `&N` to a `&'static u32`." }),
        S(19, [f("main", [v("a", "Vec<u32>", "own", null, "h1"), v("b", "Vec<u32>", "own", "len 0 · cap 0 · no buffer"), v("n", "u32", "val", "2"), v("r", "&'static AtomicU32", "ref", null, "s1")])], [csBuf(), csStat(2)],
          { o: "through r: 2" }),
        S(20, [f("main", [v("a", "Vec<u32>", "dropped"), v("b", "Vec<u32>", "dropped"), v("n", "u32", "end"), v("r", "&'static AtomicU32", "end")])], [csBuf("freed"), csStat(2)],
          { n: "`a` frees its buffer. `b` had none. `VISITS` is never dropped: statics live until the process exits." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `static LIMIT: u32 = 3;

fn main() {
    println!("limit {LIMIT}");
    LIMIT = 4;
    println!("limit {LIMIT}");
}`,
      err: {
        kind: "compile", lines: [5],
        text: `error[E0594]: cannot assign to immutable static item \`LIMIT\`
 --> src/main.rs:5:5
  |
1 | static LIMIT: u32 = 3;
  | ----------------- this \`static\` cannot be written to
...
5 |     LIMIT = 4;
  |     ^^^^^^^^^ cannot assign`,
      },
      steps: [
        S(4, [f("main", []), f("static memory", [v("LIMIT", "u32", "val", "3 · read-only")])], [],
          { n: "Reading a static is always fine. Every thread sees the same 4 bytes." }),
        S(5, [f("main", []), f("static memory", [v("LIMIT", "u32", "bad", "3 · read-only")])], [],
          { n: "A plain `static` is immutable, like a `let` without `mut`. If any code could write it, another thread could be reading it at the same moment: a data race. Use `const LIMIT` if the value never changes, or an `AtomicU32` / `Mutex<u32>` in the static if it must." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ string-concat */
const scHello = (s = "live") => hp("h1", "heap bytes", '"Hello, "', "len 7 · cap 7 · s1's buffer", s);
const scJoined = (s = "live") => hp("h1", "heap bytes", '"Hello, world"', "len 12 · cap 14 · s1's buffer, grown", s);
const scWorld = (s = "live") => hp("h2", "heap bytes", '"world"', "len 5 · cap 5 · s2's buffer", s);
const scS1Moved = () => v("s1", "String", "moved", "moved → s3");

RF.lab({
  id: "string-concat", cat: "basics", title: "Joining strings: +, push_str and format!",
  q: "After `let s3 = s1 + &s2;`, which heap buffer does `s3` own?",
  opts: ["A new buffer: `s1` and `s2` are both untouched", "`s1`'s buffer, grown to hold the extra bytes", "`s2`'s buffer, with `s1` copied in front"],
  ans: 1,
  why: "`+` on a `String` calls `add(self, &str)`. It takes `s1` by value, appends `s2`'s bytes with `push_str`, and returns the same `String`. So `s3` owns `s1`'s allocation, `s1` is moved, and `s2` is only borrowed.",
  key: "`a + &b` moves `a` and reuses its buffer. `push_str` appends in place. `format!` borrows everything and builds a new `String`.",
  explain: `<p>The <code>+</code> operator for strings is <code>fn add(mut self, other: &amp;str) -&gt; String</code>. It consumes the left side and borrows the right side. That's why you write <code>s1 + &amp;s2</code>: the <code>&amp;</code> turns <code>&amp;String</code> into the <code>&amp;str</code> it wants (deref coercion).</p>
<ul><li><code>s1 + &amp;s2</code>: no new <code>String</code>. <code>s1</code>'s buffer grows if needed (a realloc) and becomes <code>s3</code>. <code>s1</code> can't be used afterwards.</li><li><code>log.push_str("bc")</code> and <code>log.push('d')</code>: append to a <code>String</code> you own and keep, in place. Needs <code>let mut</code>.</li><li><code>format!("{s2}-{log}-{s3}")</code>: only reads its arguments and allocates one new buffer for the result. Everything stays usable.</li></ul>
<p>Watch the <b>Memory</b> tab: at line 4 the number of buffers stays at 2, and at line 9 a fourth one appears. The <b>Broken</b> variant uses <code>s1</code> after the <code>+</code>, which is E0382. If you need <code>s1</code> later, use <code>format!</code> or <code>s1.clone() + &amp;s2</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let s1 = String::from("Hello, ");
    let s2 = String::from("world");
    let s3 = s1 + &s2;
    println!("{s3}");
    let mut log = String::from("a");
    log.push_str("bc");
    log.push('d');
    let line = format!("{s2}-{log}-{s3}");
    println!("{line}");
    println!("{s2} {log}");
}`,
      steps: [
        S(2, [f("main", [v("s1", "String", "own", null, "h1")])], [scHello()],
          { n: "`s1` owns a 7-byte buffer. It's exactly full: cap 7." }),
        S(3, [f("main", [v("s1", "String", "own", null, "h1"), v("s2", "String", "own", null, "h2")])], [scHello(), scWorld()]),
        S(4, [f("main", [scS1Moved(), v("s2", "String", "own", null, "h2"), v("s3", "String", "own", null, "h1")])], [scJoined(), scWorld()],
          { n: "`+` takes `s1` by value and borrows `s2` as `&str`. It appends 5 bytes to `s1`'s buffer. 12 bytes don't fit in cap 7, so the buffer grows to cap 14, but it is still one buffer, now owned by `s3`. Still only two allocations. `s2` is untouched." }),
        S(5, [f("main", [scS1Moved(), v("s2", "String", "own", null, "h2"), v("s3", "String", "own", null, "h1")])], [scJoined(), scWorld()],
          { o: "Hello, world" }),
        S(6, [f("main", [scS1Moved(), v("s2", "String", "own", null, "h2"), v("s3", "String", "own", null, "h1"), v("log", "String", "own", null, "h3")])], [scJoined(), scWorld(), hp("h3", "heap bytes", '"a"', "len 1 · cap 1")]),
        S(7, [f("main", [scS1Moved(), v("s2", "String", "own", null, "h2"), v("s3", "String", "own", null, "h1"), v("log", "String", "own", null, "h3")])], [scJoined(), scWorld(), hp("h3", "heap bytes", '"abc"', "len 3 · cap 8")],
          { n: "`push_str` appends to `log`'s own buffer. It needed more room, so it grew to cap 8. `log` keeps ownership: nothing was moved." }),
        S(8, [f("main", [scS1Moved(), v("s2", "String", "own", null, "h2"), v("s3", "String", "own", null, "h1"), v("log", "String", "own", null, "h3")])], [scJoined(), scWorld(), hp("h3", "heap bytes", '"abcd"', "len 4 · cap 8")],
          { n: "`push` adds one `char`. There was spare capacity, so no reallocation." }),
        S(9, [f("main", [scS1Moved(), v("s2", "String", "own", null, "h2"), v("s3", "String", "own", null, "h1"), v("log", "String", "own", null, "h3"), v("line", "String", "own", null, "h4")])], [scJoined(), scWorld(), hp("h3", "heap bytes", '"abcd"', "len 4 · cap 8"), hp("h4", "heap bytes", '"world-abcd-Hello, world"', "len 23 · new allocation")],
          { n: "`format!` only borrows `s2`, `log` and `s3`, reads their bytes, and writes them into a fresh buffer. Four allocations now, and all three inputs are still usable." }),
        S(10, [f("main", [scS1Moved(), v("s2", "String", "own", null, "h2"), v("s3", "String", "own", null, "h1"), v("log", "String", "own", null, "h3"), v("line", "String", "own", null, "h4")])], [scJoined(), scWorld(), hp("h3", "heap bytes", '"abcd"', "len 4 · cap 8"), hp("h4", "heap bytes", '"world-abcd-Hello, world"', "len 23 · new allocation")],
          { o: "world-abcd-Hello, world" }),
        S(11, [f("main", [scS1Moved(), v("s2", "String", "own", null, "h2"), v("s3", "String", "own", null, "h1"), v("log", "String", "own", null, "h3"), v("line", "String", "own", null, "h4")])], [scJoined(), scWorld(), hp("h3", "heap bytes", '"abcd"', "len 4 · cap 8"), hp("h4", "heap bytes", '"world-abcd-Hello, world"', "len 23 · new allocation")],
          { o: "world abcd", n: "`s2` and `log` were only borrowed by `+` and `format!`, so they still work." }),
        S(12, [f("main", [scS1Moved(), v("s2", "String", "dropped"), v("s3", "String", "dropped"), v("log", "String", "dropped"), v("line", "String", "dropped")])], [scJoined("freed"), scWorld("freed"), hp("h3", "heap bytes", '"abcd"', "len 4 · cap 8", "freed"), hp("h4", "heap bytes", '"world-abcd-Hello, world"', "len 23 · new allocation", "freed")],
          { n: "Four buffers, four owners, four frees. `s1` owns nothing any more, so it frees nothing." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let s1 = String::from("Hello, ");
    let s2 = String::from("world");
    let s3 = s1 + &s2;
    println!("{s3}");
    println!("{s1}");
}`,
      err: {
        kind: "compile", lines: [6],
        text: `error[E0382]: borrow of moved value: \`s1\`
 --> src/main.rs:6:16
  |
2 |     let s1 = String::from("Hello, ");
  |         -- move occurs because \`s1\` has type \`String\`, which does not implement the \`Copy\` trait
3 |     let s2 = String::from("world");
4 |     let s3 = s1 + &s2;
  |              -- value moved here
5 |     println!("{s3}");
6 |     println!("{s1}");
  |                ^^ value borrowed here after move`,
      },
      steps: [
        S(3, [f("main", [v("s1", "String", "own", null, "h1"), v("s2", "String", "own", null, "h2")])], [scHello(), scWorld()]),
        S(4, [f("main", [scS1Moved(), v("s2", "String", "own", null, "h2"), v("s3", "String", "own", null, "h1")])], [scJoined(), scWorld()],
          { n: "`+` consumed `s1`. Its buffer now belongs to `s3`." }),
        S(6, [f("main", [v("s1", "String", "bad", "moved → s3"), v("s2", "String", "own", null, "h2"), v("s3", "String", "own", null, "h1")])], [scJoined(), scWorld()],
          { n: "`s1` has no buffer left to print. rustc rejects the read. Fix: use `format!(\"{s1}{s2}\")`, which only borrows, or write `s1.clone() + &s2` if you really need both." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ expressions */
RF.lab({
  id: "expressions", cat: "basics", title: "Blocks are expressions: where the semicolon goes",
  q: "A function declared `-> i32` ends with `n * 2;` (with a semicolon). What happens?",
  opts: ["It returns `n * 2` as usual", "Compile error: the body ends in a statement, so it evaluates to `()`, not `i32`", "It compiles and returns `0`"],
  ans: 1,
  why: "A block's value is its last expression, the one *without* a semicolon. Adding `;` turns `n * 2` into a statement: the 6 is computed and thrown away, and the block's value becomes `()`. The signature promises `i32`, so rustc reports E0308 and suggests removing the semicolon.",
  key: "In Rust, `{ ... }` blocks, `if` and function bodies are expressions. The last line without a `;` is the value.",
  explain: `<p>Almost everything in Rust is an expression that produces a value. A block <code>{ let x = 3; x * 2 }</code> runs its statements, then evaluates to its last expression, <code>x * 2</code>. That's why you can write <code>let y = { ... };</code> and why a function needs no <code>return</code> on its last line.</p>
<p><code>if</code> is an expression too: <code>let label = if y &gt; 5 { "big" } else { "small" };</code>. Both arms must have the same type, which replaces the <code>?:</code> operator from C.</p>
<p>The semicolon is what turns an expression into a statement. A statement's value is <code>()</code>, the unit type. In the <b>Broken</b> variant, one extra <code>;</code> changes the function's result from <code>i32</code> to <code>()</code>, and the compiler points straight at it.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn double(n: i32) -> i32 {
    n * 2
}

fn main() {
    let y = {
        let x = 3;
        x * 2
    };
    let label = if y > 5 { "big" } else { "small" };
    let z = double(y);
    println!("y = {y}, {label}");
    println!("z = {z}");
}`,
      steps: [
        S(7, [f("main", [v("y", "i32", "uninit"), v("x", "i32", "val", "3")])], [],
          { n: "The block on lines 6 to 9 opens its own scope. `x` lives only inside it." }),
        S(8, [f("main", [v("y", "i32", "uninit"), v("x", "i32", "val", "3")])], [],
          { n: "`x * 2` has no semicolon, so it is the block's value: 6." }),
        S(9, [f("main", [v("y", "i32", "val", "6"), v("x", "i32", "end", "out of scope")])], [],
          { n: "The block ends: `x` goes out of scope and its value, 6, is stored in `y`." }),
        S(10, [f("main", [v("y", "i32", "val", "6"), v("label", "&str", "val", '"big"')])], [],
          { n: "`if` is an expression too. `6 > 5`, so the first arm's value `\"big\"` becomes `label`. Both arms are `&str`, as they must be." }),
        S(2, [f("double", [v("n", "i32", "val", "6")]), f("main", [v("y", "i32", "val", "6"), v("label", "&str", "val", '"big"'), v("z", "i32", "uninit")])], [],
          { n: "The body's last expression `n * 2` has no semicolon, so it is the return value. No `return` keyword needed." }),
        S(11, [f("main", [v("y", "i32", "val", "6"), v("label", "&str", "val", '"big"'), v("z", "i32", "val", "12")])], [],
          { n: "`double` returns 12 and its frame is popped." }),
        S(12, [f("main", [v("y", "i32", "val", "6"), v("label", "&str", "val", '"big"'), v("z", "i32", "val", "12")])], [], { o: "y = 6, big" }),
        S(13, [f("main", [v("y", "i32", "val", "6"), v("label", "&str", "val", '"big"'), v("z", "i32", "val", "12")])], [], { o: "z = 12" }),
      ],
    },
    {
      id: "broken", name: "Trailing ;",
      code: `fn double(n: i32) -> i32 {
    n * 2;
}

fn main() {
    let z = double(3);
    println!("z = {z}");
}`,
      err: {
        kind: "compile", lines: [1, 2],
        text: `error[E0308]: mismatched types
 --> src/main.rs:1:22
  |
1 | fn double(n: i32) -> i32 {
  |    ------            ^^^ expected \`i32\`, found \`()\`
  |    |
  |    implicitly returns \`()\` as its body has no tail or \`return\` expression
2 |     n * 2;
  |          - help: remove this semicolon to return this value`,
      },
      steps: [
        S(2, [f("double", [v("n", "i32", "val", "3")]), f("main", [v("z", "i32", "uninit")])], [],
          { n: "`n * 2;` is a statement. It computes 6 and throws the result away." }),
        S(3, [f("double", [v("n", "i32", "bad", "3")]), f("main", [v("z", "i32", "bad", "() is not i32")])], [],
          { n: "The body has no tail expression, so it evaluates to `()`. The signature promised an `i32`, so rustc rejects the function and points at the `;`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ arrays */
const ARR_V = (s = "live") => hp("h1", "[i32; 4]", "[10, 20, 30, 40]", "len 4 · cap 4", s);
RF.lab({
  id: "arrays", cat: "basics", title: "Arrays vs Vec: fixed size on the stack",
  q: "`a` is `[10, 20, 30, 40]` of type `[i32; 4]`. After `let mut b = a; b[0] = 99;`, what does `a` print?",
  opts: ["`[10, 20, 30, 40]`", "`[99, 20, 30, 40]`", "Nothing: compile error, `a` was moved into `b`"],
  ans: 0,
  why: "An array `[i32; 4]` is 16 bytes stored inline in the stack frame, and since `i32` is `Copy`, the array is `Copy` too. `let mut b = a;` copies all four elements into a separate 16 bytes. Changing `b[0]` doesn't touch `a`.",
  key: "`[T; N]` has its length in the type and lives inline (on the stack for a local). `Vec<T>` is a 24-byte header pointing to a heap buffer, and it moves.",
  explain: `<p>An array's length is part of its type: <code>[i32; 4]</code> and <code>[i32; 5]</code> are different types. Because the size is known at compile time, a local array lives directly in the stack frame, with no heap allocation. If the element type is <code>Copy</code>, the whole array is <code>Copy</code>, so assignment duplicates every element.</p>
<p>A <code>Vec&lt;i32&gt;</code> is different: the variable holds only a pointer, a length and a capacity (24 bytes on 64-bit), and the elements sit in a heap buffer that can grow. Copying the header would give two owners of one buffer, so <code>let w = v;</code> is a move, not a copy. See <b>Move semantics</b>.</p>
<p>Indexing with <code>a[i]</code> checks the bound at runtime and panics if <code>i &gt;= len</code>. If you're not sure the index is valid, use <code>a.get(i)</code>, which returns an <code>Option</code>: <code>Some(&amp;x)</code> or <code>None</code>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let a = [10, 20, 30, 40];
    let mut b = a;
    b[0] = 99;
    println!("a = {a:?}");
    println!("b = {b:?}");
    let v = vec![10, 20, 30, 40];
    let w = v;
    println!("w = {w:?}");
    println!("array bytes: {}", std::mem::size_of_val(&a));
    println!("Vec header bytes: {}", std::mem::size_of_val(&w));
}`,
      steps: [
        S(2, [f("main", [v("a", "[i32; 4]", "val", "10 | 20 | 30 | 40")])], [],
          { n: "All four `i32`s, 16 bytes, sit right inside `main`'s frame. Nothing goes on the heap." }),
        S(3, [f("main", [v("a", "[i32; 4]", "val", "10 | 20 | 30 | 40"), v("b", "[i32; 4]", "val", "10 | 20 | 30 | 40")])], [],
          { n: "Arrays of `Copy` elements are `Copy`. `b` gets its own 16 bytes, a copy of every element. `a` stays usable." }),
        S(4, [f("main", [v("a", "[i32; 4]", "val", "10 | 20 | 30 | 40"), v("b", "[i32; 4]", "val", "99 | 20 | 30 | 40")])], [],
          { n: "Writing `b[0]` changes only `b`'s bytes." }),
        S(5, [f("main", [v("a", "[i32; 4]", "val", "10 | 20 | 30 | 40"), v("b", "[i32; 4]", "val", "99 | 20 | 30 | 40")])], [], { o: "a = [10, 20, 30, 40]" }),
        S(6, [f("main", [v("a", "[i32; 4]", "val", "10 | 20 | 30 | 40"), v("b", "[i32; 4]", "val", "99 | 20 | 30 | 40")])], [], { o: "b = [99, 20, 30, 40]" }),
        S(7, [f("main", [v("a", "[i32; 4]", "val", "10 | 20 | 30 | 40"), v("b", "[i32; 4]", "val", "99 | 20 | 30 | 40"), v("v", "Vec<i32>", "own", "ptr · len 4 · cap 4", "h1")])], [ARR_V()],
          { n: "Same numbers, different shape: `v` on the stack is only a pointer, a length and a capacity. The elements are in a heap buffer." }),
        S(8, [f("main", [v("a", "[i32; 4]", "val", "10 | 20 | 30 | 40"), v("b", "[i32; 4]", "val", "99 | 20 | 30 | 40"), v("v", "Vec<i32>", "moved", "moved → w"), v("w", "Vec<i32>", "own", "ptr · len 4 · cap 4", "h1")])], [ARR_V()],
          { n: "`Vec` is not `Copy`. Only the 24-byte header is copied into `w`, and `v` is marked moved, so the buffer still has exactly one owner." }),
        S(9, [f("main", [v("a", "[i32; 4]", "val", "10 | 20 | 30 | 40"), v("b", "[i32; 4]", "val", "99 | 20 | 30 | 40"), v("v", "Vec<i32>", "moved", "moved → w"), v("w", "Vec<i32>", "own", "ptr · len 4 · cap 4", "h1")])], [ARR_V()], { o: "w = [10, 20, 30, 40]" }),
        S(10, [f("main", [v("a", "[i32; 4]", "val", "10 | 20 | 30 | 40"), v("b", "[i32; 4]", "val", "99 | 20 | 30 | 40"), v("v", "Vec<i32>", "moved", "moved → w"), v("w", "Vec<i32>", "own", "ptr · len 4 · cap 4", "h1")])], [ARR_V()],
          { o: "array bytes: 16", n: "4 elements × 4 bytes: the array *is* its elements." }),
        S(11, [f("main", [v("a", "[i32; 4]", "val", "10 | 20 | 30 | 40"), v("b", "[i32; 4]", "val", "99 | 20 | 30 | 40"), v("v", "Vec<i32>", "moved", "moved → w"), v("w", "Vec<i32>", "own", "ptr · len 4 · cap 4", "h1")])], [ARR_V()],
          { o: "Vec header bytes: 24", n: "Three 8-byte words: pointer, length, capacity. The 16 bytes of elements are counted separately, on the heap." }),
        S(12, [f("main", [v("a", "[i32; 4]", "dropped"), v("b", "[i32; 4]", "dropped"), v("v", "Vec<i32>", "moved", "moved → w"), v("w", "Vec<i32>", "dropped")])], [ARR_V("freed")],
          { n: "Dropping `w` frees the heap buffer. The arrays need no cleanup: their bytes vanish with the frame." }),
      ],
    },
    {
      id: "oob", name: "Out of bounds",
      code: `fn main() {
    let a = [10, 20, 30, 40];
    let v = vec![1, 2, 3, 4];
    let i = v.len();
    println!("get({i}): {:?}", a.get(i));
    println!("a[{i}] = {}", a[i]);
}`,
      err: {
        kind: "panic", lines: [6],
        text: `thread 'main' panicked at src/main.rs:6:29:
index out of bounds: the len is 4 but the index is 4
note: run with \`RUST_BACKTRACE=1\` environment variable to display a backtrace`,
      },
      steps: [
        S(2, [f("main", [v("a", "[i32; 4]", "val", "10 | 20 | 30 | 40")])], []),
        S(4, [f("main", [v("a", "[i32; 4]", "val", "10 | 20 | 30 | 40"), v("v", "Vec<i32>", "own", "ptr · len 4 · cap 4", "h1"), v("i", "usize", "val", "4")])], [hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4")],
          { n: "`i` comes from `v.len()`, a value computed at runtime. The valid indexes of `a` are 0 to 3." }),
        S(5, [f("main", [v("a", "[i32; 4]", "val", "10 | 20 | 30 | 40"), v("v", "Vec<i32>", "own", "ptr · len 4 · cap 4", "h1"), v("i", "usize", "val", "4")])], [hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4")],
          { o: "get(4): None", n: "`get` checks the bound and returns an `Option`. Index 4 is past the end, so it gives `None` instead of crashing." }),
        S(6, [f("main", [v("a", "[i32; 4]", "bad", "10 | 20 | 30 | 40"), v("v", "Vec<i32>", "own", "ptr · len 4 · cap 4", "h1"), v("i", "usize", "bad", "4")])], [hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4")],
          { n: "`a[i]` checks the bound too, but it has no `None` to return. `4 >= 4`, so it panics rather than read past the array." }),
        S(6, [f("main", [v("a", "[i32; 4]", "dropped"), v("v", "Vec<i32>", "dropped"), v("i", "usize", "dropped")], { st: "killed" })], [hp("h1", "[i32; 4]", "[1, 2, 3, 4]", "len 4 · cap 4", "freed")],
          { n: "The panic unwinds `main`: `v`'s buffer is freed and the process exits with code 101. With a constant index like `a[4]`, rustc would reject the program at compile time instead." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ loop-labels */
const LL_G = () => v("grid", "[[i32; 3]; 3]", "val", "1 0 9 | 4 7 2 | 7 3 5");
const LL_M = (checked, found, extra = []) => f("main", [LL_G(), v("target", "i32", "val", "7"), v("checked", "i32", "val", checked), v("found", "Option<(usize, usize)>", "val", found), ...extra]);
const LL_ROW = (r, row) => [v("r", "usize", "val", r), v("row", "&[i32; 3]", "ref", row, "@grid")];
const LL_T = (tries, roll, extra = []) => f("main", [LL_G(), v("target", "i32", "val", "7"), v("checked", "i32", "val", "3"), v("found", "Option<(usize, usize)>", "val", "Some((1, 1))"), v("tries", "i32", "val", tries), v("roll", "i32", roll === null ? "uninit" : "val", roll === null ? "not yet" : roll), ...extra]);
RF.lab({
  id: "loop-labels", cat: "basics", title: "loop, break values and labels",
  q: "Inside two nested `for` loops, the inner one runs `break;` when it finds the target. What happens next?",
  opts: ["Both loops stop", "Only the inner loop stops: the outer loop moves on to its next item", "It's a compile error: `break` needs a label inside nested loops"],
  ans: 1,
  why: "A plain `break` or `continue` always applies to the innermost loop. To leave the outer loop from inside the inner one, give the outer loop a label like `'rows:` and write `break 'rows;`.",
  key: "Label a loop with `'name:` and use `break 'name` / `continue 'name` to target it. Only `loop` can `break` with a value.",
  explain: `<p>A <b>label</b> is a name with a leading apostrophe, written before a loop: <code>'rows: for ...</code>. Inside it, <code>break 'rows;</code> leaves that loop from any depth, and <code>continue 'rows;</code> skips straight to its next iteration. Without a label, <code>break</code> and <code>continue</code> only affect the innermost loop.</p>
<p><code>loop</code> is an expression. <code>break x</code> ends it and makes <code>x</code> the value of the whole <code>loop</code>, so <code>let roll = loop { ... };</code> works. Every <code>break</code> in that loop must carry a value of the same type.</p>
<p><code>for</code> and <code>while</code> can't do this: they may finish without ever reaching a <code>break</code>, and then there would be no value. So they always evaluate to <code>()</code>, and <code>break value</code> inside them is error E0571. For a search, put the loops in a function and <code>return Some((r, c))</code>, or set an <code>Option</code> before breaking as the Works variant does.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      // audit: the inner row.iter() iterator still borrows the grid through row until the inner loop ends
      audit: { skip: ["borrow-after-last-use"] },
      code: `fn main() {
    let grid = [[1, 0, 9], [4, 7, 2], [7, 3, 5]];
    let target = 7;
    let mut checked = 0;
    let mut found = None;
    'rows: for (r, row) in grid.iter().enumerate() {
        for (c, &cell) in row.iter().enumerate() {
            if cell == 0 {
                continue 'rows;
            }
            checked += 1;
            if cell == target {
                found = Some((r, c));
                break 'rows;
            }
        }
    }
    println!("found {found:?} after {checked} cells");
    let mut tries = 0;
    let roll = loop {
        tries += 1;
        let x = tries * 3 % 10;
        if x > 5 {
            break x;
        }
    };
    println!("loop gave {roll} on try {tries}");
}`,
      steps: [
        S(2, [f("main", [LL_G()])], [],
          { n: "Nine `i32`s, 36 bytes, stored inline in `main`'s frame. A `0` in a row means the rest of that row is empty." }),
        S(5, [LL_M("0", "None")], [],
          { n: "`found` starts as `None`. It gets set only if the search succeeds." }),
        S(6, [LL_M("0", "None", LL_ROW("0", "[1, 0, 9]"))], [],
          { n: "The outer loop has the label `'rows`. `row` borrows the first row of `grid`." }),
        S(7, [LL_M("0", "None", [...LL_ROW("0", "[1, 0, 9]"), v("c", "usize", "val", "0"), v("cell", "i32", "val", "1")])], []),
        S(11, [LL_M("1", "None", [...LL_ROW("0", "[1, 0, 9]"), v("c", "usize", "val", "0"), v("cell", "i32", "val", "1")])], [],
          { n: "`1` isn't `0` and isn't the target. Count it and move on." }),
        S(7, [LL_M("1", "None", [...LL_ROW("0", "[1, 0, 9]"), v("c", "usize", "val", "1"), v("cell", "i32", "val", "0")])], []),
        S(9, [LL_M("1", "None", [...LL_ROW("0", "[1, 0, 9]"), v("c", "usize", "val", "1"), v("cell", "i32", "val", "0")])], [],
          { n: "A plain `continue` would only go on to `c = 2` and check the `9`. `continue 'rows` abandons the rest of this row and jumps to the next `r`." }),
        S(6, [LL_M("1", "None", LL_ROW("1", "[4, 7, 2]"))], [],
          { n: "Next row. The inner loop starts over at `c = 0`. The `9` was never checked." }),
        S(7, [LL_M("1", "None", [...LL_ROW("1", "[4, 7, 2]"), v("c", "usize", "val", "0"), v("cell", "i32", "val", "4")])], []),
        S(11, [LL_M("2", "None", [...LL_ROW("1", "[4, 7, 2]"), v("c", "usize", "val", "0"), v("cell", "i32", "val", "4")])], []),
        S(7, [LL_M("2", "None", [...LL_ROW("1", "[4, 7, 2]"), v("c", "usize", "val", "1"), v("cell", "i32", "val", "7")])], []),
        S(11, [LL_M("3", "None", [...LL_ROW("1", "[4, 7, 2]"), v("c", "usize", "val", "1"), v("cell", "i32", "val", "7")])], []),
        S(13, [LL_M("3", "Some((1, 1))", [...LL_ROW("1", "[4, 7, 2]"), v("c", "usize", "val", "1"), v("cell", "i32", "val", "7")])], [],
          { n: "Found it at row 1, column 1. Record the position before leaving." }),
        S(14, [LL_M("3", "Some((1, 1))", [...LL_ROW("1", "[4, 7, 2]"), v("c", "usize", "val", "1"), v("cell", "i32", "val", "7")])], [],
          { n: "`break 'rows` leaves both loops at once. A plain `break` would only end the inner loop: the outer one would go on to row 2, find another `7` and overwrite `found` with `Some((2, 0))`." }),
        S(18, [LL_M("3", "Some((1, 1))")], [],
          { o: "found Some((1, 1)) after 3 cells", n: "`r`, `row`, `c` and `cell` belonged to the loops and are gone. Row 2 was never visited." }),
        S(19, [LL_T("0", null)], []),
        S(20, [LL_T("0", null)], [],
          { n: "`loop` is an expression. Whatever a `break` inside it carries becomes the value assigned to `roll`." }),
        S(21, [LL_T("1", null)], []),
        S(22, [LL_T("1", null, [v("x", "i32", "val", "3")])], []),
        S(23, [LL_T("1", null, [v("x", "i32", "val", "3")])], [],
          { n: "`3 > 5` is false. No `break`, so the loop goes around again." }),
        S(21, [LL_T("2", null)], []),
        S(22, [LL_T("2", null, [v("x", "i32", "val", "6")])], []),
        S(24, [LL_T("2", null, [v("x", "i32", "val", "6")])], [],
          { n: "`break x` ends the loop and hands out `6`." }),
        S(26, [LL_T("2", "6")], [],
          { n: "The whole `loop { ... }` evaluated to `6`, so `roll = 6`. `roll` never needed `mut` or a placeholder value." }),
        S(27, [LL_T("2", "6")], [], { o: "loop gave 6 on try 2" }),
      ],
    },
    {
      id: "for-break-value", name: "break value in for",
      code: `fn main() {
    let grid = [[1, 0, 9], [4, 7, 2], [7, 3, 5]];
    let target = 7;
    let found = 'rows: for (r, row) in grid.iter().enumerate() {
        for (c, &cell) in row.iter().enumerate() {
            if cell == target {
                break 'rows (r, c);
            }
        }
    };
    println!("found {found:?}");
}`,
      err: {
        kind: "compile", lines: [7],
        text: `error[E0571]: \`break\` with value from a \`for\` loop
 --> src/main.rs:7:17
  |
4 |     let found = 'rows: for (r, row) in grid.iter().enumerate() {
  |                 ---------------------------------------------- you can't \`break\` with a value in a \`for\` loop
...
7 |                 break 'rows (r, c);
  |                 ^^^^^^^^^^^^^^^^^^ can only break with a value inside \`loop\` or breakable block`,
      },
      steps: [
        S(4, [f("main", [LL_G(), v("target", "i32", "val", "7"), v("found", "?", "uninit", "value of a for loop")])], [],
          { n: "This tries to use the `for` loop as an expression that produces the position." }),
        S(7, [f("main", [LL_G(), v("target", "i32", "val", "7"), v("found", "?", "bad", "no value if 7 is missing"), v("r", "usize", "val", "1"), v("c", "usize", "val", "1")])], [],
          { n: "If the grid had no `7`, the `for` loop would just run out of items and never reach this `break`. Then `found` would have no value. So a `for` loop always evaluates to `()`, and rustc rejects `break` with a value inside it. Use `loop`, or a function that returns `Option<(usize, usize)>`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ tuples-destructuring */
const TD_S = (s = "live", val = '"Ada"') => hp("h1", "heap bytes", val, "len 3 · cap 3", s);
const TD_P = () => v("p", "Point", "val", "x 3 · y -4 · z 9");
const TD_XY = () => [v("x", "i32", "val", "3"), v("y", "i32", "val", "-4")];
const TD_BASE = () => [v("tens", "i32", "val", "4"), v("ones", "i32", "val", "7"), TD_P(), ...TD_XY()];
RF.lab({
  id: "tuples-destructuring", cat: "basics", title: "Tuples and destructuring: let, function parameters and structs",
  q: "`pair` is `(String::from(\"Ada\"), 36)`. After `let (_, age) = pair;`, can you still print the whole `pair`?",
  opts: ["No: `pair` was moved into the pattern", "Yes: `_` binds nothing, so the `String` stays in `pair`", "Only `pair.1`: the `String` was dropped by `_`"],
  ans: 1,
  why: "A pattern only moves the parts it binds to a name. `_` is not a variable: it matches anything and binds nothing, so the `String` never leaves `pair`. `age` gets a copy of the `i32`. Writing `let (name, _) = pair;` instead moves the `String` out.",
  key: "Destructuring moves exactly the fields you bind. `Copy` fields are copied, other fields move out and leave the original partly moved.",
  explain: `<p>A pattern on the left of <code>let</code> takes a value apart: <code>let (a, b) = pair;</code> for a tuple, <code>let Point { x, y, .. } = p;</code> for a struct. <code>_</code> skips one part and <code>..</code> skips the rest. A function can return several values as one tuple, and the caller splits it with a pattern.</p>
<p>Function parameters are patterns too. <code>fn dist(&amp;(x, y): &amp;(i32, i32))</code> takes a reference to a tuple and, in the parameter itself, matches the <code>&amp;</code> and the tuple, so the body gets two plain <code>i32</code>s.</p>
<p>Each bound part is copied or moved on its own. In <code>(String, i32)</code>, binding the <code>i32</code> copies it, and binding the <code>String</code> moves it out. After that the tuple is <b>partially moved</b>: you can still use <code>pair.1</code>, but not <code>pair</code> as a whole or <code>pair.0</code>. To keep the tuple intact, destructure a reference: <code>let (name, age) = &amp;pair;</code> gives <code>name: &amp;String</code>. <b>Moving out of structs and Options</b> covers the same rule for struct fields.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `struct Point {
    x: i32,
    y: i32,
    z: i32,
}

fn split(n: i32) -> (i32, i32) {
    (n / 10, n % 10)
}

fn dist(&(x, y): &(i32, i32)) -> i32 {
    x.abs() + y.abs()
}

fn main() {
    let (tens, ones) = split(47);
    println!("tens {tens}, ones {ones}");
    let p = Point { x: 3, y: -4, z: 9 };
    let Point { x, y, .. } = p;
    println!("x {x}, y {y}, p.z {}", p.z);
    println!("dist {}", dist(&(x, y)));
    let pair = (String::from("Ada"), 36);
    let (_, age) = pair;
    println!("age {age}, pair {pair:?}");
    let (name, _) = pair;
    println!("{name}, pair.1 {}", pair.1);
}`,
      steps: [
        S(8, [f("split", [v("n", "i32", "val", "47")]), f("main", [v("tens", "i32", "uninit"), v("ones", "i32", "uninit")])], [],
          { n: "A function returns one value, but that value can be a tuple. `(4, 7)` is 8 bytes on the stack, no heap." }),
        S(16, [f("main", [v("tens", "i32", "val", "4"), v("ones", "i32", "val", "7")])], [],
          { n: "The pattern `(tens, ones)` splits the returned tuple into two variables in one step." }),
        S(17, [f("main", [v("tens", "i32", "val", "4"), v("ones", "i32", "val", "7")])], [], { o: "tens 4, ones 7" }),
        S(18, [f("main", [v("tens", "i32", "val", "4"), v("ones", "i32", "val", "7"), TD_P()])], []),
        S(19, [f("main", TD_BASE())], [],
          { n: "Struct pattern: `x` and `y` take the fields of the same names, and `..` ignores `z`. All fields are `i32`, so they are copied and `p` stays whole." }),
        S(20, [f("main", TD_BASE())], [], { o: "x 3, y -4, p.z 9" }),
        S(12, [f("dist", [v("x", "i32", "val", "3"), v("y", "i32", "val", "-4")]), f("main", TD_BASE())], [],
          { n: "`dist` receives `&(3, -4)`. The parameter pattern `&(x, y)` matches the reference and then the tuple, so the body sees two `i32`s, copied out." }),
        S(21, [f("main", TD_BASE())], [], { o: "dist 7" }),
        S(22, [f("main", [...TD_BASE(), v("pair", "(String, i32)", "own", ".0 ptr · .1 36", "h1")])], [TD_S()],
          { n: "Now a tuple with one heap-owning part. `.0` is a `String` (pointer, length, capacity), `.1` is a plain `i32`." }),
        S(23, [f("main", [...TD_BASE(), v("pair", "(String, i32)", "own", ".0 ptr · .1 36", "h1"), v("age", "i32", "val", "36")])], [TD_S()],
          { n: "`_` binds nothing, so the `String` doesn't move. Only `36` is copied into `age`." }),
        S(24, [f("main", [...TD_BASE(), v("pair", "(String, i32)", "own", ".0 ptr · .1 36", "h1"), v("age", "i32", "val", "36")])], [TD_S()],
          { o: "age 36, pair (\"Ada\", 36)", n: "`pair` is still whole, so printing all of it is fine." }),
        S(25, [f("main", [...TD_BASE(), v("pair", "(String, i32)", "moved", ".0 moved → name · .1 36"), v("age", "i32", "val", "36"), v("name", "String", "own", "ptr · len 3 · cap 3", "h1")])], [TD_S()],
          { n: "Binding `name` moves the `String` out: its pointer, length and capacity are copied into `name`, and `pair.0` counts as moved. `pair` is now **partially moved**." }),
        S(26, [f("main", [...TD_BASE(), v("pair", "(String, i32)", "moved", ".0 moved → name · .1 36"), v("age", "i32", "val", "36"), v("name", "String", "own", "ptr · len 3 · cap 3", "h1")])], [TD_S()],
          { o: "Ada, pair.1 36", n: "`pair.1` was never moved, so reading it is allowed. Using `pair` as a whole, or `pair.0`, is not." }),
        S(27, [f("main", [...TD_BASE().map((x) => v(x.n, x.t, "dropped")), v("pair", "(String, i32)", "dropped"), v("age", "i32", "dropped"), v("name", "String", "dropped")])], [TD_S("freed")],
          { n: "`name` frees the `String`. `pair` drops only what it still owns, an `i32`, which needs no cleanup. The heap buffer is freed exactly once." }),
      ],
    },
    {
      id: "partial", name: "Use after partial move",
      code: `fn describe(p: (String, i32)) -> String {
    format!("{} ({})", p.0, p.1)
}

fn main() {
    let pair = (String::from("Ada"), 36);
    let (name, age) = pair;
    println!("{name} is {age}");
    println!("{}", describe(pair));
}`,
      err: {
        kind: "compile", lines: [9],
        text: `error[E0382]: use of partially moved value: \`pair\`
 --> src/main.rs:9:29
  |
7 |     let (name, age) = pair;
  |          ---- value partially moved here
8 |     println!("{name} is {age}");
9 |     println!("{}", describe(pair));
  |                             ^^^^ value used here after partial move
  |
  = note: partial move occurs because \`pair.0\` has type \`String\`, which does not implement the \`Copy\` trait`,
      },
      steps: [
        S(6, [f("main", [v("pair", "(String, i32)", "own", ".0 ptr · .1 36", "h1")])], [TD_S()]),
        S(7, [f("main", [v("pair", "(String, i32)", "moved", ".0 moved → name · .1 36"), v("name", "String", "own", "ptr · len 3 · cap 3", "h1"), v("age", "i32", "val", "36")])], [TD_S()],
          { n: "`name` takes the `String`, `age` copies the `i32`. `pair.0` is now moved." }),
        S(9, [f("main", [v("pair", "(String, i32)", "bad", ".0 missing · .1 36"), v("name", "String", "own", "ptr · len 3 · cap 3", "h1"), v("age", "i32", "val", "36")])], [TD_S()],
          { n: "`describe` wants the whole tuple by value, but `pair.0` already belongs to `name`. Two owners of one heap buffer would mean a double free, so rustc rejects it. Fixes: `let (name, age) = &pair;` to borrow, or call `describe((name, age))` to rebuild the tuple." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ ranges */
const rgVec = (n, id) => v(n, "Vec<i32>", "own", null, id);
const rgA = () => rgVec("a", "h1");
const rgB = () => rgVec("b", "h2");
const rgSt = () => rgVec("steps", "h3");
const rgDn = () => rgVec("down", "h4");
const rgV = () => rgVec("v", "h5");
const rgH = {
  a: hp("h1", "[i32; 5]", "[0, 1, 2, 3, 4]", "len 5 · 5 excluded"),
  b: hp("h2", "[i32; 6]", "[0, 1, 2, 3, 4, 5]", "len 6 · 5 included"),
  st: hp("h3", "[i32; 4]", "[0, 3, 6, 9]", "len 4"),
  dn: hp("h4", "[i32; 5]", "[4, 3, 2, 1, 0]", "len 5"),
  v: hp("h5", "[i32; 5]", "[10, 20, 30, 40, 50]", "len 5"),
  s: hp("h6", "heap bytes", '"hello"', "len 5 · cap 5"),
};
const rgSl = (over = false) => over
  ? [v("mid", "&[i32]", "end", "borrow over"), v("head", "&[i32]", "end", "borrow over"), v("tail", "&[i32]", "end", "borrow over")]
  : [v("mid", "&[i32]", "ref", "ptr +1 · len 2", "h5"), v("head", "&[i32]", "ref", "ptr +0 · len 2", "h5"), v("tail", "&[i32]", "ref", "ptr +3 · len 2", "h5")];

RF.lab({
  id: "ranges", cat: "basics", title: "Ranges: .., ..=, rev and step_by",
  q: "What does `(0..5).collect::<Vec<i32>>()` contain?",
  opts: ["`[0, 1, 2, 3, 4, 5]`", "`[0, 1, 2, 3, 4]`", "`[1, 2, 3, 4, 5]`"],
  ans: 1,
  why: "`a..b` is half-open: it starts at `a` and stops *before* `b`. So `0..5` yields 5 numbers, 0 to 4. To include the end, write `0..=5`. The half-open form fits indexing: `0..v.len()` covers every valid index and `&v[1..3]` has `3 - 1 = 2` elements.",
  key: "`a..b` excludes `b`, `a..=b` includes it. A range never counts down: use `.rev()`. A slice range with start > end panics.",
  explain: `<p>A range is a small value on the stack, not a list: <code>1..3</code> is <code>Range { start: 1, end: 3 }</code>, 8 bytes for two <code>i32</code>s. It produces numbers only when you iterate it, so <code>0..1_000_000</code> costs nothing until you loop.</p>
<ul><li><code>a..b</code> excludes <code>b</code>; <code>a..=b</code> includes it.</li><li><code>.step_by(3)</code> takes every third value; <code>.rev()</code> walks backwards from the last value, so <code>(0..5).rev()</code> starts at 4, not 5.</li><li>As slice indices: <code>&amp;v[1..3]</code>, <code>&amp;v[..2]</code> (from the start), <code>&amp;v[3..]</code> (to the end). The slice is a pointer plus a length into the same buffer: nothing is copied.</li><li><code>(1..3).contains(&amp;3)</code> is <code>false</code>, <code>(1..=3).contains(&amp;3)</code> is <code>true</code>.</li></ul>
<p>The <b>Backwards</b> variant shows the trap: a range never counts down. <code>for i in 3..1</code> is an empty range and silently runs zero times, but slicing <code>&amp;v[3..1]</code> panics. Write <code>(1..3).rev()</code> to count down, or sort the bounds first.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let a: Vec<i32> = (0..5).collect();
    let b: Vec<i32> = (0..=5).collect();
    println!("0..5 = {a:?}, 0..=5 = {b:?}");
    let steps: Vec<i32> = (0..10).step_by(3).collect();
    let down: Vec<i32> = (0..5).rev().collect();
    println!("step_by(3) = {steps:?}, rev = {down:?}");
    let v = vec![10, 20, 30, 40, 50];
    let mid = &v[1..3];
    let head = &v[..2];
    let tail = &v[3..];
    println!("{mid:?} {head:?} {tail:?}");
    let s = String::from("hello");
    println!("{}", &s[..2]);
    let r = 1..3;
    println!("1..3 has 3: {}, 1..=3 has 3: {}", r.contains(&3), (1..=3).contains(&3));
}`,
      steps: [
        S(2, [f("main", [rgA()])], [rgH.a],
          { n: "`0..5` is a `Range { start: 0, end: 5 }` on the stack. `collect` pulls numbers from it until it reaches `end`, which is never produced: 0 to 4." }),
        S(3, [f("main", [rgA(), rgB()])], [rgH.a, rgH.b],
          { n: "`0..=5` is a `RangeInclusive`: the end is part of it. Six numbers." }),
        S(4, [f("main", [rgA(), rgB()])], [rgH.a, rgH.b], { o: "0..5 = [0, 1, 2, 3, 4], 0..=5 = [0, 1, 2, 3, 4, 5]" }),
        S(5, [f("main", [rgA(), rgB(), rgSt()])], [rgH.a, rgH.b, rgH.st],
          { n: "`step_by(3)` yields the first value, then skips 2 each time: 0, 3, 6, 9. The next would be 12, past the end." }),
        S(6, [f("main", [rgA(), rgB(), rgSt(), rgDn()])], [rgH.a, rgH.b, rgH.st, rgH.dn],
          { n: "`.rev()` walks the same numbers backwards. It starts at 4, the last value the range yields, not at 5." }),
        S(7, [f("main", [rgA(), rgB(), rgSt(), rgDn()])], [rgH.a, rgH.b, rgH.st, rgH.dn], { o: "step_by(3) = [0, 3, 6, 9], rev = [4, 3, 2, 1, 0]" }),
        S(8, [f("main", [rgA(), rgB(), rgSt(), rgDn(), rgV()])], [rgH.a, rgH.b, rgH.st, rgH.dn, rgH.v]),
        S(9, [f("main", [rgA(), rgB(), rgSt(), rgDn(), rgV(), rgSl()[0]])], [rgH.a, rgH.b, rgH.st, rgH.dn, rgH.v],
          { n: "`&v[1..3]` is indices 1 and 2: `3 - 1 = 2` elements. The slice is a pointer to element 1 plus a length of 2, pointing into `v`'s buffer." }),
        S(11, [f("main", [rgA(), rgB(), rgSt(), rgDn(), rgV(), ...rgSl()])], [rgH.a, rgH.b, rgH.st, rgH.dn, rgH.v],
          { n: "Leave out a bound to mean \"from the start\" (`..2`) or \"to the end\" (`3..`). All three slices share the one buffer." }),
        S(12, [f("main", [rgA(), rgB(), rgSt(), rgDn(), rgV(), ...rgSl()])], [rgH.a, rgH.b, rgH.st, rgH.dn, rgH.v], { o: "[20, 30] [10, 20] [40, 50]" }),
        S(13, [f("main", [rgA(), rgB(), rgSt(), rgDn(), rgV(), ...rgSl(true), v("s", "String", "own", null, "h6")])], [rgH.a, rgH.b, rgH.st, rgH.dn, rgH.v, rgH.s],
          { n: "`mid`, `head` and `tail` are not used again, so their borrows of `v` ended after the `println!`." }),
        S(14, [f("main", [rgA(), rgB(), rgSt(), rgDn(), rgV(), ...rgSl(true), v("s", "String", "own", null, "h6")])], [rgH.a, rgH.b, rgH.st, rgH.dn, rgH.v, rgH.s],
          { o: "he", n: "On a string, the range counts bytes, not characters. Here every character is one byte, so `..2` is `\"he\"`." }),
        S(15, [f("main", [rgA(), rgB(), rgSt(), rgDn(), rgV(), ...rgSl(true), v("s", "String", "own", null, "h6"), v("r", "Range<i32>", "val", "Range { start: 1, end: 3 }")])], [rgH.a, rgH.b, rgH.st, rgH.dn, rgH.v, rgH.s],
          { n: "A range is an ordinary value you can store: two `i32`s on the stack, no heap." }),
        S(16, [f("main", [rgA(), rgB(), rgSt(), rgDn(), rgV(), ...rgSl(true), v("s", "String", "own", null, "h6"), v("r", "Range<i32>", "val", "Range { start: 1, end: 3 }")])], [rgH.a, rgH.b, rgH.st, rgH.dn, rgH.v, rgH.s],
          { o: "1..3 has 3: false, 1..=3 has 3: true", n: "`contains` follows the same rule as iteration: `1..3` stops before 3." }),
        S(17, [f("main", [v("a", "Vec<i32>", "dropped"), v("b", "Vec<i32>", "dropped"), v("steps", "Vec<i32>", "dropped"), v("down", "Vec<i32>", "dropped"), v("v", "Vec<i32>", "dropped"), v("s", "String", "dropped"), v("r", "Range<i32>", "dropped")])],
          Object.values(rgH).map((h) => ({ ...h, s: "freed" }))),
      ],
    },
    {
      id: "backwards", name: "Backwards range",
      code: `fn main() {
    let v = vec![10, 20, 30, 40, 50];
    let from = v.iter().position(|&x| x == 40).unwrap();
    let to = v.iter().position(|&x| x == 20).unwrap();
    println!("from {from} to {to}");
    let mut n = 0;
    for _ in from..to {
        n += 1;
    }
    println!("loop ran {n} times");
    let part = &v[from..to];
    println!("{part:?}");
}`,
      err: {
        kind: "panic", lines: [7, 11],
        text: `thread 'main' panicked at src/main.rs:11:18:
slice index starts at 3 but ends at 1
note: run with \`RUST_BACKTRACE=1\` environment variable to display a backtrace`,
      },
      steps: [
        S(2, [f("main", [rgV()])], [rgH.v]),
        S(4, [f("main", [rgV(), v("from", "usize", "val", "3"), v("to", "usize", "val", "1")])], [rgH.v],
          { n: "The bounds come from runtime searches: 40 is at index 3, 20 at index 1. So `from > to`." }),
        S(5, [f("main", [rgV(), v("from", "usize", "val", "3"), v("to", "usize", "val", "1")])], [rgH.v], { o: "from 3 to 1" }),
        S(7, [f("main", [rgV(), v("from", "usize", "val", "3"), v("to", "usize", "val", "1"), v("n", "i32", "val", "0")])], [rgH.v],
          { n: "`3..1` doesn't count down. It's an *empty* range: it stops as soon as `start >= end`, which is true immediately. No error, no warning." }),
        S(10, [f("main", [rgV(), v("from", "usize", "val", "3"), v("to", "usize", "val", "1"), v("n", "i32", "val", "0")])], [rgH.v],
          { o: "loop ran 0 times", n: "The loop body never ran. This is a silent bug: to count down, write `(to..from).rev()`." }),
        S(11, [f("main", [rgV(), v("from", "usize", "val", "3"), v("to", "usize", "val", "1"), v("n", "i32", "val", "0"), v("part", "&[i32]", "bad", "start 3 > end 1", "h5")])], [rgH.v],
          { n: "Slicing is stricter than looping. A slice needs `start <= end <= len`, and there's no sensible slice from 3 to 1, so indexing panics before `part` exists." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ modules-visibility */
const MV_MOD = `mod bank {
    pub struct Account {
        owner: String,
        balance: u64,
    }

    impl Account {
        pub fn new(owner: &str) -> Self {
            Account { owner: owner.to_string(), balance: 0 }
        }
        pub fn deposit(&mut self, amount: u64) {
            self.balance += amount;
        }
        pub fn withdraw(&mut self, amount: u64) -> Result<(), String> {
            if amount > self.balance {
                return Err(format!("{} has only {}", self.owner, self.balance));
            }
            self.balance -= amount;
            Ok(())
        }
        pub fn balance(&self) -> u64 {
            self.balance
        }
    }
}

use bank::Account;
`;
const mvAnn = (s = "live") => hp("h1", "heap bytes", '"ann"', "len 3 · cap 3", s);
const mvAcct = (bal, s = "own") => v("acct", "Account", s, `{ owner: ●, balance: ${bal} }`, "h1");
const mvMain = (bal, extra = []) => f("main", [mvAcct(bal), ...extra]);

RF.lab({
  id: "modules-visibility", cat: "basics", title: "Modules and privacy: pub, private fields and invariants",
  q: "`Account` is declared `pub struct Account` inside `mod bank`, with plain `owner` and `balance` fields. Can `main` build one with `Account { owner: String::from(\"ann\"), balance: 1_000_000 }`?",
  opts: ["Yes: the struct is `pub`, so its fields are public too", "No: the fields are private, so only code inside `mod bank` can name them", "Yes, but `withdraw` will panic later because the balance was never deposited"],
  ans: 1,
  why: "`pub` on a struct makes the type's *name* usable outside the module. Each field has its own visibility, and the default is private. A private field can only be named by code in the module that declares it (and its child modules), so `main` can't write `owner:` or `balance:` in a struct literal. rustc rejects it with E0451.",
  key: "Items and fields are private by default, privacy is per module and checked at compile time, and private fields are how a type keeps its own invariants.",
  explain: `<p>Privacy in Rust is about <b>modules</b>, not types. Everything inside <code>mod bank</code> can see <code>owner</code> and <code>balance</code>: that's why <code>new</code> can use a struct literal and <code>withdraw</code> can read <code>self.owner</code>. Code outside the module, like <code>main</code>, sees only what is marked <code>pub</code>: the type name and the four methods.</p>
<ul><li><code>pub struct Account</code> exports the name, not the fields. A field is public only if it says <code>pub owner: String</code>.</li><li>Building the struct with a literal needs every field, so one private field is enough to block it (E0451). Reading or writing <code>acct.balance</code> from outside is E0616.</li><li>The only way to get an <code>Account</code> outside <code>bank</code> is <code>Account::new</code>, and the only way to change <code>balance</code> is <code>deposit</code> or <code>withdraw</code>. So "balance only changes through these checks" is guaranteed by the compiler, not by convention.</li></ul>
<p>Modules don't exist at runtime. The Memory view shows the same <code>Account</code> on <code>main</code>'s stack and the same <code>"ann"</code> buffer on the heap as any other struct: there is no access check, no wrapper and no extra byte. The privacy check happened before the program was built and costs nothing while it runs.</p>
<p>Compare <b>self, &amp;self and &amp;mut self</b>, which looks at what each method receiver does with ownership. Here the methods are the same kind; the point is who is allowed to call them and who is allowed to touch the fields.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: MV_MOD + `
fn main() {
    let mut acct = Account::new("ann");
    acct.deposit(50);
    if let Err(e) = acct.withdraw(80) {
        println!("refused: {e}");
    }
    acct.withdraw(30).unwrap();
    println!("balance {}", acct.balance());
}`,
      steps: [
        S(9, [f("Account::new", [v("owner", "&str", "ref", '"ann" (static)')]), f("main", [v("acct", "Account", "uninit")])], [mvAnn()],
          { n: "`main` can't build an `Account` itself, so it calls `new`. Inside `mod bank` the fields are visible, and the struct literal is fine. `to_string` copies the 3 bytes into a fresh heap buffer." }),
        S(30, [mvMain(0)], [mvAnn()],
          { n: "`acct` is an ordinary struct on `main`'s stack: a `String` (pointer, len, cap) and a `u64`. Nothing at runtime records that its fields are private." }),
        S(12, [f("Account::deposit", [v("self", "&mut Account", "mut", null, "@main.acct"), v("amount", "u64", "val", "50")]), mvMain(50)], [mvAnn()],
          { n: "`deposit` is `pub`, so `main` may call it. The method body lives in `mod bank`, so it may write `self.balance`. Balance: 0 + 50 = 50." }),
        S(16, [f("Account::withdraw", [v("self", "&mut Account", "mut", null, "@main.acct"), v("amount", "u64", "val", "80")]), mvMain(50)],
          [mvAnn(), hp("h2", "heap bytes", '"ann has only 50"', "len 15")],
          { n: "80 > 50, so `withdraw` refuses and returns an error message. This is the invariant: `balance` never goes below 0, because every change passes through a check like this one." }),
        S(33, [mvMain(50, [v("e", "String", "own", null, "h2")])], [mvAnn(), hp("h2", "heap bytes", '"ann has only 50"', "len 15")],
          { o: "refused: ann has only 50", n: "The balance is still 50. `main` has no other way to change it." }),
        S(34, [mvMain(50, [v("e", "String", "dropped")])], [mvAnn(), hp("h2", "heap bytes", '"ann has only 50"', "len 15", "freed")],
          { n: "`e` goes out of scope at the end of the `if let`, and its buffer is freed." }),
        S(18, [f("Account::withdraw", [v("self", "&mut Account", "mut", null, "@main.acct"), v("amount", "u64", "val", "30")]), mvMain(20)], [mvAnn()],
          { n: "30 ≤ 50, so the subtraction is safe: 50 − 30 = 20. `Ok(())` comes back and `unwrap` passes." }),
        S(22, [f("Account::balance", [v("self", "&Account", "ref", null, "@main.acct")]), mvMain(20)], [mvAnn()],
          { n: "Outside code reads the balance through a `pub` getter, which hands out a copy of the `u64`. It can look but not write." }),
        S(36, [mvMain(20)], [mvAnn()], { o: "balance 20" }),
        S(37, [f("main", [mvAcct(20, "dropped")])], [mvAnn("freed")],
          { n: "`acct` is dropped like any struct: its `String` frees the `\"ann\"` buffer." }),
      ],
    },
    {
      id: "broken", name: "Struct literal",
      code: MV_MOD + `
fn main() {
    let mut acct = Account { owner: String::from("ann"), balance: 1_000_000 };
    acct.deposit(50);
    if let Err(e) = acct.withdraw(80) {
        println!("refused: {e}");
    }
    acct.withdraw(30).unwrap();
    println!("balance {}", acct.balance());
}`,
      err: {
        kind: "compile", lines: [30],
        text: `error[E0451]: fields \`owner\` and \`balance\` of struct \`Account\` are private
  --> src/main.rs:30:30
   |
30 |     let mut acct = Account { owner: String::from("ann"), balance: 1_000_000 };
   |                              ^^^^^ private field         ^^^^^^^ private field`,
      },
      steps: [
        S(30, [f("main", [mvAcct(1000000, "bad")])], [mvAnn()],
          { n: "If this compiled, `main` would have an account holding 1,000,000 that no `deposit` ever produced. rustc reports both private fields in one E0451 error, pointing at each name." }),
        S(31, [f("main", [mvAcct(1000000, "bad")])], [mvAnn()],
          { n: "The methods would then trust a balance they never checked. Because `bank` keeps the fields private, the only constructor is `Account::new`, which starts at 0." }),
      ],
    },
    {
      id: "assign", name: "Write the field",
      code: MV_MOD + `
fn main() {
    let mut acct = Account::new("ann");
    acct.balance = 1_000_000;
    if let Err(e) = acct.withdraw(80) {
        println!("refused: {e}");
    }
    acct.withdraw(30).unwrap();
    println!("balance {}", acct.balance());
}`,
      err: {
        kind: "compile", lines: [31],
        text: `error[E0616]: field \`balance\` of struct \`Account\` is private
  --> src/main.rs:31:10
   |
31 |     acct.balance = 1_000_000;
   |          ^^^^^^^ private field`,
      },
      steps: [
        S(30, [mvMain(0)], [mvAnn()],
          { n: "Building the account through `new` is fine: it's `pub`, and it sets the fields from inside the module." }),
        S(31, [f("main", [mvAcct(1000000, "bad")])], [mvAnn()],
          { n: "`acct` is `mut`, but `mut` only says the variable may change. It doesn't grant access to private fields. Assigning `acct.balance` from `main` is E0616, and so is reading it: use the `balance()` method instead." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ sets-btreemap */
const sbText = v("text", "&str", "ref", '"pear fig apple fig"');
const sbMap = (val, to, s = "own") => v("counts", "BTreeMap<&str, i32>", s, val, to);
const sbNode = (val, meta, s = "live") => hp("h1", "B-tree node", val, meta, s);
const sbFull = (s) => sbNode("[apple: 1, fig: 2, pear: 1]", "3 entries · kept in key order", s);
const sbSet = (val, to, s = "own") => v("seen", "HashSet<i32>", s, val, to);
const sbTable = (val, meta, s = "live") => hp("h2", "hash table", val, meta, s);
const sbT2 = () => sbTable("{3, 1} in hash order", "2 entries · order not specified");
RF.lab({
  id: "sets-btreemap", cat: "basics", title: "HashSet, BTreeMap and iteration order",
  q: "You count words into a `BTreeMap` and loop over it with `for (w, n) in &counts`. In what order do the words come out?",
  opts: ["In the order they were first inserted", "In sorted key order, the same on every run", "In an order that can change from run to run"],
  ans: 1,
  why: "A `BTreeMap` keeps its keys sorted inside the tree, using the key's `Ord`. Iterating walks the tree from the smallest key to the largest, so the order is always sorted. A `HashMap` or `HashSet` is the one whose order can change between runs.",
  key: "`HashMap`/`HashSet` iterate in an unspecified order that changes between runs. `BTreeMap`/`BTreeSet` always iterate in sorted key order.",
  explain: `<p>A <code>HashMap</code> or <code>HashSet</code> places each key by its hash. The default hasher, <code>RandomState</code>, is seeded randomly for every program run (it makes hash-flooding attacks harder), so the iteration order is <b>unspecified</b> and really does change from run to run. Never print or test against it.</p>
<p>A <code>BTreeMap</code> or <code>BTreeSet</code> stores keys in a sorted tree. Lookups are O(log n) rather than O(1) on average, but iteration is always in key order, and you get range queries like <code>map.range("b".."g")</code>. The keys need <code>Ord</code> instead of <code>Hash + Eq</code>.</p>
<ul><li>A <code>HashSet</code> is the tool for membership and de-duplication: <code>insert</code> returns <code>true</code> if the value was new and <code>false</code> if it was already there.</li><li>Both kinds allocate on the first insert, not in <code>new()</code>.</li><li>If you already have a <code>HashMap</code>, collect the keys into a <code>Vec</code> and sort it before printing, as in <b>HashMap and the entry API</b>.</li></ul>
<p>In the <b>Broken</b> variant, <code>Point</code> has no <code>Ord</code>, so a <code>BTreeMap</code> has no way to decide where it goes: E0277. Add <code>PartialOrd, Ord</code> to the derive (fields compare in order, see <b>derive(PartialOrd, Ord): fields compare in order</b>).</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::collections::{BTreeMap, HashSet};

fn main() {
    let text = "pear fig apple fig";
    let mut counts = BTreeMap::new();
    for w in text.split_whitespace() {
        *counts.entry(w).or_insert(0) += 1;
    }
    for (w, n) in &counts {
        println!("{w}: {n}");
    }
    let mut seen = HashSet::new();
    for id in [3, 1, 3] {
        let added = seen.insert(id);
        println!("insert {id}: {added}");
    }
    println!("unique: {}", seen.len());
    println!("has 1: {}", seen.contains(&1));
}`,
      steps: [
        S(4, [f("main", [sbText])], [],
          { n: "A string literal, stored in the program binary. `text` points at it." }),
        S(5, [f("main", [sbText, sbMap("empty · no allocation")])], [],
          { n: "`BTreeMap::new()` doesn't allocate. The key and value types come from the inserts below." }),
        S(7, [f("main", [sbText, sbMap("1 entry", "h1"), v("w", "&str", "ref", '"pear"')])], [sbNode("[pear: 1]", "1 entry · first insert allocated a node")],
          { n: "The first insert allocates a tree node on the heap. `\"pear\"` goes in with count 1." }),
        S(7, [f("main", [sbText, sbMap("2 entries", "h1"), v("w", "&str", "ref", '"fig"')])], [sbNode("[fig: 1, pear: 1]", "2 entries · kept in key order")],
          { n: "`\"fig\"` sorts before `\"pear\"`, so the tree puts it first. Keys are compared with `Ord`, not hashed." }),
        S(7, [f("main", [sbText, sbMap("3 entries", "h1"), v("w", "&str", "ref", '"apple"')])], [sbNode("[apple: 1, fig: 1, pear: 1]", "3 entries · kept in key order")],
          { n: "`\"apple\"` is inserted at the front. The insertion order (pear, fig, apple) is not remembered." }),
        S(7, [f("main", [sbText, sbMap("3 entries", "h1"), v("w", "&str", "ref", '"fig"')])], [sbFull()],
          { n: "`\"fig\"` is already there, so its count goes from 1 to 2." }),
        S(10, [f("main", [sbText, sbMap("3 entries", "h1"), v("w", "&&str", "ref", '"apple"', "h1"), v("n", "&i32", "ref", "1", "h1")])], [sbFull()],
          { o: "apple: 1", n: "Iterating `&counts` walks the tree from the smallest key. `w` and `n` borrow from the node." }),
        S(10, [f("main", [sbText, sbMap("3 entries", "h1"), v("w", "&&str", "ref", '"fig"', "h1"), v("n", "&i32", "ref", "2", "h1")])], [sbFull()],
          { o: "fig: 2" }),
        S(10, [f("main", [sbText, sbMap("3 entries", "h1"), v("w", "&&str", "ref", '"pear"', "h1"), v("n", "&i32", "ref", "1", "h1")])], [sbFull()],
          { o: "pear: 1", n: "Sorted order, on every run and every machine." }),
        S(12, [f("main", [sbText, sbMap("3 entries", "h1"), sbSet("empty · no allocation")])], [sbFull()],
          { n: "A `HashSet` is a `HashMap` with no values. Like the map, `new()` doesn't allocate." }),
        S(15, [f("main", [sbText, sbMap("3 entries", "h1"), sbSet("1 entry", "h2"), v("id", "i32", "val", "3"), v("added", "bool", "val", "true")])], [sbFull(), sbTable("{3}", "1 entry · first insert allocated the table")],
          { o: "insert 3: true", n: "3 was not in the set, so `insert` adds it and returns `true`. The first insert allocates the table." }),
        S(15, [f("main", [sbText, sbMap("3 entries", "h1"), sbSet("2 entries", "h2"), v("id", "i32", "val", "1"), v("added", "bool", "val", "true")])], [sbFull(), sbT2()],
          { o: "insert 1: true", n: "1 is new too. Where it lands in the table depends on its hash, and the hasher is seeded randomly for each run." }),
        S(15, [f("main", [sbText, sbMap("3 entries", "h1"), sbSet("2 entries", "h2"), v("id", "i32", "val", "3"), v("added", "bool", "val", "false")])], [sbFull(), sbT2()],
          { o: "insert 3: false", n: "3 is already there. `insert` leaves the set unchanged and returns `false`: that's how you spot duplicates." }),
        S(17, [f("main", [sbText, sbMap("3 entries", "h1"), sbSet("2 entries", "h2")])], [sbFull(), sbT2()],
          { o: "unique: 2", n: "Three inserts, two distinct values. The program prints counts and lookups, never the set's own order, so the output is the same on every run." }),
        S(18, [f("main", [sbText, sbMap("3 entries", "h1"), sbSet("2 entries", "h2")])], [sbFull(), sbT2()],
          { o: "has 1: true", n: "`contains` hashes 1 and checks one slot: O(1) on average." }),
        S(19, [f("main", [sbText, sbMap(undefined, undefined, "dropped"), sbSet(undefined, undefined, "dropped")])], [sbFull("freed"), sbTable("{3, 1} in hash order", "2 entries", "freed")],
          { n: "`seen` and `counts` are dropped in reverse order and free their heap memory." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `use std::collections::BTreeMap;

#[derive(Debug, PartialEq, Eq)]
struct Point {
    x: i32,
    y: i32,
}

fn main() {
    let mut names = BTreeMap::new();
    names.insert(Point { x: 2, y: 0 }, "east");
    println!("{} names", names.len());
}`,
      err: {
        kind: "compile", lines: [11],
        text: `error[E0277]: the trait bound \`Point: Ord\` is not satisfied
  --> src/main.rs:11:11
   |
11 |     names.insert(Point { x: 2, y: 0 }, "east");
   |           ^^^^^^ -------------------- \`Point\` doesn't satisfy the trait bound
   |           |
   |           the trait \`Ord\` is not implemented for \`Point\`
   |
help: consider annotating \`Point\` with \`#[derive(Ord)]\`
   |
 4 + #[derive(Ord)]
 5 | struct Point {
   |`,
      },
      steps: [
        S(10, [f("main", [v("names", "BTreeMap<Point, &str>", "own", "empty · no allocation")])], [],
          { n: "`BTreeMap::new()` has no bounds on the key type, so this line is fine on its own. The types are inferred from the insert." }),
        S(11, [f("main", [v("names", "BTreeMap<Point, &str>", "bad", "insert needs Point: Ord")])], [],
          { n: "`insert` is declared with `where K: Ord`: the tree must compare a new key with the keys already there to know where it goes. `Point` derives `PartialEq` and `Eq`, but not `Ord`, so rustc rejects the call (E0277)." }),
        S(12, [f("main", [v("names", "BTreeMap<Point, &str>", "bad", "never built")])], [],
          { n: "Fix: `#[derive(Debug, PartialEq, Eq, PartialOrd, Ord)]`. A `HashMap` would need `Hash` instead of `Ord`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ assert-macros */
const amItems = (s = "own") => v("items", "Vec<i32>", s, "ptr · len 3 · cap 3", "h1");
const amHeap = (s = "live") => hp("h1", "[i32]", "[4, 6, 9]", "len 3 · cap 3", s);
const amTotal = v("total", "i32", "val", "19");
RF.lab({
  id: "assert-macros", cat: "basics", title: "assert!, assert_eq! and debug_assert!",
  q: "`total` is 19. What happens at `assert_eq!(total, 20, \"sum of {items:?}\")`?",
  opts: ["It prints a warning and carries on", "It panics, printing your message plus `left: 19` and `right: 20`", "It returns `Err`, which `main` must handle"],
  ans: 1,
  why: "`assert_eq!` compares the two values with `==`. If they differ it panics. The panic message says `assertion `left == right` failed`, adds your formatted message, then prints both values with `Debug` on lines labelled `left` and `right`.",
  key: "`assert!` checks a condition, `assert_eq!`/`assert_ne!` also show both values. Both panic on failure, in every build. `debug_assert!` only runs in debug builds.",
  explain: `<p><code>assert!(cond)</code> panics if <code>cond</code> is <code>false</code>. You can add a message with the same syntax as <code>format!</code>: <code>assert!(total &lt; 100, "total {total} is too big")</code>. Asserts state what must be true at that point; if it isn't, there is a bug, and stopping is safer than carrying on with bad data.</p>
<p><code>assert_eq!(a, b)</code> and <code>assert_ne!(a, b)</code> compare with <code>==</code> and, on failure, print both values with <code>Debug</code>. So the types need <code>PartialEq</code> and <code>Debug</code>. Seeing <code>left: 19</code> next to <code>right: 20</code> usually tells you what went wrong without a debugger. They're also what you use in <code>#[test]</code> functions.</p>
<ul><li><code>assert!</code>, <code>assert_eq!</code> and <code>assert_ne!</code> always run, in debug and release builds.</li><li><code>debug_assert!</code>, <code>debug_assert_eq!</code> and <code>debug_assert_ne!</code> are compiled out when debug assertions are off (the default for <code>cargo build --release</code>). Use them for checks that are too slow to keep in production. The program here runs as a debug build, so its <code>debug_assert!</code> is checked.</li><li>A failed assert is a normal panic: the stack unwinds and values are dropped, as in <b>unwrap and expect</b>.</li></ul>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let items = vec![4, 6, 9];
    let total: i32 = items.iter().sum();
    println!("total {total}");
    assert!(total < 100, "total {total} is too big");
    assert_eq!(items.len(), 3);
    assert_ne!(items[0], items[1], "first two must differ");
    debug_assert!(items[0] <= items[1], "items must be sorted");
    println!("all checks passed");
}`,
      steps: [
        S(2, [f("main", [amItems()])], [amHeap()],
          { n: "`vec!` allocates three `i32`s on the heap." }),
        S(4, [f("main", [amItems(), amTotal])], [amHeap()],
          { o: "total 19", n: "4 + 6 + 9 = 19." }),
        S(5, [f("main", [amItems(), amTotal])], [amHeap()],
          { n: "`assert!` checks `19 < 100`. It's true, so nothing happens. The message after the comma is only formatted if the check fails." }),
        S(6, [f("main", [amItems(), amTotal])], [amHeap()],
          { n: "`assert_eq!` checks `items.len() == 3`. Both sides are 3, so it passes." }),
        S(7, [f("main", [amItems(), amTotal])], [amHeap()],
          { n: "`assert_ne!` checks that 4 and 6 are **not** equal. They differ, so it passes." }),
        S(8, [f("main", [amItems(), amTotal])], [amHeap()],
          { n: "`debug_assert!` checks `4 <= 6`. This is a debug build, so the check runs. In a release build this whole line would be compiled out." }),
        S(9, [f("main", [amItems(), amTotal])], [amHeap()],
          { o: "all checks passed" }),
        S(10, [f("main", [amItems("dropped"), v("total", "i32", "dropped")])], [amHeap("freed")],
          { n: "`main` returns and `items` frees its buffer." }),
      ],
    },
    {
      id: "panic", name: "Panics",
      code: `fn main() {
    let items = vec![4, 6, 9];
    let total: i32 = items.iter().sum();
    println!("total {total}");
    assert_eq!(total, 20, "sum of {items:?}");
    println!("all checks passed");
}`,
      err: {
        kind: "panic", lines: [5],
        text: `thread 'main' panicked at src/main.rs:5:5:
assertion \`left == right\` failed: sum of [4, 6, 9]
  left: 19
 right: 20
note: run with \`RUST_BACKTRACE=1\` environment variable to display a backtrace`,
      },
      steps: [
        S(2, [f("main", [amItems()])], [amHeap()]),
        S(4, [f("main", [amItems(), amTotal])], [amHeap()],
          { o: "total 19" }),
        S(5, [f("main", [amItems(), v("total", "i32", "bad", "19 ≠ 20")])], [amHeap()],
          { n: "`assert_eq!` compares 19 with 20. They differ, so it formats your message (`sum of [4, 6, 9]`) and panics. The panic shows `left: 19` and `right: 20`, so you can see both values." }),
        S(5, [f("main", [amItems("dropped"), v("total", "i32", "dropped")], { st: "killed" })], [amHeap("freed")],
          { n: "The panic unwinds `main`. `items` is dropped on the way out and its buffer is freed. Line 6 never runs, and the process exits with code 101." }),
      ],
    },
  ],
});
}
