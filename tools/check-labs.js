// usage: RUSTFN_TOKEN=<session token> node tools/check-labs.js [lab-file.js...] [--only substr] [--no-run] [-v]
//        node tools/check-labs.js --playground [...]   run through the public Rust Playground instead
// With no files, checks every lab file.
// Loads _core.js plus the given lab files, validates every lab's data, then runs each variant
// through the local rustfn-runner and compares against the lab's expectations.
const fs = require("fs"), vm = require("vm"), http = require("http"), https = require("https"), path = require("path");
const LABS = path.join(__dirname, "../assets/js/labs/");
const ALL = ["basics.js", "ownership.js", "borrowing.js", "traits.js", "patterns.js", "closures.js", "smart.js", "threads.js", "async.js", "hood.js", "unsafe.js"];
const TOKEN = process.env.RUSTFN_TOKEN;
const RUNNER = new URL(process.env.RUSTFN_RUNNER || "http://127.0.0.1:7171");

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
const flag = (k) => { const i = args.indexOf(k); if (i >= 0) { args.splice(i, 1); return true; } return false; };
const only = opt("--only"), noRun = flag("--no-run"), verbose = flag("-v"), viaPlayground = flag("--playground");
global.window = global;
vm.runInThisContext(fs.readFileSync(LABS + "_core.js", "utf8"));
vm.runInThisContext(fs.readFileSync(LABS + "../playground.js", "utf8"));
for (const f of args.length ? args : ALL) vm.runInThisContext(fs.readFileSync(path.isAbsolute(f) ? f : LABS + f, "utf8"), { filename: f });
// learning paths only make sense against the full set of labs
const allFiles = !args.length;
if (allFiles) vm.runInThisContext(fs.readFileSync(LABS + "paths.js", "utf8"), { filename: "paths.js" });

const VS = new Set("own rc ref mut val moved dropped end uninit bad".split(" "));
const FS = new Set("run block wait sleep ready done killed pending".split(" "));
const HS = new Set("live freed leak zombie".split(" "));
const ERRK = new Set("compile panic hang warn note".split(" "));
let problems = 0;
const bad = (where, msg) => { problems++; console.log(`DATA  ${where}: ${msg}`); };
const ids = new Set();
for (const l of RF.labs) {
  if (only && !l.id.includes(only)) continue;
  const W = l.id;
  if (ids.has(l.id)) bad(W, "duplicate lab id"); ids.add(l.id);
  for (const k of ["id", "cat", "title", "q", "opts", "why", "key", "explain", "variants"]) if (l[k] == null) bad(W, `missing ${k}`);
  if (!RF.categories.find((c) => c.id === l.cat)) bad(W, `unknown category ${l.cat}`);
  if (!Array.isArray(l.opts) || l.ans == null || l.ans < 0 || l.ans >= l.opts.length) bad(W, "ans out of range");
  if (l.kind && !["threads", "async"].includes(l.kind)) bad(W, `bad kind ${l.kind}`);
  for (const v of l.variants || []) {
    const VW = `${W}/${v.id}`;
    const nLines = v.code.split("\n").length;
    if (!v.steps || (!v.steps.length && !(v.err && v.err.kind === "compile"))) bad(VW, "no steps");
    if (v.err) {
      if (!ERRK.has(v.err.kind)) bad(VW, `bad err.kind ${v.err.kind}`);
      for (const ln of v.err.lines || []) if (ln < 1 || ln > nLines) bad(VW, `err line ${ln} outside 1..${nLines}`);
      if (!v.err.text) bad(VW, "err.text missing");
    }
    (v.steps || []).forEach((s, i) => {
      const SW = `${VW} step ${i + 1}`;
      if (!(s.l >= 1 && s.l <= nLines)) bad(SW, `line ${s.l} outside 1..${nLines}`);
      const heapIds = new Set(s.h.map((h) => h.id));
      const varNames = new Set(); const qual = new Set();
      for (const fr of s.f) {
        if (fr.st && !FS.has(fr.st)) bad(SW, `frame ${fr.fn} bad st ${fr.st}`);
        if (fr.l != null && !(fr.l >= 1 && fr.l <= nLines)) bad(SW, `frame ${fr.fn} line ${fr.l} out of range`);
        for (const x of fr.vars) { varNames.add(x.n); qual.add(`${fr.fn}.${x.n}`); if (!VS.has(x.s)) bad(SW, `var ${x.n} bad state ${x.s}`); }
      }
      const checkTo = (who, to) => {
        if (!to) return;
        for (let t of to.split(/\s+/)) {
          t = t.replace(/^~/, "");
          if (t.startsWith("@")) { const n = t.slice(1); if (!varNames.has(n) && !qual.has(n)) bad(SW, `${who} points to missing var ${t}`); }
          else if (!heapIds.has(t)) bad(SW, `${who} points to missing heap ${t}`);
        }
      };
      for (const fr of s.f) for (const x of fr.vars) checkTo(`var ${x.n}`, x.to);
      for (const h of s.h) { if (!HS.has(h.s)) bad(SW, `heap ${h.id} bad state ${h.s}`); checkTo(`heap ${h.id}`, h.to); }
    });
  }
}
if (allFiles && !only) {
  const pids = new Set();
  for (const p of RF.paths) {
    const W = "path " + p.id;
    if (pids.has(p.id)) bad(W, "duplicate path id"); pids.add(p.id);
    for (const k of ["id", "title", "blurb", "labs"]) if (p[k] == null) bad(W, `missing ${k}`);
    const seen = new Set();
    for (const id of p.labs || []) {
      if (!RF.byId(id)) bad(W, `unknown lab ${id}`);
      if (seen.has(id)) bad(W, `lab ${id} listed twice`); seen.add(id);
    }
  }
}
console.log(`data: ${RF.labs.filter((l) => !only || l.id.includes(only)).length} labs${allFiles && !only ? ` and ${RF.paths.length} paths` : ""} checked, ${problems} problems`);
if (noRun) process.exit(problems ? 1 : 0);

