RF.track("implement", "Implement it", "Fill in the `todo!()`s so `main`'s checks pass. Pick the right ownership for each signature.");

RF.challenge({
  id: "impl-first-word",
  track: "implement",
  title: "Borrow the first word",
  level: "easy",
  lab: "slices",
  prompt: `<p>Implement <code>first_word</code>. It returns the part of <code>s</code> before the first space character, or all of <code>s</code> if there is no space. An empty string gives an empty string.</p>
<p>The result must be a slice that borrows from the input: no new <code>String</code> is allocated. <code>main</code> checks this by comparing pointers.</p>`,
  starter: `fn first_word(s: &str) -> &str {
    todo!()
}

fn main() {
    let owned = String::from("hello world");
    let w = first_word(&owned);
    assert_eq!(w, "hello");
    assert!(std::ptr::eq(w.as_ptr(), owned.as_ptr()), "must borrow from the input");
    assert_eq!(first_word("single"), "single");
    assert_eq!(first_word(""), "");
    assert_eq!(first_word(" leading"), "");

    println!("{}", w);
    println!("{}", first_word("ownership rules"));
    println!("[{}]", first_word("single"));
}
`,
  solution: `fn first_word(s: &str) -> &str {
    match s.find(' ') {
        Some(i) => &s[..i],
        None => s,
    }
}

fn main() {
    let owned = String::from("hello world");
    let w = first_word(&owned);
    assert_eq!(w, "hello");
    assert!(std::ptr::eq(w.as_ptr(), owned.as_ptr()), "must borrow from the input");
    assert_eq!(first_word("single"), "single");
    assert_eq!(first_word(""), "");
    assert_eq!(first_word(" leading"), "");

    println!("{}", w);
    println!("{}", first_word("ownership rules"));
    println!("[{}]", first_word("single"));
}
`,
  expect: { stdout: "hello\nownership\n[single]" },
  rules: [
    { require: "fn first_word\\s*(<[^>]*>)?\\s*\\(", msg: "Keep the function named first_word" },
    { forbid: "todo!", msg: "Replace the todo!() with a real body" },
    { forbid: "fn first_word[^{]*->\\s*String", msg: "Return a borrowed &str, not a new String" },
  ],
  noWarnings: true,
  hints: [
    "A string slice can be cut out of the input with a byte range: &s[start..end].",
    "str::find(' ') gives you an Option<usize> with the byte index of the first space.",
    "match s.find(' ') { Some(i) => &s[..i], None => s }",
  ],
});

RF.challenge({
  id: "impl-longest-word",
  track: "implement",
  title: "Longest word outlives its Vec",
  level: "easy",
  lab: "lifetimes",
  prompt: `<p>Implement <code>longest_word</code>. Given a slice of words, return the longest one, or <code>None</code> if the slice is empty. If several words share the longest length, return the <em>first</em> of them.</p>
<p>Look at the signature: the result has lifetime <code>'a</code>, the lifetime of the strings, not of the slice that holds them. That is why <code>main</code> can keep the answer after the <code>Vec</code> of words is dropped. Don't allocate: return one of the input <code>&amp;str</code>s.</p>`,
  starter: `fn longest_word<'a>(words: &[&'a str]) -> Option<&'a str> {
    todo!()
}

fn main() {
    let text = String::from("borrow the longest word in the sentence");
    let best;
    {
        let words: Vec<&str> = text.split(' ').collect();
        best = longest_word(&words);
    } // words is dropped here; best still points into text
    let best = best.expect("expected a word");
    assert_eq!(best, "sentence");
    let start = text.as_ptr() as usize;
    let p = best.as_ptr() as usize;
    assert!(p >= start && p < start + text.len(), "must borrow from text");
    assert_eq!(longest_word(&["ab", "cd", "e"]), Some("ab"));
    assert_eq!(longest_word(&[]), None);

    println!("{}", best);
    println!("{:?}", longest_word(&["ab", "cd", "e"]));
    println!("{:?}", longest_word(&[]));
}
`,
  solution: `fn longest_word<'a>(words: &[&'a str]) -> Option<&'a str> {
    let mut best: Option<&'a str> = None;
    for &w in words {
        match best {
            Some(b) if b.len() >= w.len() => {}
            _ => best = Some(w),
        }
    }
    best
}

fn main() {
    let text = String::from("borrow the longest word in the sentence");
    let best;
    {
        let words: Vec<&str> = text.split(' ').collect();
        best = longest_word(&words);
    } // words is dropped here; best still points into text
    let best = best.expect("expected a word");
    assert_eq!(best, "sentence");
    let start = text.as_ptr() as usize;
    let p = best.as_ptr() as usize;
    assert!(p >= start && p < start + text.len(), "must borrow from text");
    assert_eq!(longest_word(&["ab", "cd", "e"]), Some("ab"));
    assert_eq!(longest_word(&[]), None);

    println!("{}", best);
    println!("{:?}", longest_word(&["ab", "cd", "e"]));
    println!("{:?}", longest_word(&[]));
}
`,
  expect: { stdout: "sentence\nSome(\"ab\")\nNone" },
  rules: [
    { require: "fn longest_word\\s*<", msg: "Keep the function named longest_word with its lifetime parameter" },
    { forbid: "todo!", msg: "Replace the todo!() with a real body" },
    { forbid: "\\.to_string\\(|\\.to_owned\\(|\\.clone\\(", msg: "Return one of the borrowed words; don't copy it" },
  ],
  noWarnings: true,
  hints: [
    "Walk the words keeping the best one so far in an Option<&'a str>.",
    "Only replace the best word when the new one is strictly longer; that keeps the first of equal-length words. Careful: Iterator::max_by_key returns the last maximum.",
    "for &w in words { match best { Some(b) if b.len() >= w.len() => {} _ => best = Some(w) } }",
  ],
});

