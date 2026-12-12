/* Lab player: code panel, memory view, timeline, console and stepper. */
(function () {
  const STATE_LABEL = {
    own: "owner", rc: "shared owner", ref: "& borrow", mut: "&mut / exclusive", val: "plain value",
    moved: "moved out", dropped: "dropped", end: "borrow ended", uninit: "uninitialized", bad: "rejected / unsafe",
    run: "running", block: "blocked", wait: "awaiting", sleep: "sleeping", ready: "ready",
    done: "finished", killed: "killed / cancelled", pending: "not started",
  };
  const MEM_LEGEND = ["own", "rc", "ref", "mut", "val", "moved", "end", "dropped", "uninit", "bad"];
  const THR_LEGEND = ["run", "block", "wait", "sleep", "ready", "done", "pending", "killed"];

  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const md = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");
  window.rfEsc = esc;
  window.rfMd = md;

  const PRED_KEY = (id) => `rustfn:pred:${id}`;
  window.rfPrediction = (id) => {
    const raw = localStorage.getItem(PRED_KEY(id));
    return raw === null ? null : Number(raw);
  };

  function playgroundUrl(code) {
    return "https://play.rust-lang.org/?version=stable&mode=debug&edition=2021&code=" + encodeURIComponent(code);
  }

  /* Resolve "@name" targets to full "@frame.name" keys once per variant. */
  function prepare(variant) {
    if (variant._prepared) return variant;
    for (const step of variant.steps) {
      for (const fr of step.f) {
        for (const vr of fr.vars) {
          vr.key = `${fr.fn}.${vr.n}`;
          // labs may reuse one variable object across steps: convert its targets only once
          if (!vr.to || typeof vr.to !== "string") continue;
          vr.to = vr.to.split(" ").map((t) => {
            const weak = t.startsWith("~");
            let id = weak ? t.slice(1) : t;
            if (id.startsWith("@")) {
              let name = id.slice(1);
              if (!name.includes(".")) {
                const own = fr.vars.find((x) => x.n === name && x !== vr);
                if (own) name = `${fr.fn}.${name}`;
                else {
                  const other = step.f.find((g) => g.vars.some((x) => x.n === name));
                  name = `${other ? other.fn : fr.fn}.${name}`;
                }
              }
              id = "@" + name;
            }
            return (weak ? "~" : "") + id;
          });
        }
      }
      for (const h of step.h) if (h.to && typeof h.to === "string") h.to = h.to.split(" ");
    }
    variant._prepared = true;
    return variant;
  }

  function stepLines(step) {
    const ls = step.f.filter((fr) => fr.l).map((fr) => fr.l);
    return ls.length ? ls : [step.l];
  }

  class Player {
    constructor(root, lab, variantIdx, { onVariant } = {}) {
      this.root = root;
      this.lab = lab;
      this.vIdx = Math.max(0, Math.min(variantIdx, lab.variants.length - 1));
      this.onVariant = onVariant;
      this.tab = "memory";
      this.speed = 1300;
      this.onKey = this.onKey.bind(this);
      this.onResize = () => this.drawArrows();
      document.addEventListener("keydown", this.onKey);
      window.addEventListener("resize", this.onResize);
      this.build();
    }

    get variant() { return this.lab.variants[this.vIdx]; }
    get steps() { return this.variant.steps; }
    get err() { return this.variant.err; }
    get isThreads() { return this.lab.kind === "threads" || this.lab.kind === "async"; }
    label(st) {
      if (st === "ready") return this.lab.kind === "async" ? "completed (Poll::Ready)" : "runnable, waiting to be scheduled";
      return STATE_LABEL[st] || st;
    }

    destroy() {
      this.stop();
      document.removeEventListener("keydown", this.onKey);
      window.removeEventListener("resize", this.onResize);
      if (this.ro) this.ro.disconnect();
      document.removeEventListener("rustfn:runner", this.onRunner);
    }

    /* ---------------------------------------------------------- build */
    build() {
      const lab = this.lab;
      const cat = RF.categories.find((c) => c.id === lab.cat);
      const variants = lab.variants.map((v, i) => {
        const kind = v.err ? v.err.kind : "ok";
        return `<button data-v="${i}" class="${i === this.vIdx ? "on" : ""}" title="${kind === "ok" ? "Runs successfully" : esc(kind)}"><span class="vd ${kind}"></span>${esc(v.name)}</button>`;
      }).join("");

      this.root.innerHTML = `
      <div class="lab">
        <div class="lab-head">
          <div class="lab-title"><h1>${esc(lab.title)}</h1><span class="crumb">${esc(cat ? cat.title : "")}</span></div>
          <div class="lab-tools">
            <div class="seg" role="tablist" aria-label="Variants">${variants}</div>
            <div class="stepper">
              <button class="btn sm icon" data-act="first" title="Reset (Home)">${ICON.first}</button>
              <button class="btn sm icon" data-act="prev" title="Previous step (←)">${ICON.prev}</button>
              <span class="pos" data-ref="pos">–</span>
              <button class="btn sm icon" data-act="next" title="Next step (→)">${ICON.next}</button>
              <button class="btn sm icon" data-act="last" title="Last step (End)">${ICON.last}</button>
              <input class="scrub" type="range" min="0" max="0" value="0" data-ref="scrub" aria-label="Step">
            </div>
            <button class="btn sm primary" data-act="run" data-ref="run" title="Step through the model (space)">${ICON.play}<span>Run</span></button>
            <button class="btn sm" data-act="real" data-ref="real" title="Compile and run with real rustc via the local runner">${ICON.term}<span>Run for real</span></button>
          </div>
        </div>
        <div class="lab-grid">
          <section class="panel">
            <div class="panel-head">
              <div class="file"><span class="rs">RS</span>src/main.rs</div>
              <div style="display:flex;gap:6px">
                <button class="btn sm icon" data-act="copy" title="Copy code">${ICON.copy}</button>
                <a class="btn sm" data-ref="play" target="_blank" rel="noopener" title="Open this code on play.rust-lang.org">Playground ${ICON.ext}</a>
              </div>
            </div>
            <div class="code" data-ref="code"></div>
            <details class="predict" data-ref="predict"></details>
          </section>
          <section class="panel">
            <div class="panel-head">
              <div class="tabs" role="tablist">
                <button data-tab="memory">${this.isThreads ? (this.lab.kind === "async" ? "Tasks" : "Threads") : "Memory"}</button>
                <button data-tab="timeline">Timeline</button>
                <button data-tab="explain">Explain</button>
                <button data-tab="trace" data-ref="tracetab" hidden>Real trace</button>
              </div>
            </div>
            <div class="narr" data-ref="narr"></div>
            <div class="viz" data-ref="viz"></div>
          </section>
        </div>
        <section class="panel console">
          <div class="panel-head">
            <div class="console-title">OUTPUT <span class="status" data-ref="status">READY</span></div>
            <div style="display:flex;align-items:center;gap:10px">
              <div class="seg mini" data-ref="cmode" hidden><button data-cm="model">Model</button><button data-cm="real">Real run</button></div>
              <span style="font-size:12px;color:var(--dim)" data-ref="hint">← → to step · space to play</span>
            </div>
          </div>
          <pre class="out" data-ref="out"></pre>
        </section>
      </div>`;

      this.$ = (ref) => this.root.querySelector(`[data-ref="${ref}"]`);
      this.root.querySelectorAll("[data-v]").forEach((b) => b.addEventListener("click", () => this.setVariant(Number(b.dataset.v))));
      this.root.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { this.tab = b.dataset.tab; this.renderViz(); }));
      this.root.querySelectorAll("[data-act]").forEach((b) => b.addEventListener("click", () => this.act(b.dataset.act)));
      this.root.querySelectorAll("[data-cm]").forEach((b) => b.addEventListener("click", () => { this.consoleMode = b.dataset.cm; this.update(); }));
      this.onRunner = () => this.updateRealBtn();
      document.addEventListener("rustfn:runner", this.onRunner);
      this.$("scrub").addEventListener("input", (e) => { this.stop(); this.compiled = true; this.go(Number(e.target.value) - 1); });

      this.ro = new ResizeObserver(() => this.drawArrows());
      this.ro.observe(this.$("viz"));

      this.renderPredict();
      this.loadVariant();
    }

    loadVariant() {
      prepare(this.variant);
      this.stop();
      this.idx = -1;
      this.compiled = false;
      this.prev = null;
      this.real = null;
      this.traceLine = null;
      this.consoleMode = "model";
      if (this.tab === "trace") this.tab = "memory";
      this.$("play").href = playgroundUrl(this.variant.code);
      this.codeLines = highlightRust(this.variant.code);
      this.$("code").innerHTML = this.codeLines.map((html, i) =>
        `<div class="cl" data-n="${i + 1}"><span class="ln">${i + 1}</span><span class="lc">${html || " "}</span><span class="tags"></span></div>`).join("");
      const scrub = this.$("scrub");
      scrub.max = String(this.steps.length);
      scrub.value = "0";
      scrub.disabled = !this.steps.length;
      this.update();
    }

    setVariant(i) {
      if (i === this.vIdx) return;
      this.vIdx = i;
      this.root.querySelectorAll("[data-v]").forEach((b) => b.classList.toggle("on", Number(b.dataset.v) === i));
      if (this.onVariant) this.onVariant(this.variant.id);
      this.loadVariant();
    }

    /* ---------------------------------------------------------- control */
    act(a) {
      if (a === "real") return this.runReal();
      this.consoleMode = "model";
      this.traceLine = null;
      if (a === "run") return this.playing ? this.stop() : this.run();
      if (a === "copy") {
        navigator.clipboard?.writeText(this.variant.code);
        const b = this.root.querySelector('[data-act="copy"]');
        b.innerHTML = ICON.check;
        setTimeout(() => (b.innerHTML = ICON.copy), 1200);
        return;
      }
      this.stop();
      this.compiled = true;
      if (a === "first") { this.compiled = false; this.go(-1); }
      if (a === "prev") this.go(this.idx - 1);
      if (a === "next") this.go(this.idx + 1);
      if (a === "last") this.go(this.steps.length - 1);
    }

    run() {
      if (this.idx >= this.steps.length - 1) this.idx = -1;
      this.compiled = true;
      if (!this.steps.length) { this.update(); return; }
      this.playing = true;
      this.go(this.idx + 1);
      this.timer = setInterval(() => {
        if (this.idx >= this.steps.length - 1) { this.stop(); return; }
        this.go(this.idx + 1);
      }, this.speed);
      this.update();
    }

    stop() {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      if (this.playing) { this.playing = false; if (this.root.isConnected) this.update(); }
    }

    go(i) {
      const n = this.steps.length;
      i = Math.max(-1, Math.min(n - 1, i));
      this.prev = this.idx >= 0 ? this.steps[this.idx] : null;
      this.idx = i;
      if (i >= 0) this.compiled = true;
      this.update();
    }

    updateRealBtn() {
      const b = this.$("real");
      if (!b) return;
      const st = RFRunner.status;
      b.classList.toggle("needs-setup", st !== "ready");
      b.title = st === "ready" ? `Compile and run with ${RFRunner.info.rustc}${RFRunner.playground ? " on the Rust Playground" : ""}` : st === "warming" ? "Runner is warming up (compiling dependencies)…" : st === "token" ? "Paste the runner's session token to run for real" : "Choose where to compile and run this code for real";
    }

    async runReal() {
      if (!(await RFRunner.ensure())) return;
      this.stop();
      const token = {};
      this._realToken = token;
      this.real = { loading: true };
      this.tab = "trace";
      this.consoleMode = "real";
      this.traceLine = null;
      this.update();
      let resp;
      try { resp = await RFRunner.run(this.variant.code); }
      catch (e) { resp = { netError: String(e.message || e) }; RFRunner.check(); }
      if (this._realToken !== token || !this.root.isConnected) return;
      this.real = resp;
      this.update();
    }

    flashLine(n) {
      this.traceLine = n;
      this.renderCodeMarks();
      const el = this.$("code").querySelector(`.cl[data-n="${n}"]`);
      if (el) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }

    onKey(e) {
      if (!this.root.isConnected) return;
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowRight") { e.preventDefault(); this.act("next"); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); this.act("prev"); }
      else if (e.key === "Home") { e.preventDefault(); this.act("first"); }
      else if (e.key === "End") { e.preventDefault(); this.act("last"); }
      else if (e.key === " " && !(t && t.tagName === "BUTTON")) { e.preventDefault(); this.act("run"); }
    }

    get atEnd() { return this.steps.length === 0 ? this.compiled : this.idx === this.steps.length - 1; }

    /* ---------------------------------------------------------- update */
    update() {
      const n = this.steps.length;
      this.$("pos").textContent = n ? `${Math.max(0, this.idx + 1)} / ${n}` : "–";
      this.$("scrub").value = String(this.idx + 1);
      const run = this.$("run");
      const label = this.playing ? "Pause" : (this.idx >= n - 1 && this.compiled ? "Replay" : "Run");
      run.innerHTML = `${this.playing ? ICON.pause : label === "Replay" ? ICON.replay : ICON.play}<span>${label}</span>`;
      this.root.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === this.tab));
      this.$("tracetab").hidden = !this.real;
      this.$("cmode").hidden = !this.real;
      this.root.querySelectorAll("[data-cm]").forEach((b) => b.classList.toggle("on", b.dataset.cm === this.consoleMode));
      const rb = this.$("real");
      rb.disabled = !!(this.real && this.real.loading);
      this.updateRealBtn();
      this.renderCodeMarks();
      this.renderNarr();
      this.renderViz();
      this.renderConsole();
    }

    renderCodeMarks() {
      const lines = this.$("code").querySelectorAll(".cl");
      lines.forEach((el) => { el.classList.remove("cur", "seen", "err", "warnl"); el.querySelector(".tags").innerHTML = ""; });
      const get = (n) => lines[n - 1];
      for (let i = 0; i <= this.idx; i++) for (const l of stepLines(this.steps[i])) get(l)?.classList.add("seen");
      if (this.idx >= 0) {
        const step = this.steps[this.idx];
        const framesWithLine = step.f.filter((fr) => fr.l);
        if (this.isThreads && framesWithLine.length) {
          for (const fr of framesWithLine) {
            const el = get(fr.l);
            if (!el) continue;
            el.classList.add("cur");
            const short = fr.fn.replace(/^thread /, "").replace(/ task$/, "");
            const cls = fr.st === "block" || fr.st === "wait" ? "tag b" : fr.st === "sleep" ? "tag d" : "tag";
            el.querySelector(".tags").insertAdjacentHTML("beforeend", `<span class="${cls}">${esc(short)}</span>`);
          }
        } else {
          get(step.l)?.classList.add("cur");
        }
        const cur = this.$("code").querySelector(".cl.cur");
        if (cur) {
          const box = this.$("code");
          const top = cur.offsetTop, h = cur.offsetHeight;
          if (top < box.scrollTop + 20 || top + h > box.scrollTop + box.clientHeight - 20) box.scrollTo({ top: top - box.clientHeight / 3, behavior: "smooth" });
        }
      }
      if (this.consoleMode === "real" && this.real && this.real.diagnostics) {
        for (const d of this.real.diagnostics) for (const sp of d.spans) if (sp.is_primary) for (let l = sp.line_start; l <= sp.line_end; l++) get(l)?.classList.add(d.level === "error" ? "err" : "warnl");
      }
      if (this.traceLine) { const el = get(this.traceLine); if (el) el.classList.add("tline"); }
      const err = this.err;
      if (err && this.compiled && this.consoleMode !== "real") {
        const show = err.kind === "compile" || err.kind === "warn" || this.atEnd;
        if (show) for (const l of err.lines || []) get(l)?.classList.add(err.kind === "warn" || err.kind === "note" ? "warnl" : "err");
      }
    }

    renderNarr() {
      const el = this.$("narr");
      const n = this.steps.length;
      const err = this.err;
      let banner = "";
      if (err && err.kind === "compile" && this.compiled) {
        banner = n
          ? `<div class="banner">This variant doesn't compile, so none of it runs. The steps replay what the borrow checker reasons about.</div>`
          : `<div class="banner">This variant doesn't compile. Read the error in the output panel below.</div>`;
      }
      if (this.idx < 0) {
        const idle = !this.compiled
          ? (rfPrediction(this.lab.id) === null ? "Make a prediction (bottom left), then press <b>Run</b> or use <kbd>→</kbd> to step through." : "Press <b>Run</b> or use <kbd>→</kbd> to step through the program.")
          : n ? "Use <kbd>→</kbd> to step through." : "";
        el.innerHTML = `<span class="stepno">${n ? `0/${n}` : "—"}</span><span class="txt idle">${idle}</span>`;
      } else {
        const s = this.steps[this.idx];
        const meta = [s.time, `line ${s.l}`].filter(Boolean).join(" · ");
        el.innerHTML = `<span class="stepno">${this.idx + 1}/${n}<br><span style="color:var(--dim)">${esc(meta)}</span></span><span class="txt">${s.n ? md(s.n) : `<span style="color:var(--muted)">Executing line ${s.l}.</span>`}</span>`;
      }
      el.style.display = this.tab === "trace" ? "none" : "flex";
      const old = this.root.querySelector(".viz-banner");
      if (old) old.remove();
      if (banner) el.insertAdjacentHTML("afterend", `<div class="viz-banner">${banner}</div>`);
    }

    /* ---------------------------------------------------------- viz */
    renderViz() {
      const viz = this.$("viz");
      this.$("narr").style.display = this.tab === "trace" ? "none" : "flex";
      const vb = this.root.querySelector(".viz-banner");
      if (vb) vb.style.display = this.tab === "trace" ? "none" : "";
      if (this.tab === "explain") { viz.innerHTML = this.explainHTML(); return; }
      if (this.tab === "trace") { viz.innerHTML = RFTrace.traceHTML(this.real); RFTrace.bindTrace(viz, (n) => this.flashLine(n)); return; }
      if (!this.steps.length) {
        viz.innerHTML = `<div class="empty"><div><div class="ic">${ICON.spark}</div><h3>${this.compiled ? "Nothing ran" : "Not compiled yet"}</h3><p>${this.compiled ? "rustc rejected this program before it produced a binary. See the error below, then compare with the working variant." : "Press Run to compile this variant."}</p></div></div>`;
        return;
      }
      if (this.tab === "timeline") { viz.innerHTML = this.timelineHTML(); this.bindTimeline(); return; }
      if (this.idx < 0) {
        viz.innerHTML = `<div class="empty"><div><div class="ic">${ICON.spark}</div><h3>No steps yet</h3><p>Press Run to watch ${this.isThreads ? "threads run, wait and wake" : "values get created, moved, borrowed and dropped"}, one line at a time.</p><button class="btn sm primary" data-act2="run">${ICON.play} Run</button></div></div>`;
        viz.querySelector("[data-act2]").addEventListener("click", () => this.run());
        return;
      }
      viz.innerHTML = this.memoryHTML();
      requestAnimationFrame(() => this.drawArrows());
    }

    varHTML(vr, prevMap) {
      let disp = vr.val;
      const tgt = vr.to && vr.to[0];
      if (disp == null) {
        if (vr.s === "moved") disp = "moved";
        else if (vr.s === "dropped") disp = "dropped";
        else if (vr.s === "end") disp = "borrow over";
        else if (vr.s === "uninit") disp = "uninit";
        else if (tgt && tgt.replace("~", "").startsWith("@")) disp = (vr.s === "mut" ? "&mut " : "&") + tgt.replace("~", "").split(".").pop();
        else if (tgt) disp = vr.s === "ref" ? "&" : vr.s === "mut" ? "&mut" : "ptr";
        else disp = "";
      }
      const live = vr.to && !["moved", "dropped", "end", "uninit"].includes(vr.s);
      const old = prevMap && prevMap.get(vr.key);
      const changed = prevMap && (!old || old.s !== vr.s || old.val !== vr.val);
      return `<div class="var s-${vr.s}${changed ? " flash" : ""}" data-key="${esc(vr.key)}" ${live ? `data-to="${esc(vr.to.join(" "))}"` : ""} title="${esc(STATE_LABEL[vr.s] || vr.s)}">
        <span class="vn">${esc(vr.n)}</span><span class="vt">${esc(vr.t)}</span><span class="vv">${esc(disp)}${live ? '<span class="dot"></span>' : ""}</span></div>`;
    }

    memoryHTML() {
      const step = this.steps[this.idx];
      const prevStep = this.idx > 0 ? this.steps[this.idx - 1] : null;
      const prevVars = new Map();
      const prevHeap = new Map();
      if (prevStep) {
        for (const fr of prevStep.f) for (const vr of fr.vars) prevVars.set(vr.key, vr);
        for (const h of prevStep.h) prevHeap.set(h.id, h);
      }
      const frames = step.f.map((fr) => {
        const badge = fr.st ? `<span class="badge ${fr.st}">${esc(this.label(fr.st))}</span>` : "";
        const title = this.isThreads ? `<b>${esc(fr.fn)}</b>` : `fn <b>${esc(fr.fn)}</b>`;
        const body = fr.vars.length ? fr.vars.map((vr) => this.varHTML(vr, prevStep ? prevVars : null)).join("") : `<div class="none">${fr.st === "done" || fr.st === "ready" ? "returned" : "no locals"}</div>`;
        return `<div class="frame st-${fr.st || "x"}"><div class="frame-h">${title}${badge}</div><div class="frame-b">${body}</div></div>`;
      }).join("");
      const heap = step.h.length ? step.h.map((h) => {
        const old = prevHeap.get(h.id);
        const changed = prevStep && (!old || old.val !== h.val || old.m !== h.m || old.s !== h.s);
        const stt = h.s === "freed" ? "freed" : h.s === "leak" ? "leaked" : h.s === "zombie" ? "value dropped" : "";
        const edges = h.to && h.s !== "freed" ? `data-to="${esc(h.to.join(" "))}"` : "";
        return `<div class="hbox s-${h.s}${changed ? " flash" : ""}" data-id="${esc(h.id)}" ${edges}>
          <div class="ht"><span>${esc(h.t)}</span><span class="stt">${stt}</span></div>
          <div class="hv">${esc(h.val)}</div>${h.m ? `<div class="hm">${esc(h.m)}</div>` : ""}${edges ? '<span class="dot"></span>' : ""}</div>`;
      }).join("") : `<div class="frame-b"><div class="none">nothing allocated</div></div>`;
      const stackTitle = this.lab.kind === "threads" ? "Threads (each has its own stack)" : this.lab.kind === "async" ? "Tasks & futures" : "Stack";
      const markers = ["own", "rc", "ref", "mut", "bad", "weak"].map((k) =>
        `<marker id="mk-${k}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="m-${k}"/></marker>`).join("");
      return `<div class="mem" data-ref="mem">
        <div class="mem-col"><div class="col-title">${stackTitle}</div>${frames}</div>
        <div class="mem-col"><div class="col-title">Heap</div>${heap}</div>
        <svg class="arrows"><defs>${markers}</defs><g></g></svg>
      </div>`;
    }

    drawArrows() {
      const mem = this.root.querySelector(".mem");
      if (!mem) return;
      const g = mem.querySelector("svg.arrows g");
      const base = mem.getBoundingClientRect();
      const paths = [];
      mem.querySelectorAll("[data-to]").forEach((src) => {
        const dot = src.querySelector(":scope > .dot, :scope .vv > .dot");
        if (!dot) return;
        const d = dot.getBoundingClientRect();
        const sx = d.left + d.width / 2 - base.left;
        const sy = d.top + d.height / 2 - base.top;
        const isVar = src.classList.contains("var");
        const st = isVar ? [...src.classList].find((c) => c.startsWith("s-")).slice(2) : "rc";
        for (const raw of src.dataset.to.split(" ")) {
          const weak = raw.startsWith("~");
          const id = weak ? raw.slice(1) : raw;
          const target = id.startsWith("@")
            ? mem.querySelector(`.var[data-key="${CSS.escape(id.slice(1))}"]`)
            : mem.querySelector(`.hbox[data-id="${CSS.escape(id)}"]`);
          if (!target) continue;
          const r = target.getBoundingClientRect();
          const freed = target.classList.contains("s-freed") || target.classList.contains("s-dropped");
          let cls = weak ? "weak" : st === "bad" || freed ? "bad" : ["own", "rc", "ref", "mut"].includes(st) ? st : "own";
          let tx, ty, path;
          const tl = r.left - base.left, tr = r.right - base.left;
          const tyMid = r.top - base.top + Math.min(r.height / 2, 20);
          if (tl > sx + 24) {
            tx = tl - 1; ty = tyMid;
            const dx = Math.max(30, (tx - sx) / 2);
            path = `M${sx},${sy} C${sx + dx},${sy} ${tx - dx},${ty} ${tx},${ty}`;
          } else {
            tx = tr + 1; ty = r.top - base.top + r.height / 2;
            const cx = Math.max(sx, tx) + 26 + Math.min(40, Math.abs(ty - sy) / 4);
            path = `M${sx},${sy} C${cx},${sy} ${cx},${ty} ${tx + 2},${ty}`;
          }
          paths.push(`<path d="${path}" class="a-${cls}" marker-end="url(#mk-${cls})"/>`);
        }
      });
      g.innerHTML = paths.join("");
    }

    lanes() {
      const order = [];
      const map = new Map();
      this.steps.forEach((s, i) => {
        for (const fr of s.f) {
          const entries = this.isThreads ? [[fr.fn, fr.fn, fr.st]] : fr.vars.map((vr) => [vr.key, fr.fn === "main" ? vr.n : `${fr.fn}::${vr.n}`, vr.s]);
          for (const [key, label, st] of entries) {
            if (!map.has(key)) { map.set(key, { label, cells: [] }); order.push(key); }
            map.get(key).cells[i] = st;
          }
        }
      });
      return order.map((k) => map.get(k));
    }

    timelineHTML() {
      const n = this.steps.length;
      const lanes = this.lanes();
      const cols = `grid-template-columns: minmax(90px, 150px) repeat(${n}, minmax(16px, 1fr))`;
      let html = `<div class="tl"><div class="tl-grid" style="${cols}"><div class="lab" style="color:var(--dim)">${this.isThreads ? "lane" : "variable"} \\ step</div>`;
      for (let i = 0; i < n; i++) {
        const s = this.steps[i];
        html += `<div class="hd${i === this.idx ? " cur" : ""}" data-go="${i}" title="${esc(s.time || "line " + s.l)}">${i + 1}</div>`;
      }
      const present = new Set();
      for (const lane of lanes) {
        html += `<div class="lab" title="${esc(lane.label)}">${esc(lane.label)}</div>`;
        for (let i = 0; i < n; i++) {
          const st = lane.cells[i];
          if (st) present.add(st);
          const cls = st ? `cell st-${st}` : "cell empty-c";
          const fut = i > this.idx ? " future" : "";
          const cur = i === this.idx && st ? " curc" : "";
          html += `<div class="${cls}${fut}${cur}" data-go="${i}" title="${esc(lane.label)} · step ${i + 1} · line ${this.steps[i].l}${st ? " · " + esc(this.label(st)) : ""}"></div>`;
        }
      }
      html += `</div>`;
      const legend = (this.isThreads ? THR_LEGEND : MEM_LEGEND).filter((s) => present.has(s));
      html += `<div class="legend">${legend.map((s) => `<span><i class="cell st-${s}"></i>${esc(this.label(s))}</span>`).join("")}</div>`;
      html += `<div class="tl-note">${this.isThreads
        ? "Each lane is a thread or task. Read the trace left to right: where does each one wait, and on what?"
        : "Each lane is a variable. A borrow lane (blue or purple) must never overlap a conflicting borrow of the same value. Red marks where the rules break."} Click any cell to jump to that step.</div></div>`;
      return html;
    }

    bindTimeline() {
      this.$("viz").querySelectorAll("[data-go]").forEach((c) => c.addEventListener("click", () => { this.stop(); this.compiled = true; this.go(Number(c.dataset.go)); }));
    }

    explainHTML() {
      const lab = this.lab;
      return `<div class="explain">
        <h3>${esc(lab.title)}</h3>
        ${lab.explain}
        <div class="keyidea"><div class="k">Key idea</div>${md(lab.key)}</div>
        <p style="margin-top:18px"><a class="btn sm" href="${playgroundUrl(this.variant.code)}" target="_blank" rel="noopener">Run "${esc(this.variant.name)}" for real on the Rust Playground ${ICON.ext}</a></p>
        <p style="font-size:12.5px;color:var(--dim)">The steps in this lab are a hand-written model of what rustc and the runtime do, simplified to show ownership. Thread interleavings and exact sizes vary between platforms and runs.</p>
      </div>`;
    }

    /* ---------------------------------------------------------- console */
    renderConsole() {
      const out = this.$("out");
      const status = this.$("status");
      if (this.consoleMode === "real" && this.real) {
        const r = RFTrace.consoleHTML(this.real, (t) => this.diag(t));
        out.innerHTML = r.html;
        out.scrollTop = 0;
        status.textContent = r.status[0];
        status.className = "status " + r.status[1];
        return;
      }
      const err = this.err;
      const n = this.steps.length;
      let html = "";
      let st = ["READY", ""];
      if (!this.compiled && this.idx < 0) {
        html = `<span class="ph">Your program's output will appear here.</span>`;
      } else {
        html += `<span class="cmd">$ cargo run</span>\n`;
        if (err && err.kind === "compile") {
          const nErr = Math.max(1, (err.text.match(/^error(\[E\d+\])?:/gm) || []).length);
          html += `<span class="cmd">   Compiling rustfn v0.1.0</span>\n${this.diag(err.text)}\n<span class="d-err">error</span>: could not compile \`rustfn\` (bin "rustfn") due to ${nErr} previous error${nErr === 1 ? "" : "s"}\n`;
          st = ["COMPILE ERROR", "err"];
        } else {
          if (err && err.kind === "warn") html += `<span class="cmd">   Compiling rustfn v0.1.0</span>\n${this.diag(err.text)}\n`;
          html += `<span class="cmd">    Finished \`dev\` profile · Running \`target/debug/rustfn\`</span>\n`;
          for (let i = 0; i <= this.idx; i++) {
            const o = this.steps[i].o;
            if (o) for (const line of o.split("\n")) html += `<span class="o${i === this.idx ? " new" : ""}">${esc(line)}</span>\n`;
          }
          if (this.atEnd && err && (err.kind === "panic" || err.kind === "hang" || err.kind === "note")) {
            html += err.kind === "panic" ? `<span class="d-err">${esc(err.text)}</span>\n` : `\n<span class="d-hang">${esc(err.text)}</span>\n`;
          }
          if (this.playing) st = ["RUNNING", "run"];
          else if (this.atEnd) {
            if (err && err.kind === "panic") st = ["PANICKED · exit 101", "err"];
            else if (err && err.kind === "hang") st = ["NEVER EXITS", "warn"];
            else if (err && err.kind === "note") st = [err.status || "EXITED 0", "warn"];
            else if (err && err.kind === "warn") {
              const nW = Math.max(1, (err.text.match(/^warning(\[\w+\])?:/gm) || []).length);
              st = [err.status || `EXITED 0 · ${nW} warning${nW === 1 ? "" : "s"}`, "warn"];
            }
            else st = ["EXITED 0", "ok"];
          } else st = [`PAUSED · ${this.idx + 1}/${n}`, "run"];
        }
      }
      out.innerHTML = html;
      out.scrollTop = out.scrollHeight;
      status.textContent = st[0];
      status.className = "status " + st[1];
    }

    diag(text) {
      return text.split("\n").map((line) => {
        let m;
        if ((m = line.match(/^(error|warning)(\[E\d+\])?(:.*)$/))) return `<span class="${m[1] === "error" ? "d-err" : "d-warn"}">${esc(m[1] + (m[2] || ""))}</span><b>${esc(m[3])}</b>`;
        if ((m = line.match(/^(\s*-->)(.*)$/))) return `<span class="d-gut">${esc(m[1])}</span>${esc(m[2])}`;
        if ((m = line.match(/^(help|note)(:.*)$/))) return `<span class="${m[1] === "help" ? "d-help" : "d-note"}">${esc(m[1])}</span>${esc(m[2])}`;
        if ((m = line.match(/^(\s*\d*\s*\|)(.*)$/)) || (m = line.match(/^(\s*\.\.\.)(.*)$/))) {
          const gut = `<span class="d-gut">${esc(m[1])}</span>`;
          let rest = m[2];
          if (/^\s*= (help|note)/.test(rest)) return gut + rest.replace(/^(\s*= )(help|note)(.*)$/, (_, a, b, c) => `${esc(a)}<span class="${b === "help" ? "d-help" : "d-note"}">${b}</span>${esc(c)}`);
          if (/^[\s|_\-^+/\\]*(\^|-|\+)/.test(rest) && !/\w\s*\(/.test(rest.slice(0, 3))) {
            // annotation line: color markers and labels
            const isPri = rest.includes("^");
            return gut + esc(rest)
              .replace(/(\^+)(.*)$/, '<span class="d-pri">$1$2</span>')
              .replace(/(-{1,}|\+{2,})((?:(?!<span).)*)$/, isPri && /\^/.test(rest.split("-")[0]) ? "$1$2" : '<span class="d-sec">$1$2</span>');
          }
          return gut + esc(rest);
        }
        return esc(line);
      }).join("\n");
    }

    /* ---------------------------------------------------------- predict */
    renderPredict() {
      const lab = this.lab;
      const el = this.$("predict");
      const chosen = rfPrediction(lab.id);
      const answered = chosen !== null;
      el.open = !answered;
      const res = answered ? (chosen === lab.ans ? `<span class="res" style="color:var(--green)">✓ correct</span>` : `<span class="res" style="color:var(--amber)">✗ not quite</span>`) : `<span class="res" style="color:var(--dim)">click to ${el.open ? "hide" : "open"}</span>`;
      el.innerHTML = `<summary><span class="q-ic">?</span>Predict the outcome${res}</summary>
        <div class="body">
          <div class="question">${md(lab.q)}</div>
          <div class="opts">${lab.opts.map((o, i) => {
            let cls = "opt";
            if (answered && i === lab.ans) cls += " right";
            else if (answered && i === chosen) cls += " wrong";
            return `<button class="${cls}" data-opt="${i}" ${answered ? "disabled" : ""}><span class="k">${String.fromCharCode(65 + i)}</span><span>${md(o)}</span></button>`;
          }).join("")}</div>
          ${answered ? `<div class="why ${chosen === lab.ans ? "" : "no"}">${md(lab.why)}</div><button class="btn sm" style="margin-top:10px" data-reset>Try again</button>` : ""}
        </div>`;
      el.querySelectorAll("[data-opt]").forEach((b) => b.addEventListener("click", () => {
        localStorage.setItem(PRED_KEY(lab.id), b.dataset.opt);
        this.renderPredict();
        el.open = true;
        document.dispatchEvent(new CustomEvent("rustfn:progress"));
        if (this.idx < 0 && !this.playing) this.renderNarr();
      }));
      const reset = el.querySelector("[data-reset]");
      if (reset) reset.addEventListener("click", () => {
        localStorage.removeItem(PRED_KEY(lab.id));
        this.renderPredict();
        el.open = true;
        document.dispatchEvent(new CustomEvent("rustfn:progress"));
      });
    }
  }

  window.LabPlayer = Player;
  window.rfDiag = (text) => Player.prototype.diag.call(null, text);
})();
