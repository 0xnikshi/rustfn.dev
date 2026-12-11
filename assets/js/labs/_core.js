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
  lab(def) { this.labs.push(def); },
  byId(id) { return this.labs.find((l) => l.id === id); },
  labsIn(cat) { return this.labs.filter((l) => l.cat === cat); },
};

const v = (n, t, s, val, to) => ({ n, t, s, val, to });
const f = (fn, vars, o = {}) => ({ fn, vars, ...o });
const hp = (id, t, val, m, s = "live", to) => ({ id, t, val, m, s, to });
const S = (l, f, h, x = {}) => ({ l, f, h: h || [], ...x });
