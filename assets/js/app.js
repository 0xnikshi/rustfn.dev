/* rustfn — router and pages */
(function () {
  const app = document.getElementById("app");
  const esc = rfEsc, md = rfMd;
  let cleanup = [];

  /* ---------------------------------------------------------- theme */
  function theme() { return document.documentElement.dataset.theme || "dark"; }
  function toggleTheme() {
    const next = theme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("rustfn:theme", next);
    document.querySelectorAll("[data-theme-btn]").forEach((b) => (b.innerHTML = themeIcon()));
    document.dispatchEvent(new CustomEvent("rustfn:theme"));
  }
  const themeIcon = () => (theme() === "dark" ? ICON.sun : ICON.moon);
  function bindTheme(root) {
    root.querySelectorAll("[data-theme-btn]").forEach((b) => {
      b.innerHTML = themeIcon();
      b.title = "Toggle light / dark theme";
      b.addEventListener("click", toggleTheme);
    });
  }

  const LOGO = `<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="var(--accent)"/><text x="16" y="21.5" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace" font-weight="800" font-size="13" fill="#fff">fn</text></svg>`;
  const brand = `<a class="brand" href="#/">${LOGO}<span>rustfn<span class="tld">.lab</span></span></a>`;

  const solved = (id) => {
    const p = rfPrediction(id);
    return p === null ? null : p === RF.byId(id).ans;
  };
  const featured = ["move", "nll", "vec-push", "rc", "arc-mutex", "join"];

  /* ---------------------------------------------------------- landing */
  function renderHome() {
    const total = RF.labs.length;
    const cards = featured.map((id) => RF.byId(id)).filter(Boolean).map((l) => {
      const cat = RF.categories.find((c) => c.id === l.cat);
      return `<a class="lab-card" href="#/lab/${l.id}"><span class="cat">${esc(cat.title)}</span><span class="ttl">${esc(l.title)}</span><span class="qq">${md(l.q)}</span>
        <span class="meta">${l.variants.map((v) => `<span class="chip ${v.err ? (v.err.kind === "compile" || v.err.kind === "panic" ? "err" : "") : "ok"}">${esc(v.name)}</span>`).join("")}</span></a>`;
    }).join("");

    app.innerHTML = `
    <div class="site">
      <header class="site-header">
        ${brand}
        <nav class="site-nav" aria-label="Main navigation">
          <a class="link" href="#labs">Labs</a>
          <a class="link" href="#how">How it works</a>
          <a class="link" href="#faq">FAQ</a>
          <button class="btn sm icon" data-theme-btn></button>
          <a class="btn sm primary" href="#/lab">Open lab ${ICON.arrow}</a>
        </nav>
      </header>

      <main class="wrap">
        <section class="hero">
          <div>
            <div class="eyebrow">Rust ownership, borrows & threads</div>
            <h1>Rust <span class="hl">ownership</span>.<br>Made <span class="hl-u">visible</span>.</h1>
            <p class="lede">Who owns this <code>String</code> right now? Step through a Rust program line by line and watch values move, borrows start and end, heap memory get freed, and threads wait on locks. When the compiler says no, see exactly why.</p>
            <div class="hero-cta">
              <a class="btn primary" href="#/lab">Open laboratory ${ICON.arrow}</a>
              <a class="btn" href="#/lab/move">${ICON.play} Start with "Move semantics"</a>
            </div>
          </div>
          <div class="crab-stage">
            <div class="crab-disc">
              <button class="crab-btn" data-crab title="Say hello to the crab" aria-label="Say hello to the crab"><canvas width="360" height="314"></canvas></button>
              <div class="crab-bubble" data-bubble>fn main() { 🦀 }</div>
            </div>
            <div class="crab-controls">
              <button class="btn sm icon" data-crab-pause title="Pause crab animation">${ICON.pause}</button>
            </div>
          </div>
        </section>

        <section class="block" id="inside">
          <div class="sec-head">
            <div><div class="kicker">Inside the laboratory</div><h2>See what the borrow checker sees.</h2>
            <p>Each lab is a small program you can step through. Memory, borrows and threads update on every line.</p></div>
          </div>
          <div class="features">
            <div class="feature">
              <h3>Watch the move</h3>
              <p>A <code>String</code> is a pointer, a length and a capacity. Watch ownership of the heap buffer pass from one variable to another.</p>
              <div class="demo">
                <div class="d-move" data-dmove>
                  <div class="slots">
                    <div class="d-row ra"><span>a</span><span class="t">String</span></div>
                    <div class="d-row rb"><span>b</span><span class="t">String</span></div>
                  </div>
                  <div class="d-box">"crab"<small>len 4 · cap 4</small></div>
                  <svg><path class="ar ar-a" d=""/><path class="ar ar-b" d=""/></svg>
                </div>
              </div>
            </div>
            <div class="feature">
              <h3>Catch the overlap</h3>
              <p>Every reference gets a lane on the timeline. A shared borrow that's still live when <code>&amp;mut</code> starts is error E0502.</p>
              <div class="demo">
                <div class="d-lanes">
                  <span></span>${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<span class="hdr">${i}</span>`).join("")}
                  <span class="lbl">score</span>${"<span class='c own'></span>".repeat(8)}
                  <span class="lbl">r</span><span class="c"></span><span class="c ref"></span><span class="c ref"></span><span class="c bad"></span><span class="c bad"></span><span class="c bad"></span><span class="c"></span><span class="c"></span>
                  <span class="lbl">m</span><span class="c"></span><span class="c"></span><span class="c"></span><span class="c bad"></span><span class="c bad"></span><span class="c mut"></span><span class="c"></span><span class="c"></span>
                </div>
                <div class="d-msg">error[E0502]: cannot borrow \`score\` as mutable because it is also borrowed as immutable</div>
              </div>
            </div>
            <div class="feature">
              <h3>Count the owners</h3>
              <p><code>Rc</code> and <code>Arc</code> share ownership by counting. Watch the strong count go up and down until the last owner frees the value.</p>
              <div class="demo">
                <div class="d-rc" data-drc>
                  <div class="code-line" data-l></div>
                  <div class="handles" data-h></div>
                  <div class="rcbox" data-b><span>RcBox&lt;String&gt;<br><span style="color:var(--dim)">"shared"</span></span><span><span style="color:var(--dim);font-size:11px">strong </span><span class="cnt" data-c>1</span></span></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="block" id="labs">
          <div class="sec-head">
            <div><div class="kicker">Learn Rust</div><h2>Predict it, step it,<br>then break it.</h2>
            <p>${total} labs, from moves to async. Each one asks one question, then answers it with a step-by-step memory model and a variant that fails to compile, panics or hangs.</p></div>
            <a class="btn" href="#/lab">All ${total} labs ${ICON.arrow}</a>
          </div>
          <div class="lab-cards">${cards}</div>
        </section>

        <section class="block" id="how">
          <div class="sec-head"><div><div class="kicker">How a lab works</div><h2>Three steps per lab.</h2></div></div>
          <div class="howto">
            <div class="st"><div class="n">1</div><h3>Predict</h3><p>Every lab opens with a question, like <i>does a borrow last until the closing brace?</i> Commit to an answer before you look.</p></div>
            <div class="st"><div class="n">2</div><h3>Step</h3><p>Run the program, or step with <kbd>←</kbd> <kbd>→</kbd>. The memory view draws the stack, heap and pointers, and the timeline traces every variable or thread.</p></div>
            <div class="st"><div class="n">3</div><h3>Break it</h3><p>Switch to the <b>Broken</b> variant to see the real <code>rustc</code> error, panic or deadlock, and the memory bug it prevents.</p></div>
          </div>
        </section>

        <section class="block">
          <div class="local">
            <div>
              <div class="kicker">Run it for real</div>
              <h2 style="font-size:clamp(26px,3.2vw,36px);letter-spacing:-.03em;margin:0 0 12px;font-weight:600">Every lab is one click from the Rust Playground.</h2>
              <p style="color:var(--muted);margin:0 0 20px">The visualizations are a model. The code is real. Open any variant on <a href="https://play.rust-lang.org" target="_blank" rel="noopener" style="color:var(--accent)">play.rust-lang.org</a> and compile it yourself, or run the whole lab locally. It's a static site with no build step.</p>
              <a class="btn" href="#/lab/nll">${ICON.flask} Try the NLL lab</a>
            </div>
            <div class="term">
              <div class="bar"><i></i><i></i><i></i><span style="margin-left:8px">shell</span></div>
<pre><span class="c"># serve the lab locally</span>
<span class="p">$</span> git clone &lt;this repo&gt; rustfn && cd rustfn
<span class="p">$</span> python3 -m http.server 4173
<span class="c"># open http://localhost:4173</span></pre>
            </div>
          </div>
        </section>

        <section class="block" id="faq">
          <div class="sec-head"><div><div class="kicker">Before you start</div><h2>Questions</h2></div></div>
          <div class="faq">
            <details><summary>Does my code run in the browser?</summary><p>No. Each lab is a hand-written, step-by-step model of what <code>rustc</code> and the runtime do, built to make ownership visible. The code, errors and output match what real Rust produces. Use the Playground button to compile and run any variant for real.</p></details>
            <details><summary>Why can't it trace any Rust program?</summary><p>Ownership and borrows are compile-time concepts. They're checked and then erased, so a running binary has no record of who owned what. Go's runtime can record its own trace. Rust has nothing comparable for ownership, so rustfn models it explicitly.</p></details>
            <details><summary>What does the timeline show?</summary><p>In memory labs, each lane is a variable: owners are orange, <code>&amp;</code> borrows blue, <code>&amp;mut</code> borrows purple. Red cells are where the rules are broken. In thread and async labs, each lane is a thread or task: running, blocked, sleeping or finished.</p></details>
            <details><summary>What do I need to know first?</summary><p>Basic Rust syntax: <code>let</code>, functions and <code>println!</code>. Start with <b>Move semantics</b> and work down the sidebar. Later labs build on earlier ones.</p></details>
          </div>
        </section>
      </main>

      <footer class="site-footer">
        <div class="wrap">
          <span>rustfn: a visual laboratory for Rust ownership, borrowing and concurrency.</span>
          <span>Not affiliated with the Rust Project or the Rust Foundation.</span>
        </div>
      </footer>
    </div>`;

    bindTheme(app);
    const header = app.querySelector(".site-header");
    const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 8);
    window.addEventListener("scroll", onScroll);
    cleanup.push(() => window.removeEventListener("scroll", onScroll));

    // in-page anchor links (hash router owns "#/…")
    app.querySelectorAll('a[href^="#"]:not([href^="#/"])').forEach((a) => a.addEventListener("click", (e) => {
      e.preventDefault();
      document.getElementById(a.getAttribute("href").slice(1))?.scrollIntoView({ behavior: "smooth" });
    }));

    // crab
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const crab = Crab(app.querySelector(".crab-btn canvas"), { paused: reduce });
    const btn = app.querySelector("[data-crab]");
    const bubble = app.querySelector("[data-bubble]");
    const lines = ["fn main() { 🦀 }", "borrow, don't steal", "drop(worries);", "&mut me, exclusively", "ownership: mine."];
    let li = 0;
    btn.addEventListener("mouseenter", () => crab.setHover(true));
    btn.addEventListener("mouseleave", () => crab.setHover(false));
    btn.addEventListener("click", () => {
      crab.snap();
      bubble.textContent = lines[li++ % lines.length];
      bubble.classList.add("show");
      clearTimeout(btn._t);
      btn._t = setTimeout(() => bubble.classList.remove("show"), 1600);
    });
    const pauseBtn = app.querySelector("[data-crab-pause]");
    if (reduce) pauseBtn.innerHTML = ICON.play;
    pauseBtn.addEventListener("click", () => {
      const p = crab.toggle();
      pauseBtn.innerHTML = p ? ICON.play : ICON.pause;
      pauseBtn.title = p ? "Play crab animation" : "Pause crab animation";
    });
    const onTheme = () => crab.redraw();
    document.addEventListener("rustfn:theme", onTheme);
    cleanup.push(() => { crab.destroy(); document.removeEventListener("rustfn:theme", onTheme); });

    // move demo arrows
    const dm = app.querySelector("[data-dmove]");
    const drawMove = () => {
      const base = dm.getBoundingClientRect();
      const box = dm.querySelector(".d-box").getBoundingClientRect();
      const rows = dm.querySelectorAll(".d-row");
      const paths = dm.querySelectorAll(".ar");
      rows.forEach((r, i) => {
        const rr = r.getBoundingClientRect();
        const sx = rr.right - base.left, sy = rr.top + rr.height / 2 - base.top;
        const tx = box.left - base.left - 2, ty = box.top + box.height / 2 - base.top;
        const dx = (tx - sx) / 2;
        paths[i].setAttribute("d", `M${sx},${sy} C${sx + dx},${sy} ${tx - dx},${ty} ${tx},${ty}`);
      });
    };
    requestAnimationFrame(drawMove);
    window.addEventListener("resize", drawMove);
    cleanup.push(() => window.removeEventListener("resize", drawMove));

    // rc demo
    const seq = [
      ["let a = Rc::new(s);", ["a"], 1],
      ["let b = Rc::clone(&a);", ["a", "b"], 2],
      ["let c = Rc::clone(&a);", ["a", "b", "c"], 3],
      ["drop(c);", ["a", "b"], 2],
      ["drop(b);", ["a"], 1],
      ["} // a dropped → freed", [], 0],
    ];
    const drc = app.querySelector("[data-drc]");
    let k = 0;
    const tick = () => {
      const [line, hs, c] = seq[k++ % seq.length];
      drc.querySelector("[data-l]").textContent = line;
      drc.querySelector("[data-h]").innerHTML = hs.map((h) => `<span class="hnd">${h}</span>`).join("");
      drc.querySelector("[data-c]").textContent = c;
      drc.querySelector("[data-b]").classList.toggle("freed", c === 0);
    };
    tick();
    const iv = setInterval(tick, reduce ? 4000 : 1400);
    cleanup.push(() => clearInterval(iv));
  }

  /* ---------------------------------------------------------- lab shell */
  function sidebar(activeId) {
    const groups = RF.categories.map((c) => {
      const labs = RF.labsIn(c.id);
      const open = activeId ? labs.some((l) => l.id === activeId) : false;
      return `<div class="nav-group${open ? " open" : ""}">
        <button class="nav-item" data-toggle>${ICON[c.icon] || ICON.box}<span>${esc(c.title)}</span><span class="count">${labs.length}</span>${ICON.chev}</button>
        <div class="nav-sub">${labs.map((l) => {
          const s = solved(l.id);
          return `<a href="#/lab/${l.id}" class="${l.id === activeId ? "active" : ""}" data-lab="${l.id}"><span>${esc(l.title)}</span>${s === null ? "" : `<span class="ok" style="${s ? "" : "color:var(--amber)"}">${s ? "✓" : "•"}</span>`}</a>`;
        }).join("")}</div>
      </div>`;
    }).join("");
    const answered = RF.labs.filter((l) => solved(l.id) !== null).length;
    return `<aside class="side">
      <div class="side-top">${brand}</div>
      <div class="side-scroll">
        <a class="nav-item${activeId ? "" : " active"}" href="#/lab">${ICON.home}<span>Lab home</span></a>
        <a class="nav-item${activeId === "__scratch" ? " active" : ""}" href="#/scratch">${ICON.term}<span>Scratch</span><span class="count">real</span></a>
        <a class="nav-item" href="#/">${ICON.back}<span>Back to site</span></a>
        <div class="side-label"><span>Labs</span><span>${answered}/${RF.labs.length}</span></div>
        ${groups}
      </div>
      <div class="side-foot"><div data-runner-slot>${RFRunner.badgeHTML()}</div><button class="btn sm icon" data-theme-btn></button></div>
    </aside>`;
  }

  function shell(activeId, mainHTML) {
    app.innerHTML = `<div class="shell">
      ${sidebar(activeId)}
      <div class="main">
        <div class="mobile-bar">${brand}<button class="btn sm icon" data-menu aria-label="Open navigation">${ICON.menu}</button></div>
        ${mainHTML}
      </div>
    </div>`;
    bindTheme(app);
    const sh = app.querySelector(".shell");
    app.querySelector("[data-menu]").addEventListener("click", () => sh.classList.toggle("nav-open"));
    app.querySelectorAll("[data-toggle]").forEach((b) => b.addEventListener("click", () => b.parentElement.classList.toggle("open")));
    app.querySelectorAll(".side a").forEach((a) => a.addEventListener("click", () => sh.classList.remove("nav-open")));
    const onProg = () => {
      const old = app.querySelector(".side");
      const openCats = [...old.querySelectorAll(".nav-group.open .nav-item span:nth-child(2)")].map((s) => s.textContent);
      const scroll = old.querySelector(".side-scroll").scrollTop;
      old.outerHTML = sidebar(activeId);
      const side = app.querySelector(".side");
      side.querySelectorAll(".nav-group").forEach((g) => {
        if (openCats.includes(g.querySelector(".nav-item span:nth-child(2)").textContent)) g.classList.add("open");
      });
      side.querySelector(".side-scroll").scrollTop = scroll;
      bindTheme(side);
      side.querySelectorAll("[data-toggle]").forEach((b) => b.addEventListener("click", () => b.parentElement.classList.toggle("open")));
    };
    document.addEventListener("rustfn:progress", onProg);
    cleanup.push(() => document.removeEventListener("rustfn:progress", onProg));
    const onRunner = () => { const slot = app.querySelector("[data-runner-slot]"); if (slot) slot.innerHTML = RFRunner.badgeHTML(); };
    document.addEventListener("rustfn:runner", onRunner);
    cleanup.push(() => document.removeEventListener("rustfn:runner", onRunner));
  }

  function renderLabHome() {
    const total = RF.labs.length;
    const blocks = RF.categories.map((c) => {
      const labs = RF.labsIn(c.id);
      const done = labs.filter((l) => solved(l.id) !== null).length;
      return `<div class="cat-block">
        <h2>${ICON[c.icon] ? `<span style="width:18px;height:18px;display:inline-flex;color:var(--accent)">${ICON[c.icon]}</span>` : ""}${esc(c.title)} <span class="progress">${done}/${labs.length}</span></h2>
        <p>${esc(c.blurb)}</p>
        <div class="lab-list">${labs.map((l) => {
          const s = solved(l.id);
          return `<a class="lab-row" href="#/lab/${l.id}"><div class="top"><span class="ttl">${esc(l.title)}</span>${s === null ? "" : `<span class="chip ${s ? "ok" : ""}">${s ? "✓ predicted" : "answered"}</span>`}</div><span class="qq">${md(l.q)}</span></a>`;
        }).join("")}</div>
      </div>`;
    }).join("");
    const next = RF.labs.find((l) => solved(l.id) === null) || RF.labs[0];
    shell(null, `<div class="main-scroll"><div class="lab-home">
      <a class="brand" href="#/">${LOGO}<span>rustfn<span class="tld">.lab</span></span></a>
      <h1>Understand how your Rust code owns, borrows and shares.</h1>
      <p class="lede">Follow values as they're created, moved, borrowed and dropped. Watch threads take locks and wait on channels. ${total} labs, each with a question, a step-by-step trace and a variant that breaks.</p>
      <div class="hero-cta">
        <a class="btn primary" href="#/lab/${next.id}">${ICON.play} ${solved(next.id) === null && next !== RF.labs[0] ? "Continue" : "Start"}: ${esc(next.title)}</a>
        <a class="btn" href="#/lab/arc-mutex">${ICON.threads} Jump to threads</a>
      </div>
      <div class="notice"><span class="ic">${ICON.flask}</span><span>The step-through views are interactive models that run in your browser. Connect the <b>local runner</b> to compile any lab with your own <code>rustc</code> and get a <b>real trace</b> of its threads, locks, channels and allocations. Or try your own code in <a href="#/scratch" style="color:var(--accent)">Scratch</a>.</span><button class="btn sm" data-runner-setup style="margin-left:auto">${ICON.term} Runner</button></div>
      ${blocks}
    </div></div>`);
  }

  function renderLab(id, variantId) {
    const lab = RF.byId(id);
    if (!lab) return renderLabHome();
    const vIdx = Math.max(0, lab.variants.findIndex((v) => v.id === variantId));
    shell(id, `<div class="main-scroll" style="overflow:hidden;display:flex;flex-direction:column"><div data-player style="flex:1;min-height:0"></div></div>`);
    document.title = `${lab.title} · rustfn`;
    const player = new LabPlayer(app.querySelector("[data-player]"), lab, vIdx, {
      onVariant(vid) { history.replaceState(null, "", `#/lab/${lab.id}/${vid}`); },
    });
    cleanup.push(() => player.destroy());
    const active = app.querySelector(".nav-sub a.active");
    if (active) active.scrollIntoView({ block: "center" });
  }

  /* ---------------------------------------------------------- scratch */
  const SCRATCH_DEFAULT = `use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::Duration;

fn main() {
    let total = Arc::new(Mutex::new(0));
    let (tx, rx) = mpsc::channel();
    for id in 0..3 {
        let total = Arc::clone(&total);
        let tx = tx.clone();
        thread::spawn(move || {
            thread::sleep(Duration::from_millis(5 * id));
            *total.lock().unwrap() += id;
            tx.send(format!("worker {id} done")).unwrap();
        });
    }
    drop(tx);
    for msg in rx {
        println!("{msg}");
    }
    println!("total = {}", total.lock().unwrap());
}
`;

  function renderScratch() {
    const code = localStorage.getItem("rustfn:scratch") || SCRATCH_DEFAULT;
    const examples = RF.labs.map((l) => `<optgroup label="${esc(l.title)}">${l.variants.map((v) => `<option value="${l.id}/${v.id}">${esc(l.title)}: ${esc(v.name)}</option>`).join("")}</optgroup>`).join("");
    shell("__scratch", `<div class="main-scroll" style="overflow:hidden;display:flex;flex-direction:column"><div class="lab">
      <div class="lab-head">
        <div class="lab-title"><h1>Scratch</h1><span class="crumb">your own code · real rustc · real trace</span></div>
        <div class="lab-tools">
          <select class="input sm" data-example aria-label="Load an example"><option value="">Load a lab example…</option><option value="__default">Default: threads + channel + mutex</option>${examples}</select>
          <button class="btn sm primary" data-run>${ICON.play}<span>Run for real</span></button>
        </div>
      </div>
      <div class="lab-grid">
        <section class="panel">
          <div class="panel-head"><div class="file"><span class="rs">RS</span>src/main.rs</div><span class="small">⌘/Ctrl + Enter to run · saved in this browser</span></div>
          <div class="editor"><div class="ed-gutter" aria-hidden="true"></div><div class="ed-hl" aria-hidden="true"></div><textarea spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Rust source code"></textarea></div>
        </section>
        <section class="panel">
          <div class="panel-head"><div class="tabs"><button class="on">Real trace</button></div></div>
          <div class="viz" data-viz><div class="empty"><div><div class="ic">${ICON.term}</div><h3>Run your own Rust</h3><p>Write anything that uses <code>std::thread</code>, <code>Mutex</code> or <code>mpsc</code>, then run it. You'll see which thread waited, on what, at which line, plus every heap allocation.</p><button class="btn sm primary" data-run2>${ICON.play} Run for real</button></div></div></div>
        </section>
      </div>
      <section class="panel console">
        <div class="panel-head"><div class="console-title">OUTPUT <span class="status" data-status>READY</span></div></div>
        <pre class="out" data-out><span class="ph">Output from the real compiler and program will appear here.</span></pre>
      </section>
    </div></div>`);

    const ta = app.querySelector(".editor textarea");
    const hl = app.querySelector(".ed-hl");
    const gut = app.querySelector(".ed-gutter");
    const viz = app.querySelector("[data-viz]");
    const out = app.querySelector("[data-out]");
    const status = app.querySelector("[data-status]");
    let marks = { err: new Set(), warn: new Set(), line: null };
    ta.value = code;

    const paint = () => {
      const lines = highlightRust(ta.value);
      hl.innerHTML = lines.map((h, i) => {
        const n = i + 1;
        const cls = marks.err.has(n) ? " err" : marks.warn.has(n) ? " warnl" : "";
        return `<div class="er${cls}${marks.line === n ? " tline" : ""}">${h || " "}</div>`;
      }).join("") + '<div class="er"> </div>';
      gut.innerHTML = lines.map((_, i) => `<div>${i + 1}</div>`).join("");
      sync();
    };
    const sync = () => {
      hl.style.transform = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`;
      gut.style.transform = `translateY(${-ta.scrollTop}px)`;
    };
    ta.addEventListener("input", () => { marks = { err: new Set(), warn: new Set(), line: null }; paint(); localStorage.setItem("rustfn:scratch", ta.value); });
    ta.addEventListener("scroll", sync);
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); run(); }
      else if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); ta.setRangeText("    ", ta.selectionStart, ta.selectionEnd, "end"); ta.dispatchEvent(new Event("input")); }
    });
    app.querySelector("[data-example]").addEventListener("change", (e) => {
      const val = e.target.value;
      if (!val) return;
      if (val === "__default") ta.value = SCRATCH_DEFAULT;
      else { const [lid, vid] = val.split("/"); ta.value = RF.byId(lid).variants.find((v) => v.id === vid).code + "\n"; }
      e.target.value = "";
      ta.scrollTop = 0;
      ta.dispatchEvent(new Event("input"));
    });
    const goLine = (n) => {
      marks.line = n;
      paint();
      const lh = parseFloat(getComputedStyle(ta).lineHeight) || 22;
      const top = (n - 1) * lh;
      if (top < ta.scrollTop || top > ta.scrollTop + ta.clientHeight - 2 * lh) ta.scrollTop = top - ta.clientHeight / 3;
      sync();
    };
    let token = 0;
    async function run() {
      if (RFRunner.status !== "ready") {
        await RFRunner.check();
        if (RFRunner.status !== "ready") { RFRunner.showSetup(); return; }
      }
      const my = ++token;
      const show = (resp) => {
        viz.innerHTML = RFTrace.traceHTML(resp);
        RFTrace.bindTrace(viz, goLine);
        const c = RFTrace.consoleHTML(resp, rfDiag);
        out.innerHTML = c.html;
        status.textContent = c.status[0];
        status.className = "status " + c.status[1];
      };
      show({ loading: true });
      let resp;
      try { resp = await RFRunner.run(ta.value); }
      catch (e) { resp = { netError: String(e.message || e) }; RFRunner.check(); }
      if (my !== token || !ta.isConnected) return;
      marks = { err: new Set(), warn: new Set(), line: null };
      for (const d of resp.diagnostics || []) for (const sp of d.spans) if (sp.is_primary) for (let l = sp.line_start; l <= sp.line_end; l++) (d.level === "error" ? marks.err : marks.warn).add(l);
      paint();
      show(resp);
    }
    app.querySelector("[data-run]").addEventListener("click", run);
    app.querySelector("[data-run2]").addEventListener("click", run);
    new ResizeObserver(sync).observe(ta);
    paint();
    document.title = "Scratch · rustfn";
  }

  /* ---------------------------------------------------------- router */
  function route() {
    const hash = location.hash.replace(/^#/, "");
    if (!hash.startsWith("/") && hash && app.querySelector(".site")) {
      // plain anchor on the already-rendered home page
      document.getElementById(hash)?.scrollIntoView();
      return;
    }
    cleanup.forEach((fn) => fn());
    cleanup = [];
    const parts = hash.split("/").filter(Boolean);
    document.title = "rustfn: Rust ownership, made visible";
    if (parts[0] === "scratch") renderScratch();
    else if (parts[0] === "lab" && parts[1]) renderLab(parts[1], parts[2]);
    else if (parts[0] === "lab") renderLabHome();
    else renderHome();
    window.scrollTo(0, 0);
  }

  window.addEventListener("hashchange", route);
  route();
})();
