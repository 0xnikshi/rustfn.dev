// usage: RUSTFN_TOKEN=<session token> node tools/check-challenges.js [challenge-file.js...] [--only substr] [--no-run] [-v]
//        node tools/check-challenges.js --playground [...]   grade through the public Rust Playground instead
// With no files, checks every challenge file.
// Validates challenge data, then runs each challenge's STARTER (must fail grading) and SOLUTION (must pass).
const fs = require("fs"), vm = require("vm"), http = require("http"), https = require("https"), path = require("path");
const ROOT = path.join(__dirname, "../assets/js/");
const ALL = ["fix.js", "concurrency.js", "implement.js"];
const TOKEN = process.env.RUSTFN_TOKEN;
const RUNNER = new URL(process.env.RUSTFN_RUNNER || "http://127.0.0.1:7171");

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
const flag = (k) => { const i = args.indexOf(k); if (i >= 0) { args.splice(i, 1); return true; } return false; };
const only = opt("--only"), noRun = flag("--no-run"), verbose = flag("-v"), viaPlayground = flag("--playground");
global.window = global;
for (const f of ["labs/_core.js", "challenges/_grade.js", "playground.js", "labs/basics.js", "labs/ownership.js", "labs/borrowing.js", "labs/traits.js", "labs/patterns.js", "labs/closures.js", "labs/smart.js", "labs/threads.js", "labs/async.js", "labs/hood.js", "labs/unsafe.js"])
  vm.runInThisContext(fs.readFileSync(ROOT + f, "utf8"), { filename: f });
for (const f of args.length ? args : ALL) vm.runInThisContext(fs.readFileSync(path.isAbsolute(f) ? f : ROOT + "challenges/" + f, "utf8"), { filename: f });
let problems = 0;
const bad = (w, m) => { problems++; console.log(`DATA  ${w}: ${m}`); };
const sel = RF.challenges.filter((c) => !only || c.id.includes(only));
const seen = new Set();
for (const c of sel) {
  const W = c.id;
  if (seen.has(c.id)) bad(W, "duplicate id"); seen.add(c.id);
  for (const k of ["id", "track", "title", "level", "prompt", "starter", "solution", "expect", "hints"]) if (c[k] == null) bad(W, `missing ${k}`);
  if (!RF.tracks.find((t) => t.id === c.track)) bad(W, `unknown track ${c.track}`);
  if (!["easy", "medium", "hard"].includes(c.level)) bad(W, `bad level ${c.level}`);
  if (c.lab && !RF.byId(c.lab)) bad(W, `unknown lab ${c.lab}`);
  if (!Array.isArray(c.hints) || c.hints.length < 1) bad(W, "needs at least one hint");
  if (!c.expect || typeof c.expect.stdout !== "string" || !c.expect.stdout.trim()) bad(W, "expect.stdout missing or empty");
  for (const r of c.rules || []) { try { new RegExp(r.forbid || r.require); } catch (e) { bad(W, `bad rule regex: ${e.message}`); } if (!r.msg) bad(W, "rule without msg"); }
}
console.log(`data: ${sel.length} challenges checked, ${problems} problems`);
if (noRun) process.exit(problems ? 1 : 0);
if (!TOKEN && !viaPlayground) { console.error("set RUSTFN_TOKEN to the session token printed by rustfn-runner (or pass --no-run)"); process.exit(2); }
const postPlayground = (code) => new Promise((res, rej) => {
  const q = RFPlayground.request(code), t0 = Date.now();
  const req = https.request(RFPlayground.API + "/execute", { method: "POST", headers: { "content-type": "application/json" } },
    (r) => { let d = ""; r.on("data", (x) => (d += x)); r.on("end", () => { try { res(RFPlayground.response(JSON.parse(d), code, { watchdog: q.watchdog, ms: Date.now() - t0 })); } catch (e) { rej(new Error(`${r.statusCode} ${d.slice(0, 200)}`)); } }); });
  req.on("error", rej); req.end(JSON.stringify(q.body));
});
const post = viaPlayground ? postPlayground : (code) => new Promise((res, rej) => {
  const req = http.request({ host: RUNNER.hostname, port: RUNNER.port, path: "/run", method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${TOKEN}` } },
    (r) => { let d = ""; r.on("data", (x) => (d += x)); r.on("end", () => (r.statusCode === 200 ? res(JSON.parse(d)) : rej(new Error(`${r.statusCode} ${d}`)))); });
  req.on("error", rej); req.end(JSON.stringify({ code }));
});
const show = (g) => g.checks.map((c) => `${c.ok === true ? "✓" : c.ok === false ? "✗" : "·"} ${c.label}${c.detail ? ` (${c.detail})` : ""}`).join("  ");
(async () => {
  let fails = 0;
  for (const c of sel) {
    const s = await post(c.starter), gs = RFGrade.grade(c, c.starter, s);
    const z = await post(c.solution), gz = RFGrade.grade(c, c.solution, z);
    const ok = !gs.passed && gz.passed;
    if (!ok) fails++;
    console.log(`${ok ? "OK  " : "FAIL"} ${c.id.padEnd(28)} starter: ${gs.passed ? "PASSES (should fail!)" : "fails"} | solution: ${gz.passed ? "passes" : "FAILS"}`);
    if (!ok || verbose) {
      console.log("   starter : " + show(gs));
      console.log("   solution: " + show(gz));
      for (const [name, r, g] of [["starter", s, gs], ["solution", z, gz]]) {
        if (!verbose && (name === "starter" ? !gs.passed : gz.passed)) continue;
        console.log(`   --- ${name} stdout: ${JSON.stringify(g.got)}  expected: ${JSON.stringify(g.want)}`);
        if (r.stderr) console.log(`   ${name} stderr: ${JSON.stringify(r.stderr.slice(0, 300))}`);
        for (const d of r.diagnostics) console.log(d.rendered.split("\n").slice(0, 14).map((x) => "   | " + x).join("\n"));
      }
    }
  }
  console.log(`run: ${fails} failing challenges`);
  process.exit(problems || fails ? 1 : 0);
})().catch((e) => { console.error("runner error:", e.message); process.exit(2); });
