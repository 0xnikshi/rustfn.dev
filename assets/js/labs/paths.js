/* Learning paths: ordered routes through labs from several categories.
 * Each lab id must exist (tools/check-labs.js checks this). A lab may be in more than one path. */

RF.path({
  id: "new-to-rust", title: "New to Rust", icon: "play", level: "Beginner",
  blurb: "The core rules in order: variables and expressions, moves and copies, borrows, slices, structs, enums and errors. Start here if you know another language but not Rust.",
  labs: [
    "mut-shadow", "expressions", "copy", "move", "clone", "fn-ownership", "drop-order",
    "shared-borrows", "vec-push", "nll", "slices", "string-utf8",
    "struct-kinds", "methods-self", "modules-visibility",
    "option-match", "refutable-patterns", "result-question", "iter-kinds",
  ],
});

RF.path({
  id: "ownership-in-depth", title: "Ownership and borrowing in depth", icon: "link", level: "Intermediate",
  blurb: "The cases the basics skip: moving out of fields, indexes and loops, lifetime parameters, reborrows, and the patterns the borrow checker rejects even when they're safe.",
  labs: [
    "partial-move", "move-out-of-index", "move-in-loop", "mem-take", "option-as-mut",
    "dangling", "lifetimes", "elision", "struct-lifetimes",
    "reborrow", "two-phase", "disjoint-fields", "aliasing",
    "nll-limit", "static-bound", "impl-trait-captures", "self-referential",
  ],
});

RF.path({
  id: "concurrency", title: "Concurrency: threads to async", icon: "threads", level: "Intermediate",
  blurb: "From spawning one thread to sharing state, channels and deadlocks, then the same ideas again with futures and tokio tasks.",
  labs: [
    "spawn-join", "move-closure", "arc-mutex", "send-sync", "channels", "deadlock",
    "scoped-threads", "atomics", "condvar", "guard-temporaries", "thread-pool",
    "lazy-futures", "join", "spawn-static", "blocking", "mutex-await", "select-cancel", "joinset",
  ],
});

RF.path({
  id: "memory", title: "Memory under the hood", icon: "layers", level: "Advanced",
  blurb: "What your types look like in bytes: layout and padding, enums and niches, fat pointers, vtables, closures and futures as structs, and where unsafe begins.",
  labs: [
    "box", "layout-padding", "enum-layout", "niche", "fat-pointers", "vec-growth", "str-types",
    "rc-layout", "trait-objects", "mono-vs-dyn", "closure-size", "fn-pointers", "drop-flags",
    "future-size", "pin", "raw-pointers", "unsafecell",
  ],
});
