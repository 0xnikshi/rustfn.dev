/* Grades a runner response against a challenge. Pure: also used by the offline checker in Node. */
(function (root) {
  const strip = (code) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  const norm = (s) => (s || "").replace(/\r/g, "").split("\n").map((l) => l.replace(/\s+$/, "")).join("\n").trim();

  function grade(ch, code, resp) {
    const src = strip(code);
    const checks = [];
    const add = (id, label, ok, detail) => checks.push({ id, label, ok, detail });
    for (const r of ch.rules || []) {
      const re = new RegExp(r.forbid || r.require, "m");
      add("rule", r.msg, r.forbid ? !re.test(src) : re.test(src));
    }
    const compiled = !!(resp && resp.compile_ok);
    add("compile", "Compiles", resp ? compiled : null, resp && !compiled ? `${(resp.diagnostics || []).filter((d) => d.level === "error").length} error(s)` : "");
    const warns = compiled ? (resp.diagnostics || []).filter((d) => d.level === "warning").length : 0;
    if (ch.noWarnings) add("warn", "No compiler warnings", compiled ? warns === 0 : null, warns ? `${warns} warning(s)` : "");
    const ran = compiled && !resp.netError;
    add("finish", "Finishes without hanging", ran ? !resp.timed_out : null, ran && resp.timed_out ? `stopped after ${resp.run_ms} ms` : "");
    add("panic", "Exits cleanly (no panic)", ran && !resp.timed_out ? resp.exit_code === 0 : null, ran && resp.exit_code === 101 ? "panicked" : ran && resp.exit_code && !resp.timed_out ? `exit code ${resp.exit_code}` : "");
    const want = norm(ch.expect.stdout), got = norm(resp && resp.stdout);
    add("stdout", "Prints the expected output", ran && !resp.timed_out ? got === want : null, ran && got !== want ? "output differs" : "");
    return { checks, passed: checks.every((c) => c.ok === true), want, got };
  }
  root.RFGrade = { grade, norm };
})(typeof window !== "undefined" ? window : globalThis);
