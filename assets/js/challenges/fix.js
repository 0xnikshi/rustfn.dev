RF.track("fix", "Fix the borrow checker", "Each program is rejected by rustc. Change as little as possible to make it compile and print the right output.");

RF.challenge({
  id: "fix-moved-into-fn",
  track: "fix",
  title: "Counted, then gone",
  level: "easy",
  lab: "fn-ownership",
  prompt: `<p>The program counts the letters in a list of words, then prints the word count, the letter count, and the words joined by spaces. It should print:</p>
<p><code>2 words, 11 letters</code><br><code>borrow check</code></p>
<p>rustc rejects it because <code>words</code> is used after it was handed to <code>total_len</code>. Fix it without copying the vector or its strings.</p>`,
  starter: `fn total_len(words: Vec<String>) -> usize {
    words.iter().map(|w| w.len()).sum()
}

fn main() {
    let words = vec![String::from("borrow"), String::from("check")];
    let n = total_len(words);
    println!("{} words, {} letters", words.len(), n);
    println!("{}", words.join(" "));
}
`,
  solution: `fn total_len(words: &[String]) -> usize {
    words.iter().map(|w| w.len()).sum()
}

fn main() {
    let words = vec![String::from("borrow"), String::from("check")];
    let n = total_len(&words);
    println!("{} words, {} letters", words.len(), n);
    println!("{}", words.join(" "));
}
`,
  expect: { stdout: "2 words, 11 letters\nborrow check" },
  rules: [
    { forbid: "\\.clone\\(\\)|\\.to_vec\\(\\)|\\.to_owned\\(\\)", msg: "No copying the vector (.clone(), .to_vec(), .to_owned())" },
  ],
  noWarnings: true,
  hints: [
    "Does <code>total_len</code> need to own the words, or only look at them?",
    "Change the parameter to a borrowed type and pass a reference at the call site.",
    "Use <code>words: &[String]</code> (or <code>&Vec&lt;String&gt;</code>) and call <code>total_len(&words)</code>.",
  ],
});

RF.challenge({
  id: "fix-push-while-borrowed",
  track: "fix",
  title: "Pushing past a reference",
  level: "easy",
  lab: "vec-push",
  prompt: `<p>The program remembers the first score, adds a new score, and then reports both. It should print:</p>
<p><code>first: 70</code><br><code>count: 4</code></p>
<p>rustc rejects the <code>push</code>. Keep the order of the statements: the first score is read before the push and printed after it.</p>`,
  starter: `fn main() {
    let mut scores = vec![70, 85, 90];
    let first = &scores[0];
    scores.push(100);
    println!("first: {}", first);
    println!("count: {}", scores.len());
}
`,
  solution: `fn main() {
    let mut scores = vec![70, 85, 90];
    let first = scores[0];
    scores.push(100);
    println!("first: {}", first);
    println!("count: {}", scores.len());
}
`,
  expect: { stdout: "first: 70\ncount: 4" },
  rules: [
    { require: "let\\s+(mut\\s+)?first[\\s\\S]*\\.push\\(100\\)[\\s\\S]*println!\\(\"first", msg: "Read the first score before the push and print it after" },
  ],
  noWarnings: true,
  hints: [
    "<code>push</code> may move the vector's buffer, so any reference into it must be finished before the push.",
    "Does <code>first</code> need to be a reference? An <code>i32</code> is cheap to copy.",
    "Write <code>let first = scores[0];</code> to copy the value out instead of borrowing it.",
  ],
});

RF.challenge({
  id: "fix-return-local-ref",
  track: "fix",
  title: "A label that outlives nothing",
  level: "easy",
  lab: "dangling",
  prompt: `<p><code>label</code> builds a name like <code>item-7</code> for an id. The program should print:</p>
<p><code>item-7</code><br><code>item-42</code></p>
<p>rustc rejects the signature of <code>label</code>. Fix it so the function hands back something valid. Leaking memory or making the string <code>'static</code> is not the fix.</p>`,
  starter: `fn label(id: u32) -> &str {
    let s = format!("item-{}", id);
    &s
}

fn main() {
    let a = label(7);
    let b = label(42);
    println!("{}", a);
    println!("{}", b);
}
`,
  solution: `fn label(id: u32) -> String {
    format!("item-{}", id)
}

fn main() {
    let a = label(7);
    let b = label(42);
    println!("{}", a);
    println!("{}", b);
}
`,
  expect: { stdout: "item-7\nitem-42" },
  rules: [
    { forbid: "'static|leak|unsafe", msg: "No 'static, leaking, or unsafe" },
  ],
  noWarnings: true,
  hints: [
    "There is no input reference for the returned <code>&str</code> to borrow from. What would it point at?",
    "<code>s</code> is dropped when <code>label</code> returns, so a reference to it would dangle.",
    "Return the owned <code>String</code> itself instead of a reference to it.",
  ],
});