RF.challenge({
  id: "impl-parse-points",
  track: "implement",
  title: "Parse points with ?",
  level: "medium",
  lab: "result-question",
  prompt: `<p>Implement two functions.</p>
<p><code>parse_point(s)</code> parses text of the form <code>x,y</code> into a <code>Point</code>. Split at the first comma and trim spaces around each part. Errors:</p>
<ul>
<li>no comma: <code>Err(format!("no comma in '{}'", s))</code> (the original, untrimmed input)</li>
<li>a part that is not an <code>i32</code>: <code>Err(format!("bad number '{}'", part))</code> (the trimmed part; check <code>x</code> before <code>y</code>)</li>
</ul>
<p><code>sum_points(lines)</code> parses every line and returns the sum of <code>x + y</code> over all of them. On the first line that fails, return that error. Use the <code>?</code> operator to propagate errors, and don't <code>unwrap</code> or <code>expect</code>.</p>`,
  starter: `#[derive(Debug, PartialEq)]
struct Point {
    x: i32,
    y: i32,
}

fn parse_point(s: &str) -> Result<Point, String> {
    todo!()
}

fn sum_points(lines: &[&str]) -> Result<i32, String> {
    todo!()
}

fn main() {
    assert_eq!(parse_point("3,4"), Ok(Point { x: 3, y: 4 }));
    assert_eq!(parse_point(" -2 , 7"), Ok(Point { x: -2, y: 7 }));
    assert_eq!(parse_point("5"), Err("no comma in '5'".to_string()));
    assert_eq!(parse_point("1,x"), Err("bad number 'x'".to_string()));
    assert_eq!(parse_point("a,b"), Err("bad number 'a'".to_string()));
    assert_eq!(sum_points(&["1,2", "3,4"]), Ok(10));
    assert_eq!(sum_points(&[]), Ok(0));
    assert_eq!(sum_points(&["1,2", "oops", "3,x"]), Err("no comma in 'oops'".to_string()));

    println!("{:?}", parse_point(" -2 , 7"));
    println!("{:?}", parse_point("1,x"));
    println!("{:?}", sum_points(&["1,2", "3,4"]));
    println!("{:?}", sum_points(&["1,2", "oops", "3,x"]));
}
`,
  solution: `#[derive(Debug, PartialEq)]
struct Point {
    x: i32,
    y: i32,
}

fn parse_num(part: &str) -> Result<i32, String> {
    let part = part.trim();
    part.parse::<i32>().map_err(|_| format!("bad number '{}'", part))
}

fn parse_point(s: &str) -> Result<Point, String> {
    let (a, b) = s.split_once(',').ok_or_else(|| format!("no comma in '{}'", s))?;
    let x = parse_num(a)?;
    let y = parse_num(b)?;
    Ok(Point { x, y })
}

fn sum_points(lines: &[&str]) -> Result<i32, String> {
    let mut total = 0;
    for line in lines {
        let p = parse_point(line)?;
        total += p.x + p.y;
    }
    Ok(total)
}

fn main() {
    assert_eq!(parse_point("3,4"), Ok(Point { x: 3, y: 4 }));
    assert_eq!(parse_point(" -2 , 7"), Ok(Point { x: -2, y: 7 }));
    assert_eq!(parse_point("5"), Err("no comma in '5'".to_string()));
    assert_eq!(parse_point("1,x"), Err("bad number 'x'".to_string()));
    assert_eq!(parse_point("a,b"), Err("bad number 'a'".to_string()));
    assert_eq!(sum_points(&["1,2", "3,4"]), Ok(10));
    assert_eq!(sum_points(&[]), Ok(0));
    assert_eq!(sum_points(&["1,2", "oops", "3,x"]), Err("no comma in 'oops'".to_string()));

    println!("{:?}", parse_point(" -2 , 7"));
    println!("{:?}", parse_point("1,x"));
    println!("{:?}", sum_points(&["1,2", "3,4"]));
    println!("{:?}", sum_points(&["1,2", "oops", "3,x"]));
}
`,
  expect: { stdout: "Ok(Point { x: -2, y: 7 })\nErr(\"bad number 'x'\")\nOk(10)\nErr(\"no comma in 'oops'\")" },
  rules: [
    { require: "fn parse_point\\s*\\(", msg: "Keep the function named parse_point" },
    { require: "fn sum_points\\s*\\(", msg: "Keep the function named sum_points" },
    { forbid: "todo!", msg: "Replace the todo!()s with real bodies" },
    { require: "\\)\\s*\\?", msg: "Propagate errors with the ? operator" },
    { forbid: "\\.unwrap\\(|\\.expect\\(", msg: "Don't unwrap or expect; return the error instead" },
  ],
  noWarnings: true,
  hints: [
    "str::split_once(',') returns Option<(&str, &str)>. Option::ok_or_else turns None into an Err you can then ? on.",
    "parse::<i32>() fails with a ParseIntError, but your function returns Result<_, String>. map_err converts the error so ? can propagate it.",
    "In sum_points, loop over the lines with let p = parse_point(line)?; and add p.x + p.y; finish with Ok(total).",
  ],
});

