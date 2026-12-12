/*
 * Lab registry and a tiny DSL for writing lab steps.
 *
 *   v(name, type, state, display?, to?)   a variable in a stack frame
 *   f(fnName, vars, {st, l}?)             a stack frame / thread / task
 *   hp(id, type, value, meta?, state?, to?) a heap allocation
 *   S(line, frames, heap, {o, n, time}?)  one step (a full snapshot)
 *
 * Variable states:  own rc ref mut val moved dropped end uninit bad
 * Frame states:     run block wait sleep ready done killed pending
 * Heap states:      live freed leak zombie
 * `to` targets:     "h1" (heap id), "@name" / "@frame.name" (a variable),
 *                   prefix "~" for a weak edge, space-separate several.
 */
window.RF = {
  categories: [],
  labs: [],
  category(id, title, blurb, icon) { this.categories.push({ id, title, blurb, icon }); },
  // Frames are drawn in array order: innermost call first, main last. Some labs list a callee
  // after main; put those above it. Frames that aren't calls made by main keep their place:
  // the runtime that calls main, static memory, and futures main holds or polls.
  NOT_A_CALL: /runtime|static memory|future|^fut\b|, moved$/,
  lab(def) {
    if (!def.kind) for (const v of def.variants || []) for (const s of v.steps || []) {
      const mi = s.f.findIndex((fr) => fr.fn === "main");
      if (mi < 0 || mi === s.f.length - 1) continue;
      const after = s.f.slice(mi + 1);
      const calls = after.filter((fr) => !this.NOT_A_CALL.test(fr.fn));
      if (!calls.length) continue;
      s.f = [...s.f.slice(0, mi), ...calls, s.f[mi], ...after.filter((fr) => this.NOT_A_CALL.test(fr.fn))];
    }
    this.labs.push(def);
  },
  byId(id) { return this.labs.find((l) => l.id === id); },
  labsIn(cat) { return this.labs.filter((l) => l.cat === cat); },

  // learning paths: { id, title, icon, level, blurb, labs: [lab ids in order] }
  paths: [],
  path(def) { this.paths.push(def); },
  pathById(id) { return this.paths.find((p) => p.id === id); },

  // challenges: { id, track, title, level: easy|medium|hard, lab?, prompt (HTML), starter, solution,
  //               expect: { stdout }, rules?: [{ forbid|require: regex source, msg }], noWarnings?, hints: [] }
  tracks: [],
  challenges: [],
  track(id, title, blurb) { this.tracks.push({ id, title, blurb }); },
  challenge(def) { this.challenges.push(def); },
  challengeById(id) { return this.challenges.find((c) => c.id === id); },
};

const v = (n, t, s, val, to) => ({ n, t, s, val, to });
const f = (fn, vars, o = {}) => ({ fn, vars, ...o });
const hp = (id, t, val, m, s = "live", to) => ({ id, t, val, m, s, to });
const S = (l, f, h, x = {}) => ({ l, f, h: h || [], ...x });