RF.challenge({
  id: "fix-move-out-of-index",
  track: "fix",
  title: "Taking names from a borrowed list",
  level: "medium",
  lab: "partial-move",
  prompt: `<p>The program looks at a list of tasks: it prints the first task's name, then the names of the unfinished tasks separated by <code>, </code>, then the total number of tasks. It should print:</p>
<p><code>first: write tests</code><br><code>todo: write tests, fix bug</code><br><code>total: 3</code></p>
<p>rustc rejects two places where a <code>String</code> is moved out of something that is only borrowed. Fix them without copying any strings.</p>`,
  starter: `struct Task {
    name: String,
    done: bool,
}

fn main() {
    let tasks = vec![
        Task { name: String::from("write tests"), done: false },
        Task { name: String::from("review"), done: true },
        Task { name: String::from("fix bug"), done: false },
    ];
    let first = tasks[0];
    println!("first: {}", first.name);
    let mut todo: Vec<String> = Vec::new();
    for t in &tasks {
        if !t.done {
            todo.push(t.name);
        }
    }
    println!("todo: {}", todo.join(", "));
    println!("total: {}", tasks.len());
}
`,
  solution: `struct Task {
    name: String,
    done: bool,
}

fn main() {
    let tasks = vec![
        Task { name: String::from("write tests"), done: false },
        Task { name: String::from("review"), done: true },
        Task { name: String::from("fix bug"), done: false },
    ];
    let first = &tasks[0];
    println!("first: {}", first.name);
    let mut todo: Vec<&str> = Vec::new();
    for t in &tasks {
        if !t.done {
            todo.push(&t.name);
        }
    }
    println!("todo: {}", todo.join(", "));
    println!("total: {}", tasks.len());
}
`,
  expect: { stdout: "first: write tests\ntodo: write tests, fix bug\ntotal: 3" },
  rules: [
    { forbid: "\\.clone\\(\\)|\\.to_string\\(\\)|\\.to_owned\\(\\)|String::from\\(\\s*&|format!", msg: "No copying the names" },
    { forbid: "mem::(take|replace|swap)", msg: "Don't empty out the tasks" },
  ],
  noWarnings: true,
  hints: [
    "Indexing a <code>Vec</code> gives you a place inside it, not a value you can take away.",
    "Both <code>tasks[0]</code> and <code>t.name</code> are inside data you only borrow. Borrow them as well.",
    "Use <code>&tasks[0]</code>, and make <code>todo</code> a <code>Vec&lt;&str&gt;</code> that stores <code>&t.name</code>.",
  ],
});

RF.challenge({
  id: "fix-struct-outlives-source",
  track: "fix",
  title: "A highlight of a vanished line",
  level: "medium",
  lab: "struct-lifetimes",
  prompt: `<p><code>Highlight</code> borrows a slice of a line of text. The program should print:</p>
<p><code>[borrow]</code></p>
<p>rustc rejects it because the line does not live long enough. Keep <code>Highlight</code> as a borrowing struct (its field stays a <code>&str</code>) and don't copy or leak the text.</p>`,
  starter: `struct Highlight<'a> {
    text: &'a str,
}

impl<'a> Highlight<'a> {
    fn show(&self) -> String {
        format!("[{}]", self.text)
    }
}

fn main() {
    let h;
    {
        let line = String::from("borrow checker");
        h = Highlight { text: &line[..6] };
    }
    println!("{}", h.show());
}
`,
  solution: `struct Highlight<'a> {
    text: &'a str,
}

impl<'a> Highlight<'a> {
    fn show(&self) -> String {
        format!("[{}]", self.text)
    }
}

fn main() {
    let line = String::from("borrow checker");
    let h = Highlight { text: &line[..6] };
    println!("{}", h.show());
}
`,
  expect: { stdout: "[borrow]" },
  rules: [
    { require: "text:\\s*&'a\\s+str", msg: "Highlight still borrows: text: &'a str" },
    { forbid: "\\.clone\\(\\)|leak|'static|unsafe", msg: "No cloning, leaking, 'static, or unsafe" },
  ],
  noWarnings: true,
  hints: [
    "A struct holding a reference can't outlive the thing it refers to.",
    "<code>line</code> is dropped at the closing brace of the inner block, but <code>h</code> is used after it.",
    "Declare <code>line</code> in the same scope as <code>h</code> (remove the inner block) so it lives until the print.",
  ],
});

