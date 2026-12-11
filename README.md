# rustfn

**Rust ownership. Made visible.**

rustfn is a visual laboratory for learning Rust's ownership model, borrowing, smart pointers, threads and async. It's inspired by [gofunc](https://gofunc.xyz), which does the same for Go's runtime.

Each lab asks one question, has you predict the answer, then steps through a small program line by line:

- **Memory view:** stack frames, heap allocations and pointer arrows. Owners are orange, `&` borrows blue, `&mut` purple, `Rc`/`Arc` green, and dangling or rejected pointers red.
- **Timeline:** one lane per variable (memory labs) or per thread or task (concurrency labs), so you can see where borrows overlap or where threads block.
- **Console:** program output, plus real `rustc` diagnostics, panics and hangs for the **Broken** variants.
- **Explain:** the concept, a key takeaway, and a one-click link to run the exact code on the Rust Playground.

## Labs (23)

| Category | Labs |
| --- | --- |
| Ownership | Move semantics · Copy vs move · Clone · Drop order · Ownership and functions |
| Borrowing & lifetimes | Shared borrows · Borrowing into a Vec · When does a borrow end? (NLL) · Dangling references · Lifetime parameters |
| Smart pointers | Box and recursive types · Rc · RefCell · Reference cycles and Weak |
| Threads | Spawn and join · move closures · Arc<Mutex<T>> · mpsc channels · Deadlock · Send: Rc vs Arc |
| Async | Futures are lazy · Sequential await vs join! · Blocking inside async |

## Run locally

It's a static site with no build step and no dependencies.

```sh
python3 -m http.server 4173
# open http://localhost:4173
```

Any static host works: GitHub Pages, Netlify, Vercel or S3. Routing is hash-based (`#/lab/move`), so no rewrites are needed.

## How it works

Rust has no runtime trace of ownership: moves and borrows are checked at compile time and erased. So, unlike gofunc, rustfn doesn't execute your code. Each lab is a hand-written sequence of snapshots that models what `rustc` and the runtime do. The code, compiler errors and program output match real Rust. Thread interleavings show one plausible run.

```
index.html
assets/
  css/style.css
  js/
    app.js          router, landing page, lab home, sidebar
    player.js       lab player: code, memory view, timeline, console, stepper
    crab.js         dithered crab mascot (canvas)
    highlight.js    tiny Rust syntax highlighter
    icons.js        inline SVG icons
    labs/
      _core.js      registry + step DSL
      ownership.js  borrowing.js  smart.js  threads.js  async.js
```

## Adding a lab

```js
RF.lab({
  id: "my-lab", cat: "ownership", title: "My lab",
  q: "Question?", opts: ["A", "B", "C"], ans: 1, why: "…", key: "…", explain: "<p>…</p>",
  // kind: "threads" | "async"  → timeline lanes are frames instead of variables
  variants: [{
    id: "works", name: "Works", code: `fn main() { … }`,
    steps: [
      //  line  frames                                             heap
      S(2, [f("main", [v("a", "String", "own", null, "h1")])], [hp("h1", "heap bytes", '"hi"', "len 2 · cap 2")],
        { o: "program output", n: "narration for this step" }),
    ],
  }, {
    id: "broken", name: "Broken", code: `…`,
    err: { kind: "compile" /* | panic | hang | warn | note */, lines: [4], text: `error[E0382]: …` },
    steps: [ … ],
  }],
});
```

States: variables `own rc ref mut val moved dropped end uninit bad`, frames `run block wait sleep ready done killed pending`, heap `live freed leak zombie`. Pointer targets: `"h1"` (heap), `"@name"` (a variable), with a `~` prefix for weak edges.

---

Not affiliated with the Rust Project or the Rust Foundation.