if (!TOKEN && !viaPlayground) { console.error("set RUSTFN_TOKEN to the session token printed by rustfn-runner (or pass --no-run)"); process.exit(2); }
const postPlayground = (body) => new Promise((res, rej) => {
  const { code } = JSON.parse(body), q = RFPlayground.request(code), t0 = Date.now();
  const req = https.request(RFPlayground.API + "/execute", { method: "POST", headers: { "content-type": "application/json" } },
    (r) => { let d = ""; r.on("data", (x) => (d += x)); r.on("end", () => { try { res(RFPlayground.response(JSON.parse(d), code, { watchdog: q.watchdog, ms: Date.now() - t0 })); } catch (e) { rej(new Error(`${r.statusCode} ${d.slice(0, 200)}`)); } }); });
  req.on("error", rej); req.end(JSON.stringify(q.body));
});
const post = viaPlayground ? postPlayground : (body) => new Promise((res, rej) => {
  const req = http.request({ host: RUNNER.hostname, port: RUNNER.port, path: "/run", method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${TOKEN}` } },
    (r) => { let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => (r.statusCode === 200 ? res(JSON.parse(d)) : rej(new Error(`${r.statusCode} ${d}`)))); });
  req.on("error", rej); req.end(body);
});
(async () => {
  let fails = 0;
  for (const l of RF.labs) for (const v of l.variants) {
    if (only && !l.id.includes(only)) continue;
    const r = await post(JSON.stringify({ code: v.code }));
    const kind = v.err ? v.err.kind : "ok";
    const expCodes = v.err ? [...v.err.text.matchAll(/(?:error|warning)\[(E\d+)\]/g)].map((m) => m[1]) : [];
    const gotCodes = r.diagnostics.map((d) => d.code).filter(Boolean);
    const expOut = v.steps.map((s) => s.o).filter(Boolean).join("\n");
    const gotOut = (r.stdout || "").trim();
    let verdict = "OK";
    if (kind === "compile") { if (r.compile_ok) verdict = "SHOULD-NOT-COMPILE"; else if (!expCodes.every((c) => gotCodes.includes(c))) verdict = "WRONG-CODES"; }
    else if (!r.compile_ok) verdict = "DOES-NOT-COMPILE";
    else if (kind === "panic" && r.exit_code !== 101) verdict = "NO-PANIC";
    else if (kind === "hang" && !r.timed_out) verdict = "NO-HANG";
    else if (kind === "warn" && !r.diagnostics.some((d) => d.level === "warning")) verdict = "NO-WARNING";
    else if (gotOut !== expOut) verdict = "OUTPUT-DIFF"; // panics and hangs too: what printed before must match
    if (verdict !== "OK") fails++;
    console.log(`${verdict.padEnd(19)} ${(l.id + "/" + v.id).padEnd(32)} kind=${kind.padEnd(7)} codes=${gotCodes.join(",") || "-"} exit=${r.exit_code} timeout=${r.timed_out}`);
    if (verdict !== "OK" || verbose) {
      console.log("   expected stdout:", JSON.stringify(expOut));
      console.log("   actual stdout:  ", JSON.stringify(gotOut));
      if (r.stderr) console.log("   stderr:", JSON.stringify(r.stderr.slice(0, 400)));
      for (const d of r.diagnostics) console.log("   ---\n" + d.rendered.split("\n").map((x) => "   " + x).join("\n"));
    }
  }
  console.log(`run: ${fails} failing variants`);
  process.exit(problems || fails ? 1 : 0);
})().catch((e) => { console.error("runner error:", e.message); process.exit(2); });
