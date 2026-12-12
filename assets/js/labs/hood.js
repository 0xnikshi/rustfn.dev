RF.category("hood", "Under the hood", "Sizes, layouts, pointers and state machines: what your types actually look like in memory.", "eye");


/* ------------------------------------------------------------------ layout and padding */
RF.lab({
  id: "layout-padding", cat: "hood", title: "Size, alignment and padding",
  q: "`Packet { a: u8, b: u32, c: u8 }` holds 6 bytes of data. What does `size_of::<Packet>()` print?",
  opts: ["6: the sum of the fields", "8: the fields are packed as `b a c` and rounded up to a multiple of 4", "12: one 4-byte slot per field"],
  ans: 1,
  why: "A `u32` must start at an address divisible by 4, so the struct has alignment 4 and its size must be a multiple of 4. Rust's default layout may reorder fields: putting `b` first and the two `u8`s after it needs 6 bytes, rounded up to 8. With `#[repr(C)]` the declared order is kept and the size grows to 12.",
  key: "Every type has an alignment. Padding keeps fields aligned, and Rust reorders fields to waste less of it unless you ask for `repr(C)`.",
  explain: `<p>Each type has an <b>alignment</b>: the addresses it may start at must be a multiple of it. <code>u8</code> has alignment 1, <code>u32</code> 4, <code>u64</code> 8. A struct's alignment is the largest of its fields', and its size is always a multiple of that alignment, so that every element of an array <code>[Packet; N]</code> stays aligned.</p>
<p>To keep fields aligned, the compiler inserts <b>padding</b>: unused bytes, shown as <code>··</code> in the Memory view. In declaration order, <code>a</code> takes 1 byte, then 3 bytes of padding so <code>b</code> starts at offset 4, then <code>c</code> at offset 8, then 3 more bytes to reach a multiple of 4. That's 12 bytes for 6 bytes of data.</p>
<p>The default layout, <code>repr(Rust)</code>, makes no promise about field order, so the compiler can sort fields to cut padding. Today it places <code>b</code> first and gets 8 bytes. Don't rely on the exact order: it can change between compiler versions.</p>
<p>Use <code>#[repr(C)]</code> when the layout must be fixed: passing structs to C (FFI), reading binary formats, or sharing memory with other programs. It keeps the declaration order and C's padding rules. If you write <code>repr(C)</code> structs, ordering fields from largest to smallest alignment avoids most of the padding by hand.</p>`,
  variants: [
    {
      id: "rust", name: "repr(Rust)",
      code: `use std::mem::{align_of, size_of};

struct Packet {
    a: u8,
    b: u32,
    c: u8,
}

fn main() {
    let p = Packet { a: 1, b: 2, c: 3 };
    println!("align: {}", align_of::<Packet>());
    println!("size: {}", size_of::<Packet>());
    println!("sum: {}", p.a as u32 + p.b + p.c as u32);
}`,
      steps: [
        S(10, [f("main", [v("p", "Packet", "val", "{ a: 1, b: 2, c: 3 }")])], [],
          { n: "`p` lives entirely on `main`'s stack. Its fields hold 1 + 4 + 1 = 6 bytes of data." }),
        S(11, [f("main", [v("p", "Packet", "val", "{ a: 1, b: 2, c: 3 }")])], [],
          { o: "align: 4", n: "A struct's alignment is the largest alignment of its fields. `b: u32` needs an address divisible by 4, so `Packet` does too." }),
        S(12, [f("main", [v("p", "Packet", "val", "b b b b a c ·· ··")])], [],
          { o: "size: 8", n: "The default layout lets rustc reorder fields. It puts `b` at offset 0, `a` at 4 and `c` at 5. That's 6 bytes, and the size must be a multiple of 4, so 2 bytes of padding make it 8." }),
        S(13, [f("main", [v("p", "Packet", "val", "b b b b a c ·· ··")])], [],
          { o: "sum: 6", n: "Field access doesn't care about the order in memory. The compiler knows each field's offset and reads it directly." }),
        S(14, [f("main", [v("p", "Packet", "dropped")])], [], { n: "`p` is popped off the stack. Nothing to free." }),
      ],
    },
    {
      id: "repr-c", name: "repr(C)",
      code: `use std::mem::{align_of, offset_of, size_of};

#[repr(C)]
struct Packet {
    a: u8,
    b: u32,
    c: u8,
}

fn main() {
    let p = Packet { a: 1, b: 2, c: 3 };
    println!("align: {}", align_of::<Packet>());
    println!("size: {}", size_of::<Packet>());
    println!("offsets: a {} b {} c {}", offset_of!(Packet, a), offset_of!(Packet, b), offset_of!(Packet, c));
    println!("sum: {}", p.a as u32 + p.b + p.c as u32);
}`,
      err: {
        kind: "note", lines: [3, 13],
        text: `note: same three fields, but 12 bytes instead of 8.
      #[repr(C)] keeps the declared order a, b, c, so 3 bytes of padding
      go after a (to align b) and 3 more after c (to round up to 4).`,
      },
      steps: [
        S(11, [f("main", [v("p", "Packet", "val", "{ a: 1, b: 2, c: 3 }")])], [],
          { n: "Same fields and values. `#[repr(C)]` tells rustc to lay them out the way a C compiler would." }),
        S(12, [f("main", [v("p", "Packet", "val", "{ a: 1, b: 2, c: 3 }")])], [],
          { o: "align: 4", n: "Alignment doesn't change: it still comes from `b: u32`." }),
        S(13, [f("main", [v("p", "Packet", "val", "a ·· ·· ·· b b b b c ·· ·· ··")])], [],
          { o: "size: 12", n: "No reordering allowed. `a` sits at offset 0, then 3 bytes of padding so `b` starts at 4, then `c` at 8, then 3 bytes to make the size a multiple of 4. Half the struct is padding." }),
        S(14, [f("main", [v("p", "Packet", "val", "a ·· ·· ·· b b b b c ·· ·· ··")])], [],
          { o: "offsets: a 0 b 4 c 8", n: "`offset_of!` confirms it. With `repr(C)` these offsets are guaranteed, which is what C code on the other side of an FFI call expects." }),
        S(15, [f("main", [v("p", "Packet", "val", "a ·· ·· ·· b b b b c ·· ·· ··")])], [], { o: "sum: 6" }),
        S(16, [f("main", [v("p", "Packet", "dropped")])], [], { n: "If you control the C side too, declaring `b` first would get this down to 8 bytes by hand." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ niche optimization */
RF.lab({
  id: "niche", cat: "hood", title: "Option<Box<T>> costs nothing",
  q: "`Box<i32>` is 8 bytes. How big is `Option<Box<i32>>`?",
  opts: ["8: `None` is stored as the null pointer", "9: 8 bytes of pointer plus a 1-byte tag", "16: a tag, padded to 8 bytes, plus the pointer"],
  ans: 0,
  why: "A `Box` is never null, so the all-zero bit pattern is a value the pointer can never hold. Rust uses that spare value, called a *niche*, to mean `None`. No separate tag is needed, so the `Option` is the same 8 bytes.",
  key: "If a type has bit patterns it can never hold, `Option` stores `None` in one of them and costs zero extra bytes.",
  explain: `<p>An enum normally needs a <b>tag</b> to say which variant it holds. For <code>Option&lt;u64&gt;</code> that's a tag byte, padded to 8 bytes for alignment, plus the 8-byte value: 16 bytes. Every one of the 2<sup>64</sup> bit patterns is a valid <code>u64</code>, so there's nowhere else to put the tag.</p>
<p>Some types have <b>niches</b>: bit patterns that are never valid values.</p>
<ul><li><code>Box&lt;T&gt;</code>, <code>&amp;T</code> and <code>&amp;mut T</code> are never null.</li><li><code>NonZero&lt;u64&gt;</code> (also spelled <code>NonZeroU64</code>) is never 0.</li><li><code>bool</code> only uses 0 and 1, and <code>char</code> leaves many values unused.</li></ul>
<p>For those, the compiler encodes <code>None</code> as the forbidden value, so <code>Option&lt;T&gt;</code> has the same size as <code>T</code>. For <code>Option&lt;Box&lt;T&gt;&gt;</code> and <code>Option&lt;&amp;T&gt;</code> this is guaranteed by the language, and it's what makes <code>Option&lt;&amp;T&gt;</code> the safe version of a nullable C pointer.</p>
<p>So you never pay for <code>Option</code> around a pointer. If you have a count or ID that can't be 0, <code>NonZero</code> gets you the same saving.</p>`,
  variants: [
    {
      id: "works", name: "Niche",
      code: `use std::mem::size_of;
use std::num::NonZero;

fn main() {
    let some: Option<Box<i32>> = Some(Box::new(7));
    let none: Option<Box<i32>> = None;
    println!("Box<i32>: {}", size_of::<Box<i32>>());
    println!("Option<Box<i32>>: {}", size_of::<Option<Box<i32>>>());
    println!("Option<&u8>: {}", size_of::<Option<&u8>>());
    println!("Option<NonZero<u64>>: {}", size_of::<Option<NonZero<u64>>>());
    println!("{:?} {:?}", some, none);
}`,
      steps: [
        S(5, [f("main", [v("some", "Option<Box<i32>>", "own", "ptr → 0x…", "h1")])], [hp("h1", "i32", "7", "4 bytes")],
          { n: "`Box::new(7)` puts the `i32` on the heap. `some` is just the 8-byte pointer to it: there's no tag next to it." }),
        S(6, [f("main", [v("some", "Option<Box<i32>>", "own", "ptr → 0x…", "h1"), v("none", "Option<Box<i32>>", "val", "0x0 (null)")])], [hp("h1", "i32", "7", "4 bytes")],
          { n: "`None` is stored as the null pointer. A real `Box` can never be null, so 0 is free to mean \"nothing here\"." }),
        S(7, [f("main", [v("some", "Option<Box<i32>>", "own", "ptr → 0x…", "h1"), v("none", "Option<Box<i32>>", "val", "0x0 (null)")])], [hp("h1", "i32", "7", "4 bytes")],
          { o: "Box<i32>: 8", n: "A `Box` is one pointer: 8 bytes on a 64-bit machine." }),
        S(8, [f("main", [v("some", "Option<Box<i32>>", "own", "ptr → 0x…", "h1"), v("none", "Option<Box<i32>>", "val", "0x0 (null)")])], [hp("h1", "i32", "7", "4 bytes")],
          { o: "Option<Box<i32>>: 8", n: "Same size. Checking for `None` is a compare against 0, just like a null check in C, but the compiler makes you do it." }),
        S(9, [f("main", [v("some", "Option<Box<i32>>", "own", "ptr → 0x…", "h1"), v("none", "Option<Box<i32>>", "val", "0x0 (null)")])], [hp("h1", "i32", "7", "4 bytes")],
          { o: "Option<&u8>: 8", n: "References are never null either, so `Option<&T>` gets the same niche." }),
        S(10, [f("main", [v("some", "Option<Box<i32>>", "own", "ptr → 0x…", "h1"), v("none", "Option<Box<i32>>", "val", "0x0 (null)")])], [hp("h1", "i32", "7", "4 bytes")],
          { o: "Option<NonZero<u64>>: 8", n: "`NonZero<u64>` is an integer that can't be 0, so 0 becomes `None`. No pointer involved." }),
        S(11, [f("main", [v("some", "Option<Box<i32>>", "own", "ptr → 0x…", "h1"), v("none", "Option<Box<i32>>", "val", "0x0 (null)")])], [hp("h1", "i32", "7", "4 bytes")],
          { o: "Some(7) None" }),
        S(12, [f("main", [v("some", "Option<Box<i32>>", "dropped"), v("none", "Option<Box<i32>>", "dropped")])], [hp("h1", "i32", "7", "4 bytes", "freed")],
          { n: "Dropping `some` frees the box. Dropping `none` does nothing: there's no allocation behind a null pointer." }),
      ],
    },
    {
      id: "no-niche", name: "No niche",
      code: `use std::mem::size_of;

fn main() {
    let some: Option<u64> = Some(0);
    let none: Option<u64> = None;
    println!("u64: {}", size_of::<u64>());
    println!("Option<u64>: {}", size_of::<Option<u64>>());
    println!("{:?} {:?}", some, none);
}`,
      err: {
        kind: "note", lines: [7],
        text: `note: Option<u64> is 16 bytes, twice the size of u64.
      Every bit pattern is a valid u64 (Some(0) is a real value),
      so there's no niche: None needs its own tag, padded to 8 bytes.`,
      },
      steps: [
        S(4, [f("main", [v("some", "Option<u64>", "val", "tag 1 (8 bytes) · 0u64")])], [],
          { n: "`Some(0)` has to be different from `None`, so 0 can't double as the empty value. The `Option` gets a separate tag." }),
        S(5, [f("main", [v("some", "Option<u64>", "val", "tag 1 (8 bytes) · 0u64"), v("none", "Option<u64>", "val", "tag 0 (8 bytes) · unused")])], [],
          { n: "For `None`, the tag is 0 and the 8 value bytes are unused." }),
        S(6, [f("main", [v("some", "Option<u64>", "val", "tag 1 (8 bytes) · 0u64"), v("none", "Option<u64>", "val", "tag 0 (8 bytes) · unused")])], [],
          { o: "u64: 8" }),
        S(7, [f("main", [v("some", "Option<u64>", "val", "tag 1 (8 bytes) · 0u64"), v("none", "Option<u64>", "val", "tag 0 (8 bytes) · unused")])], [],
          { o: "Option<u64>: 16", n: "The tag only has to tell two cases apart, but the `u64` after it must start at a multiple of 8. Rather than leave 7 bytes of padding, rustc makes the tag itself 8 bytes wide. Either way the total doubles to 16." }),
        S(8, [f("main", [v("some", "Option<u64>", "val", "tag 1 (8 bytes) · 0u64"), v("none", "Option<u64>", "val", "tag 0 (8 bytes) · unused")])], [],
          { o: "Some(0) None", n: "If 0 can never be a valid value in your program, `Option<NonZero<u64>>` would bring this back to 8 bytes." }),
        S(9, [f("main", [v("some", "Option<u64>", "dropped"), v("none", "Option<u64>", "dropped")])], []),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ fat pointers */
RF.lab({
  id: "fat-pointers", cat: "hood", title: "Fat pointers: &str and &[T]",
  q: "`&i32` is 8 bytes. How big is `&str`?",
  opts: ["8: a reference is always one pointer", "16: a pointer to the first byte plus a length", "24: the same as `String`"],
  ans: 1,
  why: "A `str` has no size known at compile time: it could be 1 byte or a million. So a reference to one carries the length next to the pointer. That's two machine words, 16 bytes. `&[T]` works the same way, with the length counted in elements.",
  key: "A reference to an unsized type is a fat pointer: address plus extra data. For slices and `str`, the extra data is the length.",
  explain: `<p>Most types are <code>Sized</code>: the compiler knows how many bytes they take. <code>i32</code> is 4, <code>String</code> is 24 (pointer, capacity, length). A reference to a sized type is a plain address, 8 bytes on a 64-bit machine.</p>
<p><code>str</code> and <code>[T]</code> are <b>unsized</b>. They mean "some number of bytes" or "some number of <code>T</code>s in a row", and the number isn't part of the type. You can't put one in a local variable, because the compiler couldn't reserve stack space for it. You always handle them through a pointer: <code>&amp;str</code>, <code>&amp;[T]</code>, <code>Box&lt;str&gt;</code>.</p>
<p>That pointer is <b>fat</b>: an address plus a length, 16 bytes. Slicing is cheap because of it. <code>&amp;s[6..]</code> copies nothing: it points into the middle of the <code>String</code>'s heap buffer and records how many bytes to look at. <code>&amp;v[1..3]</code> does the same for a <code>Vec</code>.</p>
<p><code>&amp;dyn Trait</code> is also 16 bytes, but its second word is a vtable pointer instead of a length. The Trait objects lab covers that one.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::mem::size_of;

fn main() {
    let s = String::from("hello world");
    let word: &str = &s[6..];
    let v = vec![10, 20, 30, 40];
    let mid: &[i32] = &v[1..3];
    println!("&i32: {}", size_of::<&i32>());
    println!("&str: {}", size_of::<&str>());
    println!("&[i32]: {}", size_of::<&[i32]>());
    println!("{word} has len {}", word.len());
    println!("{mid:?} has len {}", mid.len());
}`,
      steps: [
        S(4, [f("main", [v("s", "String", "own", "ptr · cap 11 · len 11", "h1")])], [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11")],
          { n: "A `String` is three words on the stack (pointer, capacity, length) that own a buffer on the heap." }),
        S(5, [f("main", [v("s", "String", "own", "ptr · cap 11 · len 11", "h1"), v("word", "&str", "ref", "ptr → byte 6 · len 5", "h1")])], [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11")],
          { n: "`&s[6..]` doesn't copy anything. `word` points at byte 6 of the same buffer, where `\"world\"` starts, and stores the length 5 next to the pointer." }),
        S(6, [f("main", [v("s", "String", "own", "ptr · cap 11 · len 11", "h1"), v("word", "&str", "ref", "ptr → byte 6 · len 5", "h1"), v("v", "Vec<i32>", "own", "ptr · cap 4 · len 4", "h2")])],
          [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11"), hp("h2", "[i32; 4]", "[10, 20, 30, 40]", "len 4 · cap 4")],
          { n: "A `Vec<i32>` has the same shape as a `String`: three words pointing at a heap buffer." }),
        S(7, [f("main", [v("s", "String", "own", "ptr · cap 11 · len 11", "h1"), v("word", "&str", "ref", "ptr → byte 6 · len 5", "h1"), v("v", "Vec<i32>", "own", "ptr · cap 4 · len 4", "h2"), v("mid", "&[i32]", "ref", "ptr → index 1 · len 2", "h2")])],
          [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11"), hp("h2", "[i32; 4]", "[10, 20, 30, 40]", "len 4 · cap 4")],
          { n: "`&v[1..3]` is a pointer to element 1 and a length of 2. For slices the length counts elements, not bytes." }),
        S(8, [f("main", [v("s", "String", "own", "ptr · cap 11 · len 11", "h1"), v("word", "&str", "ref", "ptr → byte 6 · len 5", "h1"), v("v", "Vec<i32>", "own", "ptr · cap 4 · len 4", "h2"), v("mid", "&[i32]", "ref", "ptr → index 1 · len 2", "h2")])],
          [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11"), hp("h2", "[i32; 4]", "[10, 20, 30, 40]", "len 4 · cap 4")],
          { o: "&i32: 8", n: "An `i32` is always 4 bytes, so a reference to one only needs the address." }),
        S(9, [f("main", [v("s", "String", "own", "ptr · cap 11 · len 11", "h1"), v("word", "&str", "ref", "ptr → byte 6 · len 5", "h1"), v("v", "Vec<i32>", "own", "ptr · cap 4 · len 4", "h2"), v("mid", "&[i32]", "ref", "ptr → index 1 · len 2", "h2")])],
          [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11"), hp("h2", "[i32; 4]", "[10, 20, 30, 40]", "len 4 · cap 4")],
          { o: "&str: 16", n: "Address plus length: two words. No capacity, because a `&str` can't grow." }),
        S(10, [f("main", [v("s", "String", "own", "ptr · cap 11 · len 11", "h1"), v("word", "&str", "ref", "ptr → byte 6 · len 5", "h1"), v("v", "Vec<i32>", "own", "ptr · cap 4 · len 4", "h2"), v("mid", "&[i32]", "ref", "ptr → index 1 · len 2", "h2")])],
          [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11"), hp("h2", "[i32; 4]", "[10, 20, 30, 40]", "len 4 · cap 4")],
          { o: "&[i32]: 16", n: "Same layout for any slice. `&str` is really a `&[u8]` that promises valid UTF-8." }),
        S(11, [f("main", [v("s", "String", "own", "ptr · cap 11 · len 11", "h1"), v("word", "&str", "ref", "ptr → byte 6 · len 5", "h1"), v("v", "Vec<i32>", "own", "ptr · cap 4 · len 4", "h2"), v("mid", "&[i32]", "ref", "ptr → index 1 · len 2", "h2")])],
          [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11"), hp("h2", "[i32; 4]", "[10, 20, 30, 40]", "len 4 · cap 4")],
          { o: "world has len 5", n: "`word.len()` reads the length straight out of the fat pointer. No scanning for a terminator like C's `strlen`." }),
        S(12, [f("main", [v("s", "String", "own", "ptr · cap 11 · len 11", "h1"), v("word", "&str", "end", "borrow over"), v("v", "Vec<i32>", "own", "ptr · cap 4 · len 4", "h2"), v("mid", "&[i32]", "ref", "ptr → index 1 · len 2", "h2")])],
          [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11"), hp("h2", "[i32; 4]", "[10, 20, 30, 40]", "len 4 · cap 4")],
          { o: "[20, 30] has len 2" }),
        S(13, [f("main", [v("s", "String", "dropped"), v("word", "&str", "end", "borrow over"), v("v", "Vec<i32>", "dropped"), v("mid", "&[i32]", "end", "borrow over")])],
          [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11", "freed"), hp("h2", "[i32; 4]", "[10, 20, 30, 40]", "len 4 · cap 4", "freed")],
          { n: "The slices own nothing, so dropping them frees nothing. `s` and `v` free their buffers." }),
      ],
    },
    {
      id: "broken", name: "Broken",
      code: `fn main() {
    let s = String::from("hello world");
    let word: str = s[6..];
    println!("{}", word.len());
}`,
      err: {
        kind: "compile", lines: [3],
        text: `error[E0277]: the size for values of type \`str\` cannot be known at compilation time
 --> src/main.rs:3:9
  |
3 |     let word: str = s[6..];
  |         ^^^^ doesn't have a size known at compile-time
  |
  = help: the trait \`Sized\` is not implemented for \`str\`
  = note: all local variables must have a statically known size
help: consider borrowing here
  |
3 |     let word: &str = s[6..];
  |               +`,
      },
      steps: [
        S(2, [f("main", [v("s", "String", "own", "ptr · cap 11 · len 11", "h1")])], [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11")]),
        S(3, [f("main", [v("s", "String", "own", "ptr · cap 11 · len 11", "h1"), v("word", "str", "bad", "? bytes")])], [hp("h1", "heap bytes", '"hello world"', "len 11 · cap 11")],
          { n: "`s[6..]` without `&` is the `str` itself: \"some bytes\", with no length in the type. The compiler has to reserve a fixed number of stack bytes for `word` and can't. Add `&` to get a 16-byte fat pointer instead." }),
      ],
    },
  ],
});


/* ------------------------------------------------------------------ vec-growth */
{
  const vec = (val, to) => v("v", "Vec<i32>", "own", val, to);
  const x = (n) => v("x", "i32", "val", String(n));
  const b4 = (val, s = "live") => hp("h1", "[i32; 4]", val, s === "freed" ? "old buffer, if it moved · 16 bytes" : "16 bytes", s);
  const b8 = (val, len) => hp("h2", "[i32; 8]", val, `len ${len} · cap 8 · 32 bytes`);
  const c5 = (val, len, s = "live") => hp("h1", "[i32; 5]", val, `len ${len} · cap 5 · 20 bytes`, s);

  RF.lab({
    id: "vec-growth", cat: "hood", title: "How a Vec grows",
    q: "You push 5 numbers into `Vec::new()`. How many times does the `Vec` ask the allocator for memory?",
    opts: ["5 times, once per `push`", "2 times: a buffer of 4, then a request to grow it to 8", "Once, the first `push` reserves plenty"],
    ans: 1,
    why: "`Vec::new()` allocates nothing. The first `push` allocates room for 4 `i32`s. Pushes 2 to 4 fit. The 5th push finds the buffer full, so the `Vec` doubles its capacity: it asks the allocator to `realloc` the block to 8. The allocator may grow it in place or move it (allocate, copy, free), but either way that is the second request.",
    key: "A `Vec` grows by doubling, so most pushes are cheap. If you know the size up front, `Vec::with_capacity` makes it one allocation.",
    explain: `<p>A <code>Vec&lt;T&gt;</code> is three words on the stack: a pointer to a heap buffer, a <b>length</b> (elements in use) and a <b>capacity</b> (elements the buffer can hold). <code>push</code> writes into the next free slot. Only when <code>len == capacity</code> does it need a bigger buffer.</p>
<p>Growing means asking the allocator to <code>realloc</code> the buffer to twice the capacity. If there is free space right after the block, the allocator can grow it in place and nothing is copied. If not, it moves it: allocate a bigger block, copy the elements, free the old one. Because capacity doubles (4, 8, 16, 32, ...), even if every growth moves, pushing <i>n</i> elements copies fewer than 2<i>n</i> elements in total. That's why <code>push</code> is cheap on average even though a single push can be slow.</p>
<p>You can't know in advance which one happens, so the borrow checker must assume a move. That is why it rejects a reference into a <code>Vec</code> held across a <code>push</code>: the reference could point into a freed buffer. The <b>Borrowing into a Vec</b> lab (<code>vec-push</code>) shows that error.</p>
<p>The exact growth rule is a detail of the standard library, not a language guarantee. What is guaranteed: <code>Vec::with_capacity(n)</code> gives room for at least <code>n</code> elements, so the first <code>n</code> pushes never reallocate.</p>`,
    variants: [
      {
        id: "works", name: "Vec::new",
        code: `fn main() {
    let mut v: Vec<i32> = Vec::new();
    println!("len {} cap {}", v.len(), v.capacity());
    for x in 1..=5 {
        v.push(x);
        println!("len {} cap {}", v.len(), v.capacity());
    }
}`,
        steps: [
          S(2, [f("main", [vec("len 0 · cap 0")])], [],
            { n: "`Vec::new()` doesn't touch the heap. The pointer is a placeholder, and len and capacity are both 0." }),
          S(3, [f("main", [vec("len 0 · cap 0")])], [], { o: "len 0 cap 0" }),
          S(5, [f("main", [vec("len 1 · cap 4", "h1"), x(1)])], [b4("[1, _, _, _]")],
            { n: "The first `push` has nowhere to write, so it allocates. For small types like `i32`, std starts at 4 slots: 16 bytes." }),
          S(6, [f("main", [vec("len 1 · cap 4", "h1"), x(1)])], [b4("[1, _, _, _]")], { o: "len 1 cap 4" }),
          S(6, [f("main", [vec("len 2 · cap 4", "h1"), x(2)])], [b4("[1, 2, _, _]")],
            { o: "len 2 cap 4", n: "There was a free slot. `push` writes the value and bumps `len`. No allocation." }),
          S(6, [f("main", [vec("len 3 · cap 4", "h1"), x(3)])], [b4("[1, 2, 3, _]")], { o: "len 3 cap 4" }),
          S(6, [f("main", [vec("len 4 · cap 4", "h1"), x(4)])], [b4("[1, 2, 3, 4]")],
            { o: "len 4 cap 4", n: "The buffer is now full: `len == cap`." }),
          S(5, [f("main", [vec("len 5 · cap 8", "h2"), x(5)])], [b4("[1, 2, 3, 4]", "freed"), b8("[1, 2, 3, 4, 5, _, _, _]", 5)],
            { n: "No room for 5. The `Vec` asks the allocator to `realloc` the buffer to 8 (double), then writes `5`. The allocator may grow the block in place, or move it: allocate 8, copy the 4 elements, free the old block. This picture shows the move case. You can't know which happened, so references into the old buffer are invalid either way." }),
          S(6, [f("main", [vec("len 5 · cap 8", "h2"), x(5)])], [b8("[1, 2, 3, 4, 5, _, _, _]", 5)],
            { o: "len 5 cap 8", n: "Three more pushes would fit before the next growth, to 16." }),
          S(8, [f("main", [v("v", "Vec<i32>", "dropped")])], [hp("h2", "[i32; 8]", "[1, 2, 3, 4, 5, _, _, _]", "len 5 · cap 8 · 32 bytes", "freed")],
            { n: "Two requests to the allocator in total: one allocation and one `realloc`. Whether the `realloc` copied the 4 elements was up to the allocator." }),
        ],
      },
      {
        id: "with-capacity", name: "with_capacity",
        code: `fn main() {
    let mut v: Vec<i32> = Vec::with_capacity(5);
    println!("len {} cap {}", v.len(), v.capacity());
    for x in 1..=5 {
        v.push(x);
        println!("len {} cap {}", v.len(), v.capacity());
    }
}`,
        steps: [
          S(2, [f("main", [vec("len 0 · cap 5", "h1")])], [c5("[_, _, _, _, _]", 0)],
            { n: "`with_capacity(5)` allocates room for 5 `i32`s right away: 20 bytes. Nothing is in it yet." }),
          S(3, [f("main", [vec("len 0 · cap 5", "h1")])], [c5("[_, _, _, _, _]", 0)], { o: "len 0 cap 5" }),
          S(6, [f("main", [vec("len 1 · cap 5", "h1"), x(1)])], [c5("[1, _, _, _, _]", 1)],
            { o: "len 1 cap 5", n: "Each `push` fills the next slot. Capacity stays 5." }),
          S(6, [f("main", [vec("len 2 · cap 5", "h1"), x(2)])], [c5("[1, 2, _, _, _]", 2)], { o: "len 2 cap 5" }),
          S(6, [f("main", [vec("len 3 · cap 5", "h1"), x(3)])], [c5("[1, 2, 3, _, _]", 3)], { o: "len 3 cap 5" }),
          S(6, [f("main", [vec("len 4 · cap 5", "h1"), x(4)])], [c5("[1, 2, 3, 4, _]", 4)], { o: "len 4 cap 5" }),
          S(6, [f("main", [vec("len 5 · cap 5", "h1"), x(5)])], [c5("[1, 2, 3, 4, 5]", 5)],
            { o: "len 5 cap 5", n: "The 5th push still fits. One allocation, no copies, and the buffer has no unused slots." }),
          S(8, [f("main", [v("v", "Vec<i32>", "dropped")])], [c5("[1, 2, 3, 4, 5]", 5, "freed")]),
        ],
      },
    ],
  });
}

/* ------------------------------------------------------------------ mono-vs-dyn */
{
  const SHAPES = `trait Shape {
    fn area(&self) -> f64;
}

struct Circle { r: f64 }
struct Square { side: f64 }

impl Shape for Circle {
    fn area(&self) -> f64 { 3.0 * self.r * self.r }
}
impl Shape for Square {
    fn area(&self) -> f64 { self.side * self.side }
}
`;
  const circles = () => v("circles", "[Circle; 2]", "val", "[Circle { r: 1.0 }, Circle { r: 2.0 }]");
  const squares = () => v("squares", "[Square; 1]", "val", "[Square { side: 3.0 }]");
  const mixed = () => v("mixed", "[&dyn Shape; 2]", "ref", "[(●, Circle vtable), (●, Square vtable)]", "@circles @squares");
  const sum = (n) => v("sum", "f64", "val", n);

  RF.lab({
    id: "mono-vs-dyn", cat: "hood", title: "Generics are copied, dyn is looked up",
    q: "`total<T: Shape>` is called with `&[Circle]` and with `&[Square]`. How many copies of `total` end up in the binary?",
    opts: ["One, shared by every type", "Two: `total::<Circle>` and `total::<Square>`, each compiled separately", "One per call site, so it depends on how often you call it"],
    ans: 1,
    why: "The compiler *monomorphizes* generics: for every concrete type a generic function is used with, it writes a separate copy with `T` replaced by that type. Two types, two functions. Calling it twice with `Circle` reuses the same copy.",
    key: "Generics: one copy per type, direct calls, bigger binary. `dyn`: one copy for all types, a vtable lookup per call.",
    explain: `<p><b>Static dispatch.</b> <code>total::&lt;Circle&gt;</code> and <code>total::&lt;Square&gt;</code> are two different functions in the compiled program. Inside each one the type is known, so <code>s.area()</code> is a direct call that the optimizer can inline. The cost is code size: ten types means ten copies.</p>
<p><b>Dynamic dispatch.</b> <code>total_dyn</code> exists once. Each <code>&amp;dyn Shape</code> is a fat pointer (data + vtable), and <code>s.area()</code> looks up the function in the vtable at runtime. That lets one slice hold a <code>Circle</code> and a <code>Square</code> side by side, which a generic <code>&amp;[T]</code> can't. The <b>Trait objects</b> lab shows the vtable in detail.</p>
<p><code>-&gt; impl Shape</code> is static too: it means "one concrete type, which I won't name". So a function can't return a <code>Circle</code> from one branch and a <code>Square</code> from the other. Returning <code>Box&lt;dyn Shape&gt;</code> fixes that, at the cost of a heap allocation per value.</p>`,
    variants: [
      {
        id: "works", name: "Generic vs dyn",
        code: `${SHAPES}
fn total<T: Shape>(items: &[T]) -> f64 {
    let mut sum = 0.0;
    for s in items {
        sum += s.area();
    }
    sum
}

fn total_dyn(items: &[&dyn Shape]) -> f64 {
    let mut sum = 0.0;
    for s in items {
        sum += s.area();
    }
    sum
}

fn main() {
    let circles = [Circle { r: 1.0 }, Circle { r: 2.0 }];
    let squares = [Square { side: 3.0 }];
    println!("circles: {}", total(&circles));
    println!("squares: {}", total(&squares));
    let mixed: [&dyn Shape; 2] = [&circles[0], &squares[0]];
    println!("mixed: {}", total_dyn(&mixed));
}`,
        steps: [
          S(33, [f("main", [circles(), squares()])], [],
            { n: "Two arrays on the stack. No heap in this program: the lesson is about which *functions* exist." }),
          S(16, [f("total::<Circle>", [v("items", "&[Circle]", "ref", "len 2", "@circles"), sum("0")]), f("main", [circles(), squares()])], [],
            { n: "This frame is `total::<Circle>`: a copy of `total` the compiler wrote with every `T` replaced by `Circle`." }),
          S(18, [f("total::<Circle>", [v("items", "&[Circle]", "ref", "len 2", "@circles"), v("s", "&Circle", "ref", "element 0", "@circles"), sum("3")]), f("main", [circles(), squares()])], [],
            { n: "`s` is a plain `&Circle`, so `s.area()` is a direct call to `Circle::area`. No lookup, and the optimizer can inline it." }),
          S(20, [f("total::<Circle>", [v("items", "&[Circle]", "ref", "len 2", "@circles"), sum("15")]), f("main", [circles(), squares()])], [],
            { n: "3 + 12 = 15." }),
          S(34, [f("main", [circles(), squares()])], [], { o: "circles: 15" }),
          S(16, [f("total::<Square>", [v("items", "&[Square]", "ref", "len 1", "@squares"), sum("0")]), f("main", [circles(), squares()])], [],
            { n: "Same source lines, different function: `total::<Square>` is a second copy in the binary, with direct calls to `Square::area`." }),
          S(20, [f("total::<Square>", [v("items", "&[Square]", "ref", "len 1", "@squares"), sum("9")]), f("main", [circles(), squares()])], []),
          S(35, [f("main", [circles(), squares()])], [], { o: "squares: 9" }),
          S(36, [f("main", [circles(), squares(), mixed()])], [],
            { n: "A generic `&[T]` needs every element to be the same `T`. To mix types, each element becomes a `&dyn Shape`: a pointer to the data plus a pointer to that type's vtable." }),
          S(26, [f("total_dyn", [v("items", "&[&dyn Shape]", "ref", "len 2", "@mixed"), v("s", "&&dyn Shape", "ref", "element 0", "@mixed"), sum("3")]), f("main", [circles(), squares(), mixed()])], [],
            { n: "There's only one `total_dyn`. It doesn't know what `s` is, so `s.area()` reads the function address from the vtable and calls through it." }),
          S(28, [f("total_dyn", [v("items", "&[&dyn Shape]", "ref", "len 2", "@mixed"), sum("12")]), f("main", [circles(), squares(), mixed()])], [],
            { n: "Circle 3 + Square 9 = 12, both through one function." }),
          S(37, [f("main", [circles(), squares(), mixed()])], [], { o: "mixed: 12" }),
        ],
      },
      {
        id: "impl-broken", name: "impl Shape, two types",
        code: `${SHAPES}
fn make(round: bool) -> impl Shape {
    if round {
        Circle { r: 1.0 }
    } else {
        Square { side: 2.0 }
    }
}

fn main() {
    let a = make(true);
    let b = make(false);
    println!("a: {}, b: {}", a.area(), b.area());
}`,
        err: {
          kind: "compile", lines: [19],
          text: `error[E0308]: \`if\` and \`else\` have incompatible types
  --> src/main.rs:19:9
   |
16 | /     if round {
17 | |         Circle { r: 1.0 }
   | |         ----------------- expected because of this
18 | |     } else {
19 | |         Square { side: 2.0 }
   | |         ^^^^^^^^^^^^^^^^^^^^ expected \`Circle\`, found \`Square\`
20 | |     }
   | |_____- \`if\` and \`else\` have incompatible types
   |
help: you could change the return type to be a boxed trait object
   |
15 - fn make(round: bool) -> impl Shape {
15 + fn make(round: bool) -> Box<dyn Shape> {
   |`,
        },
        steps: [],
      },
      {
        id: "boxed", name: "Box<dyn Shape>",
        code: `${SHAPES}
fn make(round: bool) -> Box<dyn Shape> {
    if round {
        Box::new(Circle { r: 1.0 })
    } else {
        Box::new(Square { side: 2.0 })
    }
}

fn main() {
    let a = make(true);
    let b = make(false);
    println!("a: {}, b: {}", a.area(), b.area());
}`,
        steps: [
          S(17, [f("make", [v("round", "bool", "val", "true")]), f("main", [v("a", "Box<dyn Shape>", "uninit")])], [hp("h1", "Circle", "Circle { r: 1.0 }", "8 bytes")],
            { n: "The `Circle` is moved to the heap. The box is turned into a `Box<dyn Shape>`: data pointer plus `Circle`'s vtable." }),
          S(24, [f("main", [v("a", "Box<dyn Shape>", "own", "(●, Circle vtable)", "h1"), v("b", "Box<dyn Shape>", "uninit")])], [hp("h1", "Circle", "Circle { r: 1.0 }", "8 bytes")]),
          S(19, [f("make", [v("round", "bool", "val", "false")]), f("main", [v("a", "Box<dyn Shape>", "own", "(●, Circle vtable)", "h1"), v("b", "Box<dyn Shape>", "uninit")])],
            [hp("h1", "Circle", "Circle { r: 1.0 }", "8 bytes"), hp("h2", "Square", "Square { side: 2.0 }", "8 bytes")],
            { n: "The other branch returns a `Square`, also boxed. Both branches now have the same type, `Box<dyn Shape>`, so `make` compiles." }),
          S(26, [f("main", [v("a", "Box<dyn Shape>", "own", "(●, Circle vtable)", "h1"), v("b", "Box<dyn Shape>", "own", "(●, Square vtable)", "h2")])],
            [hp("h1", "Circle", "Circle { r: 1.0 }", "8 bytes"), hp("h2", "Square", "Square { side: 2.0 }", "8 bytes")],
            { o: "a: 3, b: 4", n: "Each `area()` call goes through its box's vtable." }),
          S(27, [f("main", [v("a", "Box<dyn Shape>", "dropped"), v("b", "Box<dyn Shape>", "dropped")])],
            [hp("h1", "Circle", "Circle { r: 1.0 }", "8 bytes", "freed"), hp("h2", "Square", "Square { side: 2.0 }", "8 bytes", "freed")],
            { n: "The price of the fix: one heap allocation per shape, freed when the boxes are dropped." }),
        ],
      },
    ],
  });
}

/* ------------------------------------------------------------------ cow */
{
  const owned = (s = "live", id = "h1") => hp(id, "String", "\"hello_world\"", "11 bytes", s);
  RF.lab({
    id: "cow", cat: "hood", title: "Cow: borrow until you must own",
    q: "`normalize(\"hello\")` has no spaces to replace. Does the call allocate?",
    opts: ["Yes, a `Cow<str>` always holds a `String`", "No, it returns `Cow::Borrowed`, a reference to the input", "Yes, but the `String` is freed before the function returns"],
    ans: 1,
    why: "`Cow<str>` is an enum with two variants: `Borrowed(&str)` and `Owned(String)`. When nothing needs to change, `normalize` hands back the input reference wrapped in `Cow::Borrowed`. Only the input with a space gets a new `String`.",
    key: "`Cow` (clone on write) lets a function return a borrow on the fast path and pay for an allocation only when it has to change the data.",
    explain: `<p><code>Cow&lt;'a, str&gt;</code> is <code>enum Cow { Borrowed(&amp;'a str), Owned(String) }</code>. Both variants deref to <code>&amp;str</code>, so the caller can print it, compare it or pass it on without caring which one it got.</p>
<p>This pays off when most inputs are already fine: sanitizing names, escaping HTML, normalizing paths. If 99 of 100 strings need no change, you make 1 allocation instead of 100.</p>
<p>When you do need to change it, <code>cow.to_mut()</code> clones a borrowed value into an owned one first (the "clone on write"), and <code>cow.into_owned()</code> gives you a <code>String</code> either way.</p>
<p>String literals like <code>"hello"</code> live in the program's static memory, not on the heap. That's why the heap column stays empty for the borrowed case.</p>`,
    variants: [
      {
        id: "works", name: "Cow",
        code: `use std::borrow::Cow;

fn normalize(input: &str) -> Cow<'_, str> {
    if input.contains(' ') {
        Cow::Owned(input.replace(' ', "_"))
    } else {
        Cow::Borrowed(input)
    }
}

fn main() {
    let a = normalize("hello");
    let b = normalize("hello world");
    println!("{a} borrowed: {}", matches!(a, Cow::Borrowed(_)));
    println!("{b} borrowed: {}", matches!(b, Cow::Borrowed(_)));
}`,
        steps: [
          S(7, [f("normalize", [v("input", "&str", "ref", "\"hello\" (static)")]), f("main", [v("a", "Cow<str>", "uninit")])], [],
            { n: "No space, nothing to change. `Cow::Borrowed(input)` just wraps the reference. Nothing is allocated." }),
          S(12, [f("main", [v("a", "Cow<str>", "ref", "Borrowed(\"hello\")"), v("b", "Cow<str>", "uninit")])], [],
            { n: "`a` points at the string literal in static memory. The heap is still empty." }),
          S(5, [f("normalize", [v("input", "&str", "ref", "\"hello world\" (static)")]), f("main", [v("a", "Cow<str>", "ref", "Borrowed(\"hello\")"), v("b", "Cow<str>", "uninit")])], [owned()],
            { n: "This input has a space. `replace` builds a new `String` on the heap, and `Cow::Owned` takes ownership of it." }),
          S(13, [f("main", [v("a", "Cow<str>", "ref", "Borrowed(\"hello\")"), v("b", "Cow<str>", "own", "Owned(●)", "h1")])], [owned()],
            { n: "Two calls, one allocation. `a` and `b` have the same type, but `b` owns its data." }),
          S(14, [f("main", [v("a", "Cow<str>", "ref", "Borrowed(\"hello\")"), v("b", "Cow<str>", "own", "Owned(●)", "h1")])], [owned()],
            { o: "hello borrowed: true", n: "`{a}` works without matching: `Cow<str>` derefs to `&str`. `matches!` tells us which variant it is." }),
          S(15, [f("main", [v("a", "Cow<str>", "ref", "Borrowed(\"hello\")"), v("b", "Cow<str>", "own", "Owned(●)", "h1")])], [owned()],
            { o: "hello_world borrowed: false" }),
          S(16, [f("main", [v("a", "Cow<str>", "dropped"), v("b", "Cow<str>", "dropped")])], [owned("freed")],
            { n: "Dropping `b` frees its `String`. Dropping `a` frees nothing: it only borrowed." }),
        ],
      },
      {
        id: "always-string", name: "Always String",
        code: `fn normalize(input: &str) -> String {
    input.replace(' ', "_")
}

fn main() {
    let a = normalize("hello");
    let b = normalize("hello world");
    println!("{a}");
    println!("{b}");
}`,
        err: {
          kind: "note", lines: [2],
          text: "Same text out, but every call allocates a new String, even when nothing was replaced: 2 allocations instead of 1.",
        },
        steps: [
          S(2, [f("normalize", [v("input", "&str", "ref", "\"hello\" (static)")]), f("main", [v("a", "String", "uninit")])], [hp("h1", "String", "\"hello\"", "5 bytes")],
            { n: "There's no space to replace, but `replace` always builds a new `String`. The heap gets a copy of `\"hello\"` for nothing." }),
          S(6, [f("main", [v("a", "String", "own", null, "h1"), v("b", "String", "uninit")])], [hp("h1", "String", "\"hello\"", "5 bytes")]),
          S(2, [f("normalize", [v("input", "&str", "ref", "\"hello world\" (static)")]), f("main", [v("a", "String", "own", null, "h1"), v("b", "String", "uninit")])],
            [hp("h1", "String", "\"hello\"", "5 bytes"), owned("live", "h2")],
            { n: "This one really needs a new string." }),
          S(8, [f("main", [v("a", "String", "own", null, "h1"), v("b", "String", "own", null, "h2")])],
            [hp("h1", "String", "\"hello\"", "5 bytes"), owned("live", "h2")],
            { o: "hello", n: "Two calls, two allocations. The output is the same as with `Cow`; only the cost differs." }),
          S(9, [f("main", [v("a", "String", "own", null, "h1"), v("b", "String", "own", null, "h2")])],
            [hp("h1", "String", "\"hello\"", "5 bytes"), owned("live", "h2")], { o: "hello_world" }),
          S(10, [f("main", [v("a", "String", "dropped"), v("b", "String", "dropped")])],
            [hp("h1", "String", "\"hello\"", "5 bytes", "freed"), owned("freed", "h2")]),
        ],
      },
    ],
  });
}


// Helpers are block-scoped so they cannot clash with other lab files.
{
/* ------------------------------------------------------------------ forget and leak */
const NOISY = `struct Noisy(&'static str);

impl Drop for Noisy {
    fn drop(&mut self) {
        println!("drop {}", self.0);
    }
}
`;
const nA = (s = "live") => hp("h1", "Noisy", 'Noisy("a")', "16 bytes", s);
const nB = (s = "live") => hp("h2", "Noisy", 'Noisy("b")', "16 bytes", s);

RF.lab({
  id: "forget-leak", cat: "hood", title: "Leaking is safe: mem::forget and Box::leak",
  q: "`std::mem::forget(a)` takes a `Box` whose type has a `Drop` impl. What happens to it?",
  opts: ["It's dropped right away, like `drop(a)`", "Its destructor never runs and the heap allocation is never freed", "It doesn't compile outside an `unsafe` block"],
  ans: 1,
  why: "`forget` takes ownership and then does nothing with it. `drop` is never called, so nothing prints and the 16-byte allocation stays allocated until the process exits. It's a safe function, because leaking memory can't cause undefined behaviour.",
  key: "Leaking is safe in Rust. Destructors usually run, but nothing guarantees they will.",
  explain: `<p>Rust promises memory safety: no use after free, no double free, no data races. It does not promise that every value gets dropped. A leak just keeps memory allocated. Nothing reads freed memory, so it's not undefined behaviour.</p>
<ul><li><code>std::mem::forget(x)</code> takes ownership of <code>x</code> and skips its destructor.</li><li><code>Box::leak(b)</code> gives up the box on purpose and returns a <code>&amp;'static mut T</code>. The value lives for the rest of the program. It's handy for data you set up once and read everywhere, like a parsed config.</li><li>Safe code can also leak by accident: two <code>Rc</code>s that point to each other keep both counts above zero forever.</li></ul>
<p>That's why <code>unsafe</code> code must never rely on a destructor running for soundness. The standard library learned this the hard way: an early API for scoped threads was unsound because <code>forget</code> could skip the guard that joined the threads.</p>`,
  variants: [
    {
      id: "drop", name: "drop",
      code: NOISY + `
fn main() {
    let a = Box::new(Noisy("a"));
    let b = Box::new(Noisy("b"));
    drop(a);
    println!("end of main, {} still alive", b.0);
}`,
      steps: [
        S(10, [f("main", [v("a", "Box<Noisy>", "own", null, "h1")])], [nA()],
          { n: "`Box::new` puts the `Noisy` on the heap. A `&'static str` is a pointer plus a length, so the allocation is 16 bytes." }),
        S(11, [f("main", [v("a", "Box<Noisy>", "own", null, "h1"), v("b", "Box<Noisy>", "own", null, "h2")])], [nA(), nB()]),
        S(5, [f("Noisy::drop", [v("self", "&mut Noisy", "mut", null, "h1")]), f("main", [v("a", "Box<Noisy>", "moved", "moved → drop()"), v("b", "Box<Noisy>", "own", null, "h2")])], [nA(), nB()],
          { o: "drop a", n: "`drop(a)` moves the box into `std::mem::drop`, which ends its scope. The box first runs `Noisy::drop` on the value..." }),
        S(12, [f("main", [v("a", "Box<Noisy>", "moved", "moved → drop()"), v("b", "Box<Noisy>", "own", null, "h2")])], [nA("freed"), nB()],
          { n: "...then frees the allocation." }),
        S(13, [f("main", [v("a", "Box<Noisy>", "moved", "moved → drop()"), v("b", "Box<Noisy>", "own", null, "h2")])], [nA("freed"), nB()],
          { o: "end of main, b still alive" }),
        S(5, [f("Noisy::drop", [v("self", "&mut Noisy", "mut", null, "h2")]), f("main", [v("a", "Box<Noisy>", "moved", "moved → drop()"), v("b", "Box<Noisy>", "own", null, "h2")])], [nA("freed"), nB()],
          { o: "drop b", n: "At the closing brace, `b` goes out of scope and is dropped the same way." }),
        S(14, [f("main", [v("a", "Box<Noisy>", "moved", "moved → drop()"), v("b", "Box<Noisy>", "dropped")])], [nA("freed"), nB("freed")],
          { n: "Every allocation was freed and every destructor ran exactly once. This is the normal case." }),
      ],
    },
    {
      id: "forget", name: "mem::forget",
      code: NOISY + `
fn main() {
    let a = Box::new(Noisy("a"));
    let b = Box::new(Noisy("b"));
    std::mem::forget(a);
    println!("end of main, {} still alive", b.0);
}`,
      err: {
        kind: "note", lines: [12],
        text: `note: "drop a" is never printed.
      mem::forget skipped the destructor, and the 16-byte allocation is never freed.
      This compiles without unsafe and without a warning: leaking is not undefined behaviour.`,
      },
      steps: [
        S(10, [f("main", [v("a", "Box<Noisy>", "own", null, "h1")])], [nA()]),
        S(11, [f("main", [v("a", "Box<Noisy>", "own", null, "h1"), v("b", "Box<Noisy>", "own", null, "h2")])], [nA(), nB()]),
        S(12, [f("main", [v("a", "Box<Noisy>", "moved", "moved → forget()"), v("b", "Box<Noisy>", "own", null, "h2")])], [nA("leak"), nB()],
          { n: "`forget` takes ownership of the box and returns without dropping it. No destructor runs and nobody owns the allocation any more: it's leaked." }),
        S(13, [f("main", [v("a", "Box<Noisy>", "moved", "moved → forget()"), v("b", "Box<Noisy>", "own", null, "h2")])], [nA("leak"), nB()],
          { o: "end of main, b still alive" }),
        S(5, [f("Noisy::drop", [v("self", "&mut Noisy", "mut", null, "h2")]), f("main", [v("a", "Box<Noisy>", "moved", "moved → forget()"), v("b", "Box<Noisy>", "own", null, "h2")])], [nA("leak"), nB()],
          { o: "drop b", n: "Only `b` is dropped at the end of `main`. There is no \"drop a\" line." }),
        S(14, [f("main", [v("a", "Box<Noisy>", "moved", "moved → forget()"), v("b", "Box<Noisy>", "dropped")])], [nA("leak"), nB("freed")],
          { n: "The leaked 16 bytes stay allocated until the process exits and the OS takes back all its memory. Wasteful, but nothing reads freed memory, so it's safe." }),
      ],
    },
    {
      id: "leak", name: "Box::leak",
      code: NOISY + `
fn main() {
    let a = Box::new(Noisy("a"));
    let b = Box::new(Noisy("b"));
    let r: &'static mut Noisy = Box::leak(a);
    r.0 = "a (leaked)";
    println!("{} lives on", r.0);
    println!("end of main, {} still alive", b.0);
}`,
      steps: [
        S(10, [f("main", [v("a", "Box<Noisy>", "own", null, "h1")])], [nA()]),
        S(11, [f("main", [v("a", "Box<Noisy>", "own", null, "h1"), v("b", "Box<Noisy>", "own", null, "h2")])], [nA(), nB()]),
        S(12, [f("main", [v("a", "Box<Noisy>", "moved", "moved → leak()"), v("b", "Box<Noisy>", "own", null, "h2"), v("r", "&'static mut Noisy", "mut", null, "h1")])], [nA("leak"), nB()],
          { n: "`Box::leak` consumes the box and hands back a `&'static mut Noisy` to the same allocation. Nothing will ever free it, so the reference is valid for the rest of the program." }),
        S(13, [f("main", [v("a", "Box<Noisy>", "moved", "moved → leak()"), v("b", "Box<Noisy>", "own", null, "h2"), v("r", "&'static mut Noisy", "mut", null, "h1")])], [hp("h1", "Noisy", 'Noisy("a (leaked)")', "16 bytes", "leak"), nB()],
          { n: "Unlike `forget`, you keep access. You can read and write the leaked value through `r`." }),
        S(14, [f("main", [v("a", "Box<Noisy>", "moved", "moved → leak()"), v("b", "Box<Noisy>", "own", null, "h2"), v("r", "&'static mut Noisy", "mut", null, "h1")])], [hp("h1", "Noisy", 'Noisy("a (leaked)")', "16 bytes", "leak"), nB()],
          { o: "a (leaked) lives on" }),
        S(15, [f("main", [v("a", "Box<Noisy>", "moved", "moved → leak()"), v("b", "Box<Noisy>", "own", null, "h2"), v("r", "&'static mut Noisy", "mut", null, "h1")])], [hp("h1", "Noisy", 'Noisy("a (leaked)")', "16 bytes", "leak"), nB()],
          { o: "end of main, b still alive" }),
        S(5, [f("Noisy::drop", [v("self", "&mut Noisy", "mut", null, "h2")]), f("main", [v("a", "Box<Noisy>", "moved", "moved → leak()"), v("b", "Box<Noisy>", "own", null, "h2"), v("r", "&'static mut Noisy", "mut", null, "h1")])], [hp("h1", "Noisy", 'Noisy("a (leaked)")', "16 bytes", "leak"), nB()],
          { o: "drop b", n: "`b` is dropped as usual. Dropping `r` does nothing: a reference doesn't own what it points to." }),
        S(16, [f("main", [v("a", "Box<Noisy>", "moved", "moved → leak()"), v("b", "Box<Noisy>", "dropped"), v("r", "&'static mut Noisy", "end")])], [hp("h1", "Noisy", 'Noisy("a (leaked)")', "16 bytes", "leak"), nB("freed")],
          { n: "The leaked value is never dropped. That's the deal you make with `Box::leak`: a `'static` reference in exchange for never getting the memory back." }),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ future size */
const fut = (st, l, vars) => f("work() future", vars, { st, l });

RF.lab({
  id: "future-size", cat: "hood", title: "An async fn is a state machine",
  q: "`work()` keeps a `[u8; 1024]` alive across an `.await`. How big is the future it returns, before it has run at all?",
  opts: ["Almost nothing: the body hasn't run, so the buffer doesn't exist yet", "At least 1024 bytes: room for the buffer is part of the future", "8 bytes: a pointer to a frame on the heap"],
  ans: 1,
  why: "The compiler turns the `async fn` into an enum, with one variant per place it can be suspended. Each variant holds the locals that are still needed after that `.await`. `buf` is used after the await, so the \"suspended at await #1\" state stores it, and the enum is as big as its largest state.",
  key: "A future is a plain value whose size is fixed at compile time: the largest set of locals it must keep across any `.await`.",
  explain: `<p>Calling an <code>async fn</code> runs none of its body. It returns a value of an anonymous type that implements <code>Future</code>. That type is roughly an enum:</p>
<ul><li><b>state 0: not started</b>: holds the arguments.</li><li><b>suspended at await #1</b>: holds every local still needed after that <code>.await</code>, plus the inner future being awaited.</li><li><b>returned</b>: holds nothing.</li></ul>
<p>Locals that don't live across an <code>.await</code> go on the normal stack of whoever calls <code>poll</code>, and vanish when <code>poll</code> returns. In the <b>Scoped</b> variant, <code>buf</code> is gone before the await, so the future only stores one <code>u8</code>.</p>
<p>The exact sizes aren't guaranteed by the language, so the program prints facts rather than numbers. Big futures cost real memory: every <code>tokio::spawn</code> stores one, and moving one copies all its bytes. Keep large buffers in a <code>Vec</code> or a smaller scope.</p>`,
  variants: [
    {
      id: "holds", name: "Held across .await",
      code: `async fn tick() {}

async fn work() -> u8 {
    let buf = [7u8; 1024];
    tick().await;
    buf[0]
}

fn main() {
    let fut = work();
    let size = std::mem::size_of_val(&fut);
    println!("future created, body not run yet");
    println!("holds the buffer: {}", size >= 1024);
    println!("small: {}", size < 64);
}`,
      err: {
        kind: "note", lines: [4, 5, 11],
        text: `note: the future is over 1 KB before it has run a single line.
      buf is used after tick().await, so the suspended state must store all 1024 bytes,
      and the future's type is as big as its largest state.`,
      },
      steps: [
        S(10, [f("main", [v("fut", "impl Future<Output = u8>", "own", "state 0: not started", "@state")]),
          fut("pending", null, [v("state", "tag", "val", "0: not started"), v("buf", "[u8; 1024]", "uninit", "1024 bytes reserved for await #1")])], [],
          { n: "`work()` returns at once. Nothing in its body ran. `fut` is a state machine value, and its layout already includes a 1024-byte slot for `buf`, because the \"suspended at await #1\" state needs it." }),
        S(11, [f("main", [v("fut", "impl Future<Output = u8>", "own", "state 0: not started", "@state"), v("size", "usize", "val", "≥ 1024")]),
          fut("pending", null, [v("state", "tag", "val", "0: not started"), v("buf", "[u8; 1024]", "uninit", "1024 bytes reserved for await #1")])], [],
          { n: "`size_of_val` measures the whole value on the stack. It's the size of the largest state plus a tag. No heap allocation is involved." }),
        S(12, [f("main", [v("fut", "impl Future<Output = u8>", "own", "state 0: not started", "@state"), v("size", "usize", "val", "≥ 1024")]),
          fut("pending", null, [v("state", "tag", "val", "0: not started"), v("buf", "[u8; 1024]", "uninit", "1024 bytes reserved for await #1")])], [],
          { o: "future created, body not run yet" }),
        S(13, [f("main", [v("fut", "impl Future<Output = u8>", "own", "state 0: not started", "@state"), v("size", "usize", "val", "≥ 1024")]),
          fut("pending", null, [v("state", "tag", "val", "0: not started"), v("buf", "[u8; 1024]", "uninit", "1024 bytes reserved for await #1")])], [],
          { o: "holds the buffer: true" }),
        S(14, [f("main", [v("fut", "impl Future<Output = u8>", "own", "state 0: not started", "@state"), v("size", "usize", "val", "≥ 1024")]),
          fut("pending", null, [v("state", "tag", "val", "0: not started"), v("buf", "[u8; 1024]", "uninit", "1024 bytes reserved for await #1")])], [],
          { o: "small: false", n: "If it were polled, it would fill `buf`, return `Pending` at `tick().await`, and keep those 1024 bytes inside itself until it resumed." }),
        S(15, [f("main", [v("fut", "impl Future<Output = u8>", "dropped"), v("size", "usize", "val", "≥ 1024")]),
          fut("killed", null, [v("state", "tag", "dropped"), v("buf", "[u8; 1024]", "dropped")])], [],
          { n: "`fut` is dropped without ever being polled. Its body never ran, but it still took up over a kilobyte of stack." }),
      ],
    },
    {
      id: "scoped", name: "Scoped",
      code: `async fn tick() {}

async fn work() -> u8 {
    let first = {
        let buf = [7u8; 1024];
        buf[0]
    };
    tick().await;
    first
}

fn main() {
    let fut = work();
    let size = std::mem::size_of_val(&fut);
    println!("future created, body not run yet");
    println!("holds the buffer: {}", size >= 1024);
    println!("small: {}", size < 64);
}`,
      steps: [
        S(13, [f("main", [v("fut", "impl Future<Output = u8>", "own", "state 0: not started", "@state")]),
          fut("pending", null, [v("state", "tag", "val", "0: not started"), v("first", "u8", "uninit", "1 byte reserved for await #1")])], [],
          { n: "Same function shape, but `buf` lives in a block that ends before the `.await`. Only `first` is needed after it, so that's all the suspended state stores." }),
        S(14, [f("main", [v("fut", "impl Future<Output = u8>", "own", "state 0: not started", "@state"), v("size", "usize", "val", "< 64")]),
          fut("pending", null, [v("state", "tag", "val", "0: not started"), v("first", "u8", "uninit", "1 byte reserved for await #1")])], [],
          { n: "When polled, `buf` would sit on the normal stack of the `poll` call and disappear when the block ends. It never has to be saved inside the future." }),
        S(15, [f("main", [v("fut", "impl Future<Output = u8>", "own", "state 0: not started", "@state"), v("size", "usize", "val", "< 64")]),
          fut("pending", null, [v("state", "tag", "val", "0: not started"), v("first", "u8", "uninit", "1 byte reserved for await #1")])], [],
          { o: "future created, body not run yet" }),
        S(16, [f("main", [v("fut", "impl Future<Output = u8>", "own", "state 0: not started", "@state"), v("size", "usize", "val", "< 64")]),
          fut("pending", null, [v("state", "tag", "val", "0: not started"), v("first", "u8", "uninit", "1 byte reserved for await #1")])], [],
          { o: "holds the buffer: false" }),
        S(17, [f("main", [v("fut", "impl Future<Output = u8>", "own", "state 0: not started", "@state"), v("size", "usize", "val", "< 64")]),
          fut("pending", null, [v("state", "tag", "val", "0: not started"), v("first", "u8", "uninit", "1 byte reserved for await #1")])], [],
          { o: "small: true", n: "A few bytes instead of over a kilobyte, for the same result. What a future stores depends on what is live at each `.await`, not on what the body touches." }),
        S(18, [f("main", [v("fut", "impl Future<Output = u8>", "dropped"), v("size", "usize", "val", "< 64")]),
          fut("killed", null, [v("state", "tag", "dropped"), v("first", "u8", "dropped")])], []),
      ],
    },
  ],
});

/* ------------------------------------------------------------------ pin */
const PIN_HEAD = `use std::future::Future;
use std::pin::{pin, Pin};
use std::task::{Context, Poll, Waker};

struct YieldOnce(bool);

impl Future for YieldOnce {
    type Output = ();
    fn poll(mut self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<()> {
        if self.0 {
            return Poll::Ready(());
        }
        self.0 = true;
        Poll::Pending
    }
}

async fn work() -> usize {
    let data = [1, 2, 3];
    let r = &data;
    YieldOnce(false).await;
    r.len()
}
`;
const cx = () => v("cx", "Context", "own", "no-op waker");
const pinned = (val) => v("fut", "Pin<&mut impl Future>", "mut", val, "@state");
const wf = (st, l, vars) => f("work() future", vars, { st, l });

RF.lab({
  id: "pin", cat: "hood", title: "Pin: values that must not move",
  q: "`work()` borrows its own local `data` across an `.await`. Why does `Pin::new(&mut fut)` refuse this future?",
  opts: ["Futures can only be polled by an async runtime like tokio", "After the first poll the future holds a pointer into itself, so moving it would leave that pointer dangling", "`Pin::new` only accepts heap pointers like `Box`"],
  ans: 1,
  why: "`data` and `r` both live inside the future's state, and `r` points at `data`. That makes the future self-referential. If it moved after the first poll, `data` would be at a new address but `r` would still hold the old one. `Pin::new` only works for `Unpin` types, which are safe to move, and async futures are not `Unpin`.",
  key: "`Pin<P>` promises the value behind `P` stays put. Use `pin!` for the stack or `Box::pin` for the heap before polling an async future.",
  explain: `<p>A reference to a local is normally fine: the local stays in its stack frame until the reference is gone. In an <code>async fn</code>, locals that live across an <code>.await</code> are stored <b>inside the future</b>. So <code>r = &amp;data</code> becomes a pointer from one field of the future to another field of the same future.</p>
<p>Moving a value in Rust copies its bytes to a new place. The pointer inside is copied unchanged, so it still points to the old location. To prevent that, <code>poll</code> takes <code>self: Pin&lt;&amp;mut Self&gt;</code>: once a future is pinned, safe code can't move it again.</p>
<ul><li><code>std::pin::pin!(fut)</code> pins it in the current stack frame. It can't be returned or moved, only polled.</li><li><code>Box::pin(fut)</code> pins it on the heap. The <code>Box</code> can move freely: only the pointer moves, not the future.</li><li><code>Pin::new</code> only accepts <code>Unpin</code> types. Most types are <code>Unpin</code>, like <code>YieldOnce</code> here. Async futures aren't.</li></ul>
<p><code>.await</code> and runtimes like tokio do the pinning for you. You meet <code>Pin</code> when you poll a future by hand or write your own <code>Future</code>. The <code>Waker::noop()</code> here is a waker that does nothing, enough to call <code>poll</code> twice without a runtime.</p>`,
  variants: [
    {
      id: "works", name: "pin!",
      code: PIN_HEAD + `
fn main() {
    let mut cx = Context::from_waker(Waker::noop());
    let mut fut = pin!(work());
    println!("{:?}", fut.as_mut().poll(&mut cx));
    println!("{:?}", fut.as_mut().poll(&mut cx));
}`,
      steps: [
        S(26, [f("main", [cx()])], [],
          { n: "A `Context` carries the waker a future would use to ask to be polled again. A no-op waker is enough here: you'll poll by hand." }),
        S(27, [f("main", [cx(), pinned("state 0: not started")]), wf("pending", null, [v("state", "tag", "val", "0: not started")])], [],
          { n: "`work()` builds the future. `pin!` moves it into a hidden slot in `main`'s frame and gives you a `Pin<&mut _>` to it. From here on, safe code can't move the future." }),
        S(19, [f("main", [cx(), pinned("polling")]), wf("run", 19, [v("state", "tag", "val", "running"), v("data", "[i32; 3]", "own", "[1, 2, 3]")])], [],
          { n: "The first `poll` starts the body. `data` is needed after the `.await`, so it's stored inside the future, not in a normal stack frame." }),
        S(20, [f("main", [cx(), pinned("polling")]), wf("run", 20, [v("state", "tag", "val", "running"), v("data", "[i32; 3]", "own", "[1, 2, 3]"), v("r", "&[i32; 3]", "ref", null, "@data")])], [],
          { n: "`r` points at `data`, and both are fields of the same future. The future now holds a pointer into itself." }),
        S(21, [f("main", [cx(), pinned("polling")]), wf("wait", 21, [v("state", "tag", "val", "suspended at await #1"), v("data", "[i32; 3]", "own", "[1, 2, 3]"), v("r", "&[i32; 3]", "ref", null, "@data")])], [],
          { n: "`YieldOnce` returns `Pending` the first time. The future records that it stopped at await #1 and returns `Pending` too. `data` and `r` stay inside it." }),
        S(28, [f("main", [cx(), pinned("suspended at await #1")]), wf("wait", 21, [v("state", "tag", "val", "suspended at await #1"), v("data", "[i32; 3]", "own", "[1, 2, 3]"), v("r", "&[i32; 3]", "ref", null, "@data")])], [],
          { o: "Pending", n: "Back in `main`. The future is still in the same place, because it's pinned." }),
        S(22, [f("main", [cx(), pinned("polling")]), wf("run", 22, [v("state", "tag", "val", "resumed after await #1"), v("data", "[i32; 3]", "own", "[1, 2, 3]"), v("r", "&[i32; 3]", "ref", null, "@data")])], [],
          { n: "The second `poll` jumps straight to the code after the `.await`. `r` still points at `data`, so `r.len()` is safe and returns 3." }),
        S(29, [f("main", [cx(), pinned("returned")]), wf("done", null, [v("state", "tag", "val", "returned"), v("data", "[i32; 3]", "dropped"), v("r", "&[i32; 3]", "end")])], [],
          { o: "Ready(3)", n: "The future finished. Polling it again would panic." }),
        S(30, [f("main", [v("cx", "Context", "dropped"), v("fut", "Pin<&mut impl Future>", "dropped")])], []),
      ],
    },
    {
      id: "broken", name: "Pin::new",
      code: PIN_HEAD.replace("use std::pin::{pin, Pin};", "use std::pin::Pin;") + `
fn main() {
    let mut cx = Context::from_waker(Waker::noop());
    let mut fut = work();
    println!("{:?}", Pin::new(&mut fut).poll(&mut cx));
    let mut moved = fut;
    println!("{:?}", Pin::new(&mut moved).poll(&mut cx));
}`,
      err: {
        kind: "compile", lines: [28, 30],
        text: `error[E0277]: \`{async fn body of work()}\` cannot be unpinned
  --> src/main.rs:28:31
   |
18 | async fn work() -> usize {
   |                    ----- within this \`impl Future<Output = usize>\`
...
28 |     println!("{:?}", Pin::new(&mut fut).poll(&mut cx));
   |                      -------- ^^^^^^^^ within \`impl Future<Output = usize>\`, the trait \`Unpin\` is not implemented for \`{async fn body of work()}\`
   |                      |
   |                      required by a bound introduced by this call
   |
   = note: consider using the \`pin!\` macro
           consider using \`Box::pin\` if you need to access the pinned value outside of the current scope`,
      },
      steps: [
        S(27, [f("main", [cx(), v("fut", "impl Future<Output = usize>", "own", "state 0: not started")]), f("fut", [v("state", "tag", "val", "0: not started")], { st: "pending" })], [],
          { n: "`fut` is a plain, unpinned local. Moving it now would be harmless: nothing points into it yet." }),
        S(28, [f("main", [cx(), v("fut", "impl Future<Output = usize>", "own", "suspended at await #1")]), f("fut", [v("state", "tag", "val", "suspended at await #1"), v("data", "[i32; 3]", "own", "[1, 2, 3]"), v("r", "&[i32; 3]", "ref", null, "@data")], { st: "wait" })], [],
          { n: "Hypothetically, if `Pin::new` accepted it: the first poll runs to the `.await`. Now `r`, inside `fut`, points at `data`, also inside `fut`." }),
        S(29, [f("main", [cx(), v("fut", "impl Future<Output = usize>", "moved", "moved out"), v("moved", "impl Future<Output = usize>", "own", "suspended at await #1")]),
          f("fut", [v("state", "tag", "moved"), v("data", "[i32; 3]", "moved", "old bytes"), v("r", "&[i32; 3]", "moved")], { st: "killed" }),
          f("moved", [v("state", "tag", "val", "suspended at await #1"), v("data", "[i32; 3]", "own", "[1, 2, 3]"), v("r", "&[i32; 3]", "bad", "dangling", "@fut.data")], { st: "wait" })], [],
          { n: "`let mut moved = fut;` copies the future's bytes to a new place. `data` moves with them, but the address stored in `r` is copied unchanged: it still points at the old `fut.data`." }),
        S(30, [f("main", [cx(), v("fut", "impl Future<Output = usize>", "moved", "moved out"), v("moved", "impl Future<Output = usize>", "own", "suspended at await #1")]),
          f("fut", [v("state", "tag", "moved"), v("data", "[i32; 3]", "moved", "old bytes"), v("r", "&[i32; 3]", "moved")], { st: "killed" }),
          f("moved", [v("state", "tag", "val", "suspended at await #1"), v("data", "[i32; 3]", "own", "[1, 2, 3]"), v("r", "&[i32; 3]", "bad", "dangling", "@fut.data")], { st: "wait" })], [],
          { n: "Resuming would run `r.len()` through a dangling pointer. That's why `Pin::new` requires `Unpin` and rustc rejects line 28. The fix is `pin!(work())` or `Box::pin(work())`, as the error suggests." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ enum layout */
const elShapes = "Circle: tag 0 (8 bytes) · r 1.0 · unused ×8 | Rect: tag 1 (8 bytes) · w 2.0 · h 3.0";
const elMain = (extra = []) => f("main", [v("shapes", "[Shape; 2]", "val", elShapes), ...extra]);
const elMsgs = "Quit: tag 0 · unused ×1024 | Data: tag 1 · 7 7 7 … ×1024";
const elBox = (st = "live") => hp("el1", "[u8; 1024]", "[7, 7, 7, …]", "1024 bytes", st);
RF.lab({
  id: "enum-layout", cat: "hood", title: "How big is an enum?",
  q: "`enum Msg { Quit, Data([u8; 1024]) }`. How many bytes does a `Msg::Quit` value take?",
  opts: ["1: `Quit` carries no data, so it's just the tag", "1025: every `Msg` is as big as its largest variant, plus a tag", "1032: 1025 rounded up to a multiple of 8"],
  ans: 1,
  why: "An enum has one size for all its values, so that a `Msg` can sit in a variable, an array or a `Vec` slot no matter which variant it holds. That size is the largest variant plus a tag. `[u8; 1024]` has alignment 1, so no rounding: 1025 bytes, even for `Quit`.",
  key: "An enum is a tag plus room for its largest variant, rounded up to its alignment. One huge variant makes every value huge: box it.",
  explain: `<p>An enum value holds two things: a <b>tag</b> (which variant this is) and the variant's fields. All variants share the same bytes, so the enum is as big as its largest variant plus the tag, rounded up to the alignment. <code>match</code> reads the tag first, then knows how to read the rest.</p>
<ul><li>A C-like enum such as <code>Dir</code> is only a tag: 1 byte. <code>Dir::Down as u8</code> gives you the tag value.</li><li><code>Shape::Rect(f64, f64)</code> needs 16 bytes and <code>f64</code> has alignment 8, so the tag takes 8 bytes: rustc widens it to the payload's alignment instead of leaving padding. 8 + 16 = 24. A <code>Circle</code> leaves 8 bytes unused.</li><li><code>Option&lt;u8&gt;</code> is a tag plus a byte: 2. <code>Result&lt;u32, ()&gt;</code> is a 4-byte tag plus the <code>u32</code>: 8. <code>Option&lt;bool&gt;</code> is 1, because it hides <code>None</code> in a value <code>bool</code> never uses. The <b>Option&lt;Box&lt;T&gt;&gt; costs nothing</b> lab covers that trick, and <b>Size, alignment and padding</b> covers the rounding rules.</li></ul>
<p>The price of one big variant: every value pays for it. An array of 1000 <code>Msg::Quit</code>s is about 1 MB. Moving a <code>Msg</code> copies 1025 bytes. The fix in the <b>Boxed</b> variant puts the big payload on the heap. Now the variant holds an 8-byte pointer, and since a <code>Box</code> is never null, <code>Quit</code> is stored as null: no tag at all, 8 bytes.</p>
<p>rustc doesn't warn you about this. Clippy's <code>large_enum_variant</code> lint does.</p>`,
  variants: [
    {
      id: "big", name: "Inline array",
      code: `use std::mem::{size_of, size_of_val};

enum Dir {
    Up,
    Down,
}

enum Shape {
    Circle(f64),
    Rect(f64, f64),
}

enum Msg {
    Quit,
    Data([u8; 1024]),
}

fn area(s: &Shape) -> f64 {
    match s {
        Shape::Circle(r) => 3.0 * r * r,
        Shape::Rect(w, h) => w * h,
    }
}

fn main() {
    println!("Dir: {} (Up = {}, Down = {})", size_of::<Dir>(), Dir::Up as u8, Dir::Down as u8);
    let shapes = [Shape::Circle(1.0), Shape::Rect(2.0, 3.0)];
    println!("Shape: {} (areas {} {})", size_of::<Shape>(), area(&shapes[0]), area(&shapes[1]));
    println!("Option<u8>: {}", size_of::<Option<u8>>());
    println!("Option<bool>: {}", size_of::<Option<bool>>());
    println!("Result<u32, ()>: {}", size_of::<Result<u32, ()>>());
    let msgs = [Msg::Quit, Msg::Data([7; 1024])];
    println!("Msg: {}, two of them: {}", size_of::<Msg>(), size_of_val(&msgs));
    if let Msg::Data(bytes) = &msgs[1] {
        println!("data len: {}", bytes.len());
    }
}`,
      steps: [
        S(26, [f("main", [])], [],
          { o: "Dir: 1 (Up = 0, Down = 1)", n: "`Dir` has no data, so a value is just its tag. The compiler numbers variants from 0, and `as u8` reads the tag out." }),
        S(27, [elMain()], [],
          { n: "Each `Shape` is 24 bytes on the stack: an 8-byte tag, then 16 bytes of payload. The tag is widened to 8 so the `f64`s start at a multiple of 8. `Circle` only uses 8 of the payload bytes." }),
        S(20, [f("area", [v("s", "&Shape", "ref", null, "@main.shapes")]), elMain()], [],
          { n: "`match` reads the tag. It's 0, so the bytes after it are a `Circle`'s radius." }),
        S(21, [f("area", [v("s", "&Shape", "ref", null, "@main.shapes")]), elMain()], [],
          { n: "For the second element the tag is 1, so the same bytes are read as `w` and `h`." }),
        S(28, [elMain()], [],
          { o: "Shape: 24 (areas 3 6)", n: "An 8-byte tag plus the largest variant (16): 24 bytes for every `Shape`." }),
        S(29, [elMain()], [],
          { o: "Option<u8>: 2", n: "All 256 values of a `u8` are valid, so `None` needs a real tag byte. Alignment is 1, so no padding: 2 bytes." }),
        S(30, [elMain()], [],
          { o: "Option<bool>: 1", n: "A `bool` only uses 0 and 1. `None` is stored as a value like 2, inside the same byte: no tag." }),
        S(31, [elMain()], [],
          { o: "Result<u32, ()>: 8", n: "The tag is widened to 4 bytes so the `u32` after it is 4-aligned: 4 + 4. `Err(())` carries no data, but it still costs the full 8." }),
        S(32, [elMain([v("msgs", "[Msg; 2]", "val", elMsgs)])], [],
          { n: "Two `Msg`s, both on the stack. `Quit` holds nothing, yet it reserves the same 1024 bytes as `Data`, because both live in a slot of the same size." }),
        S(33, [elMain([v("msgs", "[Msg; 2]", "val", elMsgs)])], [],
          { o: "Msg: 1025, two of them: 2050", n: "1 tag byte plus 1024 payload bytes. `[u8; 1024]` has alignment 1, so there's no rounding up. Two messages: 2050 bytes, half of it unused." }),
        S(35, [elMain([v("msgs", "[Msg; 2]", "val", elMsgs), v("bytes", "&[u8; 1024]", "ref", null, "@main.msgs")])], [],
          { o: "data len: 1024" }),
        S(37, [f("main", [v("shapes", "[Shape; 2]", "dropped"), v("msgs", "[Msg; 2]", "dropped")])], [],
          { n: "Everything here lived on the stack. Nothing to free, but `main`'s frame needed over 2 KB for two small messages." }),
      ],
    },
    {
      id: "boxed", name: "Boxed",
      code: `use std::mem::{size_of, size_of_val};

enum Msg {
    Quit,
    Data(Box<[u8; 1024]>),
}

fn main() {
    let msgs = [Msg::Quit, Msg::Data(Box::new([7; 1024]))];
    println!("Msg: {}, two of them: {}", size_of::<Msg>(), size_of_val(&msgs));
    if let Msg::Data(bytes) = &msgs[1] {
        println!("data len: {}", bytes.len());
    }
}`,
      steps: [
        S(9, [f("main", [v("msgs", "[Msg; 2]", "own", "Quit: null | Data: ptr ●", "el1")])], [elBox()],
          { n: "The 1024 bytes now live on the heap, and `Data` holds only a pointer to them. A `Box` is never null, so `Quit` is stored as the null pointer. No separate tag." }),
        S(10, [f("main", [v("msgs", "[Msg; 2]", "own", "Quit: null | Data: ptr ●", "el1")])], [elBox()],
          { o: "Msg: 8, two of them: 16", n: "From 1025 bytes down to 8. A `Quit` costs 8 bytes, and only a real `Data` pays for its 1024 bytes, once, on the heap." }),
        S(12, [f("main", [v("msgs", "[Msg; 2]", "own", "Quit: null | Data: ptr ●", "el1"), v("bytes", "&Box<[u8; 1024]>", "ref", null, "@main.msgs")])], [elBox()],
          { o: "data len: 1024", n: "`bytes` points at the `Box` inside `msgs[1]`, on the stack, and the `Box` points at the heap. Reading the data goes ref → `Box` → heap. That's the trade: a heap allocation per `Data`, in exchange for small, cheap-to-move values." }),
        S(14, [f("main", [v("msgs", "[Msg; 2]", "dropped")])], [elBox("freed")],
          { n: "Dropping `msgs` drops the `Box` inside `Data`, which frees the heap buffer. `Quit` had nothing to free." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ str-types */
const stM = (vars, l) => f("main", vars);
const stS = (val, s = "own") => v("s", "String", s, val, s === "own" ? "h1" : undefined);
const stB = (s = "own") => v("b", "Box<str>", s, s === "own" ? "ptr · len 5" : s === "moved" ? "moved → Rc::from" : null, s === "own" ? "h1" : undefined);
const stRcBox = (strong, s = "live") => hp("h2", "RcBox<str>", '"hello"', `strong ${strong} · weak 0 · 24 bytes: 16-byte header + 5 bytes + 3 padding`, s);
const stArcBox = (s = "live") => hp("h3", "ArcInner<str>", '"hello"', "strong 1 · weak 0 (atomic) · 24 bytes: 16 + 5 + 3 padding", s);
const stR = (n, s = "rc") => v(n, "Rc<str>", s, s === "rc" ? "ptr · len 5" : null, s === "rc" ? "h2" : undefined);
RF.lab({
  id: "str-types", cat: "hood", title: "String, &str, Box<str>, Rc<str> and Arc<str>",
  q: "`String` is 24 bytes on the stack. How big is an `Rc<str>`?",
  opts: ["8: just a pointer to the reference-counted box", "16: a pointer plus the length", "24: like `String`, plus the counts"],
  ans: 1,
  why: "`str` is unsized, so every pointer to it is fat: address plus length. `Rc<str>` is no exception. The strong and weak counts live on the heap next to the bytes, not in the handle. So `&str`, `Box<str>`, `Rc<str>` and `Arc<str>` are all 16 bytes, and only `String` adds a third word for capacity.",
  key: "All five hold UTF-8 bytes. `String` can grow, `Box<str>` owns exactly the bytes, `Rc<str>` and `Arc<str>` share one allocation of counts and bytes, and `&str` borrows from any of them.",
  explain: `<p><b>Fat pointers: &amp;str and &amp;[T]</b> showed that <code>&amp;str</code> is a pointer and a length, and <b>String, &amp;str and UTF-8</b> what the bytes mean. This lab compares the <i>owning</i> string types. They differ in who owns the bytes and what else sits next to them:</p>
<ul><li><code>String</code>: pointer, capacity, length (24 bytes). The buffer can have spare room, so <code>push_str</code> often doesn't reallocate.</li>
<li><code>Box&lt;str&gt;</code>: pointer and length (16 bytes). No capacity, so it can't grow. <code>into_boxed_str()</code> shrinks the buffer to the exact length first, which may reallocate.</li>
<li><code>Rc&lt;str&gt;</code> and <code>Arc&lt;str&gt;</code>: pointer and length (16 bytes) to <i>one</i> heap block holding the strong count, the weak count and then the bytes. Cloning bumps the count and copies no text. <code>Arc</code>'s counts are atomic, so it can cross threads.</li></ul>
<p>Use <code>Box&lt;str&gt;</code> or <code>Rc&lt;str&gt;</code>/<code>Arc&lt;str&gt;</code> for strings that never change after you build them: names, keys, interned identifiers. Compared with <code>Rc&lt;String&gt;</code> (the <b>Rc</b> lab), <code>Rc&lt;str&gt;</code> saves a pointer hop and an allocation. Making one from a <code>String</code> or <code>Box&lt;str&gt;</code> copies the bytes once, because the counts have to sit in front of them.</p>
<p>The <b>Temporary</b> variant shows the trap on the other side: a <code>&amp;str</code> owns nothing, so it can't outlive the <code>String</code> it points into. If you need text that doesn't borrow, see also <b>Cow: borrow until you must own</b>.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `use std::mem::size_of;
use std::rc::Rc;
use std::sync::Arc;

fn main() {
    println!("String: {}", size_of::<String>());
    println!("&str: {}", size_of::<&str>());
    println!("Box<str>: {}", size_of::<Box<str>>());
    println!("Rc<str>: {}", size_of::<Rc<str>>());
    println!("Arc<str>: {}", size_of::<Arc<str>>());

    let mut s = String::with_capacity(16);
    s.push_str("hello");
    println!("String: len {} cap {}", s.len(), s.capacity());
    let b: Box<str> = s.into_boxed_str();
    println!("Box<str>: len {}", b.len());
    let r: Rc<str> = Rc::from(b);
    let r2 = Rc::clone(&r);
    println!("{r2}: strong {}", Rc::strong_count(&r));
    let a: Arc<str> = Arc::from("hello");
    println!("{a}: strong {}", Arc::strong_count(&a));
}`,
      steps: [
        S(6, [stM([])], [], { o: "String: 24", n: "Three words: pointer, capacity, length." }),
        S(7, [stM([])], [], { o: "&str: 16", n: "Two words: pointer, length. It borrows the bytes, wherever they are." }),
        S(8, [stM([])], [], { o: "Box<str>: 16", n: "Also pointer and length, but it owns the bytes and frees them on drop. No capacity word, because it can never grow." }),
        S(9, [stM([])], [], { o: "Rc<str>: 16", n: "Still two words. The counts are on the heap, not in the handle." }),
        S(10, [stM([])], [], { o: "Arc<str>: 16" }),
        S(12, [stM([stS("ptr · cap 16 · len 0")])], [hp("h1", "heap bytes", '[·· ·· ·· ·· ·· ·· ·· ·· ·· ·· ·· ·· ·· ·· ·· ··]', "len 0 · cap 16")],
          { n: "`with_capacity(16)` allocates 16 bytes up front. None of them are used yet." }),
        S(13, [stM([stS("ptr · cap 16 · len 5")])], [hp("h1", "heap bytes", '"hello" + 11 spare', "len 5 · cap 16")],
          { n: "`push_str` copies 5 bytes into the buffer. 11 bytes of spare room stay reserved for later pushes." }),
        S(14, [stM([stS("ptr · cap 16 · len 5")])], [hp("h1", "heap bytes", '"hello" + 11 spare', "len 5 · cap 16")],
          { o: "String: len 5 cap 16" }),
        S(15, [stM([stS(null, "moved"), stB()])], [hp("h1", "heap bytes", '"hello"', "5 bytes, shrunk from 16")],
          { n: "`into_boxed_str()` consumes `s`. A `Box<str>` has nowhere to record a capacity, so the buffer is reallocated to exactly 5 bytes first. The allocator may move it while shrinking." }),
        S(16, [stM([stS(null, "moved"), stB()])], [hp("h1", "heap bytes", '"hello"', "5 bytes")], { o: "Box<str>: len 5" }),
        S(17, [stM([stS(null, "moved"), stB("moved"), stR("r")])], [hp("h1", "heap bytes", '"hello"', "5 bytes", "freed"), stRcBox(1)],
          { n: "An `Rc<str>` needs its counts directly in front of the bytes, in one block. So `Rc::from` allocates a new block, copies the 5 bytes in and frees the `Box`'s buffer. The block is 16 bytes of counts plus 5 bytes of text, rounded up to 24 so its size is a multiple of its alignment, 8: 3 bytes of padding at the end." }),
        S(18, [stM([stS(null, "moved"), stB("moved"), stR("r"), stR("r2")])], [hp("h1", "heap bytes", '"hello"', "5 bytes", "freed"), stRcBox(2)],
          { n: "Cloning copies the 16-byte handle and adds 1 to the strong count. The text isn't copied." }),
        S(19, [stM([stS(null, "moved"), stB("moved"), stR("r"), stR("r2")])], [hp("h1", "heap bytes", '"hello"', "5 bytes", "freed"), stRcBox(2)],
          { o: "hello: strong 2", n: "`Rc<str>` derefs to `&str`, so it prints like any string." }),
        S(20, [stM([stS(null, "moved"), stB("moved"), stR("r"), stR("r2"), v("a", "Arc<str>", "rc", "ptr · len 5", "h3")])], [hp("h1", "heap bytes", '"hello"', "5 bytes", "freed"), stRcBox(2), stArcBox()],
          { n: "Same layout for `Arc<str>`: counts, then bytes, in one block. The bytes are copied from the literal in static memory. The counts are atomic, so clones can go to other threads." }),
        S(21, [stM([stS(null, "moved"), stB("moved"), stR("r"), stR("r2"), v("a", "Arc<str>", "rc", "ptr · len 5", "h3")])], [hp("h1", "heap bytes", '"hello"', "5 bytes", "freed"), stRcBox(2), stArcBox()],
          { o: "hello: strong 1" }),
        S(22, [stM([stS(null, "moved"), stB("moved"), stR("r", "dropped"), stR("r2", "dropped"), v("a", "Arc<str>", "dropped")])], [hp("h1", "heap bytes", '"hello"', "5 bytes", "freed"), stRcBox(0, "freed"), stArcBox("freed")],
          { n: "Locals drop in reverse order. `r2` takes the count to 1, `r` to 0, which frees the block, counts and bytes together." }),
      ],
    },
    {
      id: "temporary", name: "Temporary",
      code: `fn main() {
    let s: &str = String::from("hi").as_str();
    println!("{s}");
}`,
      err: {
        kind: "compile", lines: [2, 3],
        text: `error[E0716]: temporary value dropped while borrowed
 --> src/main.rs:2:19
  |
2 |     let s: &str = String::from("hi").as_str();
  |                   ^^^^^^^^^^^^^^^^^^         - temporary value is freed at the end of this statement
  |                   |
  |                   creates a temporary value which is freed while still in use
3 |     println!("{s}");
  |                - borrow later used here
  |
help: consider using a \`let\` binding to create a longer lived value
  |
2 ~     let binding = String::from("hi");
3 ~     let s: &str = binding.as_str();
  |`,
      },
      steps: [
        S(2, [stM([v("(temp)", "String", "own", "ptr · cap 2 · len 2", "h1"), v("s", "&str", "ref", "ptr · len 2", "h1")])], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")],
          { n: "`String::from(\"hi\")` creates a `String` that no variable owns: a temporary. `.as_str()` borrows its buffer." }),
        S(2, [stM([v("(temp)", "String", "dropped"), v("s", "&str", "bad", "dangling", "h1")])], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2", "freed")],
          { n: "Temporaries are dropped at the end of the statement, at the `;`. The buffer is freed and `s` would point at freed memory." }),
        S(3, [stM([v("(temp)", "String", "dropped"), v("s", "&str", "bad", "dangling", "h1")])], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2", "freed")],
          { n: "Using `s` here is what makes it an error. The fix is to give the `String` a name, `let owned = String::from(\"hi\");`, and borrow from that, or keep an owning type such as `String` or `Box<str>`." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ zst */
const zsM = (vars) => [f("main", vars)];
const zsBase = (s = "val") => [
  v("unit", "()", s, "0 bytes"), v("m", "Marker", s, "0 bytes"),
  v("p", "PhantomData<String>", s, "0 bytes"), v("empty", "[u8; 0]", s, "0 bytes"),
];
RF.lab({
  id: "zst", cat: "hood", title: "Zero-sized types: (), empty structs and PhantomData",
  q: "You push `()` onto a `Vec<()>` a million times. How many bytes does the `Vec` allocate on the heap?",
  opts: ["1,000,000: one byte per element", "0: each element is 0 bytes, so there is nothing to allocate", "8,000,000: one pointer per element"],
  ans: 1,
  why: "`()` has size 0, so a million of them take 0 bytes. `Vec` never allocates for a zero-sized element type: it uses a dangling pointer, counts the length, and reports a capacity of `usize::MAX`.",
  key: "Zero-sized types exist only at compile time. They carry type information, but cost no memory and no allocation, and the compiler removes the code that moves them.",
  explain: `<p>A type with nothing to store has size 0: <code>()</code>, a unit struct like <code>struct Marker;</code>, <code>PhantomData&lt;T&gt;</code> for any <code>T</code>, and empty arrays like <code>[u8; 0]</code>. These are <b>zero-sized types</b> (ZSTs). Values of them still exist for the type checker, but they occupy no bytes, so reading, writing or moving one compiles to nothing.</p>
<p>Collections take advantage of this. A <code>Vec&lt;()&gt;</code> never allocates: its pointer is a dangling non-null placeholder, <code>len</code> counts the pushes, and <code>capacity()</code> is <code>usize::MAX</code>, which the docs guarantee for ZSTs. It's just a counter with a <code>Vec</code> interface.</p>
<p>The standard library's <code>HashSet&lt;K&gt;</code> is a wrapper around <code>HashMap&lt;K, ()&gt;</code>. Because the value type is zero-sized, each entry stores only the key. <code>insert</code> on the map returns <code>Option&lt;()&gt;</code>: <code>None</code> for a new key, <code>Some(())</code> for one that was already there, which is the <code>bool</code> that <code>HashSet::insert</code> reports.</p>
<p>The <b>ZST fields</b> variant puts <code>PhantomData</code> inside a struct (as in <b>PhantomData and typestate</b>) and shows that it adds nothing, while <code>Option&lt;()&gt;</code> is not free.</p>`,
  variants: [
    {
      id: "works", name: "Sizes",
      code: `use std::collections::{HashMap, HashSet};
use std::marker::PhantomData;
use std::mem::{size_of, size_of_val};

struct Marker;

fn main() {
    let unit = ();
    let m = Marker;
    let p: PhantomData<String> = PhantomData;
    let empty: [u8; 0] = [];
    println!("(): {}", size_of_val(&unit));
    println!("Marker: {}", size_of_val(&m));
    println!("PhantomData<String>: {}", size_of_val(&p));
    println!("[u8; 0]: {}", size_of_val(&empty));

    let mut v: Vec<()> = Vec::new();
    for _ in 0..1_000_000 {
        v.push(());
    }
    println!("len: {}", v.len());
    println!("capacity is usize::MAX: {}", v.capacity() == usize::MAX);

    let mut seen: HashMap<&str, ()> = HashMap::new();
    println!("insert ferris: {:?}", seen.insert("ferris", ()));
    println!("insert ferris again: {:?}", seen.insert("ferris", ()));
    let set: HashSet<&str> = seen.into_keys().collect();
    println!("set: {:?}", set);
    println!("same size: {}", size_of::<HashSet<&str>>() == size_of::<HashMap<&str, ()>>());
}`,
      steps: [
        S(11, zsM(zsBase()), [],
          { n: "Four local variables, and none of them takes a byte of `main`'s stack frame. They exist for the type checker only." }),
        S(12, zsM(zsBase()), [], { o: "(): 0", n: "`()`, the unit type, has exactly one value, so there is nothing to record." }),
        S(13, zsM(zsBase()), [], { o: "Marker: 0", n: "A struct with no fields is the same: one possible value, zero bytes." }),
        S(14, zsM(zsBase()), [], { o: "PhantomData<String>: 0", n: "`PhantomData<String>` tells the compiler to act as if a `String` were here, without storing one." }),
        S(15, zsM(zsBase()), [], { o: "[u8; 0]: 0", n: "An array of zero elements of any type is 0 bytes too." }),
        S(17, zsM([...zsBase(), v("v", "Vec<()>", "own", "ptr dangling · len 0 · cap usize::MAX")]), [],
          { n: "A new `Vec<()>`. Its capacity is already `usize::MAX`: it can hold that many zero-byte elements in zero bytes." }),
        S(19, zsM([...zsBase(), v("v", "Vec<()>", "own", "ptr dangling · len 1000000 · cap usize::MAX")]), [],
          { n: "A million pushes. Each one only increments `len`. There is no element data to copy and never a reason to grow, so the HEAP column stays empty." }),
        S(21, zsM([...zsBase(), v("v", "Vec<()>", "own", "ptr dangling · len 1000000 · cap usize::MAX")]), [], { o: "len: 1000000" }),
        S(22, zsM([...zsBase(), v("v", "Vec<()>", "own", "ptr dangling · len 1000000 · cap usize::MAX")]), [],
          { o: "capacity is usize::MAX: true", n: "Guaranteed by the docs for every zero-sized element type." }),
        S(25, zsM([...zsBase(), v("v", "Vec<()>", "own", "len 1000000"), v("seen", "HashMap<&str, ()>", "own", "len 1", "h1")]),
          [hp("h1", "hash table", '["ferris"]', "each slot: a 16-byte &str key, 0-byte value")],
          { o: "insert ferris: None", n: "Unlike `Vec<()>`, a map has keys to store, so the first insert allocates a table. The `()` values take no space in it. `None` means the key is new." }),
        S(26, zsM([...zsBase(), v("v", "Vec<()>", "own", "len 1000000"), v("seen", "HashMap<&str, ()>", "own", "len 1", "h1")]),
          [hp("h1", "hash table", '["ferris"]', "each slot: a 16-byte &str key, 0-byte value")],
          { o: "insert ferris again: Some(())", n: "`Some(())` means the key was already there. `None`/`Some(())` is a yes/no answer: exactly what a set's `insert` needs." }),
        S(27, zsM([...zsBase(), v("v", "Vec<()>", "own", "len 1000000"), v("seen", "HashMap<&str, ()>", "moved", "into_keys"), v("set", "HashSet<&str>", "own", "len 1", "h2")]),
          [hp("h1", "hash table", '["ferris"]', "seen's table", "freed"), hp("h2", "hash table", '["ferris"]', "keys only")],
          { n: "`into_keys` consumes the map, and `collect` builds a `HashSet` from the keys. The old table is freed once the iterator finishes." }),
        S(28, zsM([...zsBase(), v("v", "Vec<()>", "own", "len 1000000"), v("set", "HashSet<&str>", "own", "len 1", "h2")]),
          [hp("h2", "hash table", '["ferris"]', "keys only")], { o: 'set: {"ferris"}' }),
        S(29, zsM([...zsBase(), v("v", "Vec<()>", "own", "len 1000000"), v("set", "HashSet<&str>", "own", "len 1", "h2")]),
          [hp("h2", "hash table", '["ferris"]', "keys only")],
          { o: "same size: true", n: "`HashSet<K>` is a thin wrapper around `HashMap<K, ()>`. The zero-sized `()` is what makes that wrapper free." }),
        S(30, zsM([...zsBase("dropped"), v("v", "Vec<()>", "dropped"), v("set", "HashSet<&str>", "dropped")]),
          [hp("h2", "hash table", '["ferris"]', "keys only", "freed")],
          { n: "Dropping `v` frees nothing, because it never allocated. Only the set's table goes back to the allocator." }),
      ],
    },
    {
      id: "fields", name: "ZST fields",
      code: `use std::marker::PhantomData;
use std::mem::size_of;

struct Km;
struct Mi;

struct Distance<Unit> {
    value: f64,
    unit: PhantomData<Unit>,
}

fn main() {
    let a: Distance<Km> = Distance { value: 5.0, unit: PhantomData };
    let b: Distance<Mi> = Distance { value: 3.1, unit: PhantomData };
    println!("f64: {}", size_of::<f64>());
    println!("Distance<Km>: {}", size_of::<Distance<Km>>());
    println!("[(); 1000]: {}", size_of::<[(); 1000]>());
    println!("Option<()>: {}", size_of::<Option<()>>());
    println!("{} km, {} mi", a.value, b.value);
}`,
      err: {
        kind: "note", lines: [9, 18],
        text: `note: the PhantomData field adds nothing: Distance<Km> is 8 bytes, the same as f64.
      A thousand () take 0 bytes too. But Option<()> is 1 byte:
      () has no spare bit pattern to mean None, so Option needs a tag byte.`,
      },
      steps: [
        S(14, [f("main", [v("a", "Distance<Km>", "own", "value: 5.0 (8 bytes) · unit: 0 bytes"), v("b", "Distance<Mi>", "own", "value: 3.1 (8 bytes) · unit: 0 bytes")])], [],
          { n: "`Distance<Km>` and `Distance<Mi>` are different types, so the compiler won't let you add kilometres to miles. The `unit` field records which one, and stores nothing." }),
        S(15, [f("main", [v("a", "Distance<Km>", "own", "v v v v v v v v"), v("b", "Distance<Mi>", "own", "v v v v v v v v")])], [], { o: "f64: 8" }),
        S(16, [f("main", [v("a", "Distance<Km>", "own", "v v v v v v v v"), v("b", "Distance<Mi>", "own", "v v v v v v v v")])], [],
          { o: "Distance<Km>: 8", n: "Same as a bare `f64`. A zero-sized field takes no space and adds no padding, so the unit tag is free at runtime." }),
        S(17, [f("main", [v("a", "Distance<Km>", "own", "v v v v v v v v"), v("b", "Distance<Mi>", "own", "v v v v v v v v")])], [],
          { o: "[(); 1000]: 0", n: "1000 × 0 bytes is still 0." }),
        S(18, [f("main", [v("a", "Distance<Km>", "own", "v v v v v v v v"), v("b", "Distance<Mi>", "own", "v v v v v v v v")])], [],
          { o: "Option<()>: 1", n: "Here's the catch. `Option<()>` has two possible values, `None` and `Some(())`, and the `()` has no bits the compiler could reuse to tell them apart. So it adds a 1-byte tag: the same size as a `bool`, and for the same reason." }),
        S(19, [f("main", [v("a", "Distance<Km>", "own", "v v v v v v v v"), v("b", "Distance<Mi>", "own", "v v v v v v v v")])], [],
          { o: "5 km, 3.1 mi", n: "Reading `a.value` is a plain 8-byte load. The `PhantomData` field never appears in the compiled code." }),
        S(20, [f("main", [v("a", "Distance<Km>", "dropped"), v("b", "Distance<Mi>", "dropped")])], []),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ drop-flags */
const dfCode = (n) => `struct Noisy(&'static str);

impl Drop for Noisy {
    fn drop(&mut self) {
        println!("drop {}", self.0);
    }
}

fn consume(n: Noisy) {
    println!("consume {}", n.0);
}

fn is_even(n: u32) -> bool {
    n % 2 == 0
}

fn main() {
    let a = Noisy("a");
    let b = Noisy("b");
    if is_even(${n}) {
        consume(b);
    }
    println!("end of main ({} still here)", a.0);
}`;
const dfA = (s = "own") => v("a", "Noisy", s, s === "own" ? 'Noisy("a") · no flag needed' : null);
const dfB = (flag, s) => v("b", "Noisy", s || (flag ? "own" : "moved"), `Noisy("b") · drop flag: ${flag}`);
RF.lab({
  id: "drop-flags", cat: "hood", title: "Drop flags: who drops a value that might have moved?",
  q: "`b` is moved into `consume(b)` only if `is_even(n)` returns `true` at runtime. How does `main` know whether to drop `b` at its closing `}`?",
  opts: ["It always drops `b`, so the moved case is a double drop", "A hidden boolean on the stack, a *drop flag*, records whether `b` still holds a value", "The compiler rejects moves inside an `if`"],
  ans: 1,
  why: "The compiler can't know at compile time which branch runs, so it gives `b` a hidden drop flag. It starts at 1, the move into `consume` clears it to 0, and at the end of `main` the drop of `b` runs only if the flag is still 1. `a` is never moved, so it needs no flag.",
  key: "A value that is moved on only some paths gets a runtime drop flag. Drop still happens exactly once: in the callee if it moved, at the end of scope if it didn't.",
  explain: `<p>Most of the time the compiler knows statically whether a variable still owns its value at the end of a scope. <code>a</code> is never moved, so it is always dropped at line 24. A plain <code>let c = b;</code> always moves, so <code>b</code> is never dropped by <code>main</code>.</p>
<p>A move inside an <code>if</code> is different. Whether <code>b</code> still owns its value depends on a value only known at runtime. So the compiler adds a hidden <b>drop flag</b> next to <code>b</code> on the stack (shown in the variable's value here):</p>
<ul><li>Initializing <code>b</code> sets the flag to 1.</li><li>Moving <code>b</code> clears it to 0. Now <code>consume</code> owns the value and drops it when it returns.</li><li>At the end of <code>main</code>, the drop of <code>b</code> runs only if the flag is 1.</li></ul>
<p>Compare the two variants: the output order changes, but <code>drop b</code> is printed exactly once in each. The flag costs a byte and a branch, and the optimizer removes it whenever it can work out the answer, as it can here once <code>is_even(4)</code> is inlined. The borrow checker still treats <code>b</code> as "maybe moved" after the <code>if</code>, so you can't use it at line 23 in either variant.</p>`,
  variants: [
    {
      id: "moved", name: "Moved (true)",
      code: dfCode(4),
      steps: [
        S(18, [f("main", [dfA()])], [],
          { n: "`a` is never moved anywhere in `main`, so the compiler knows statically that it must be dropped at the end. No flag." }),
        S(19, [f("main", [dfA(), dfB(1)])], [],
          { n: "`b` might be moved on line 21, depending on a runtime value. So it gets a hidden drop flag on the stack, set to 1: \"`b` owns a value\"." }),
        S(14, [f("is_even", [v("n", "u32", "val", "4")]), f("main", [dfA(), dfB(1)])], [],
          { n: "`4 % 2 == 0` is `true`, so the `if` body runs." }),
        S(10, [f("consume", [v("n", "Noisy", "own", 'Noisy("b")')]), f("main", [dfA(), dfB(0)])], [],
          { o: "consume b", n: "Moving `b` into `consume` copies its bytes into `n` and clears the flag to 0. `main` no longer owns it." }),
        S(5, [f("Noisy::drop", [v("self", "&mut Noisy", "mut", null, "@consume.n")]), f("consume", [v("n", "Noisy", "own", 'Noisy("b")')]), f("main", [dfA(), dfB(0)])], [],
          { o: "drop b", n: "`consume` owns `n` and drops it at its closing `}`. This is the one drop of `b`'s value." }),
        S(23, [f("main", [dfA(), dfB(0)])], [],
          { o: "end of main (a still here)" }),
        S(24, [f("main", [dfA(), dfB(0)])], [],
          { n: "End of scope. Locals drop in reverse order, so `b` comes first. The compiler emitted `if flag { drop(b) }`, and the flag is 0: skip it." }),
        S(5, [f("Noisy::drop", [v("self", "&mut Noisy", "mut", null, "@main.a")]), f("main", [dfA(), dfB(0)])], [],
          { o: "drop a", n: "`a` has no flag: its drop is unconditional." }),
        S(24, [f("main", [dfA("dropped"), dfB(0)])], [],
          { n: "`b`'s value was dropped once, inside `consume`. `main` didn't drop it again." }),
      ],
    },
    {
      id: "kept", name: "Not moved (false)",
      code: dfCode(3),
      steps: [
        S(18, [f("main", [dfA()])], []),
        S(19, [f("main", [dfA(), dfB(1)])], [],
          { n: "Same code as before, same hidden flag: 1." }),
        S(14, [f("is_even", [v("n", "u32", "val", "3")]), f("main", [dfA(), dfB(1)])], [],
          { n: "`3 % 2 == 0` is `false`. The `if` body is skipped and `b` is not moved." }),
        S(23, [f("main", [dfA(), dfB(1)])], [],
          { o: "end of main (a still here)", n: "The flag is still 1. `main` still owns `b`, even though the borrow checker won't let you use it here: it has to assume the move might have happened." }),
        S(5, [f("Noisy::drop", [v("self", "&mut Noisy", "mut", null, "@main.b")]), f("main", [dfA(), dfB(1)])], [],
          { o: "drop b", n: "At the closing `}`, `b` drops first. The flag is 1, so `main` runs `drop` on it this time." }),
        S(5, [f("Noisy::drop", [v("self", "&mut Noisy", "mut", null, "@main.a")]), f("main", [dfA(), dfB(0, "dropped")])], [],
          { o: "drop a" }),
        S(24, [f("main", [dfA("dropped"), dfB(0, "dropped")])], [],
          { n: "Same total as the other variant: `drop b` once and `drop a` once. Only where and when `b` was dropped changed." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ as-casts */
const acBig = v("big", "i32", "val", "300 = …0001_0010_1100");
const acA = v("a", "u8", "val", "44 = 0010_1100");
const acNeg = v("neg", "i8", "val", "-1 = 1111_1111");
const acB = v("b", "u8", "val", "255 = 1111_1111");
const acC = v("c", "i32", "val", "-1 = 1111_1111 ×4 bytes");
const acTop = v("top", "u8", "val", "255 = 1111_1111");
const acD = v("d", "i8", "val", "-1 = 1111_1111");
const acE = v("e", "u32", "val", "4294967295 = 1111_1111 ×4 bytes");
const acX = v("x", "f64", "val", "3.9");
const acT = v("t", "i32", "val", "3 (fraction dropped)");
const acS = v("s", "u32", "val", "0 (clamped to u32::MIN)");
const acN = v("n", "i32", "val", "0 (NaN becomes 0)");
const acM = v("m", "i32", "val", "2147483647 = 0111_1111 1111_1111 ×3");

RF.lab({
  id: "as-casts", cat: "hood", title: "as casts: truncate, sign-extend, saturate",
  q: "`let big: i32 = 300;` What is `big as u8`?",
  opts: ["255: it clamps to the largest `u8`", "44", "It panics: 300 doesn't fit in a `u8`"],
  ans: 1,
  why: "Casting to a smaller integer keeps only the low bits. 300 is `1_0010_1100` in binary. The low 8 bits are `0010_1100`, which is 44 (300 - 256). Integer-to-integer `as` never clamps and never panics.",
  key: "Between integers, `as` reinterprets bits: it truncates or sign-extends. From float to integer, `as` rounds toward zero and saturates, and NaN becomes 0.",
  explain: `<p><code>as</code> never fails. It always produces a value, so each kind of cast has a fixed rule:</p>
<ul><li><b>Integer to smaller integer</b>: keep the low bits, throw away the rest. <code>300i32 as u8</code> = 44.</li><li><b>Same size, other signedness</b>: same bits, read differently. <code>-1i8</code> is <code>1111_1111</code>, which as a <code>u8</code> is 255. <code>255u8 as i8</code> goes back to -1.</li><li><b>Smaller to larger</b>: a signed source is <i>sign-extended</i> (the top bit is copied), so <code>-1i8 as i32</code> is still -1. A negative to a wider unsigned type, like <code>-1i32 as u32</code>, gives the all-ones pattern 4294967295.</li><li><b>Float to integer</b>: drop the fraction (round toward zero), then <i>saturate</i> to the target's range. <code>-5.5 as u32</code> = 0, <code>1e10 as i32</code> = <code>i32::MAX</code>, NaN = 0. Since Rust 1.45 this is defined behaviour, not UB.</li></ul>
<p>The <b>Surprise</b> variant shows why this matters: <code>len as u8</code> for a 300-item <code>Vec</code> silently writes 44. When a value might not fit, use <code>u8::try_from(len)</code>, which returns an <code>Err</code> instead of the wrong number (see <b>From, Into and TryFrom</b>).</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let big: i32 = 300;
    let a = big as u8;
    println!("300i32 as u8 = {a}");
    let neg: i8 = -1;
    let b = neg as u8;
    let c = neg as i32;
    println!("-1i8 as u8 = {b}, as i32 = {c}");
    let top: u8 = 255;
    let d = top as i8;
    let e = -1i32 as u32;
    println!("255u8 as i8 = {d}, -1i32 as u32 = {e}");
    let x = 3.9_f64;
    let t = x as i32;
    let s = -5.5_f64 as u32;
    println!("3.9 as i32 = {t}, -5.5 as u32 = {s}");
    let n = f64::NAN as i32;
    let m = 1e10_f64 as i32;
    println!("NaN as i32 = {n}, 1e10 as i32 = {m}, max: {}", m == i32::MAX);
}`,
      steps: [
        S(2, [f("main", [acBig])], [],
          { n: "`big` is 4 bytes. 300 needs 9 bits: `1_0010_1100`. The higher bytes are all zero." }),
        S(3, [f("main", [acBig, acA])], [],
          { n: "`as u8` keeps the lowest byte, `0010_1100`, and drops the ninth bit. That's 300 - 256 = 44. No clamping, no panic." }),
        S(4, [f("main", [acBig, acA])], [], { o: "300i32 as u8 = 44" }),
        S(5, [f("main", [acBig, acA, acNeg])], [],
          { n: "In two's complement, -1 is all ones: `1111_1111`." }),
        S(6, [f("main", [acBig, acA, acNeg, acB])], [],
          { n: "`i8` to `u8` is the same size, so the bits are copied unchanged. Read as unsigned, `1111_1111` is 255." }),
        S(7, [f("main", [acBig, acA, acNeg, acB, acC])], [],
          { n: "Widening a signed value *sign-extends*: the top bit (1) fills the 3 new bytes. 32 ones is still -1 as an `i32`." }),
        S(8, [f("main", [acBig, acA, acNeg, acB, acC])], [], { o: "-1i8 as u8 = 255, as i32 = -1" }),
        S(9, [f("main", [acBig, acA, acNeg, acB, acC, acTop])], []),
        S(10, [f("main", [acBig, acA, acNeg, acB, acC, acTop, acD])], [],
          { n: "The reverse: `1111_1111` read as signed is -1. Round-tripping `u8` and `i8` never loses bits, it only changes the meaning." }),
        S(11, [f("main", [acBig, acA, acNeg, acB, acC, acTop, acD, acE])], [],
          { n: "-1 as an `i32` is 32 ones. As a `u32` those same bits mean 2^32 - 1 = 4294967295." }),
        S(12, [f("main", [acBig, acA, acNeg, acB, acC, acTop, acD, acE])], [], { o: "255u8 as i8 = -1, -1i32 as u32 = 4294967295" }),
        S(13, [f("main", [acBig, acA, acNeg, acB, acC, acTop, acD, acE, acX])], []),
        S(14, [f("main", [acBig, acA, acNeg, acB, acC, acTop, acD, acE, acX, acT])], [],
          { n: "Float to integer is a different rule: it converts the value, not the bits. The fraction is dropped (round toward zero), so 3.9 becomes 3, not 4." }),
        S(15, [f("main", [acBig, acA, acNeg, acB, acC, acTop, acD, acE, acX, acT, acS])], [],
          { n: "-5.5 becomes -5, which is below `u32`'s range. Float casts *saturate*: anything too small becomes the minimum, 0." }),
        S(16, [f("main", [acBig, acA, acNeg, acB, acC, acTop, acD, acE, acX, acT, acS])], [], { o: "3.9 as i32 = 3, -5.5 as u32 = 0" }),
        S(17, [f("main", [acBig, acA, acNeg, acB, acC, acTop, acD, acE, acX, acT, acS, acN])], [],
          { n: "NaN has no sensible integer value. Rust defines it as 0." }),
        S(18, [f("main", [acBig, acA, acNeg, acB, acC, acTop, acD, acE, acX, acT, acS, acN, acM])], [],
          { n: "10 billion is too big for an `i32`, so it saturates to `i32::MAX`, 2147483647: a 0 sign bit and 31 ones." }),
        S(19, [f("main", [acBig, acA, acNeg, acB, acC, acTop, acD, acE, acX, acT, acS, acN, acM])], [],
          { o: "NaN as i32 = 0, 1e10 as i32 = 2147483647, max: true" }),
      ],
    },
    {
      id: "surprise", name: "Surprise",
      code: `fn main() {
    let ids: Vec<u32> = (0..300).collect();
    let len = ids.len();
    let header = len as u8;
    println!("items: {len}, header byte: {header}");
    let checked = u8::try_from(len);
    println!("try_from ok: {}", checked.is_ok());
}`,
      err: {
        kind: "note", lines: [4],
        text: `note: "header byte: 44" for a list of 300 items.
      \`len as u8\` keeps the low 8 bits of 300 and drops the rest.
      No warning at compile time, no panic at run time.`,
      },
      steps: [
        S(2, [f("main", [v("ids", "Vec<u32>", "own", null, "h1")])], [hp("h1", "[u32; 300]", "[0, 1, 2, …, 299]", "len 300 · cap 300")],
          { n: "Say you are writing a file format where the item count goes in a one-byte header." }),
        S(3, [f("main", [v("ids", "Vec<u32>", "own", null, "h1"), v("len", "usize", "val", "300 = …0001_0010_1100")])], [hp("h1", "[u32; 300]", "[0, 1, 2, …, 299]", "len 300 · cap 300")]),
        S(4, [f("main", [v("ids", "Vec<u32>", "own", null, "h1"), v("len", "usize", "val", "300 = …0001_0010_1100"), v("header", "u8", "bad", "44 = 0010_1100")])], [hp("h1", "[u32; 300]", "[0, 1, 2, …, 299]", "len 300 · cap 300")],
          { n: "`as u8` truncates: only the low byte survives. The header now claims 44 items. A reader of this file would stop after 44 and lose the other 256." }),
        S(5, [f("main", [v("ids", "Vec<u32>", "own", null, "h1"), v("len", "usize", "val", "300 = …0001_0010_1100"), v("header", "u8", "bad", "44 = 0010_1100")])], [hp("h1", "[u32; 300]", "[0, 1, 2, …, 299]", "len 300 · cap 300")],
          { o: "items: 300, header byte: 44" }),
        S(6, [f("main", [v("ids", "Vec<u32>", "own", null, "h1"), v("len", "usize", "val", "300 = …0001_0010_1100"), v("header", "u8", "bad", "44 = 0010_1100"), v("checked", "Result<u8, TryFromIntError>", "val", "Err(out of range)")])], [hp("h1", "[u32; 300]", "[0, 1, 2, …, 299]", "len 300 · cap 300")],
          { n: "`u8::try_from(len)` checks the range first. 300 doesn't fit, so you get an `Err` you must handle, instead of a wrong number." }),
        S(7, [f("main", [v("ids", "Vec<u32>", "own", null, "h1"), v("len", "usize", "val", "300 = …0001_0010_1100"), v("header", "u8", "bad", "44 = 0010_1100"), v("checked", "Result<u8, TryFromIntError>", "val", "Err(out of range)")])], [hp("h1", "[u32; 300]", "[0, 1, 2, …, 299]", "len 300 · cap 300")],
          { o: "try_from ok: false" }),
        S(8, [f("main", [v("ids", "Vec<u32>", "dropped"), v("len", "usize", "dropped"), v("header", "u8", "dropped"), v("checked", "Result<u8, TryFromIntError>", "dropped")])], [hp("h1", "[u32; 300]", "[0, 1, 2, …, 299]", "len 300 · cap 300", "freed")]),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ closure-size */
const csMain = (l, vars) => f("main", vars, { l });
const csLogHeap = (val = '""', s = "live") => hp("h1", "heap bytes", val, val === '""' ? "no allocation yet" : `len ${val.length - 2}`, s);
const csNameHeap = (s = "live") => hp("h2", "heap bytes", '"ferris"', "len 6", s);
RF.lab({
  id: "closure-size", cat: "hood", title: "A closure is a struct: what it captures decides its size",
  q: "`let c = move || name.len();` where `name` is a `String`. What does `size_of_val(&c)` print?",
  opts: ["8: a closure is a function pointer", "24: the closure holds the `String` itself (pointer, capacity, length)", "0: closures have no data, only code"],
  ans: 1,
  why: "The compiler turns each closure into an anonymous struct with one field per captured variable. A `move` closure that uses `name` stores the whole `String` value in that field, and a `String` is 24 bytes on 64-bit. The code is not stored in the struct at all: it's a normal function the compiler knows statically.",
  key: "A closure's size is the size of what it captures: 0 for nothing, 8 per reference, the full value for anything it moves in.",
  explain: `<p>For every closure, rustc creates a hidden struct type with one field per captured variable, and implements <code>Fn</code>, <code>FnMut</code> or <code>FnOnce</code> for it. The body becomes a method on that struct. Creating the closure just fills in the fields, so its size is the size of its captures, plus any padding.</p>
<ul><li>Captures nothing: an empty struct, 0 bytes.</li>
<li>Captures by reference (<code>&amp;n</code> or <code>&amp;mut log</code>): one pointer, 8 bytes, no matter how big the target is.</li>
<li>Captures by value (<code>move</code>): the whole value. A <code>[u8; 32]</code> is 32 bytes, a <code>String</code> is its 24-byte header (pointer, capacity, length). The heap bytes stay where they are.</li></ul>
<p>Which way a variable is captured is covered in <b>What closures capture</b>, and which <code>Fn</code> trait the struct gets in <b>Fn, FnMut and FnOnce</b>. Because no code pointer is stored, calling a closure through a generic is a direct call, like <b>Generics are copied, dyn is looked up</b> describes.</p>
<p>The <b>Same code, two types</b> variant puts two identical closures into one <code>vec!</code>. Each closure expression gets its own struct type, so they can't share a <code>Vec&lt;T&gt;</code>. To mix them, box them as <code>Box&lt;dyn Fn(i32) -&gt; i32&gt;</code>. Both closures capture <code>k</code> on purpose: a closure that captures nothing can coerce to a plain <code>fn(i32) -&gt; i32</code> pointer, and then the <code>vec!</code> would compile.</p>`,
  variants: [
    {
      id: "works", name: "Sizes",
      code: `use std::mem::size_of_val;

fn main() {
    let n: i32 = 5;
    let buf = [0u8; 32];
    let mut log = String::new();
    let name = String::from("ferris");

    let c0 = || 1;
    let c1 = || n + 1;
    let c2 = move || buf.len();
    let mut c3 = || log.push('x');
    let c4 = move || name.len();

    println!("nothing:     {}", size_of_val(&c0));
    println!("&i32:        {}", size_of_val(&c1));
    println!("[u8; 32]:    {}", size_of_val(&c2));
    println!("&mut String: {}", size_of_val(&c3));
    println!("String:      {}", size_of_val(&c4));

    c3();
    println!("calls: {} {} {} {}", c0(), c1(), c2(), c4());
    println!("log = {log}");
}`,
      steps: [
        S(7, [csMain(7, [v("n", "i32", "val", "5"), v("buf", "[u8; 32]", "val", "[0; 32]"), v("log", "String", "own", "\"\" · no buffer"), v("name", "String", "own", null, "h2")])], [csNameHeap()], { n: "Four ordinary locals. `log` is empty, so it has no heap buffer yet: `String::new()` doesn't allocate. `name` owns 6 bytes on the heap." }),
        S(9, [csMain(9, [v("n", "i32", "val", "5"), v("buf", "[u8; 32]", "val", "[0; 32]"), v("log", "String", "own", "\"\" · no buffer"), v("name", "String", "own", null, "h2"), v("c0", "{closure}", "val", "{ }  · 0 bytes")])], [csNameHeap()], { n: "`c0` uses no outside variables. Its hidden struct has no fields at all." }),
        S(10, [csMain(10, [v("n", "i32", "val", "5"), v("buf", "[u8; 32]", "val", "[0; 32]"), v("log", "String", "own", "\"\" · no buffer"), v("name", "String", "own", null, "h2"), v("c0", "{closure}", "val", "{ }  · 0 bytes"), v("c1", "{closure}", "ref", "{ n: &i32 }  · 8 bytes", "@main.n")])], [csNameHeap()], { n: "`c1` reads `n`, so it captures `&n`. Its struct holds one field: a pointer to `main`'s `n`." }),
        S(11, [csMain(11, [v("n", "i32", "val", "5"), v("buf", "[u8; 32]", "val", "[0; 32]"), v("log", "String", "own", "\"\" · no buffer"), v("name", "String", "own", null, "h2"), v("c0", "{closure}", "val", "{ }  · 0 bytes"), v("c1", "{closure}", "ref", "{ n: &i32 }  · 8 bytes", "@main.n"), v("c2", "{closure}", "val", "{ buf: [0; 32] }  · 32 bytes")])], [csNameHeap()], { n: "`move` copies the whole array into the closure. `[u8; 32]` is `Copy`, so `main` keeps its own `buf` too." }),
        S(12, [csMain(12, [v("n", "i32", "val", "5"), v("buf", "[u8; 32]", "val", "[0; 32]"), v("log", "String", "mut", "\"\" · no buffer"), v("name", "String", "own", null, "h2"), v("c0", "{closure}", "val", "{ }  · 0 bytes"), v("c1", "{closure}", "ref", "{ n: &i32 }  · 8 bytes", "@main.n"), v("c2", "{closure}", "val", "{ buf: [0; 32] }  · 32 bytes"), v("c3", "{closure}", "mut", "{ log: &mut String }  · 8 bytes", "@main.log")])], [csNameHeap()], { n: "`push` needs `&mut log`, so `c3` stores a `&mut String`: still one pointer, 8 bytes. `log` is mutably borrowed while `c3` is in use." }),
        S(13, [csMain(13, [v("n", "i32", "val", "5"), v("buf", "[u8; 32]", "val", "[0; 32]"), v("log", "String", "mut", "\"\" · no buffer"), v("name", "String", "moved", "moved → c4"), v("c0", "{closure}", "val", "{ }  · 0 bytes"), v("c1", "{closure}", "ref", "{ n: &i32 }  · 8 bytes", "@main.n"), v("c2", "{closure}", "val", "{ buf: [0; 32] }  · 32 bytes"), v("c3", "{closure}", "mut", "{ log: &mut String }  · 8 bytes", "@main.log"), v("c4", "{closure}", "own", "{ name: String }  · 24 bytes", "h2")])], [csNameHeap()], { n: "`c4` takes `name` by value. The 24-byte `String` header (pointer, capacity, length) moves into the closure. The 6 heap bytes don't move: the closure now owns them." }),
        S(15, [csMain(15, [v("n", "i32", "val", "5"), v("buf", "[u8; 32]", "val", "[0; 32]"), v("log", "String", "mut", "\"\" · no buffer"), v("name", "String", "moved", "moved → c4"), v("c0", "{closure}", "val", "{ }  · 0 bytes"), v("c1", "{closure}", "ref", "{ n: &i32 }  · 8 bytes", "@main.n"), v("c2", "{closure}", "val", "{ buf: [0; 32] }  · 32 bytes"), v("c3", "{closure}", "mut", "{ log: &mut String }  · 8 bytes", "@main.log"), v("c4", "{closure}", "own", "{ name: String }  · 24 bytes", "h2")])], [csNameHeap()], { o: "nothing:     0" }),
        S(16, [csMain(16, [v("n", "i32", "val", "5"), v("buf", "[u8; 32]", "val", "[0; 32]"), v("log", "String", "mut", "\"\" · no buffer"), v("name", "String", "moved", "moved → c4"), v("c0", "{closure}", "val", "{ }  · 0 bytes"), v("c1", "{closure}", "ref", "{ n: &i32 }  · 8 bytes", "@main.n"), v("c2", "{closure}", "val", "{ buf: [0; 32] }  · 32 bytes"), v("c3", "{closure}", "mut", "{ log: &mut String }  · 8 bytes", "@main.log"), v("c4", "{closure}", "own", "{ name: String }  · 24 bytes", "h2")])], [csNameHeap()], { o: "&i32:        8", n: "A reference is 8 bytes on 64-bit, however big the thing it points to." }),
        S(17, [csMain(17, [v("n", "i32", "val", "5"), v("buf", "[u8; 32]", "val", "[0; 32]"), v("log", "String", "mut", "\"\" · no buffer"), v("name", "String", "moved", "moved → c4"), v("c0", "{closure}", "val", "{ }  · 0 bytes"), v("c1", "{closure}", "ref", "{ n: &i32 }  · 8 bytes", "@main.n"), v("c2", "{closure}", "val", "{ buf: [0; 32] }  · 32 bytes"), v("c3", "{closure}", "mut", "{ log: &mut String }  · 8 bytes", "@main.log"), v("c4", "{closure}", "own", "{ name: String }  · 24 bytes", "h2")])], [csNameHeap()], { o: "[u8; 32]:    32", n: "By value, the closure is as big as the array it holds." }),
        S(18, [csMain(18, [v("n", "i32", "val", "5"), v("buf", "[u8; 32]", "val", "[0; 32]"), v("log", "String", "mut", "\"\" · no buffer"), v("name", "String", "moved", "moved → c4"), v("c0", "{closure}", "val", "{ }  · 0 bytes"), v("c1", "{closure}", "ref", "{ n: &i32 }  · 8 bytes", "@main.n"), v("c2", "{closure}", "val", "{ buf: [0; 32] }  · 32 bytes"), v("c3", "{closure}", "mut", "{ log: &mut String }  · 8 bytes", "@main.log"), v("c4", "{closure}", "own", "{ name: String }  · 24 bytes", "h2")])], [csNameHeap()], { o: "&mut String: 8" }),
        S(19, [csMain(19, [v("n", "i32", "val", "5"), v("buf", "[u8; 32]", "val", "[0; 32]"), v("log", "String", "mut", "\"\" · no buffer"), v("name", "String", "moved", "moved → c4"), v("c0", "{closure}", "val", "{ }  · 0 bytes"), v("c1", "{closure}", "ref", "{ n: &i32 }  · 8 bytes", "@main.n"), v("c2", "{closure}", "val", "{ buf: [0; 32] }  · 32 bytes"), v("c3", "{closure}", "mut", "{ log: &mut String }  · 8 bytes", "@main.log"), v("c4", "{closure}", "own", "{ name: String }  · 24 bytes", "h2")])], [csNameHeap()], { o: "String:      24", n: "The size counts only the struct itself. The heap bytes of `\"ferris\"` aren't part of `size_of_val`." }),
        S(21, [csMain(21, [v("n", "i32", "val", "5"), v("buf", "[u8; 32]", "val", "[0; 32]"), v("log", "String", "mut", null, "h1"), v("name", "String", "moved", "moved → c4"), v("c0", "{closure}", "val", "{ }  · 0 bytes"), v("c1", "{closure}", "ref", "{ n: &i32 }  · 8 bytes", "@main.n"), v("c2", "{closure}", "val", "{ buf: [0; 32] }  · 32 bytes"), v("c3", "{closure}", "mut", "{ log: &mut String }  · 8 bytes", "@main.log"), v("c4", "{closure}", "own", "{ name: String }  · 24 bytes", "h2")])], [csLogHeap("\"x\""), csNameHeap()], { n: "Calling `c3` runs its body with `self.log` as the `&mut String`. The push lands in `main`'s `log`, which now allocates." }),
        S(22, [csMain(22, [v("n", "i32", "val", "5"), v("buf", "[u8; 32]", "val", "[0; 32]"), v("log", "String", "own", null, "h1"), v("name", "String", "moved", "moved → c4"), v("c0", "{closure}", "val", "{ }  · 0 bytes"), v("c1", "{closure}", "ref", "{ n: &i32 }  · 8 bytes", "@main.n"), v("c2", "{closure}", "val", "{ buf: [0; 32] }  · 32 bytes"), v("c3", "{closure}", "end", "borrow of log over"), v("c4", "{closure}", "own", "{ name: String }  · 24 bytes", "h2")])], [csLogHeap("\"x\""), csNameHeap()], { o: "calls: 1 6 32 6", n: "Each call reads its captured fields: `n + 1` is 6, `buf.len()` is 32, `name.len()` is 6." }),
        S(23, [csMain(23, [v("n", "i32", "val", "5"), v("buf", "[u8; 32]", "val", "[0; 32]"), v("log", "String", "own", null, "h1"), v("name", "String", "moved", "moved → c4"), v("c0", "{closure}", "val", "{ }  · 0 bytes"), v("c1", "{closure}", "ref", "{ n: &i32 }  · 8 bytes", "@main.n"), v("c2", "{closure}", "val", "{ buf: [0; 32] }  · 32 bytes"), v("c3", "{closure}", "end", "borrow of log over"), v("c4", "{closure}", "own", "{ name: String }  · 24 bytes", "h2")])], [csLogHeap("\"x\""), csNameHeap()], { o: "log = x", n: "`c3` was last used on line 21, so its `&mut log` borrow has ended and `main` can read `log` again." }),
        S(24, [csMain(24, [v("n", "i32", "dropped"), v("buf", "[u8; 32]", "dropped"), v("log", "String", "dropped"), v("name", "String", "moved", "moved → c4"), v("c0", "{closure}", "dropped"), v("c1", "{closure}", "dropped"), v("c2", "{closure}", "dropped"), v("c3", "{closure}", "dropped"), v("c4", "{closure}", "dropped")])], [csLogHeap('"x"', "freed"), csNameHeap("freed")], { n: "`main` ends and everything drops in reverse order. Dropping `c4` drops its `String` field, which frees `\"ferris\"`. `log` frees its own buffer. The other closures hold only copies and references, so they free nothing." }),
      ],
    },
    {
      id: "same-type", name: "Same code, two types",
      code: `fn main() {
    let k = 1;
    let c1 = |x: i32| x + k;
    let c2 = |x: i32| x + k;
    let v = vec![c1, c2];
    println!("{}", v[0](1));
}`,
      err: {
        kind: "compile", lines: [5],
        text: `error[E0308]: mismatched types
 --> src/main.rs:5:22
  |
3 |     let c1 = |x: i32| x + k;
  |              -------- the expected closure
4 |     let c2 = |x: i32| x + k;
  |              -------- the found closure
5 |     let v = vec![c1, c2];
  |                      ^^ expected closure, found a different closure
  |
  = note: no two closures, even if identical, have the same type
  = help: consider boxing your closure and/or using it as a trait object`,
      },
      steps: [
        S(3, [f("main", [v("k", "i32", "val", "1"), v("c1", "{closure#0}", "ref", "{ k: &i32 }  · 8 bytes", "@main.k")])], [],
          { n: "`c1` captures `&k` and gets a fresh anonymous struct type, call it `{closure#0}`." }),
        S(4, [f("main", [v("k", "i32", "val", "1"), v("c1", "{closure#0}", "ref", "{ k: &i32 }  · 8 bytes", "@main.k"), v("c2", "{closure#1}", "ref", "{ k: &i32 }  · 8 bytes", "@main.k")])], [],
          { n: "`c2` has the same text and the same field, but it's a different closure expression, so it gets a different struct type, `{closure#1}`. Each has its own `call` method." }),
        S(5, [f("main", [v("k", "i32", "val", "1"), v("c1", "{closure#0}", "ref", "{ k: &i32 }  · 8 bytes", "@main.k"), v("c2", "{closure#1}", "bad", "not {closure#0}", "@main.k")])], [],
          { n: "`vec![c1, c2]` needs one element type. The first element fixes it as `{closure#0}`, and `c2` is a different type (E0308). Use `Vec<Box<dyn Fn(i32) -> i32>>` to mix them." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ nested-vec */
const nvRow = (id, val, s = "live") => hp(id, "[u8] row buffer", val, "4 bytes", s);
const nvOuter = (to, s = "live") => hp("h1", "[Vec<u8>] buffer", "[row 0, row 1, row 2]", "72 bytes: 3 headers × 24", s, to);
const nvZero = "[0, 0, 0, 0]";
RF.lab({
  id: "nested-vec", cat: "hood", title: "Vec<Vec<T>> vs one flat Vec: where the rows live",
  q: "A 3 × 4 grid of `u8` is built as `vec![vec![0; 4]; 3]`. How many heap allocations does it use?",
  opts: ["1: Rust packs the 12 bytes into one block", "4: one buffer of 3 row headers, plus one buffer per row", "3: one per row, and the outer `Vec` lives on the stack"],
  ans: 1,
  why: "The outer `Vec` owns a heap buffer of 3 `Vec<u8>` headers (24 bytes each: pointer, length, capacity). Each of those headers owns its own 4-byte buffer somewhere else on the heap. That's 1 + 3 = 4 allocations. A flat `Vec<u8>` of 12 is one allocation.",
  key: "`Vec<Vec<T>>` is a buffer of pointers to separate row buffers. A flat `Vec<T>` indexed with `row * width + col` keeps the whole grid in one block.",
  explain: `<p>A <code>Vec&lt;u8&gt;</code> value is a 24-byte header: a pointer, a length and a capacity. The bytes themselves are in a heap buffer the header points to. Nest them, and the outer <code>Vec</code>'s buffer holds 3 headers (72 bytes), each pointing to its own 4-byte buffer. Rows can sit anywhere on the heap, far from each other.</p>
<ul><li><code>grid[1][2]</code> follows two pointers: outer buffer, then row 1's buffer.</li>
<li><code>flat[1 * 4 + 2]</code> follows one: the 12 bytes are in a single block, row after row.</li></ul>
<p>The flat layout means one allocation instead of 4, less memory for headers, and neighbouring rows next to each other in memory, which helps the CPU cache when you walk the grid. Image buffers, matrices and game boards are usually stored this way. <code>Vec&lt;Vec&lt;T&gt;&gt;</code> is still the right choice when rows have different lengths, or when you want to add and remove whole rows.</p>
<p><code>vec![row; 3]</code> clones <code>row</code>, so every row is its own buffer (<b>Cloned rows</b> variant). <code>Clone</code> only promises the same <i>contents</i>, not the same spare capacity: rows built from <code>vec![Vec::with_capacity(4); 3]</code> may have to grow when you push. Call <code>reserve</code> on each row after building it if that matters. See <b>How a Vec grows</b> for capacity.</p>`,
  variants: [
    {
      id: "works", name: "Nested vs flat",
      code: `fn main() {
    let (rows, cols) = (3, 4);
    let (r, c) = (1, 2);
    let mut grid: Vec<Vec<u8>> = vec![vec![0; cols]; rows];
    grid[r][c] = 7;
    let mut flat: Vec<u8> = vec![0; rows * cols];
    flat[r * cols + c] = 7;
    println!("row buffers: {}", grid.len());
    println!("header bytes per row: {}", std::mem::size_of::<Vec<u8>>());
    println!("flat len: {}", flat.len());
    println!("same cell: {}", grid[r][c] == flat[r * cols + c]);
}`,
      steps: [
        S(3, [f("main", [v("rows", "usize", "val", "3"), v("cols", "usize", "val", "4"), v("r", "usize", "val", "1"), v("c", "usize", "val", "2")])], [],
          { n: "A 3 × 4 grid. We'll set the cell at row 1, column 2 in both layouts." }),
        S(4, [f("main", [v("rows", "usize", "val", "3"), v("cols", "usize", "val", "4"), v("r", "usize", "val", "1"), v("c", "usize", "val", "2"), v("grid", "Vec<Vec<u8>>", "own", "ptr · len 3 · cap 3", "h1")])],
          [nvOuter("h2 h3 h4"), nvRow("h2", nvZero), nvRow("h3", nvZero), nvRow("h4", nvZero)],
          { n: "`grid` on the stack is one 24-byte header. It points to a heap buffer of 3 more headers, 72 bytes, and each of those points to its own 4-byte row. 4 allocations for 12 bytes of data." }),
        S(5, [f("main", [v("rows", "usize", "val", "3"), v("cols", "usize", "val", "4"), v("r", "usize", "val", "1"), v("c", "usize", "val", "2"), v("grid", "Vec<Vec<u8>>", "own", "ptr · len 3 · cap 3", "h1")])],
          [nvOuter("h2 h3 h4"), nvRow("h2", nvZero), nvRow("h3", "[0, 0, 7, 0]"), nvRow("h4", nvZero)],
          { n: "`grid[1][2]` is two hops: index the outer buffer to get row 1's header, then follow its pointer and index that buffer." }),
        S(6, [f("main", [v("rows", "usize", "val", "3"), v("cols", "usize", "val", "4"), v("r", "usize", "val", "1"), v("c", "usize", "val", "2"), v("grid", "Vec<Vec<u8>>", "own", "ptr · len 3 · cap 3", "h1"), v("flat", "Vec<u8>", "own", "ptr · len 12 · cap 12", "h5")])],
          [nvOuter("h2 h3 h4"), nvRow("h2", nvZero), nvRow("h3", "[0, 0, 7, 0]"), nvRow("h4", nvZero), hp("h5", "[u8] buffer", "[0,0,0,0 | 0,0,0,0 | 0,0,0,0]", "12 bytes")],
          { n: "The flat version is one header and one 12-byte buffer. Row 0 is bytes 0..4, row 1 is bytes 4..8, row 2 is bytes 8..12." }),
        S(7, [f("main", [v("rows", "usize", "val", "3"), v("cols", "usize", "val", "4"), v("r", "usize", "val", "1"), v("c", "usize", "val", "2"), v("grid", "Vec<Vec<u8>>", "own", "ptr · len 3 · cap 3", "h1"), v("flat", "Vec<u8>", "own", "ptr · len 12 · cap 12", "h5")])],
          [nvOuter("h2 h3 h4"), nvRow("h2", nvZero), nvRow("h3", "[0, 0, 7, 0]"), nvRow("h4", nvZero), hp("h5", "[u8] buffer", "[0,0,0,0 | 0,0,7,0 | 0,0,0,0]", "12 bytes")],
          { n: "Row 1, column 2 is index `1 * 4 + 2 = 6`. One multiply, one add, one hop. You do the arithmetic that the nested version does with pointers." }),
        S(8, [f("main", [v("rows", "usize", "val", "3"), v("cols", "usize", "val", "4"), v("r", "usize", "val", "1"), v("c", "usize", "val", "2"), v("grid", "Vec<Vec<u8>>", "own", "ptr · len 3 · cap 3", "h1"), v("flat", "Vec<u8>", "own", "ptr · len 12 · cap 12", "h5")])],
          [nvOuter("h2 h3 h4"), nvRow("h2", nvZero), nvRow("h3", "[0, 0, 7, 0]"), nvRow("h4", nvZero), hp("h5", "[u8] buffer", "[0,0,0,0 | 0,0,7,0 | 0,0,0,0]", "12 bytes")],
          { o: "row buffers: 3", n: "`grid.len()` is 3: the outer `Vec` holds 3 rows, and each row is a separate buffer." }),
        S(9, [f("main", [v("rows", "usize", "val", "3"), v("cols", "usize", "val", "4"), v("r", "usize", "val", "1"), v("c", "usize", "val", "2"), v("grid", "Vec<Vec<u8>>", "own", "ptr · len 3 · cap 3", "h1"), v("flat", "Vec<u8>", "own", "ptr · len 12 · cap 12", "h5")])],
          [nvOuter("h2 h3 h4"), nvRow("h2", nvZero), nvRow("h3", "[0, 0, 7, 0]"), nvRow("h4", nvZero), hp("h5", "[u8] buffer", "[0,0,0,0 | 0,0,7,0 | 0,0,0,0]", "12 bytes")],
          { o: "header bytes per row: 24", n: "Each row costs a 24-byte header (pointer, length, capacity) on top of its 4 bytes of data. Here the headers are 6 times bigger than the data." }),
        S(10, [f("main", [v("rows", "usize", "val", "3"), v("cols", "usize", "val", "4"), v("r", "usize", "val", "1"), v("c", "usize", "val", "2"), v("grid", "Vec<Vec<u8>>", "own", "ptr · len 3 · cap 3", "h1"), v("flat", "Vec<u8>", "own", "ptr · len 12 · cap 12", "h5")])],
          [nvOuter("h2 h3 h4"), nvRow("h2", nvZero), nvRow("h3", "[0, 0, 7, 0]"), nvRow("h4", nvZero), hp("h5", "[u8] buffer", "[0,0,0,0 | 0,0,7,0 | 0,0,0,0]", "12 bytes")],
          { o: "flat len: 12" }),
        S(11, [f("main", [v("rows", "usize", "val", "3"), v("cols", "usize", "val", "4"), v("r", "usize", "val", "1"), v("c", "usize", "val", "2"), v("grid", "Vec<Vec<u8>>", "own", "ptr · len 3 · cap 3", "h1"), v("flat", "Vec<u8>", "own", "ptr · len 12 · cap 12", "h5")])],
          [nvOuter("h2 h3 h4"), nvRow("h2", nvZero), nvRow("h3", "[0, 0, 7, 0]"), nvRow("h4", nvZero), hp("h5", "[u8] buffer", "[0,0,0,0 | 0,0,7,0 | 0,0,0,0]", "12 bytes")],
          { o: "same cell: true", n: "Same grid, same answer. Only where the bytes live is different." }),
        S(12, [f("main", [v("rows", "usize", "dropped"), v("cols", "usize", "dropped"), v("r", "usize", "dropped"), v("c", "usize", "dropped"), v("grid", "Vec<Vec<u8>>", "dropped"), v("flat", "Vec<u8>", "dropped")])],
          [nvOuter("h2 h3 h4", "freed"), nvRow("h2", nvZero, "freed"), nvRow("h3", "[0, 0, 7, 0]", "freed"), nvRow("h4", nvZero, "freed"), hp("h5", "[u8] buffer", "[0,0,0,0 | 0,0,7,0 | 0,0,0,0]", "12 bytes", "freed")],
          { n: "`flat` is dropped first, then `grid` (reverse order). Dropping `grid` drops each row, freeing 3 buffers, then frees its own: 4 frees against 1." }),
      ],
    },
    {
      id: "clone", name: "Cloned rows",
      code: `fn main() {
    let row: Vec<u8> = vec![0; 4];
    let mut grid = vec![row; 3];
    grid[0][0] = 9;
    println!("row 0: {:?}", grid[0]);
    println!("row 1: {:?}", grid[1]);
    println!("row 2: {:?}", grid[2]);
}`,
      err: {
        kind: "note", lines: [3, 4],
        text: `note: only row 0 changes.
      vec![row; 3] clones row, so each of the 3 rows has its own heap buffer.
      If you know Python, [[0] * 4] * 3 makes 3 references to one list, and
      changing one row changes all three. Rust's vec! never shares rows that way.`,
      },
      steps: [
        S(2, [f("main", [v("row", "Vec<u8>", "own", "ptr · len 4 · cap 4", "h2")])], [nvRow("h2", nvZero)],
          { n: "One row, one 4-byte buffer." }),
        S(3, [f("main", [v("row", "Vec<u8>", "moved", "→ grid[2]"), v("grid", "Vec<Vec<u8>>", "own", "ptr · len 3 · cap 3", "h1")])],
          [nvOuter("h3 h4 h2"), nvRow("h2", nvZero), nvRow("h3", nvZero), nvRow("h4", nvZero)],
          { n: "`vec![row; 3]` needs `Vec<u8>: Clone`. The standard library clones `row` for the first two slots, each clone allocating its own buffer, and moves `row` itself into the last slot. `row` can't be used after this line." }),
        S(4, [f("main", [v("row", "Vec<u8>", "moved", "→ grid[2]"), v("grid", "Vec<Vec<u8>>", "own", "ptr · len 3 · cap 3", "h1")])],
          [nvOuter("h3 h4 h2"), nvRow("h2", nvZero), nvRow("h3", "[9, 0, 0, 0]"), nvRow("h4", nvZero)],
          { n: "Writing through `grid[0]` touches only row 0's buffer. The other two headers point elsewhere." }),
        S(5, [f("main", [v("row", "Vec<u8>", "moved", "→ grid[2]"), v("grid", "Vec<Vec<u8>>", "own", "ptr · len 3 · cap 3", "h1")])],
          [nvOuter("h3 h4 h2"), nvRow("h2", nvZero), nvRow("h3", "[9, 0, 0, 0]"), nvRow("h4", nvZero)],
          { o: "row 0: [9, 0, 0, 0]" }),
        S(6, [f("main", [v("row", "Vec<u8>", "moved", "→ grid[2]"), v("grid", "Vec<Vec<u8>>", "own", "ptr · len 3 · cap 3", "h1")])],
          [nvOuter("h3 h4 h2"), nvRow("h2", nvZero), nvRow("h3", "[9, 0, 0, 0]"), nvRow("h4", nvZero)],
          { o: "row 1: [0, 0, 0, 0]", n: "Row 1 is unchanged. In Python, `[[0] * 4] * 3` would print `[9, 0, 0, 0]` here, because all three rows are one list." }),
        S(7, [f("main", [v("row", "Vec<u8>", "moved", "→ grid[2]"), v("grid", "Vec<Vec<u8>>", "own", "ptr · len 3 · cap 3", "h1")])],
          [nvOuter("h3 h4 h2"), nvRow("h2", nvZero), nvRow("h3", "[9, 0, 0, 0]"), nvRow("h4", nvZero)],
          { o: "row 2: [0, 0, 0, 0]", n: "Each `Vec` owns its buffer, and two owners of one buffer would free it twice. So sharing rows would need `Rc<RefCell<Vec<u8>>>`, which you'd have to write on purpose." }),
        S(8, [f("main", [v("row", "Vec<u8>", "moved", "→ grid[2]"), v("grid", "Vec<Vec<u8>>", "dropped")])],
          [nvOuter("h3 h4 h2", "freed"), nvRow("h2", nvZero, "freed"), nvRow("h3", "[9, 0, 0, 0]", "freed"), nvRow("h4", nvZero, "freed")],
          { n: "`grid` frees all 4 buffers. `row` was moved, so it frees nothing." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ byte-order */
const boX = v("x", "u32", "val", "0x12345678 (one number, 4 bytes)");
const boLe = v("le", "[u8; 4]", "val", "78 56 34 12");
const boBe = v("be", "[u8; 4]", "val", "12 34 56 78");
const boPacket = v("packet", "[u8; 7]", "val", "00 05 68 65 6c 6c 6f");

RF.lab({
  id: "byte-order", cat: "hood", title: "Byte order: to_le_bytes, to_be_bytes and from_be_bytes",
  q: "What does `0x12345678u32.to_le_bytes()` return?",
  opts: ["`[0x12, 0x34, 0x56, 0x78]`: the bytes as you read the number", "`[0x78, 0x56, 0x34, 0x12]`: lowest byte first", "It depends on the CPU the program runs on"],
  ans: 1,
  why: "`le` means little-endian: least significant byte first. The lowest byte of `0x12345678` is `0x78`, so it comes first. `to_be_bytes` gives the reading order, `[0x12, 0x34, 0x56, 0x78]`. Both are fixed by their names, on every machine. Only `to_ne_bytes` (native endian) depends on the CPU.",
  key: "A number has no byte order until you turn it into bytes. Pick it explicitly with `to_le_bytes`/`to_be_bytes`, and read with the matching `from_le_bytes`/`from_be_bytes`.",
  explain: `<p>A <code>u32</code> is 4 bytes, and something has to decide which one goes first. <b>Big-endian</b> puts the most significant byte first, the order you write the number: <code>12 34 56 78</code>. <b>Little-endian</b> puts the least significant byte first: <code>78 56 34 12</code>. x86 and most ARM CPUs store numbers little-endian in memory. Network protocols and many file formats use big-endian.</p>
<ul><li><code>x.to_le_bytes()</code> / <code>x.to_be_bytes()</code> give a <code>[u8; N]</code> in the order the name says, whatever the CPU.</li><li><code>u32::from_le_bytes(arr)</code> / <code>from_be_bytes(arr)</code> go back. The array must have exactly the right length: <code>[u8; 4]</code> for <code>u32</code>, <code>[u8; 2]</code> for <code>u16</code>.</li><li><code>to_ne_bytes</code> uses the CPU's own order. Its output differs between machines, so avoid it for anything you send or save.</li></ul>
<p>A common use: a packet starts with a 2-byte big-endian length, then the body. <code>u16::from_be_bytes([b[0], b[1]])</code> reads it. Everything here lives in stack arrays: no heap involved. The <b>Wrong order</b> variant reads the same two bytes as little-endian and gets 1280 instead of 5.</p>`,
  variants: [
    {
      id: "works", name: "Works",
      code: `fn main() {
    let x: u32 = 0x12345678;
    let le = x.to_le_bytes();
    let be = x.to_be_bytes();
    println!("le = {le:02x?}");
    println!("be = {be:02x?}");
    let back = u32::from_be_bytes(be);
    println!("back = {back:#x}, same: {}", back == x);
    let packet = [0x00, 0x05, b'h', b'e', b'l', b'l', b'o'];
    let len = u16::from_be_bytes([packet[0], packet[1]]) as usize;
    let body = &packet[2..2 + len];
    println!("len = {len}, body = {}", std::str::from_utf8(body).unwrap());
}`,
      steps: [
        S(2, [f("main", [boX])], [],
          { n: "Four bytes: `12`, `34`, `56`, `78`, with `12` the most significant. How they sit in RAM is up to the CPU (x86 and ARM store `78` first), and Rust lets you ignore that." }),
        S(3, [f("main", [boX, boLe])], [],
          { n: "`to_le_bytes`: least significant byte first. `0x78` is the lowest byte, so the array starts with it." }),
        S(4, [f("main", [boX, boLe, boBe])], [],
          { n: "`to_be_bytes`: most significant byte first, the same order you read `0x12345678`." }),
        S(5, [f("main", [boX, boLe, boBe])], [], { o: "le = [78, 56, 34, 12]", n: "`{:02x?}` prints each byte in hex, padded to two digits." }),
        S(6, [f("main", [boX, boLe, boBe])], [], { o: "be = [12, 34, 56, 78]" }),
        S(7, [f("main", [boX, boLe, boBe, v("back", "u32", "val", "0x12345678")])], [],
          { n: "`from_be_bytes` reads the array back with the same rule, so the round trip gives the original number." }),
        S(8, [f("main", [boX, boLe, boBe, v("back", "u32", "val", "0x12345678")])], [], { o: "back = 0x12345678, same: true" }),
        S(9, [f("main", [boX, boLe, boBe, boPacket])], [],
          { n: "A tiny packet: 2 bytes of length, then the body. `00 05` is the length 5, big-endian. `68 65 6c 6c 6f` is `hello` in ASCII." }),
        S(10, [f("main", [boX, boLe, boBe, boPacket, v("len", "usize", "val", "5 (from 00 05)")])], [],
          { n: "`from_be_bytes` needs a `[u8; 2]`, so we build one from the first two bytes. `0x00 * 256 + 0x05` = 5." }),
        S(11, [f("main", [boX, boLe, boBe, boPacket, v("len", "usize", "val", "5 (from 00 05)"), v("body", "&[u8]", "ref", "68 65 6c 6c 6f", "@packet")])], [],
          { n: "`body` borrows bytes 2 to 6 of `packet`. Nothing is copied." }),
        S(12, [f("main", [boX, boLe, boBe, boPacket, v("len", "usize", "val", "5 (from 00 05)"), v("body", "&[u8]", "ref", "68 65 6c 6c 6f", "@packet")])], [],
          { o: "len = 5, body = hello" }),
      ],
    },
    {
      id: "wrong", name: "Wrong order",
      code: `fn main() {
    let packet = [0x00, 0x05, b'h', b'e', b'l', b'l', b'o'];
    println!("prefix = {:02x?}", &packet[..2]);
    let right = u16::from_be_bytes([packet[0], packet[1]]);
    let wrong = u16::from_le_bytes([packet[0], packet[1]]);
    println!("from_be_bytes: {right}");
    println!("from_le_bytes: {wrong} = {wrong:#06x}");
    println!("body has {} bytes, fits: {}", packet.len() - 2, (wrong as usize) <= packet.len() - 2);
}`,
      err: {
        kind: "note", lines: [5, 7],
        text: `note: "from_le_bytes: 1280": the same two bytes 00 05, read in the other order.
      Little-endian treats 05 as the high byte: 0x0500 = 5 * 256 = 1280.
      Nothing fails: both orders are valid u16s. Only the protocol says which one is right.`,
      },
      steps: [
        S(2, [f("main", [boPacket])], [],
          { n: "The same packet: length `00 05`, big-endian, then `hello`." }),
        S(3, [f("main", [boPacket])], [], { o: "prefix = [00, 05]" }),
        S(4, [f("main", [boPacket, v("right", "u16", "val", "5 = 0x0005")])], [],
          { n: "Big-endian: the first byte is the high byte. 0 * 256 + 5 = 5." }),
        S(5, [f("main", [boPacket, v("right", "u16", "val", "5 = 0x0005"), v("wrong", "u16", "bad", "1280 = 0x0500")])], [],
          { n: "Little-endian: the first byte is the *low* byte. `00` is low, `05` is high: 5 * 256 + 0 = 1280. Same bytes, different number." }),
        S(6, [f("main", [boPacket, v("right", "u16", "val", "5 = 0x0005"), v("wrong", "u16", "bad", "1280 = 0x0500")])], [], { o: "from_be_bytes: 5" }),
        S(7, [f("main", [boPacket, v("right", "u16", "val", "5 = 0x0005"), v("wrong", "u16", "bad", "1280 = 0x0500")])], [], { o: "from_le_bytes: 1280 = 0x0500" }),
        S(8, [f("main", [boPacket, v("right", "u16", "val", "5 = 0x0005"), v("wrong", "u16", "bad", "1280 = 0x0500")])], [],
          { o: "body has 5 bytes, fits: false", n: "The compiler can't catch this: both calls are fine. With the wrong order, `&packet[2..2 + wrong]` would panic, or with a bigger buffer, quietly read 1280 bytes of the wrong data. Match the order the format specifies." }),
      ],
    },
  ],
});
}

{
/* ------------------------------------------------------------------ rc-layout */
const rlBox = (strong, weak, s = "live") => hp("h1", "RcBox<u64>", `strong ${strong} · weak ${weak} · 7`, "24 bytes: strong (8) · weak (8) · value (8)", s);
const rlA = () => v("a", "Rc<u64>", "rc", "8 bytes · ptr", "h1");
const rlW = () => v("w", "Weak<u64>", "rc", "8 bytes · ptr", "~h1");
const rlLoud = (strong, weak, val, s = "live") => hp("h1", "RcBox<Loud>", `strong ${strong} · weak ${weak} · ${val}`, "24 bytes: strong (8) · weak (8) · Loud (8)", s);

RF.lab({
  id: "rc-layout", cat: "hood", title: "Inside an Rc: the counts live next to the value",
  q: "An `Rc<u64>` can be cloned and downgraded, and it tracks a strong and a weak count. How big is the `Rc<u64>` handle itself?",
  opts: ["8 bytes: one pointer, the counts are on the heap", "24 bytes: a pointer and two counts", "16 bytes: a pointer and one count"],
  ans: 0,
  why: "Every clone has to see the same counts, so they can't live in the handles. `Rc::new` makes one heap block holding the strong count, the weak count and the value. The handle is a single pointer to it: 8 bytes, and `Option<Rc<u64>>` is 8 too because the pointer is never null.",
  key: "An `Rc<T>` is one pointer to a heap block of strong count, weak count and `T`. Clones and `Weak`s all point to that same block.",
  explain: `<p><code>Rc::new(7u64)</code> allocates one block, called <code>RcBox</code> (renamed <code>RcInner</code> in newer std). It holds two <code>usize</code> counts and the value: 8 + 8 + 8 = 24 bytes for a <code>u64</code>. That's an implementation detail you can't print on stable, but the parts you <i>can</i> observe follow from it:</p>
<ul><li><code>size_of::&lt;Rc&lt;u64&gt;&gt;()</code> is 8: one non-null pointer. <code>Option&lt;Rc&lt;u64&gt;&gt;</code> uses null for <code>None</code>, so it's also 8 (see <b>Option&lt;Box&lt;T&gt;&gt; costs nothing</b>).</li>
<li><code>Rc&lt;str&gt;</code> and <code>Rc&lt;[u64]&gt;</code> are 16: the pointer is fat and carries the length, like <code>&amp;str</code>. The counts are still on the heap, in front of the bytes.</li>
<li><code>Rc::clone</code> adds 1 to the strong count. <code>Rc::downgrade</code> adds 1 to the weak count. Neither copies the value.</li></ul>
<p>The two counts decide two different things. When <b>strong</b> reaches 0, the value is dropped. When <b>weak</b> also reaches 0, the block itself is freed. The <b>Weak outlives</b> variant shows the gap between them. (Internally the stored weak field is one higher while any strong handle exists, which is why <code>Rc::weak_count</code> subtracts it. The counts shown here are the ones the API reports.)</p>
<p>For what <code>Rc</code> is for, see <b>Rc: shared ownership</b>. For why <code>Weak</code> exists, see <b>Reference cycles and Weak</b>.</p>`,
  variants: [
    {
      id: "works", name: "Sizes and counts",
      code: `use std::mem::size_of;
use std::rc::Rc;

fn main() {
    println!("Rc<u64>: {}", size_of::<Rc<u64>>());
    println!("Option<Rc<u64>>: {}", size_of::<Option<Rc<u64>>>());
    println!("Rc<str>: {}", size_of::<Rc<str>>());
    println!("Rc<[u64]>: {}", size_of::<Rc<[u64]>>());

    let a = Rc::new(7u64);
    println!("strong {} weak {}", Rc::strong_count(&a), Rc::weak_count(&a));
    let b = Rc::clone(&a);
    let w = Rc::downgrade(&a);
    println!("strong {} weak {}", Rc::strong_count(&a), Rc::weak_count(&a));
    drop(b);
    println!("strong {} weak {}", Rc::strong_count(&a), Rc::weak_count(&a));
    if let Some(r) = w.upgrade() {
        println!("value {r}, strong {}", Rc::strong_count(&r));
    }
}`,
      steps: [
        S(5, [f("main", [])], [], { o: "Rc<u64>: 8", n: "One pointer. No counts in the handle." }),
        S(6, [f("main", [])], [], { o: "Option<Rc<u64>>: 8", n: "The pointer is never null, so `None` can be stored as null. No extra tag byte." }),
        S(7, [f("main", [])], [], { o: "Rc<str>: 16", n: "`str` is unsized, so the pointer is fat: address and length." }),
        S(8, [f("main", [])], [], { o: "Rc<[u64]>: 16", n: "Same for a slice: address and element count. The strong and weak counts are on the heap, as for every `Rc`." }),
        S(10, [f("main", [rlA()])], [rlBox(1, 0)],
          { n: "`Rc::new` allocates one 24-byte block: strong count, weak count, then the `7`. `a` points at it." }),
        S(11, [f("main", [rlA()])], [rlBox(1, 0)], { o: "strong 1 weak 0" }),
        S(12, [f("main", [rlA(), v("b", "Rc<u64>", "rc", "8 bytes · ptr", "h1")])], [rlBox(2, 0)],
          { n: "`Rc::clone` copies the 8-byte pointer and adds 1 to the strong count in the block. The value isn't copied." }),
        S(13, [f("main", [rlA(), v("b", "Rc<u64>", "rc", "8 bytes · ptr", "h1"), rlW()])], [rlBox(2, 1)],
          { n: "`Rc::downgrade` also copies the pointer, but adds to the weak count. A `Weak` doesn't keep the value alive." }),
        S(14, [f("main", [rlA(), v("b", "Rc<u64>", "rc", "8 bytes · ptr", "h1"), rlW()])], [rlBox(2, 1)], { o: "strong 2 weak 1" }),
        S(15, [f("main", [rlA(), v("b", "Rc<u64>", "moved", "moved → drop()"), rlW()])], [rlBox(1, 1)],
          { n: "Dropping `b` subtracts 1 from strong. Still above 0, so nothing else happens." }),
        S(16, [f("main", [rlA(), v("b", "Rc<u64>", "moved", "moved → drop()"), rlW()])], [rlBox(1, 1)], { o: "strong 1 weak 1" }),
        S(18, [f("main", [rlA(), v("b", "Rc<u64>", "moved", "moved → drop()"), rlW(), v("r", "Rc<u64>", "rc", "8 bytes · ptr", "h1")])], [rlBox(2, 1)],
          { o: "value 7, strong 2", n: "`upgrade` reads the strong count. It's not 0, so it adds 1 and hands back a new `Rc`. While `r` lives, strong is 2." }),
        S(19, [f("main", [rlA(), v("b", "Rc<u64>", "moved", "moved → drop()"), rlW(), v("r", "Rc<u64>", "dropped")])], [rlBox(1, 1)],
          { n: "`r` is dropped at the end of the `if let` block. Strong goes back to 1." }),
        S(20, [f("main", [v("a", "Rc<u64>", "dropped"), v("b", "Rc<u64>", "moved", "moved → drop()"), v("w", "Weak<u64>", "dropped")])], [rlBox(0, 0, "freed")],
          { n: "`w` is dropped first, so weak is already 0. Then `a` takes strong to 0, which drops the value. Weak is 0 too, so the 24-byte block is freed straight after." }),
      ],
    },
    {
      id: "weak-outlives", name: "Weak outlives",
      code: `use std::rc::Rc;

struct Loud(u64);

impl Drop for Loud {
    fn drop(&mut self) {
        println!("drop Loud({})", self.0);
    }
}

fn main() {
    let a = Rc::new(Loud(7));
    let w = Rc::downgrade(&a);
    println!("strong {} weak {}", Rc::strong_count(&a), Rc::weak_count(&a));
    drop(a);
    println!("strong {}", w.strong_count());
    println!("upgrade: {}", w.upgrade().is_some());
    drop(w);
    println!("end");
}`,
      err: {
        kind: "note", lines: [15, 18],
        text: `note: "drop Loud(7)" prints at line 15, while w still points at the block.
      The last strong handle drops the value right away. The 24-byte block
      stays allocated until the last Weak goes at line 18, so w can still
      read the count and see 0. upgrade() returns None.`,
      },
      steps: [
        S(12, [f("main", [v("a", "Rc<Loud>", "rc", null, "h1")])], [rlLoud(1, 0, "Loud(7)")],
          { n: "One block: strong count, weak count, then the `Loud`." }),
        S(13, [f("main", [v("a", "Rc<Loud>", "rc", null, "h1"), v("w", "Weak<Loud>", "rc", null, "~h1")])], [rlLoud(1, 1, "Loud(7)")],
          { n: "`w` points at the same block and counts toward weak only." }),
        S(14, [f("main", [v("a", "Rc<Loud>", "rc", null, "h1"), v("w", "Weak<Loud>", "rc", null, "~h1")])], [rlLoud(1, 1, "Loud(7)")], { o: "strong 1 weak 1" }),
        S(7, [f("Loud::drop", [v("self", "&mut Loud", "mut", null, "h1")]), f("main", [v("a", "Rc<Loud>", "moved", "moved → drop()"), v("w", "Weak<Loud>", "rc", null, "~h1")], { l: 15 })], [rlLoud(0, 1, "Loud(7)")],
          { o: "drop Loud(7)", n: "`drop(a)` takes strong from 1 to 0. That's the last owner, so `Rc` drops the value in place: `Loud::drop` runs now, while `w` still exists." }),
        S(15, [f("main", [v("a", "Rc<Loud>", "moved", "moved → drop()"), v("w", "Weak<Loud>", "rc", null, "~h1")])], [rlLoud(0, 1, "(value dropped)", "zombie")],
          { n: "But weak is still 1, so the block isn't freed. `w` must be able to read the strong count safely, so the counts have to stay. The 8 bytes where `Loud` was are dead space." }),
        S(16, [f("main", [v("a", "Rc<Loud>", "moved", "moved → drop()"), v("w", "Weak<Loud>", "rc", null, "~h1")])], [rlLoud(0, 1, "(value dropped)", "zombie")],
          { o: "strong 0", n: "`w.strong_count()` reads the count from the block that's still allocated." }),
        S(17, [f("main", [v("a", "Rc<Loud>", "moved", "moved → drop()"), v("w", "Weak<Loud>", "rc", null, "~h1")])], [rlLoud(0, 1, "(value dropped)", "zombie")],
          { o: "upgrade: false", n: "`upgrade` sees strong 0 and returns `None`. It never hands out an `Rc` to a dropped value." }),
        S(18, [f("main", [v("a", "Rc<Loud>", "moved", "moved → drop()"), v("w", "Weak<Loud>", "moved", "moved → drop()")])], [rlLoud(0, 0, "(value dropped)", "freed")],
          { n: "The last `Weak` is gone, so weak reaches 0 and the block is freed. No second drop of `Loud`: it already ran." }),
        S(19, [f("main", [v("a", "Rc<Loud>", "moved", "moved → drop()"), v("w", "Weak<Loud>", "moved", "moved → drop()")])], [rlLoud(0, 0, "(value dropped)", "freed")], { o: "end" }),
      ],
    },
  ],
});
}