RF.challenge({
  id: "impl-pairs-iter",
  track: "implement",
  title: "An iterator over borrowed neighbors",
  level: "medium",
  lab: "iter-kinds",
  prompt: `<p>Implement a <code>Pairs</code> iterator that walks a borrowed slice of <code>String</code>s and yields each pair of neighbors as <code>(&amp;str, &amp;str)</code>: for <code>["a", "b", "c"]</code> it yields <code>("a", "b")</code> then <code>("b", "c")</code>. A slice with fewer than two items yields nothing.</p>
<p>Fill in <code>pairs</code>, which creates the iterator, and <code>next</code>. The items borrow from the original <code>Vec</code> (lifetime <code>'a</code>), so nothing is cloned and the <code>Vec</code> is still usable afterwards. Write the logic yourself: don't use <code>windows</code>.</p>`,
  starter: `struct Pairs<'a> {
    items: &'a [String],
    pos: usize,
}

impl<'a> Iterator for Pairs<'a> {
    type Item = (&'a str, &'a str);

    fn next(&mut self) -> Option<Self::Item> {
        todo!()
    }
}

fn pairs(items: &[String]) -> Pairs<'_> {
    todo!()
}

fn main() {
    let names: Vec<String> = ["ann", "bo", "cy", "dee"].iter().map(|s| s.to_string()).collect();
    let joined: Vec<String> = pairs(&names).map(|(a, b)| format!("{}-{}", a, b)).collect();
    assert_eq!(joined, ["ann-bo", "bo-cy", "cy-dee"]);
    assert_eq!(pairs(&names[..1]).count(), 0);
    assert_eq!(pairs(&[]).next(), None);
    let (a, _) = pairs(&names).nth(2).expect("third pair");
    assert!(std::ptr::eq(a.as_ptr(), names[2].as_ptr()), "items must borrow from the Vec");

    for (a, b) in pairs(&names) {
        println!("{} -> {}", a, b);
    }
    println!("{} names still owned", names.len());
}
`,
  solution: `struct Pairs<'a> {
    items: &'a [String],
    pos: usize,
}

impl<'a> Iterator for Pairs<'a> {
    type Item = (&'a str, &'a str);

    fn next(&mut self) -> Option<Self::Item> {
        let items = self.items;
        let a = items.get(self.pos)?;
        let b = items.get(self.pos + 1)?;
        self.pos += 1;
        Some((a.as_str(), b.as_str()))
    }
}

fn pairs(items: &[String]) -> Pairs<'_> {
    Pairs { items, pos: 0 }
}

fn main() {
    let names: Vec<String> = ["ann", "bo", "cy", "dee"].iter().map(|s| s.to_string()).collect();
    let joined: Vec<String> = pairs(&names).map(|(a, b)| format!("{}-{}", a, b)).collect();
    assert_eq!(joined, ["ann-bo", "bo-cy", "cy-dee"]);
    assert_eq!(pairs(&names[..1]).count(), 0);
    assert_eq!(pairs(&[]).next(), None);
    let (a, _) = pairs(&names).nth(2).expect("third pair");
    assert!(std::ptr::eq(a.as_ptr(), names[2].as_ptr()), "items must borrow from the Vec");

    for (a, b) in pairs(&names) {
        println!("{} -> {}", a, b);
    }
    println!("{} names still owned", names.len());
}
`,
  expect: { stdout: "ann -> bo\nbo -> cy\ncy -> dee\n4 names still owned" },
  rules: [
    { require: "impl\\s*<'a>\\s*Iterator\\s+for\\s+Pairs", msg: "Keep the Iterator impl for Pairs" },
    { require: "fn pairs\\s*\\(", msg: "Keep the function named pairs" },
    { forbid: "todo!", msg: "Replace the todo!()s with real bodies" },
    { forbid: "\\.windows\\s*\\(", msg: "Implement next yourself instead of using windows" },
    { forbid: "\\.clone\\(", msg: "Borrow the items; don't clone them" },
  ],
  noWarnings: true,
  hints: [
    "pairs just builds the struct: the slice and a starting position of 0.",
    "In next, slice::get returns an Option, so get(self.pos)? and get(self.pos + 1)? stop the iterator when you run off the end.",
    "Copy the &'a [String] out of self first (let items = self.items;) so the borrows you return have lifetime 'a, then advance pos by one and return Some((a.as_str(), b.as_str())).",
  ],
});

