// usage: node tools/audit-labs.js [--only substr] [--rule NAME] [-q]
// Checks the hand-written memory models (frames, variables, heap) for states that contradict
// Rust's rules: dangling pointers, double owners, aliased &mut, values used after a move, and
// heap blocks that come back after being freed. check-labs.js checks output and error codes;
// this checks the steps in between. A finding is a lead to review by hand, not always a bug.
// A variant can silence a rule it breaks on purpose with `audit: { skip: ["rule", ...] }`.
const fs = require("fs"), vm = require("vm"), path = require("path");
const LABS = path.join(__dirname, "../assets/js/labs/");
const ALL = ["basics.js", "ownership.js", "borrowing.js", "traits.js", "patterns.js", "closures.js", "smart.js", "threads.js", "async.js", "hood.js", "unsafe.js"];
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
const only = opt("--only"), onlyRule = opt("--rule"), quiet = args.includes("-q");
global.window = global;
vm.runInThisContext(fs.readFileSync(LABS + "_core.js", "utf8"));
for (const f of ALL) vm.runInThisContext(fs.readFileSync(LABS + f, "utf8"), { filename: f });

const LIVE = new Set(["own", "rc", "ref", "mut", "val"]);   // states that hold or point at something
const GONE = new Set(["moved", "dropped", "end", "uninit"]);
// Copy types: a value of one of these is copied, never moved
const COPY = /^(?:[iu](?:8|16|32|64|128|size)|f32|f64|bool|char|\(\)|&(?!mut\b)\S.*|\*(?:const|mut) .*)$/;

const findings = [];
const report = (rule, where, msg) => {
  if (onlyRule && rule !== onlyRule) return;
  findings.push({ rule, where, msg });
};

