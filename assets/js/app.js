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
  const REPO = "https://github.com/0xnikshi/rustfn.dev";
  const ghLink = `<a class="btn sm icon gh-link" href="${REPO}" target="_blank" rel="noopener" aria-label="rustfn on GitHub" title="rustfn on GitHub">${ICON.github}</a>`;
  const brand = `<a class="brand" href="#/">${LOGO}<span>rustfn<span class="tld">.dev</span></span></a>`;

  const solved = (id) => {
    const p = rfPrediction(id);
    return p === null ? null : p === RF.byId(id).ans;
  };
  const featured = ["move", "nll", "vec-push", "rc", "arc-mutex", "join"];

  /* ---------------------------------------------------------- learning paths */
  const PATH_KEY = "rustfn:path";
  const activePath = () => RF.pathById(localStorage.getItem(PATH_KEY));
  const setPath = (id) => (id ? localStorage.setItem(PATH_KEY, id) : localStorage.removeItem(PATH_KEY));
  const pathDone = (p) => p.labs.filter((id) => solved(id) !== null).length;
  const pathNext = (p) => RF.byId(p.labs.find((id) => solved(id) === null) || p.labs[0]);
  // any link carrying data-path makes that path the active one
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-path]");
    if (a) setPath(a.dataset.path);
  });
  function pathCard(p) {
    const done = pathDone(p), n = p.labs.length;
    return `<a class="path-card" href="#/paths/${p.id}">
      <span class="pc-top"><span class="pc-ic">${ICON[p.icon] || ICON.branch}</span><span class="chip">${esc(p.level)}</span></span>
      <span class="ttl">${esc(p.title)}</span>
      <span class="qq">${esc(p.blurb)}</span>
      <span class="pc-bar"><span style="width:${Math.round((100 * done) / n)}%"></span></span>
      <span class="progress">${done}/${n} labs answered</span>
    </a>`;
  }
  function pathBar(p, at) {
    const prev = at > 0 ? RF.byId(p.labs[at - 1]) : null;
    const next = at < p.labs.length - 1 ? RF.byId(p.labs[at + 1]) : null;
    return `<div class="path-bar" data-path-bar>
      <a class="pb-name" href="#/paths/${p.id}">${ICON.branch}<span>${esc(p.title)}</span></a>
      <span class="pb-pos">${at + 1} of ${p.labs.length}</span>
      <span class="pb-nav">
        ${prev ? `<a class="btn sm" href="#/lab/${prev.id}" title="Previous in path: ${esc(prev.title)}">${ICON.prev}<span>${esc(prev.title)}</span></a>` : ""}
        ${next ? `<a class="btn sm primary" href="#/lab/${next.id}" title="Next in path">Next: <span>${esc(next.title)}</span>${ICON.next}</a>` : `<a class="btn sm primary" href="#/paths/${p.id}">${ICON.check}<span>End of path</span></a>`}
        <button class="btn sm icon" data-path-leave title="Leave this path" aria-label="Leave this path">✕</button>
      </span>
    </div>`;
  }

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
        <div class="wrap site-header-in">
          ${brand}
          <nav class="site-nav" aria-label="Main navigation">
            <a class="link" href="#labs">Labs</a>
            <a class="link" href="#/challenges">Challenges</a>
            <a class="link" href="#how">How it works</a>
            <a class="link" href="#faq">FAQ</a>
            ${ghLink}
            <button class="btn sm icon" data-theme-btn></button>
            <a class="btn sm primary" href="#/lab">Open lab ${ICON.arrow}</a>
          </nav>
        </div>
      </header>

      <main class="wrap">
        <section class="hero">
          <div>
            <div class="eyebrow">${RF.labs.length} interactive labs · ${RF.challenges.length} challenges · real <code>rustc</code></div>
            <h1>Rust <span class="hl hl-rot" data-rot><span data-rot-word>ownership</span></span>.<br>Made <span class="hl-u">visible</span>.</h1>
            <p class="lede">Who owns this <code>String</code> right now? Why won't this borrow compile? Step through real Rust programs line by line and watch values move, borrows end, memory get freed and threads wait on locks. Then fix broken programs yourself, checked by the real compiler.</p>
            <div class="hero-cta">
              <a class="btn primary" href="#/lab">Open laboratory ${ICON.arrow}</a>
              <a class="btn" href="#/lab/${RF.labs[0].id}">${ICON.play} Start with the basics</a>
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
            <div><div class="kicker">Inside the laboratory</div><h2>See what the compiler sees.</h2>
            <p>Each lab is a small program you can step through. Memory, borrows, threads and futures update on every line.</p></div>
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

        <section class="block" id="practice">
          <div class="sec-head">
            <div><div class="kicker">Practice</div><h2>Then fix it yourself.</h2>
            <p>${RF.challenges.length} challenges: broken programs to repair and functions to finish, graded by the real compiler. Nothing to install.</p></div>
            <a class="btn" href="#/challenges">Open challenges ${ICON.arrow}</a>
          </div>
          <div class="lab-cards">${RF.tracks.map((t) => {
            const list = RF.challenges.filter((c) => c.track === t.id);
            const lv = ["easy", "medium", "hard"].map((l) => [l, list.filter((c) => c.level === l).length]).filter(([, n]) => n);
            return `<a class="lab-card" href="#/challenges/${list[0] ? list[0].id : ""}"><span class="cat">${list.length} challenges</span><span class="ttl">${esc(t.title)}</span><span class="qq">${md(t.blurb)}</span>
              <span class="meta">${lv.map(([l, n]) => `<span class="chip lvl-chip ${l}">${n} ${l}</span>`).join("")}</span></a>`;
          }).join("")}</div>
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
            <details><summary>Is it real Rust?</summary><p>The step-through views are hand-written models of what <code>rustc</code> and the runtime do, built to make ownership visible. Their code, errors and output match real Rust. <b>Run for real</b>, Scratch and challenge <b>Check</b> compile with the real compiler: by default on the public Rust Playground, with nothing to install.</p></details>
            <details><summary>Why install the runner, then?</summary><p>The optional <code>rustfn-runner</code> runs code on your own computer and records a <b>real trace</b>: which thread waited on which lock, at which line, and every heap allocation. The Playground can't record that.</p></details>
            <details><summary>Why can't it trace any Rust program?</summary><p>Ownership and borrows are compile-time concepts. They're checked and then erased, so a running binary has no record of who owned what. Go's runtime can record its own trace. Rust has nothing comparable for ownership, so rustfn models it explicitly.</p></details>
            <details><summary>What does the timeline show?</summary><p>In memory labs, each lane is a variable: owners are orange, <code>&amp;</code> borrows blue, <code>&amp;mut</code> borrows purple. Red cells are where the rules are broken. In thread and async labs, each lane is a thread or task: running, blocked, sleeping or finished.</p></details>
            <details><summary>What do I need to know first?</summary><p>Basic Rust syntax: <code>let</code>, functions and <code>println!</code>. Then follow the <a href="#/paths/new-to-rust" style="color:var(--accent)">New to Rust</a> learning path: ${RF.pathById("new-to-rust").labs.length} labs in an order where each one builds on the last.</p></details>
          </div>
        </section>
      </main>

      <footer class="site-footer">
        <div class="wrap">
          <span>rustfn: a visual laboratory for Rust, from ownership to async and memory layout.</span>
          <span>Not affiliated with the Rust Project or the Rust Foundation.</span>
        </div>
      </footer>
    </div>`;

    bindTheme(app);
    const header = app.querySelector(".site-header");
    const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 8);
    window.addEventListener("scroll", onScroll);
    cleanup.push(() => window.removeEventListener("scroll", onScroll));

    // the highlighted word in the headline cycles through what the labs cover
    const rot = app.querySelector("[data-rot-word]");
    if (rot && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const words = ["ownership", "lifetimes", "traits", "threads", "async", "memory"];
      let wi = 0, swap = 0;
      const iv = setInterval(() => {
        rot.classList.add("out");
        swap = setTimeout(() => { wi = (wi + 1) % words.length; rot.textContent = words[wi]; rot.classList.remove("out"); }, 260);
      }, 2400);
      cleanup.push(() => { clearInterval(iv); clearTimeout(swap); });
    }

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
        <a class="nav-item${activeId === "__paths" ? " active" : ""}" href="#/paths">${ICON.branch}<span>Learning paths</span><span class="count">${RF.paths.length}</span></a>
        <a class="nav-item${activeId === "__challenges" ? " active" : ""}" href="#/challenges">${ICON.target}<span>Challenges</span><span class="count" data-ch-count>${chSolvedCount()}/${RF.challenges.length}</span></a>
        <a class="nav-item${activeId === "__scratch" ? " active" : ""}" href="#/scratch">${ICON.term}<span>Scratch</span><span class="count">real</span></a>
        <a class="nav-item" href="#/">${ICON.back}<span>Back to site</span></a>
        <div class="side-label"><span>Labs</span><span>${answered}/${RF.labs.length}</span></div>
        ${groups}
      </div>
      <div class="side-foot"><div data-runner-slot>${RFRunner.badgeHTML()}</div><div class="side-acts">${ghLink}<button class="btn sm icon" data-theme-btn></button></div></div>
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
      <a class="brand" href="#/">${LOGO}<span>rustfn<span class="tld">.dev</span></span></a>
      <h1>Understand how your Rust code owns, borrows and shares.</h1>
      <p class="lede">Follow values as they're created, moved, borrowed and dropped. Watch threads take locks and wait on channels. ${total} labs, each with a question, a step-by-step trace and a variant that breaks.</p>
      <div class="hero-cta">
        <a class="btn primary" href="#/lab/${next.id}">${ICON.play} ${solved(next.id) === null && next !== RF.labs[0] ? "Continue" : "Start"}: ${esc(next.title)}</a>
        <a class="btn" href="#/paths">${ICON.branch} Learning paths</a>
      </div>
      <div class="notice"><span class="ic">${ICON.flask}</span><span>The step-through views are interactive models that run in your browser. <b>Run for real</b> compiles any lab with the real <code>rustc</code> on the Rust Playground, no install needed. Start the local runner to also get a <b>real trace</b> of threads, locks, channels and allocations. Or try your own code in <a href="#/scratch" style="color:var(--accent)">Scratch</a>.</span><button class="btn sm" data-runner-setup style="margin-left:auto">${ICON.term} Runner</button></div>
      <div class="cat-block">
        <h2><span style="width:18px;height:18px;display:inline-flex;color:var(--accent)">${ICON.branch}</span>Learning paths <span class="progress">${RF.paths.length}</span></h2>
        <p>Ordered routes through labs from several categories. Each lab shows where you are and links to the next one.</p>
        <div class="path-cards">${RF.paths.map(pathCard).join("")}</div>
      </div>
      ${blocks}
    </div></div>`);
  }

  function renderPaths(id) {
    const p = id && RF.pathById(id);
    if (!p) {
      shell("__paths", `<div class="main-scroll"><div class="lab-home">
        <a class="brand" href="#/">${LOGO}<span>rustfn<span class="tld">.dev</span></span></a>
        <h1>Learning paths</h1>
        <p class="lede">The labs are grouped by topic in the sidebar. A path cuts across those groups in an order where each lab builds on the ones before it. Pick one and follow the <b>Next</b> button at the top of each lab.</p>
        <div class="path-cards">${RF.paths.map(pathCard).join("")}</div>
      </div></div>`);
      document.title = "Learning paths · rustfn";
      return;
    }
    const done = pathDone(p), next = pathNext(p), on = activePath() === p;
    const rows = p.labs.map((lid, i) => {
      const l = RF.byId(lid), s = solved(lid);
      const cat = RF.categories.find((c) => c.id === l.cat);
      return `<li><a class="lab-row" href="#/lab/${l.id}" data-path="${p.id}"><div class="top"><span class="ttl"><span class="num">${String(i + 1).padStart(2, "0")}</span>${esc(l.title)}</span>${s === null ? "" : `<span class="chip ${s ? "ok" : ""}">${s ? "✓ predicted" : "answered"}</span>`}</div><span class="qq">${esc(cat ? cat.title : "")}</span></a></li>`;
    }).join("");
    const chs = RF.challenges.filter((c) => c.lab && p.labs.includes(c.lab));
    shell("__paths", `<div class="main-scroll"><div class="lab-home">
      <a class="brand" href="#/">${LOGO}<span>rustfn<span class="tld">.dev</span></span></a>
      <p class="path-crumb"><a href="#/paths">${ICON.back}<span>All paths</span></a></p>
      <h1>${esc(p.title)} <span class="chip">${esc(p.level)}</span></h1>
      <p class="lede">${esc(p.blurb)}</p>
      <div class="hero-cta">
        <a class="btn primary" href="#/lab/${next.id}" data-path="${p.id}">${ICON.play} ${done === 0 ? "Start" : done === p.labs.length ? "Review" : "Continue"}: ${esc(next.title)}</a>
        ${on ? `<button class="btn" data-path-leave>Leave this path</button>` : ""}
      </div>
      <div class="cat-block" style="margin-top:30px">
        <h2>${p.labs.length} labs <span class="progress">${done}/${p.labs.length} answered</span></h2>
        <div class="pc-bar" style="margin:6px 0 16px"><span style="width:${Math.round((100 * done) / p.labs.length)}%"></span></div>
        <ol class="path-list">${rows}</ol>
      </div>
      ${chs.length ? `<div class="cat-block">
        <h2><span style="width:18px;height:18px;display:inline-flex;color:var(--accent)">${ICON.target}</span>Practice</h2>
        <p>Challenges that use what this path covers. Fix or finish the code until it compiles and prints the right output.</p>
        <div class="lab-list">${chs.map((c) => `<a class="lab-row" href="#/challenges/${c.id}"><div class="top"><span class="ttl">${esc(c.title)}</span>${chState(c.id) === "solved" ? `<span class="chip ok">✓ solved</span>` : ""}</div><span class="qq">Related lab: ${esc(RF.byId(c.lab).title)}</span></a>`).join("")}</div>
      </div>` : ""}
    </div></div>`);
    document.title = `${p.title} · rustfn`;
    app.querySelectorAll("[data-path-leave]").forEach((b) => b.addEventListener("click", () => { setPath(null); renderPaths(id); }));
  }

  function renderLab(id, variantId, step) {
    const lab = RF.byId(id);
    if (!lab) return renderLabHome();
    const vIdx = Math.max(0, lab.variants.findIndex((v) => v.id === variantId));
    const ap = activePath();
    const at = ap ? ap.labs.indexOf(id) : -1;
    shell(id, `<div class="main-scroll" style="overflow:hidden;display:flex;flex-direction:column">${at < 0 ? "" : pathBar(ap, at)}<div data-player style="flex:1;min-height:0"></div></div>`);
    app.querySelector("[data-path-leave]")?.addEventListener("click", () => { setPath(null); app.querySelector("[data-path-bar]")?.remove(); });
    document.title = `${lab.title} · rustfn`;
    const player = new LabPlayer(app.querySelector("[data-player]"), lab, vIdx, {
      onVariant(vid) { history.replaceState(null, "", `#/lab/${lab.id}/${vid}`); },
    });
    cleanup.push(() => player.destroy());
    // deep link to a step: #/lab/<id>/<variant>/<step>, 1-based
    const n = parseInt(step, 10);
    if (n > 0 && player.steps.length) { player.compiled = true; player.go(Math.min(n, player.steps.length) - 1); }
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

  /* ---------------------------------------------------------- code editor (textarea + highlight overlay) */
  const EDITOR_HTML = `<div class="editor"><div class="ed-gutter" aria-hidden="true"></div><div class="ed-hl" aria-hidden="true"></div><textarea spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Rust source code"></textarea></div>`;
  function codeEditor(el, { value = "", onInput, onRun } = {}) {
    const ta = el.querySelector("textarea"), hl = el.querySelector(".ed-hl"), gut = el.querySelector(".ed-gutter");
    let marks = { err: new Set(), warn: new Set(), line: null };
    const sync = () => {
      hl.style.transform = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`;
      gut.style.transform = `translateY(${-ta.scrollTop}px)`;
    };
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
    const clear = () => { marks = { err: new Set(), warn: new Set(), line: null }; };
    ta.value = value;
    ta.addEventListener("input", () => { clear(); paint(); onInput && onInput(ta.value); });
    ta.addEventListener("scroll", sync);
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onRun && onRun(); }
      else if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); ta.setRangeText("    ", ta.selectionStart, ta.selectionEnd, "end"); ta.dispatchEvent(new Event("input")); }
    });
    new ResizeObserver(sync).observe(ta);
    paint();
    return {
      get value() { return ta.value; },
      set(v) { ta.value = v; ta.scrollTop = 0; ta.dispatchEvent(new Event("input")); },
      isConnected: () => ta.isConnected,
      markDiagnostics(resp) {
        clear();
        for (const d of resp.diagnostics || []) for (const sp of d.spans) if (sp.is_primary) for (let l = sp.line_start; l <= sp.line_end; l++) (d.level === "error" ? marks.err : marks.warn).add(l);
        paint();
      },
      goLine(n) {
        marks.line = n;
        paint();
        const lh = parseFloat(getComputedStyle(ta).lineHeight) || 22;
        const top = (n - 1) * lh;
        if (top < ta.scrollTop || top > ta.scrollTop + ta.clientHeight - 2 * lh) ta.scrollTop = top - ta.clientHeight / 3;
        sync();
      },
    };
  }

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
          ${EDITOR_HTML}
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

    const viz = app.querySelector("[data-viz]");
    const out = app.querySelector("[data-out]");
    const status = app.querySelector("[data-status]");
    const ed = codeEditor(app.querySelector(".editor"), { value: code, onInput: (v) => localStorage.setItem("rustfn:scratch", v), onRun: () => run() });
    app.querySelector("[data-example]").addEventListener("change", (e) => {
      const val = e.target.value;
      if (!val) return;
      if (val === "__default") ed.set(SCRATCH_DEFAULT);
      else { const [lid, vid] = val.split("/"); ed.set(RF.byId(lid).variants.find((v) => v.id === vid).code + "\n"); }
      e.target.value = "";
    });
    let token = 0;
    async function run() {
      if (!(await RFRunner.ensure())) return;
      const my = ++token;
      const show = (resp) => {
        viz.innerHTML = RFTrace.traceHTML(resp);
        RFTrace.bindTrace(viz, (n) => ed.goLine(n));
        const c = RFTrace.consoleHTML(resp, rfDiag);
        out.innerHTML = c.html;
        status.textContent = c.status[0];
        status.className = "status " + c.status[1];
      };
      show({ loading: true });
      let resp;
      try { resp = await RFRunner.run(ed.value); }
      catch (e) { resp = { netError: String(e.message || e) }; RFRunner.check(); }
      if (my !== token || !ed.isConnected()) return;
      ed.markDiagnostics(resp);
      show(resp);
    }
    app.querySelector("[data-run]").addEventListener("click", run);
    app.querySelector("[data-run2]").addEventListener("click", run);
    document.title = "Scratch · rustfn";
  }

  /* ---------------------------------------------------------- challenges */
  const chState = (id) => localStorage.getItem("rustfn:ch:" + id); // null | "solved" | "tried"
  const chSolvedCount = () => RF.challenges.filter((c) => chState(c.id) === "solved").length;
  const LEVELS = { easy: "Easy", medium: "Medium", hard: "Hard" };

  function renderChallenges(id) {
    let ch = (id && RF.challengeById(id)) || null;
    let track = ch ? ch.track : sessionStorage.getItem("rustfn:ch-track") || RF.tracks[0].id;
    if (!RF.tracks.find((t) => t.id === track)) track = RF.tracks[0].id;
    let query = "";
    if (!ch) ch = RF.challenges.find((c) => c.track === track && chState(c.id) !== "solved") || RF.challenges.find((c) => c.track === track);

    shell("__challenges", `<div class="main-scroll"><div class="ch">
      <header class="ch-head">
        <div>
          <h1>Challenges</h1>
          <p>Fix and finish real Rust programs. <b>Check</b> compiles and runs your code with the real <code>rustc</code>, right in your browser, then grades it.</p>
        </div>
        <div class="ch-progress" data-progress></div>
      </header>
      <div class="ch-bar">
        <div class="seg ch-tracks" role="tablist">${RF.tracks.map((t) => `<button role="tab" data-track="${t.id}">${esc(t.title)}<span class="n">${RF.challenges.filter((c) => c.track === t.id).length}</span></button>`).join("")}</div>
        <label class="ch-search">${ICON.search || ""}<input data-q placeholder="Find a challenge" aria-label="Find a challenge"><kbd>/</kbd></label>
      </div>
      <p class="ch-blurb" data-blurb></p>
      <div class="ch-grid">
        <nav class="ch-list" data-list aria-label="Challenges"></nav>
        <section class="ch-detail" data-detail></section>
      </div>
    </div></div>`);

    const $ = (q) => app.querySelector(q);
    const listEl = $("[data-list]"), detailEl = $("[data-detail]");
    const renderProgress = () => {
      const n = chSolvedCount(), tot = RF.challenges.length;
      $("[data-progress]").innerHTML = `<span><b>${n}</b> / ${tot} solved</span><i><b style="width:${tot ? (n / tot) * 100 : 0}%"></b></i>`;
      const c = app.querySelector("[data-ch-count]"); if (c) c.textContent = `${n}/${tot}`;
    };
    const renderList = () => {
      app.querySelectorAll("[data-track]").forEach((b) => b.classList.toggle("on", !query && b.dataset.track === track));
      const t = RF.tracks.find((x) => x.id === track);
      $("[data-blurb]").innerHTML = query ? `Results for “${esc(query)}” across all tracks.` : md(t.blurb);
      const q = query.toLowerCase();
      const items = RF.challenges.filter((c) => (q ? `${c.title} ${c.level} ${c.track} ${c.lab || ""}`.toLowerCase().includes(q) : c.track === track));
      listEl.innerHTML = items.length ? items.map((c) => {
        const st = chState(c.id);
        const num = RF.challenges.filter((x) => x.track === c.track).indexOf(c) + 1;
        return `<a href="#/challenges/${c.id}" class="ch-item${ch && c.id === ch.id ? " on" : ""}" ${ch && c.id === ch.id ? 'aria-current="page"' : ""}>
          <span class="ch-num">${st === "solved" ? `<span class="done" title="Solved">✓</span>` : String(num).padStart(2, "0")}</span>
          <span class="ch-t"><b>${esc(c.title)}</b><small>${q ? esc(RF.tracks.find((x) => x.id === c.track).title) + " · " : ""}<span class="lvl ${c.level}">${LEVELS[c.level]}</span></small></span>
        </a>`;
      }).join("") : `<p class="small" style="padding:14px">No challenges match.</p>`;
    };

    let ed = null, token = 0, hintsShown = 0, lastResp = null;
    const renderDetail = () => {
      if (!ch) { detailEl.innerHTML = ""; return; }
      const saved = localStorage.getItem("rustfn:chcode:" + ch.id);
      const lab = ch.lab && RF.byId(ch.lab);
      const t = RF.tracks.find((x) => x.id === ch.track);
      hintsShown = 0; lastResp = null;
      detailEl.innerHTML = `
        <div class="ch-meta"><span class="lvl ${ch.level}">${LEVELS[ch.level]}</span><span>${esc(t.title)}</span>${lab ? `<a href="#/lab/${lab.id}">${ICON.flask || ""}Related lab: ${esc(lab.title)}</a>` : ""}${chState(ch.id) === "solved" ? `<span class="ch-solved">✓ Solved</span>` : ""}</div>
        <h2>${esc(ch.title)}</h2>
        <div class="ch-prompt">${ch.prompt}</div>
        ${(ch.rules || []).length ? `<ul class="ch-rules">${ch.rules.map((r) => `<li>${md(r.msg)}</li>`).join("")}</ul>` : ""}
        <div class="panel ch-editor">
          <div class="panel-head">
            <div class="file"><span class="rs">RS</span>src/main.rs${saved != null && saved !== ch.starter ? ` <span class="small">· edited</span>` : ""}</div>
            <div class="ch-tools">
              <button class="btn sm" data-reset title="Restore the starter code">Reset</button>
              <a class="btn sm" data-play target="_blank" rel="noopener" title="Open this code in the Rust Playground">Playground ${ICON.ext || ""}</a>
              <button class="btn sm primary" data-check>${ICON.play}<span>Check</span></button>
            </div>
          </div>
          ${EDITOR_HTML}
        </div>
        <div class="ch-result" data-result>${resultHTML(null)}</div>
        <div class="ch-help">
          <div class="ch-hints" data-hints></div>
          <div class="ch-help-btns"><button class="btn sm" data-hint>Show a hint <span class="small" data-hint-n></span></button><button class="btn sm" data-sol>Show solution</button></div>
          <div data-solution></div>
        </div>`;
      ed = codeEditor(detailEl.querySelector(".editor"), {
        value: saved != null ? saved : ch.starter,
        onInput: (v) => localStorage.setItem("rustfn:chcode:" + ch.id, v),
        onRun: () => check(),
      });
      const play = detailEl.querySelector("[data-play]");
      play.addEventListener("click", () => { play.href = "https://play.rust-lang.org/?version=stable&mode=debug&edition=2021&code=" + encodeURIComponent(ed.value); });
      detailEl.querySelector("[data-check]").addEventListener("click", check);
      detailEl.querySelector("[data-reset]").addEventListener("click", () => {
        if (ed.value !== ch.starter && !confirm("Replace your code with the starter code?")) return;
        localStorage.removeItem("rustfn:chcode:" + ch.id);
        ed.set(ch.starter);
        detailEl.querySelector("[data-result]").innerHTML = resultHTML(null);
      });
      const hintBtn = detailEl.querySelector("[data-hint]");
      const showHints = () => {
        detailEl.querySelector("[data-hints]").innerHTML = ch.hints.slice(0, hintsShown).map((h, i) => `<div class="ch-hint"><b>Hint ${i + 1}</b><p>${md(h)}</p></div>`).join("");
        hintBtn.disabled = hintsShown >= ch.hints.length;
        detailEl.querySelector("[data-hint-n]").textContent = `${Math.min(hintsShown, ch.hints.length)}/${ch.hints.length}`;
      };
      hintBtn.addEventListener("click", () => { hintsShown++; showHints(); });
      showHints();
      detailEl.querySelector("[data-sol]").addEventListener("click", (e) => {
        const box = detailEl.querySelector("[data-solution]");
        if (box.innerHTML) { box.innerHTML = ""; e.target.textContent = "Show solution"; return; }
        e.target.textContent = "Hide solution";
        box.innerHTML = `<div class="ch-sol"><div class="ch-sol-h"><b>One solution</b><button class="btn sm" data-load>Load into editor</button></div><pre class="code">${highlightRust(ch.solution).map((h) => `<div>${h || " "}</div>`).join("")}</pre></div>`;
        box.querySelector("[data-load]").addEventListener("click", () => { if (confirm("Replace your code with this solution?")) ed.set(ch.solution); });
      });
      document.title = `${ch.title} · Challenges · rustfn`;
    };

    function resultHTML(state) {
      if (!state) return `<div class="ch-res idle">${RFRunner.status === "ready" ? `Press <b>Check</b> or ⌘/Ctrl + Enter to compile, run and grade your code${RFRunner.playground ? " on the Rust Playground" : ""}.` : `<b>Check</b> needs somewhere to run Rust. <button class="linkish" data-runner-setup>Choose where code runs</button>: the Rust Playground works with no install.`}</div>`;
      if (state.loading) return `<div class="ch-res"><div class="ch-checks">${["Compiles", "Finishes without hanging", "Exits cleanly (no panic)", "Prints the expected output"].map((l) => `<div class="chk wait"><i></i>${l}</div>`).join("")}</div></div>`;
      if (state.netError) return `<div class="ch-res bad"><b>Couldn't run it.</b> ${esc(state.netError)} <button class="linkish" data-runner-setup>Choose where code runs</button></div>`;
      const g = state.grade;
      const checks = g.checks.map((c) => `<div class="chk ${c.ok === true ? "ok" : c.ok === false ? "no" : "skip"}"><i></i>${md(c.label)}${c.detail ? `<span>${esc(c.detail)}</span>` : ""}</div>`).join("");
      const diff = g.checks.find((c) => c.id === "stdout" && c.ok === false)
        ? `<div class="ch-diff"><div><b>Expected</b><pre>${esc(g.want) || "<i>(nothing)</i>"}</pre></div><div><b>Your program printed</b><pre>${esc(g.got) || "(nothing)"}</pre></div></div>` : "";
      const diag = state.resp.compile_ok ? "" : `<pre class="out ch-out">${(state.resp.diagnostics || []).filter((d) => d.level === "error").map((d) => rfDiag(d.rendered)).join("\n\n")}</pre>`;
      const stderr = state.resp.compile_ok && state.resp.stderr && state.resp.exit_code !== 0 ? `<pre class="out ch-out"><span class="d-err">${esc(state.resp.stderr.trim())}</span></pre>` : "";
      return `<div class="ch-res ${g.passed ? "pass" : "bad"}">
        <div class="ch-verdict">${g.passed ? `<b>Solved.</b> Every check passed.${nextHTML()}` : `<b>Not yet.</b> ${g.checks.filter((c) => c.ok === false).length} check${g.checks.filter((c) => c.ok === false).length === 1 ? "" : "s"} failed.`}</div>
        <div class="ch-checks">${checks}</div>${diff}${diag}${stderr}</div>`;
    }
    const nextHTML = () => {
      const i = RF.challenges.indexOf(ch);
      const next = RF.challenges.slice(i + 1).find((c) => chState(c.id) !== "solved") || RF.challenges.find((c) => chState(c.id) !== "solved");
      return next && next !== ch ? ` <a href="#/challenges/${next.id}">Next: ${esc(next.title)} →</a>` : "";
    };

    async function check() {
      if (!(await RFRunner.ensure())) return;
      const my = ++token, code = ed.value, cur = ch;
      const res = detailEl.querySelector("[data-result]");
      const btn = detailEl.querySelector("[data-check]");
      btn.disabled = true;
      res.innerHTML = resultHTML({ loading: true });
      let resp;
      try { resp = await RFRunner.run(code); } catch (e) { resp = { netError: String(e.message || e) }; RFRunner.check(); }
      if (my !== token || cur !== ch || !ed.isConnected()) return;
      btn.disabled = false;
      if (resp.netError) { res.innerHTML = resultHTML(resp); return; }
      ed.markDiagnostics(resp);
      const grade = RFGrade.grade(ch, code, resp);
      if (grade.passed) localStorage.setItem("rustfn:ch:" + ch.id, "solved");
      else if (chState(ch.id) !== "solved") localStorage.setItem("rustfn:ch:" + ch.id, "tried");
      res.innerHTML = resultHTML({ resp, grade });
      if (grade.passed) { renderList(); renderProgress(); detailEl.querySelector(".ch-meta").insertAdjacentHTML("beforeend", chState(ch.id) === "solved" && !detailEl.querySelector(".ch-solved") ? `<span class="ch-solved">✓ Solved</span>` : ""); }
      res.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }

    app.querySelectorAll("[data-track]").forEach((b) => b.addEventListener("click", () => {
      track = b.dataset.track; sessionStorage.setItem("rustfn:ch-track", track);
      query = ""; $("[data-q]").value = "";
      const first = RF.challenges.find((c) => c.track === track && chState(c.id) !== "solved") || RF.challenges.find((c) => c.track === track);
      location.hash = `#/challenges/${first.id}`;
    }));
    const qi = $("[data-q]");
    qi.addEventListener("input", () => { query = qi.value.trim(); renderList(); });
    qi.addEventListener("keydown", (e) => { if (e.key === "Escape") { qi.value = ""; query = ""; renderList(); qi.blur(); } if (e.key === "Enter") { const a = listEl.querySelector("a"); if (a) location.hash = a.getAttribute("href"); } });
    const onSlash = (e) => { if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); qi.focus(); } };
    document.addEventListener("keydown", onSlash);
    cleanup.push(() => document.removeEventListener("keydown", onSlash));
    const onRunner = () => { const r = detailEl.querySelector(".ch-res.idle"); if (r) r.outerHTML = resultHTML(null); };
    document.addEventListener("rustfn:runner", onRunner);
    cleanup.push(() => document.removeEventListener("rustfn:runner", onRunner));
    renderProgress(); renderList(); renderDetail();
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
    document.title = "rustfn: Rust, made visible";
    if (parts[0] === "scratch") renderScratch();
    else if (parts[0] === "challenges") renderChallenges(parts[1]);
    else if (parts[0] === "paths") renderPaths(parts[1]);
    else if (parts[0] === "lab" && parts[1]) renderLab(parts[1], parts[2], parts[3]);
    else if (parts[0] === "lab") renderLabHome();
    else renderHome();
    window.scrollTo(0, 0);
  }

  window.addEventListener("hashchange", route);
  route();
})();