RF.challenge({
  id: "impl-shapes-dyn",
  track: "implement",
  title: "Two shapes behind Box<dyn Shape>",
  level: "medium",
  lab: "trait-objects",
  prompt: `<p>Implement the <code>Shape</code> trait for <code>Square</code> (name <code>"square"</code>, area <code>side * side</code>) and <code>Rect</code> (name <code>"rect"</code>, area <code>w * h</code>).</p>
<p>Then implement two functions over a borrowed slice of boxed trait objects:</p>
<ul>
<li><code>total_area</code>: the sum of all areas.</li>
<li><code>largest</code>: a borrow of the shape with the biggest area (the first one on a tie), or <code>None</code> for an empty slice.</li>
</ul>
<p>The shapes stay owned by the <code>Vec</code> in <code>main</code>; <code>largest</code> hands back a <code>&amp;dyn Shape</code> that points into it.</p>`,
  starter: `trait Shape {
    fn name(&self) -> &str;
    fn area(&self) -> u32;
}

struct Square {
    side: u32,
}

struct Rect {
    w: u32,
    h: u32,
}

impl Shape for Square {
    fn name(&self) -> &str { todo!() }
    fn area(&self) -> u32 { todo!() }
}

impl Shape for Rect {
    fn name(&self) -> &str { todo!() }
    fn area(&self) -> u32 { todo!() }
}

fn total_area(shapes: &[Box<dyn Shape>]) -> u32 {
    todo!()
}

fn largest(shapes: &[Box<dyn Shape>]) -> Option<&dyn Shape> {
    todo!()
}

fn main() {
    let shapes: Vec<Box<dyn Shape>> = vec![
        Box::new(Square { side: 3 }),
        Box::new(Rect { w: 2, h: 5 }),
        Box::new(Square { side: 2 }),
        Box::new(Rect { w: 10, h: 1 }),
    ];
    let total = total_area(&shapes);
    assert_eq!(total, 33);
    let big = largest(&shapes).expect("non-empty");
    assert_eq!((big.name(), big.area()), ("rect", 10));
    assert!(std::ptr::eq(big as *const dyn Shape as *const u8, &*shapes[1] as *const dyn Shape as *const u8), "the first largest shape");
    assert!(largest(&[]).is_none());
    assert_eq!(total_area(&[]), 0);

    for s in &shapes {
        println!("{} {}", s.name(), s.area());
    }
    println!("total {}", total);
    println!("largest {} {}", big.name(), big.area());
}
`,
  solution: `trait Shape {
    fn name(&self) -> &str;
    fn area(&self) -> u32;
}

struct Square {
    side: u32,
}

struct Rect {
    w: u32,
    h: u32,
}

impl Shape for Square {
    fn name(&self) -> &str { "square" }
    fn area(&self) -> u32 { self.side * self.side }
}

impl Shape for Rect {
    fn name(&self) -> &str { "rect" }
    fn area(&self) -> u32 { self.w * self.h }
}

fn total_area(shapes: &[Box<dyn Shape>]) -> u32 {
    shapes.iter().map(|s| s.area()).sum()
}

fn largest(shapes: &[Box<dyn Shape>]) -> Option<&dyn Shape> {
    let mut best: Option<&dyn Shape> = None;
    for s in shapes {
        match best {
            Some(b) if b.area() >= s.area() => {}
            _ => best = Some(s.as_ref()),
        }
    }
    best
}

fn main() {
    let shapes: Vec<Box<dyn Shape>> = vec![
        Box::new(Square { side: 3 }),
        Box::new(Rect { w: 2, h: 5 }),
        Box::new(Square { side: 2 }),
        Box::new(Rect { w: 10, h: 1 }),
    ];
    let total = total_area(&shapes);
    assert_eq!(total, 33);
    let big = largest(&shapes).expect("non-empty");
    assert_eq!((big.name(), big.area()), ("rect", 10));
    assert!(std::ptr::eq(big as *const dyn Shape as *const u8, &*shapes[1] as *const dyn Shape as *const u8), "the first largest shape");
    assert!(largest(&[]).is_none());
    assert_eq!(total_area(&[]), 0);

    for s in &shapes {
        println!("{} {}", s.name(), s.area());
    }
    println!("total {}", total);
    println!("largest {} {}", big.name(), big.area());
}
`,
  expect: { stdout: "square 9\nrect 10\nsquare 4\nrect 10\ntotal 33\nlargest rect 10" },
  rules: [
    { require: "impl\\s+Shape\\s+for\\s+Square", msg: "Implement Shape for Square" },
    { require: "impl\\s+Shape\\s+for\\s+Rect", msg: "Implement Shape for Rect" },
    { require: "fn largest\\s*\\(", msg: "Keep the function named largest" },
    { require: "fn total_area\\s*\\(", msg: "Keep the function named total_area" },
    { forbid: "todo!", msg: "Replace the todo!()s with real bodies" },
  ],
  noWarnings: true,
  hints: [
    "name can return a string literal: a &'static str fits the &str return type.",
    "Iterating a &[Box<dyn Shape>] gives &Box<dyn Shape>; calling .area() on it goes through the box. For largest, .as_ref() (or &**s) turns it into a &dyn Shape.",
    "Keep the best so far in an Option<&dyn Shape> and replace it only when a shape's area is strictly bigger, so the first of equal shapes wins.",
  ],
});