RF.challenge({
  id: "fix-closure-holds-borrow",
  track: "fix",
  title: "Peeking at a log a closure owns",
  level: "medium",
  lab: "closure-capture",
  prompt: `<p>The program records log entries with a helper and reports progress between them. It should print:</p>
<p><code>entries so far: 1</code><br><code>["start", "finish"]</code></p>
<p>rustc rejects reading <code>log</code> while the <code>record</code> closure is still alive. Fix it without <code>RefCell</code>, <code>Rc</code>, <code>Cell</code>, or copying the log.</p>`,
  starter: `fn main() {
    let mut log: Vec<String> = Vec::new();
    let mut record = |msg: &str| log.push(msg.to_string());
    record("start");
    println!("entries so far: {}", log.len());
    record("finish");
    println!("{:?}", log);
}
`,
  solution: `fn main() {
    let mut log: Vec<String> = Vec::new();
    let record = |log: &mut Vec<String>, msg: &str| log.push(msg.to_string());
    record(&mut log, "start");
    println!("entries so far: {}", log.len());
    record(&mut log, "finish");
    println!("{:?}", log);
}
`,
  expect: { stdout: "entries so far: 1\n[\"start\", \"finish\"]" },
  rules: [
    { forbid: "RefCell|Rc\\b|Rc::|Cell|\\.clone\\(\\)|unsafe", msg: "No RefCell, Rc, Cell, .clone(), or unsafe" },
  ],
  noWarnings: true,
  hints: [
    "A closure that pushes to <code>log</code> holds a mutable borrow of it for as long as the closure is used.",
    "The closure is used again after the <code>println!</code>, so the borrow spans the read. It doesn't have to capture <code>log</code> at all.",
    "Pass the log in: <code>|log: &mut Vec&lt;String&gt;, msg: &str|</code>, and call it as <code>record(&mut log, \"start\")</code>.",
  ],
});

RF.challenge({
  id: "fix-self-while-iterating",
  track: "fix",
  title: "Restocking while taking notes",
  level: "hard",
  lab: "methods-self",
  prompt: `<p><code>Inventory::restock</code> raises every item below a minimum up to that minimum and writes a note for each item it changed. The program should print:</p>
<p><code>opened</code><br><code>restocked bolts</code><br><code>restocked washers</code><br><code>bolts=10 nuts=12 washers=10</code></p>
<p>rustc rejects <code>restock</code>: it borrows <code>self</code> mutably twice. Keep the two-field design and the <code>note</code> method. Fix it without cloning, <code>RefCell</code>, <code>unsafe</code>, or a second pass over the items.</p>`,
  starter: `struct Item {
    name: String,
    qty: u32,
}

struct Inventory {
    items: Vec<Item>,
    log: Vec<String>,
}

impl Inventory {
    fn note(&mut self, msg: String) {
        self.log.push(msg);
    }

    fn restock(&mut self, min: u32) {
        for item in self.items.iter_mut() {
            if item.qty < min {
                item.qty = min;
                self.note(format!("restocked {}", item.name));
            }
        }
    }
}

fn main() {
    let mut inv = Inventory {
        items: vec![
            Item { name: String::from("bolts"), qty: 3 },
            Item { name: String::from("nuts"), qty: 12 },
            Item { name: String::from("washers"), qty: 0 },
        ],
        log: Vec::new(),
    };
    inv.note(String::from("opened"));
    inv.restock(10);
    for line in &inv.log {
        println!("{}", line);
    }
    let counts: Vec<String> = inv.items.iter().map(|i| format!("{}={}", i.name, i.qty)).collect();
    println!("{}", counts.join(" "));
}
`,
  solution: `struct Item {
    name: String,
    qty: u32,
}

struct Inventory {
    items: Vec<Item>,
    log: Vec<String>,
}

impl Inventory {
    fn note(&mut self, msg: String) {
        self.log.push(msg);
    }

    fn restock(&mut self, min: u32) {
        for item in self.items.iter_mut() {
            if item.qty < min {
                item.qty = min;
                self.log.push(format!("restocked {}", item.name));
            }
        }
    }
}

fn main() {
    let mut inv = Inventory {
        items: vec![
            Item { name: String::from("bolts"), qty: 3 },
            Item { name: String::from("nuts"), qty: 12 },
            Item { name: String::from("washers"), qty: 0 },
        ],
        log: Vec::new(),
    };
    inv.note(String::from("opened"));
    inv.restock(10);
    for line in &inv.log {
        println!("{}", line);
    }
    let counts: Vec<String> = inv.items.iter().map(|i| format!("{}={}", i.name, i.qty)).collect();
    println!("{}", counts.join(" "));
}
`,
  expect: { stdout: "opened\nrestocked bolts\nrestocked washers\nbolts=10 nuts=12 washers=10" },
  rules: [
    { forbid: "\\.clone\\(\\)|RefCell|Rc\\b|Rc::|Cell|unsafe", msg: "No .clone(), RefCell, Rc, Cell, or unsafe" },
    { require: "fn\\s+note\\s*\\(\\s*&mut\\s+self", msg: "Keep the note(&mut self, ...) method" },
  ],
  noWarnings: true,
  hints: [
    "While the loop runs, <code>self.items</code> is mutably borrowed. Calling a <code>&mut self</code> method asks for all of <code>self</code> again.",
    "The borrow checker can see that two different fields of a struct are separate, but only when you name the fields directly, not through a method on <code>self</code>.",
    "Inside the loop, push to <code>self.log</code> directly instead of calling <code>self.note(...)</code>.",
  ],
});