for (const lab of RF.labs) {
  if (only && !lab.id.includes(only)) continue;
  for (const v of lab.variants) {
    const skip = new Set((v.audit && v.audit.skip) || []);
    const R = (rule, where, msg) => { if (!skip.has(rule)) report(rule, where, msg); };
    const errKind = v.err ? v.err.kind : "ok";
    const rejected = errKind === "compile";          // the model may show what the compiler refuses
    const heapHist = new Map();                        // id -> last state seen
    const varHist = new Map();                         // key -> last state seen
    (v.steps || []).forEach((s, i) => {
      const W = `${lab.id}/${v.id} step ${i + 1} (line ${s.l})`;
      const lines = v.code.split("\n");
      // index variables the way the player resolves them
      const vars = [];
      const byKey = new Map();
      const seenFn = {};
      for (const fr of s.f) {
        const k = (seenFn[fr.fn] = (seenFn[fr.fn] || 0) + 1);
        const fnKey = k > 1 ? `${fr.fn}#${k}` : fr.fn;
        for (const x of fr.vars) {
          const key = `${fnKey}.${x.n}`;
          const rec = { x, fr, key, fnKey };
          vars.push(rec);
          if (!byKey.has(`${fr.fn}.${x.n}`)) byKey.set(`${fr.fn}.${x.n}`, rec);
        }
      }
      const heap = new Map(s.h.map((h) => [h.id, h]));
      const targets = (rec) => {
        const to = rec.x.to;
        if (!to) return [];
        return String(to).split(/\s+/).filter(Boolean).map((t) => {
          const weak = t.startsWith("~"); if (weak) t = t.slice(1);
          if (!t.startsWith("@")) return { kind: "heap", id: t, weak, node: heap.get(t) };
          let name = t.slice(1);
          if (!name.includes(".")) {
            const own = rec.fr.vars.find((y) => y.n === name && y !== rec.x);
            if (own) name = `${rec.fr.fn}.${name}`;
            else { const g = s.f.find((g) => g.vars.some((y) => y.n === name)); name = `${g ? g.fn : rec.fr.fn}.${name}`; }
          }
          return { kind: "var", id: name, weak, node: byKey.get(name) };
        });
      };

      // 1. dangling: a live pointer to freed memory or to a variable that is gone
      for (const rec of vars) {
        if (!LIVE.has(rec.x.s)) continue;
        for (const t of targets(rec)) {
          if (t.weak) continue;
          if (t.kind === "heap" && t.node && t.node.s === "freed")
            R("dangling", W, `${rec.key} (${rec.x.s}) points to freed heap ${t.id}${rejected ? " [compile variant: mark it bad?]" : ""}`);
          if (t.kind === "var" && t.node && GONE.has(t.node.x.s) && ["ref", "mut"].includes(rec.x.s))
            R("dangling", W, `${rec.key} (${rec.x.s}) borrows ${t.id}, which is ${t.node.x.s}${rejected ? " [compile variant: mark it bad?]" : ""}`);
        }
      }
      for (const h of s.h) {
        if (h.s === "freed" || !h.to) continue;
        for (let t of String(h.to).split(/\s+/)) {
          const weak = t.startsWith("~"); t = t.replace(/^~/, "");
          if (!weak && !t.startsWith("@") && heap.get(t) && heap.get(t).s === "freed")
            R("dangling", W, `heap ${h.id} (${h.s}) points to freed heap ${t}`);
        }
      }

      // 2. two owners: two variables in state "own" pointing at the same heap block
      const owners = new Map();
      for (const rec of vars) {
        if (rec.x.s !== "own") continue;
        for (const t of targets(rec)) if (t.kind === "heap" && !t.weak) {
          if (!owners.has(t.id)) owners.set(t.id, []);
          owners.get(t.id).push(rec.key);
        }
      }
      // a live heap block owns what it points to (a Vec's buffer owns its Strings), unless the
      // target is reference-counted, or the edge is weak
      for (const h of s.h) {
        if (h.s !== "live" || !h.to || /\[&|<&/.test(h.t)) continue;   // a buffer of references borrows
        for (const t of String(h.to).split(/\s+/)) {
          if (t.startsWith("~") || t.startsWith("@")) continue;
          const tgt = heap.get(t);
          if (!tgt || /^(Rc|Arc)/.test(tgt.t) || /strong/.test(tgt.m || "")) continue;
          if (!owners.has(t)) owners.set(t, []);
          owners.get(t).push(`heap ${h.id}`);
        }
      }
      if (!rejected) for (const [id, ks] of owners) if (ks.length > 1)
        R("two-owners", W, `heap ${id} owned by ${ks.join(" and ")}`);

      // 3. aliasing: a live &mut alongside another live borrow of the same place.
      // Only borrows count (owners marked "mut" are just lent out). A lock guard next to a & of
      // the lock is interior mutability, which is fine; two guards on one lock are not. In labs
      // where frames are a call stack, a callee's &mut next to its caller's is a reborrow.
      const isRef = (r) => /^&/.test(r.x.t || "");
      const isMutRef = (r) => /^&mut\b/.test(r.x.t || "");
      const isGuard = (r) => /(Guard|RefMut|Ref)</.test(r.x.t || "") || /Guard$/.test(r.x.t || "");
      const concurrent = lab.kind === "threads" || lab.kind === "async";
      const depth = (r) => s.f.indexOf(r.fr);
      if (!rejected) {
        const borrows = new Map();
        for (const rec of vars) {
          if (!["ref", "mut"].includes(rec.x.s) || !(isRef(rec) || isGuard(rec))) continue;
          for (const t of targets(rec)) {
            if (t.weak) continue;
            const id = `${t.kind}:${t.id}`;
            if (!borrows.has(id)) borrows.set(id, []);
            borrows.get(id).push(rec);
          }
        }
        for (const [id, rs] of borrows) {
          const clash = [];
          for (let a = 0; a < rs.length; a++) for (let b = a + 1; b < rs.length; b++) {
            const [x, y] = [rs[a], rs[b]];
            const exclusive = (r) => isMutRef(r) || (isGuard(r) && r.x.s === "mut");
            if (!exclusive(x) && !exclusive(y)) continue;
            if (isGuard(x) !== isGuard(y) && !isMutRef(x) && !isMutRef(y)) continue;  // guard + & to the lock
            if (!concurrent && isMutRef(x) && isMutRef(y) && x.fr !== y.fr) continue;   // reborrow into a callee
            clash.push(`${x.key} (${x.x.t}) and ${y.key} (${y.x.t})`);
          }
          if (clash.length) R("aliasing", W, `${id.replace(/^\w+:/, "")}: ${clash.join("; ")}`);
        }
      }

      // 7. a finished thread or task has dropped its locals: nothing in it still owns or borrows
      for (const fr of s.f) {
        // only threads and tasks: a returning call may still show the value it hands back,
        // and a "killed" frame is mid-unwind with its locals still there
        if (!concurrent || fr.st !== "done" || fr.fn === "main") continue;
        for (const x of fr.vars) if (["own", "rc", "ref", "mut"].includes(x.s) && x.to)
          R("finished-holds", W, `${fr.fn} is ${fr.st} but ${x.n} (${x.s}) still points to ${x.to}`);
      }
      // a frame that has returned is gone; main "done" with locals still live is the same problem
      if (i === v.steps.length - 1) for (const fr of s.f)
        if (fr.fn === "main" && fr.st === "done") for (const x of fr.vars) if (["own", "rc", "ref", "mut"].includes(x.s) && x.to)
          R("finished-holds", W, `main is done but ${x.n} (${x.s}) still points to ${x.to}`);

      // 8. Rc/Arc counts: "strong N" should match the rc pointers into the block
      for (const h of s.h) {
        const m = /strong[ =:]*(\d+)/.exec(`${h.m || ""} ${h.val || ""}`);
        if (!m || h.s === "freed") continue;
        let n = 0;
        const rcLike = (rec) => rec.x.s === "rc" || (rec.x.s === "bad" && /^(Rc|Arc)</.test(rec.x.t || ""));
        for (const rec of vars) if (rcLike(rec)) for (const t of targets(rec)) if (t.kind === "heap" && t.id === h.id && !t.weak) n++;
        for (const g of s.h) if (g.to && g.s !== "freed") for (const t of String(g.to).split(/\s+/)) if (t === h.id) n++;
        if (n && n !== +m[1]) R("rc-count", W, `heap ${h.id} says strong ${m[1]} but ${n} strong pointers lead to it`);
      }

      // 9. stack order: in a call-stack lab the callee is drawn first and main last
      if (!concurrent) {
        const mi = s.f.findIndex((fr) => fr.fn === "main");
        if (mi >= 0 && s.f.slice(mi + 1).some((fr) => !RF.NOT_A_CALL.test(fr.fn)))
          R("stack-order", W, `main is drawn above ${s.f.slice(mi + 1).map((fr) => fr.fn).join(", ")}, which it called`);
      }

      // 10. NLL: a borrow ends at its last use. A variable holding a borrow that no line the program
      // can still reach mentions should be shown as ended, not live.
      if (!concurrent && !rejected) {
        const rest = v.steps.slice(i);
        const lo = Math.min(...rest.map((x) => x.l)), hi = Math.max(...rest.map((x) => x.l));
        const reach = lines.slice(lo - 1, hi).join("\n");
        for (const rec of vars) {
          // Only main's locals: a callee's parameters live in lines the step range doesn't cover.
          // `&str` literals point at static memory, so showing them live is harmless.
          if (!rec.key.startsWith("main.") || /^&(\'static )?str$/.test(rec.x.t || "")) continue;
          if (!["ref", "mut"].includes(rec.x.s) || !/^(&|Option<&)/.test(rec.x.t || "")) continue;
          const n = rec.x.n;
          if (!/^[a-z_][a-z0-9_]*$/.test(n) || n === "self") continue;
          if (!new RegExp(`\\b${n}\\b`).test(reach))
            R("borrow-after-last-use", W, `${rec.key} (${rec.x.s}) is never used again from line ${s.l}, so its borrow has ended`);
        }
      }

      // 4. Copy types are never moved
      // (a field like "p.first" moves with its struct, and so do the locals of a moved future)
      for (const rec of vars) if (rec.x.s === "moved" && rec.x.t && COPY.test(rec.x.t.trim())
        && !rec.x.n.includes(".") && !["killed", "done"].includes(rec.fr.st))
        R("copy-moved", W, `${rec.key}: ${rec.x.t} is Copy but shown as moved`);

      // 5. heap blocks: freed then live again; live then gone without being freed
      for (const [id, prev] of heapHist) {
        const now = heap.get(id);
        if (prev === "freed" && now && now.s !== "freed")
          R("heap-revived", W, `heap ${id} was freed, now ${now.s}`);
      }
      if (i > 0) for (const [id, prev] of heapHist)
        if ((prev === "live" || prev === "zombie") && !heap.has(id))
          R("heap-vanished", W, `heap ${id} was ${prev} at step ${i}, gone now without being freed`);
      for (const h of s.h) heapHist.set(h.id, h.s);
      for (const id of [...heapHist.keys()]) if (!heap.has(id)) heapHist.delete(id);

      // 6. variables: dropped then used again. A jump back to an earlier line is a new loop
      // iteration (or a new call), where the same name is bound afresh.
      const prevLine = i > 0 ? v.steps[i - 1].l : 0;
      const newIteration = s.l < prevLine;
      const lineText = `${lines[s.l - 2] || ""}\n${lines[s.l - 1] || ""}`;  // a let may span two lines
      const rebinds = (n) => {
        const e = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return new RegExp(`\\blet\\b[^=]*\\b${e}\\b|(^|[^.\\w])${e}\\s*=[^=>]`).test(lineText);
      };
      for (const rec of vars) {
        if (newIteration) break;
        if (rebinds(rec.x.n)) continue;
        const prev = varHist.get(rec.key);
        if (prev === "dropped" && rec.x.s !== "dropped" && rec.x.s !== "uninit")
          R("var-revived", W, `${rec.key} was dropped, now ${rec.x.s}`);
        if (prev === "moved" && LIVE.has(rec.x.s) && rec.x.s !== "val" && !rejected)
          R("moved-then-live", W, `${rec.key} was moved, now ${rec.x.s} (needs a reassignment on this line)`);
      }
      varHist.clear();
      for (const rec of vars) varHist.set(rec.key, rec.x.s);
    });
  }
}

const by = {};
for (const f of findings) (by[f.rule] = by[f.rule] || []).push(f);
for (const [rule, fs_] of Object.entries(by)) {
  console.log(`\n== ${rule}: ${fs_.length}`);
  if (!quiet) for (const f of fs_) console.log(`  ${f.where}: ${f.msg}`);
}
const labsHit = new Set(findings.map((f) => f.where.split("/")[0]));
console.log(`\naudit: ${findings.length} findings in ${labsHit.size} labs`);
process.exit(findings.length ? 1 : 0);