RF.challenge({
  id: "impl-guard-log",
  track: "implement",
  title: "Guards that share a log",
  level: "hard",
  lab: "drop-order",
  prompt: `<p>Every <code>Guard</code> holds a handle to one shared log, a <code>Rc&lt;RefCell&lt;Vec&lt;String&gt;&gt;&gt;</code>. Implement:</p>
<ul>
<li><code>Guard::new(name, log)</code>: push <code>"open &lt;name&gt;"</code> to the log and return a guard holding its own handle to the same log.</li>
<li><code>Drop for Guard</code>: push <code>"close &lt;name&gt;"</code>. A guard whose name was taken by <code>into_name</code> pushes nothing.</li>
<li><code>into_name(self)</code>: consume the guard and return its name as an owned <code>String</code>.</li>
</ul>
<p><code>main</code> checks the full order of entries, and that after every guard is gone only one handle to the log remains. Note that Rust won't let you move a field out of a type that implements <code>Drop</code>.</p>`,
  starter: `use std::cell::RefCell;
use std::rc::Rc;

type Log = Rc<RefCell<Vec<String>>>;

struct Guard {
    name: String,
    log: Log,
}

impl Guard {
    fn new(name: &str, log: &Log) -> Guard {
        todo!()
    }

    fn into_name(self) -> String {
        todo!()
    }
}

impl Drop for Guard {
    fn drop(&mut self) {
        todo!()
    }
}

fn main() {
    let log: Log = Rc::new(RefCell::new(Vec::new()));
    let taken;
    {
        let _a = Guard::new("a", &log);
        let _b = Guard::new("b", &log);
        {
            let _c = Guard::new("c", &log);
        }
        let d = Guard::new("d", &log);
        drop(d);
        let e = Guard::new("e", &log);
        taken = e.into_name();
    }
    assert_eq!(taken, "e");
    assert_eq!(Rc::strong_count(&log), 1, "every guard must release its handle");
    let entries = log.borrow();
    assert_eq!(
        *entries,
        ["open a", "open b", "open c", "close c", "open d", "close d", "open e", "close b", "close a"]
    );

    for line in entries.iter() {
        println!("{}", line);
    }
    println!("took {}", taken);
}
`,
  solution: `use std::cell::RefCell;
use std::rc::Rc;

type Log = Rc<RefCell<Vec<String>>>;

struct Guard {
    name: String,
    log: Log,
}

impl Guard {
    fn new(name: &str, log: &Log) -> Guard {
        log.borrow_mut().push(format!("open {}", name));
        Guard { name: name.to_string(), log: Rc::clone(log) }
    }

    fn into_name(mut self) -> String {
        std::mem::take(&mut self.name)
    }
}

impl Drop for Guard {
    fn drop(&mut self) {
        if !self.name.is_empty() {
            self.log.borrow_mut().push(format!("close {}", self.name));
        }
    }
}

fn main() {
    let log: Log = Rc::new(RefCell::new(Vec::new()));
    let taken;
    {
        let _a = Guard::new("a", &log);
        let _b = Guard::new("b", &log);
        {
            let _c = Guard::new("c", &log);
        }
        let d = Guard::new("d", &log);
        drop(d);
        let e = Guard::new("e", &log);
        taken = e.into_name();
    }
    assert_eq!(taken, "e");
    assert_eq!(Rc::strong_count(&log), 1, "every guard must release its handle");
    let entries = log.borrow();
    assert_eq!(
        *entries,
        ["open a", "open b", "open c", "close c", "open d", "close d", "open e", "close b", "close a"]
    );

    for line in entries.iter() {
        println!("{}", line);
    }
    println!("took {}", taken);
}
`,
  expect: { stdout: "open a\nopen b\nopen c\nclose c\nopen d\nclose d\nopen e\nclose b\nclose a\ntook e" },
  rules: [
    { require: "impl\\s+Drop\\s+for\\s+Guard", msg: "Keep the Drop impl for Guard" },
    { require: "fn into_name\\s*\\(", msg: "Keep the method named into_name" },
    { forbid: "todo!", msg: "Replace the todo!()s with real bodies" },
    { forbid: "mem::forget|ManuallyDrop", msg: "Don't skip Drop; the guard's log handle must still be released" },
  ],
  noWarnings: true,
  hints: [
    "In new, the guard needs its own handle: Rc::clone(log) bumps the count without copying the Vec. borrow_mut() gives you mutable access through the RefCell.",
    "into_name can't move self.name out because Guard implements Drop. It can swap the name for an empty String instead; that needs mut self.",
    "std::mem::take(&mut self.name) returns the name and leaves an empty String behind; in drop, skip the push when self.name is empty.",
  ],
});
