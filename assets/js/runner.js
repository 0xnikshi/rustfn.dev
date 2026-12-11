/* Runner client (Rust Playground, local runner or remote runner) + real execution trace view. */
(function () {
  const esc = (s) => rfEsc(s);
  const K = { ALLOC: 1, FREE: 2, SPAWN: 3, START: 4, END: 5, JOIN_WAIT: 6, JOIN_DONE: 7, SLEEP: 8, WAKE: 9, LOCK_WAIT: 10, LOCK_ACQ: 11, UNLOCK: 12, SEND: 13, RECV_WAIT: 14, RECV_DONE: 15, RECV_CLOSED: 16, SENDER_NEW: 17, SENDER_DROP: 18, MAIN_START: 19, MAIN_END: 20, PANIC: 21 };
  const WATCHDOG = 0xfffff0;

  /* ---------------------------------------------------------- client */
  const LOCAL_URL = "http://127.0.0.1:7171";
  const DEFAULT_ORIGIN = /^(http:\/\/(localhost|127\.0\.0\.1):4173|https:\/\/rustfn\.dev)$/;
  const Runner = {
    // playground: no install, no trace · local: rustfn-runner on this computer · remote: someone's hosted runner
    mode: ["local", "remote"].includes(localStorage.getItem("rustfn:runner-mode")) ? localStorage.getItem("rustfn:runner-mode") : "playground",
    url: localStorage.getItem("rustfn:runner") || LOCAL_URL,
    // the token lives only in this tab: a new tab, or a restarted runner, needs it pasted again
    token: sessionStorage.getItem("rustfn:runner-token") || "",
    status: "unknown", // unknown | offline | token | warming | ready
    info: null,
    _timer: null,
    configure({ mode, url, token }) {
      this.mode = mode;
      localStorage.setItem("rustfn:runner-mode", mode);
      if (mode === "playground") return this.check();
      this.url = (url || LOCAL_URL).trim().replace(/\/+$/, "");
      this.token = (token || "").trim();
      localStorage.setItem("rustfn:runner-mode", mode);
      localStorage.setItem("rustfn:runner", this.url);
      if (this.token) sessionStorage.setItem("rustfn:runner-token", this.token);
      else sessionStorage.removeItem("rustfn:runner-token");
      return this.check();
    },
    headers(extra = {}) {
      return this.token ? { ...extra, authorization: `Bearer ${this.token}` } : extra;
    },
    get playground() { return this.mode === "playground"; },
    async check() {
      if (this.playground) return this.checkPlayground();
      try {
        const ctl = new AbortController();
        const to = setTimeout(() => ctl.abort(), 2000);
        const r = await fetch(this.url + "/health", { signal: ctl.signal, headers: this.headers() });
        clearTimeout(to);
        if (!r.ok) throw new Error(await r.text());
        this.info = await r.json();
        this.status = this.info.authorized === false ? "token" : this.info.ready ? "ready" : "warming";
        this.lastError = null;
      } catch (e) {
        this.status = "offline";
        this.lastError = e.name === "AbortError" ? "no answer" : String(e.message || e);
      }
      document.dispatchEvent(new CustomEvent("rustfn:runner"));
      clearTimeout(this._timer);
      this._timer = setTimeout(() => this.check(), { ready: 30000, warming: 3000, token: 20000 }[this.status] || 15000);
      return this.status;
    },
    async checkPlayground() {
      try {
        this.info = { rustc: await RFPlayground.version(), ready: true };
        this.status = "ready";
        this.lastError = null;
      } catch (e) {
        this.status = "offline";
        this.lastError = String(e.message || e);
      }
      document.dispatchEvent(new CustomEvent("rustfn:runner"));
      clearTimeout(this._timer);
      if (this.status !== "ready") this._timer = setTimeout(() => this.check(), 30000);
      return this.status;
    },
    async run(code, timeout_ms) {
      if (this.playground) return RFPlayground.run(code, timeout_ms);
      const r = await fetch(this.url + "/run", {
        method: "POST",
        headers: this.headers({ "content-type": "application/json" }),
        body: JSON.stringify({ code, timeout_ms }),
      });
      if (r.status === 401) {
        this.status = "token";
        document.dispatchEvent(new CustomEvent("rustfn:runner"));
        this.showSetup();
        throw new Error("the runner didn't accept the session token. It changes every time the runner restarts: copy the new one from its terminal.");
      }
      if (!r.ok) throw new Error(`${r.status}: ${await r.text()}`);
      return r.json();
    },
    /** Resolves true when runs can go ahead; otherwise opens the dialog. */
    async ensure() {
      if (this.status !== "ready") await this.check();
      if (this.status === "ready") return true;
      this.showSetup();
      return false;
    },
    badgeHTML() {
      const s = this.status;
      const ver = esc((this.info?.rustc || "").replace(/\s*\(.*\)$/, ""));
      if (this.playground) {
        const label = { ready: "Rust Playground", offline: "Playground unreachable" }[s] || "Checking Playground…";
        const sub = s === "ready" ? `${ver} · no install` : s === "offline" ? "Click for other ways to run" : "";
        return `<button class="runner-badge rb-${s}" data-runner-setup title="Code runs on play.rust-lang.org. Click to change."><i></i><span><b>${label}</b>${sub}</span></button>`;
      }
      const where = this.mode === "remote" ? "Remote runner" : "Runner";
      const label = { ready: `${where} connected`, warming: `${where} warming up…`, token: `${where} found`, offline: `${where} offline` }[s] || "Checking runner…";
      const sub = s === "ready" ? `${ver} · with trace` : s === "token" ? "Paste its session token" : s === "offline" ? "Click to set up real runs" : "";
      return `<button class="runner-badge rb-${s}" data-runner-setup title="${esc(this.url)}"><i></i><span><b>${label}</b>${sub}</span></button>`;
    },

    showSetup() {
      document.querySelector(".modal-wrap")?.remove();
      const origin = location.origin;
      const allow = DEFAULT_ORIGIN.test(origin) ? "" : ` --allow-origin ${origin}`;
      const install = "cargo install --git https://github.com/0xnikshi/rustfn.dev rustfn-runner";
      const start = `rustfn-runner${allow}`;
      const fromSrc = `cargo run --release -p rustfn-runner${allow ? ` --${allow}` : ""}`;
      let mode = this.mode;
      const localUrl = this.mode === "local" ? this.url : this.url || LOCAL_URL;
      const remoteUrl = this.mode === "remote" ? this.url : "";

      const cmd = (label, text) => `<div class="cmd-box"><div class="cmd-top"><span>${ICON.term}${label}</span><button class="btn sm" data-copy="${esc(text)}">Copy</button></div><code>${esc(text)}</code></div>`;
      const wrap = document.createElement("div");
      wrap.className = "modal-wrap";
      wrap.innerHTML = `<div class="modal rs" role="dialog" aria-modal="true" aria-labelledby="rs-title">
        <aside class="rs-side"><canvas width="220" height="190" aria-hidden="true"></canvas><p>Real <code>rustc</code>.<br>Real threads.<br>Real trace.</p></aside>
        <div class="rs-main">
          <div class="modal-h"><h3 id="rs-title">Where should code run?</h3><button class="btn sm icon" data-close aria-label="Close">✕</button></div>
          <p class="rs-sub">Every option compiles your code with the real <code>rustc</code>. The runner on your computer also records which thread waited on what, at which line.</p>
          <div class="seg rs-tabs" role="tablist">
            <button role="tab" data-mode="playground">${ICON.spark} No install</button>
            <button role="tab" data-mode="local">${ICON.term} This computer</button>
            <button role="tab" data-mode="remote">${ICON.globe} Remote</button>
          </div>

          <div data-pane="playground" hidden>
            <ul class="rs-compare">
              <li class="ok">Works right now, in any browser</li>
              <li class="ok">Real compiler errors, output, panics and hangs</li>
              <li class="ok">Grades challenges</li>
              <li class="no">No thread, lock or heap trace</li>
            </ul>
            <p class="small" style="margin:0">Your code is sent to the public <a href="https://play.rust-lang.org" target="_blank" rel="noopener">Rust Playground</a>, which compiles and runs it on stable Rust. It's a shared community service: please run code when you mean to, not in a loop.</p>
          </div>

          <div data-pane="local">
            <ol class="rs-steps">
              <li><b>Install once.</b> Needs stable Rust.${cmd("Terminal", install)}</li>
              <li><b>Start it.</b> The first start compiles its dependencies (about a minute).${cmd("Terminal", start)}
                <details class="small rs-alt"><summary>From a clone instead</summary>Install with <code>cargo install --path runner/server</code>, or run it from the repo's <code>runner/</code> folder:${cmd("Terminal", fromSrc)}</details></li>
              <li><b>Paste the session token</b> it prints.
                <div class="rs-token"><input class="input" data-token="local" type="password" spellcheck="false" autocomplete="off" placeholder="session token from the terminal" value="${mode === "local" ? esc(this.token) : ""}"><button class="btn sm icon" data-reveal title="Show or hide">${ICON.eye}</button></div>
                <details class="small rs-alt"><summary>Runner address</summary><input class="input" data-url="local" value="${esc(localUrl)}"></details></li>
            </ol>
          </div>

          <div data-pane="remote" hidden>
            <p class="small" style="margin-top:0">A runner someone else hosts for your class or team. Ask them for its address and an access token. Your code is sent to that server.</p>
            <label class="small">Address</label><input class="input rs-field" data-url="remote" placeholder="https://runner.example.com" value="${esc(remoteUrl)}">
            <label class="small">Access token</label><div class="rs-token"><input class="input" data-token="remote" type="password" spellcheck="false" autocomplete="off" placeholder="token from the runner's host" value="${mode === "remote" ? esc(this.token) : ""}"><button class="btn sm icon" data-reveal title="Show or hide">${ICON.eye}</button></div>
          </div>

          <div class="rs-msg" data-msg aria-live="polite"></div>
          <p class="small rs-note" data-note>The token stays in this tab, and stopping the runner revokes it. A runner on your computer runs code with your user's permissions: only run code you trust.</p>
          <div class="rs-foot"><button class="btn sm" data-close>Cancel</button><button class="btn sm primary" data-connect>Connect</button></div>
        </div>
      </div>`;
      document.body.appendChild(wrap);
      const $ = (q) => wrap.querySelector(q);
      const msg = $("[data-msg]");
      const say = (kind, html) => { msg.className = "rs-msg " + kind; msg.innerHTML = html; };
      const setMode = (m) => {
        mode = m;
        wrap.querySelectorAll("[data-mode]").forEach((b) => { b.classList.toggle("on", b.dataset.mode === m); b.setAttribute("aria-selected", b.dataset.mode === m); });
        wrap.querySelectorAll("[data-pane]").forEach((p) => (p.hidden = p.dataset.pane !== m));
        $("[data-note]").hidden = m === "playground";
        $("[data-connect]").textContent = m === "playground" ? "Use the Playground" : "Connect";
        $(`[data-pane="${m}"] input`)?.focus();
      };
      const describe = (st) => {
        if (st === "ready") return say("ok", `✓ ${this.playground ? "Using the Rust Playground" : "Connected"} · ${esc(this.info.rustc)}`);
        if (st === "warming") return say("ok", "✓ Connected. Warming up: compiling dependencies…");
        if (st === "token") return say("warn", this.token ? "The runner is up, but this token doesn't match. Tokens change on every restart." : "The runner is up. Paste the session token from its terminal.");
        if (st === "offline" && this.playground) return say("err", `Can't reach the Rust Playground${this.lastError ? ` (${esc(this.lastError)})` : ""}. Try again, or run code on this computer instead.`);
        if (st === "offline") return say("err", `Can't reach ${esc(this.url)}${this.lastError ? ` (${esc(this.lastError)})` : ""}. ${this.mode === "local" ? "Is the runner started? If it says your origin isn't allowed, start it with the command above." : ""}`);
      };
      wrap.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
      wrap.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Copied"; }
        catch { b.textContent = "Select it"; }
        setTimeout(() => (b.textContent = "Copy"), 1400);
      }));
      wrap.querySelectorAll("[data-reveal]").forEach((b) => b.addEventListener("click", () => { const i = b.previousElementSibling; i.type = i.type === "password" ? "text" : "password"; }));
      const close = () => { wrap.remove(); document.removeEventListener("keydown", onKey); crab?.destroy?.(); };
      const onKey = (e) => { if (e.key === "Escape") close(); };
      document.addEventListener("keydown", onKey);
      wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
      wrap.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", close));
      const connect = async () => {
        if (mode === "playground") {
          say("", "Checking the Playground…");
          const st = await this.configure({ mode });
          describe(st);
          if (st === "ready") setTimeout(close, 700);
          return;
        }
        const url = $(`[data-url="${mode}"]`).value.trim();
        if (!url) return say("err", "Enter the runner's address.");
        if (!/^https?:\/\//.test(url)) return say("err", "The address must start with http:// or https://");
        say("", "Connecting…");
        const st = await this.configure({ mode, url, token: $(`[data-token="${mode}"]`).value });
        describe(st);
        if (st === "ready") setTimeout(close, 800);
      };
      $("[data-connect]").addEventListener("click", connect);
      wrap.querySelectorAll("[data-token]").forEach((i) => i.addEventListener("keydown", (e) => { if (e.key === "Enter") connect(); }));
      let crab = null;
      try { crab = window.Crab ? Crab($(".rs-side canvas")) : null; } catch { crab = null; }
      setMode(mode);
      if (this.status !== "unknown" && mode === this.mode) describe(this.status);
    },
  };

  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-runner-setup]")) Runner.showSetup();
  });

  /* ---------------------------------------------------------- trace model */
  const fmtT = (ns) => (ns >= 1e9 ? (ns / 1e9).toFixed(2) + " s" : ns >= 1e6 ? (ns / 1e6).toFixed(ns >= 1e8 ? 0 : 2) + " ms" : (ns / 1e3).toFixed(ns >= 1e4 ? 0 : 1) + " µs");
  const fmtB = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + " MiB" : b >= 1024 ? (b / 1024).toFixed(1) + " KiB" : b + " B");

  function buildModel(trace) {
    const evs = trace.events
      .map(([k, tid, t, line, a, b], i) => ({ k, tid, t, line, a, b, i }))
      .filter((e) => e.tid !== WATCHDOG)
      .sort((x, y) => x.t - y.t || x.i - y.i);
    const end = Math.max(trace.end_ns || 0, evs.length ? evs[evs.length - 1].t : 0, 1);
    const threads = new Map();
    const objNames = new Map();
    let mx = 0, ch = 0;
    const mName = (id) => { if (!objNames.has("m" + id)) objNames.set("m" + id, "M" + ++mx); return objNames.get("m" + id); };
    const cName = (id) => { if (!objNames.has("c" + id)) objNames.set("c" + id, "C" + ++ch); return objNames.get("c" + id); };
    const thread = (tid) => {
      if (!threads.has(tid)) {
        threads.set(tid, {
          tid, anon: tid >= 1000,
          name: tid === 0 ? "main" : tid < 1000 ? `thread #${tid}` : `runtime #${tid - 999}`,
          segs: [], cur: null, holds: new Map(), holdSegs: [], ticks: [], ended: null, panicked: false,
        });
      }
      return threads.get(tid);
    };
    const set = (th, st, t, extra = {}) => {
      if (th.cur) th.segs.push({ ...th.cur, t1: t });
      th.cur = st ? { st, t0: t, ...extra } : null;
    };
    const holder = new Map(); // mutex id -> tid
    const senders = new Map(); // chan id -> count
    const log = [];
    const live = new Map();
    let allocs = 0, frees = 0, bytes = 0, liveBytes = 0, peak = 0;

    for (const e of evs) {
      const th = thread(e.tid);
      switch (e.k) {
        case K.MAIN_START: set(th, "run", e.t); log.push([e, "main starts"]); break;
        case K.SPAWN: {
          const c = thread(e.a);
          set(c, "ready", e.t, { detail: "spawned, waiting for the scheduler", line: e.line });
          log.push([e, `spawns ${c.name}`]);
          break;
        }
        case K.START: set(th, "run", e.t); log.push([e, "starts running"]); break;
        case K.END: set(th, null, e.t); th.ended = e.t; th.panicked = e.a === 1; log.push([e, e.a === 1 ? "panicked" : "finished"]); break;
        case K.MAIN_END: set(th, null, e.t); th.ended = e.t; log.push([e, "main returns: the process exits"]); break;
        case K.PANIC: set(th, null, e.t); th.ended = e.t; th.panicked = true; log.push([e, "main panicked"]); break;
        case K.JOIN_WAIT: set(th, "block", e.t, { detail: `join(${thread(e.a).name})`, line: e.line }); log.push([e, `waits for ${thread(e.a).name} to finish`]); break;
        case K.JOIN_DONE: set(th, "run", e.t); log.push([e, `${thread(e.a).name} joined`]); break;
        case K.SLEEP: set(th, "sleep", e.t, { detail: `thread::sleep(${fmtT(e.a)})`, line: e.line }); log.push([e, `sleeps ${fmtT(e.a)}`]); break;
        case K.WAKE: set(th, "run", e.t); break;
        case K.LOCK_WAIT: {
          const h = holder.get(e.a);
          const by = h != null ? thread(h).name : "another thread";
          set(th, "block", e.t, { detail: `lock ${mName(e.a)} (held by ${by})`, line: e.line, mutex: e.a });
          log.push([e, `blocks on ${mName(e.a)}, held by ${by}`]);
          break;
        }
        case K.LOCK_ACQ:
          if (th.cur && th.cur.st === "block") set(th, "run", e.t);
          th.holds.set(e.a, { t0: e.t, line: e.line });
          holder.set(e.a, e.tid);
          log.push([e, `locks ${mName(e.a)}`]);
          break;
        case K.UNLOCK: {
          const hd = th.holds.get(e.a);
          if (hd) { th.holdSegs.push({ m: mName(e.a), t0: hd.t0, t1: e.t, line: hd.line }); th.holds.delete(e.a); }
          if (holder.get(e.a) === e.tid) holder.delete(e.a);
          log.push([e, `unlocks ${mName(e.a)}`]);
          break;
        }
        case K.SEND: log.push([e, `sends on ${cName(e.a)}`]); break;
        case K.RECV_WAIT: set(th, "block", e.t, { detail: `recv on ${cName(e.a)} (queue empty, ${senders.get(e.a) || 0} sender(s) alive)`, line: e.line }); log.push([e, `waits on ${cName(e.a)}: queue empty`]); break;
        case K.RECV_DONE: if (th.cur && th.cur.st === "block") set(th, "run", e.t); log.push([e, `receives from ${cName(e.a)}`]); break;
        case K.RECV_CLOSED: if (th.cur && th.cur.st === "block") set(th, "run", e.t); log.push([e, `${cName(e.a)} closed: no senders left`]); break;
        case K.SENDER_NEW: senders.set(e.a, (senders.get(e.a) || 0) + 1); log.push([e, `${cName(e.a)} sender created (${senders.get(e.a)} alive)`]); break;
        case K.SENDER_DROP: senders.set(e.a, (senders.get(e.a) || 1) - 1); log.push([e, `${cName(e.a)} sender dropped (${senders.get(e.a)} alive)`]); break;
        case K.ALLOC:
          allocs++; bytes += e.b; liveBytes += e.b; peak = Math.max(peak, liveBytes);
          live.set(e.a, { size: e.b, tid: e.tid, t: e.t });
          th.ticks.push({ t: e.t, kind: "a", size: e.b });
          break;
        case K.FREE: {
          const l = live.get(e.a);
          if (l) { live.delete(e.a); liveBytes -= l.size; }
          frees++;
          th.ticks.push({ t: e.t, kind: "f", size: e.b });
          break;
        }
      }
    }

    const mainEnd = threads.get(0)?.ended ?? null;
    const stuck = [];
    for (const th of threads.values()) {
      if (th.anon) {
        if (th.ticks.length) th.segs = [{ st: "other", t0: th.ticks[0].t, t1: th.ticks[th.ticks.length - 1].t, detail: "runtime thread (not instrumented)" }];
        continue;
      }
      for (const [id, hd] of th.holds) th.holdSegs.push({ m: mName(id), t0: hd.t0, t1: end, line: hd.line, open: true });
      if (th.cur) {
        const c = { ...th.cur, t1: end, open: true };
        th.segs.push(c);
        if (trace.reason === "timeout") stuck.push({ th, seg: c });
        else if (th.tid !== 0 && mainEnd != null) th.killed = true;
        th.cur = null;
      }
    }

    // deadlock: follow "thread waits for mutex held by thread" edges
    let cycle = null;
    if (trace.reason === "timeout") {
      const waits = new Map();
      for (const { th, seg } of stuck) if (seg.mutex != null && holder.has(seg.mutex)) waits.set(th.tid, holder.get(seg.mutex));
      for (const start of waits.keys()) {
        const seen = [start];
        let cur = waits.get(start);
        while (cur != null && !seen.includes(cur)) { seen.push(cur); cur = waits.get(cur); }
        if (cur === start) { cycle = seen.map((t) => threads.get(t).name); break; }
      }
    }

    const spawned = evs.some((e) => e.k === K.SPAWN);
    const lastActivity = evs.filter((e) => e.k !== K.ALLOC && e.k !== K.FREE).reduce((m, e) => Math.max(m, e.t), 0);
    // a timed-out run is mostly "waiting forever": zoom the view to where things happened
    const view = trace.reason === "timeout" && lastActivity > 0 ? Math.min(end, Math.max(lastActivity * 1.25, lastActivity + 1000)) : end;
    const lanes = [...threads.values()].filter((t) => (!t.anon || !spawned) && (!t.anon || t.ticks.length)).sort((a, b) => (a.anon - b.anon) || a.tid - b.tid);
    return { end, view, lanes, log, stuck, cycle, reason: trace.reason, dropped: trace.dropped, heap: { allocs, frees, bytes, peak, liveCount: live.size, liveBytes, live: [...live.values()] }, mainEnd };
  }

  /* ---------------------------------------------------------- views */
  const ST_LABEL = { run: "running", block: "blocked", sleep: "sleeping", ready: "spawned, not yet running", other: "runtime activity" };

  function headline(m, resp) {
    if (m.reason === "timeout") {
      const who = m.stuck.map(({ th, seg }) => `<b>${esc(th.name)}</b> at line ${seg.line ?? "?"} (${esc(seg.detail || ST_LABEL[seg.st])})`).join("; ");
      return `<div class="banner amber"><b>${m.cycle ? "Deadlock." : "Never finished."}</b> The program was stopped after ${fmtT(m.end)}. Still waiting: ${who || "unknown"}.${m.cycle ? ` Cycle: ${m.cycle.map(esc).join(" → ")} → ${esc(m.cycle[0])}.` : ""}</div>`;
    }
    if (m.reason === "panic" || resp.exit_code === 101) return `<div class="banner">Panicked after ${fmtT(m.end)}. See the output panel for the message and line.</div>`;
    const killed = m.lanes.filter((t) => t.killed);
    const nThreads = m.lanes.filter((t) => !t.anon).length;
    const waits = m.log.filter(([e]) => e.k === K.LOCK_WAIT || e.k === K.RECV_WAIT || e.k === K.JOIN_WAIT).length;
    return `<div class="trace-sum"><span>✓ Exited in <b>${fmtT(m.end)}</b></span><span><b>${nThreads}</b> thread${nThreads === 1 ? "" : "s"}</span><span><b>${waits}</b> wait${waits === 1 ? "" : "s"}</span><span><b>${m.heap.allocs}</b> allocations</span>${killed.length ? `<span class="warn-t">${killed.map((t) => esc(t.name)).join(", ")} still running when main returned</span>` : ""}</div>`;
  }

  function traceHTML(resp) {
    if (!resp) return "";
    if (resp.loading) return `<div class="empty"><div><div class="ic spin">${ICON.spark}</div><h3>Compiling and running…</h3><p>${Runner.playground ? "On the Rust Playground. This takes a couple of seconds." : "The first run after starting the runner can take a few seconds."}</p></div></div>`;
    if (resp.netError) return `<div class="empty"><div><h3>${Runner.status === "token" ? "Session token needed" : Runner.playground ? "Couldn't run it on the Playground" : "Couldn't reach the runner"}</h3><p>${esc(resp.netError)}</p><button class="btn sm" data-runner-setup>Choose where code runs</button></div></div>`;
    if (resp.error && !resp.compile_ok && !resp.diagnostics?.length) return `<div class="empty"><div><h3>Build failed</h3><p><code>${esc(resp.error)}</code></p></div></div>`;
    if (!resp.compile_ok) {
      const errs = resp.diagnostics.filter((d) => d.level === "error");
      return `<div class="empty"><div><div class="ic">${ICON.spark}</div><h3>rustc rejected it: nothing ran</h3><p>${errs.map((d) => `<code>${esc(d.code || "error")}</code> ${esc(d.message)}`).join("<br>")}</p><p class="small">This is the real compiler output, shown in the output panel below.</p></div></div>`;
    }
    if (!resp.trace) {
      const pg = resp.backend === "playground";
      const verdict = !resp.compile_ok ? "" : resp.timed_out ? `<div class="banner amber"><b>Never finished.</b> The program was stopped after ${resp.run_ms} ms: a deadlock, or a wait that never ends.</div>` : resp.exit_code === 101 ? `<div class="banner">Panicked. See the output panel for the message and line.</div>` : resp.exit_code === 0 ? `<div class="trace-sum"><span>✓ Exited 0</span></div>` : "";
      return `<div class="empty"><div>${verdict}<h3>${pg ? "Real run, no trace" : "Ran without a trace"}</h3><p>${esc(resp.instrument_note || "The runner couldn't record this program.")}</p><p class="small">The real output is in the output panel below.</p>${pg ? `<button class="btn sm" data-runner-setup>Run on this computer</button>` : ""}</div></div>`;
    }
    const m = buildModel(resp.trace);
    const zoomed = m.view < m.end;
    const pct = (t) => Math.min(100, (t / m.view) * 100);
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => `<span style="left:${f * 100}%">${f === 1 && zoomed ? `… ${fmtT(m.end)}` : fmtT(f * m.view)}</span>`).join("");
    const lanes = m.lanes.map((th) => {
      const segs = th.segs.map((s) => {
        const w = Math.max(0.35, pct(s.t1) - pct(s.t0));
        const tip = `${th.name}: ${s.detail || ST_LABEL[s.st] || s.st}${s.line ? ` (line ${s.line})` : ""}\n${fmtT(s.t0)} → ${fmtT(s.t1)} · ${fmtT(s.t1 - s.t0)}${s.open ? " · still in this state at the end" : ""}`;
        return `<i class="seg tseg-${s.st}${s.open && m.reason === "timeout" ? " open" : ""}" style="left:${pct(s.t0)}%;width:${w}%" title="${esc(tip)}" ${s.line ? `data-line="${s.line}"` : ""}></i>`;
      }).join("");
      const holds = th.holdSegs.map((h) => `<i class="hold" style="left:${pct(h.t0)}%;width:${Math.max(0.35, pct(h.t1) - pct(h.t0))}%" title="${esc(`${th.name} holds ${h.m} (locked at line ${h.line})${h.open ? ", never released" : ""}`)}" data-line="${h.line}">${esc(h.m)}</i>`).join("");
      const tk = th.ticks.slice(0, 400).map((k) => `<b class="tick ${k.kind}" style="left:${pct(k.t)}%" title="${k.kind === "a" ? "alloc" : "free"} ${fmtB(k.size)} at ${fmtT(k.t)}"></b>`).join("");
      const kill = th.killed ? `<i class="seg tseg-killed" style="left:${pct(m.mainEnd)}%;width:${Math.max(0.6, 100 - pct(m.mainEnd))}%" title="${esc(th.name)} was still running when main returned and the process exited"></i>` : "";
      return `<div class="tlane-l${th.anon ? " anon" : ""}">${esc(th.name)}${th.panicked ? ' <span style="color:var(--red)">panicked</span>' : ""}</div>
        <div class="tlane${th.anon ? " anon" : ""}">${segs}${kill}<div class="holds">${holds}</div><div class="ticks">${tk}</div></div>`;
    }).join("");
    const legend = [["run", "running"], ["block", "blocked (lock, join, recv)"], ["sleep", "sleeping"], ["ready", "spawned, not yet running"], ["killed", "cut off at exit"]]
      .map(([k, l]) => `<span><i class="seg tseg-${k}"></i>${l}</span>`).join("") + `<span><i class="hold-sw"></i>holding a mutex</span><span><b class="tick a sw"></b>alloc <b class="tick f sw"></b>free</span>`;
    const h = m.heap;
    const leakNote = h.liveCount ? `<b>${h.liveCount}</b> allocation${h.liveCount === 1 ? "" : "s"} (${fmtB(h.liveBytes)}) still live at the end <span class="small">(sizes: ${h.live.slice(0, 8).map((l) => fmtB(l.size)).join(", ")}${h.live.length > 8 ? ", …" : ""}). Includes runtime buffers, such as stdout's.</span>` : "Every allocation was freed.";
    const rows = m.log.slice(0, 300).map(([e, text]) => {
      const th = m.lanes.find((t) => t.tid === e.tid);
      return `<tr ${e.line ? `data-line="${e.line}"` : ""}><td>${fmtT(e.t)}</td><td>${esc(th ? th.name : "?")}</td><td>${esc(text)}</td><td>${e.line ? `L${e.line}` : ""}</td></tr>`;
    }).join("");
    return `<div class="trace">
      ${headline(m, resp)}
      ${resp.instrument_note ? `<div class="banner amber">${esc(resp.instrument_note)}</div>` : ""}
      <div class="tgrid">
        <div></div><div class="taxis">${ticks}</div>
        ${lanes}
      </div>
      <div class="legend">${legend}</div>
      ${zoomed ? `<p class="small" style="margin:8px 0 0">Zoomed to the first ${fmtT(m.view)}, where the activity is. The pulsing bars stay in that state until the runner stopped the program at ${fmtT(m.end)}.</p>` : ""}
      <h4>Heap (real allocator events)</h4>
      <div class="heap-sum"><span><b>${h.allocs}</b> allocs</span><span><b>${h.frees}</b> frees</span><span><b>${fmtB(h.bytes)}</b> allocated in total</span><span>peak <b>${fmtB(h.peak)}</b> live</span></div>
      <p class="small" style="margin:6px 0 0">${leakNote}</p>
      <h4>Events <span class="small">click a row to highlight its line</span></h4>
      ${rows ? `<table class="evlog"><tbody>${rows}</tbody></table>` : `<p class="small">No thread, lock or channel events. This program only touched the heap.</p>`}
      <p class="small" style="margin-top:14px">Recorded by <code>rustfn-rt</code>: <code>std::thread</code> and <code>std::sync</code> are swapped for traced versions without moving any line. Async tasks aren't traced yet; tokio worker threads show up as runtime lanes. ${m.dropped ? `${m.dropped} events were dropped (buffer full).` : ""}</p>
    </div>`;
  }

  function bindTrace(root, onLine) {
    root.querySelectorAll(".trace [data-line]").forEach((el) => el.addEventListener("click", () => onLine(Number(el.dataset.line))));
  }

  function consoleHTML(resp, diag) {
    if (!resp) return { html: "", status: ["READY", ""] };
    const where = resp.backend === "playground" || (resp.loading && Runner.playground) ? " · Rust Playground" : "";
    if (resp.loading) return { html: `<span class="cmd">$ cargo run   # real · ${esc(Runner.info?.rustc || "")}${where}</span>\n<span class="cmd">   Compiling rustfn v0.1.0 …</span>`, status: ["RUNNING", "run"] };
    if (resp.netError) return { html: `<span class="d-err">${Runner.playground ? "couldn't run" : "runner unreachable"}</span>: ${esc(resp.netError)}`, status: ["OFFLINE", "err"] };
    let html = `<span class="cmd">$ cargo run   # real · ${esc(Runner.info?.rustc || "")}${where}</span>\n<span class="cmd">   Compiling rustfn v0.1.0</span>\n`;
    for (const d of resp.diagnostics || []) html += diag(d.rendered) + "\n\n";
    if (!resp.compile_ok) {
      const n = (resp.diagnostics || []).filter((d) => d.level === "error").length;
      html += `<span class="d-err">error</span>: could not compile \`rustfn\` (bin "rustfn") due to ${n} previous error${n === 1 ? "" : "s"}\n`;
      if (resp.error) html += esc(resp.error) + "\n";
      return { html, status: ["COMPILE ERROR", "err"] };
    }
    html += `<span class="cmd">    Finished in ${resp.check_ms + resp.build_ms} ms · Running \`target/debug/rustfn\`${resp.instrumented ? " (traced)" : ""}</span>\n`;
    if (resp.stdout) html += `<span class="o">${esc(resp.stdout.replace(/\n$/, ""))}</span>\n`;
    if (resp.stderr) html += `<span class="${resp.exit_code === 101 ? "d-err" : "cmd"}">${esc(resp.stderr.replace(/\n$/, ""))}</span>\n`;
    if (resp.timed_out) html += `\n<span class="d-hang">⏳ stopped after ${resp.run_ms} ms: the program didn't finish (deadlock or a wait that never ends).${resp.backend === "playground" ? " The runner on your computer shows which thread waits on what." : " See the Real trace tab."}</span>\n`;
    if (resp.error) html += `<span class="d-err">${esc(resp.error)}</span>\n`;
    const status = resp.timed_out ? ["TIMED OUT", "warn"] : resp.exit_code === 0 ? [`EXITED 0 · ${resp.run_ms} ms`, "ok"] : resp.exit_code === 101 ? ["PANICKED · exit 101", "err"] : [`EXIT ${resp.exit_code ?? "?"}`, "err"];
    return { html, status };
  }

  window.RFRunner = Runner;
  window.RFTrace = { buildModel, traceHTML, bindTrace, consoleHTML, fmtT };
  Runner.check();
})();
