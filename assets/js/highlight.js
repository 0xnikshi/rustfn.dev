/* Tiny Rust syntax highlighter. Returns one HTML string per source line. */
(function () {
  const KW = new Set(("as async await break const continue crate dyn else enum extern false fn for if impl in let loop " +
    "match mod move mut pub ref return self Self static struct super trait true type unsafe use where while").split(" "));
  const PRIM = new Set("i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str".split(" "));

  const RULES = [
    ["com", /\/\/[^\n]*/y],
    ["com", /\/\*[\s\S]*?\*\//y],
    ["str", /b?"(?:\\.|[^"\\])*"/y],
    ["str", /b?'(?:\\.|[^'\\])'/y],
    ["life", /'[A-Za-z_]\w*/y],
    ["attr", /#!?\[[^\]]*\]/y],
    ["num", /\b\d[\d_]*(?:\.\d[\d_]*)?(?:[iu](?:8|16|32|64|128|size)|f32|f64)?\b/y],
    ["mac", /\b[a-z_]\w*!/y],
    ["word", /\b[A-Za-z_]\w*/y],
    ["ws", /\s+/y],
    ["p", /./y],
  ];

  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function tokenize(src) {
    const out = [];
    let i = 0;
    while (i < src.length) {
      let matched = false;
      for (const [kind, re] of RULES) {
        re.lastIndex = i;
        const m = re.exec(src);
        if (m && m[0].length) {
          let k = kind;
          const text = m[0];
          if (kind === "word") {
            if (KW.has(text)) k = "kw";
            else if (PRIM.has(text) || /^[A-Z]/.test(text)) k = "ty";
            else {
              // function call / definition
              const rest = src.slice(i + text.length);
              k = /^\s*(::<[^>]*>)?\(/.test(rest) ? "fn" : "id";
            }
          }
          out.push([k, text]);
          i += text.length;
          matched = true;
          break;
        }
      }
      if (!matched) { out.push(["p", src[i]]); i++; }
    }
    return out;
  }

  function highlight(src) {
    const lines = [""];
    for (const [k, text] of tokenize(src)) {
      const parts = text.split("\n");
      parts.forEach((part, idx) => {
        if (idx > 0) lines.push("");
        if (!part) return;
        const e = esc(part);
        lines[lines.length - 1] += (k === "id" || k === "p" || k === "ws") ? e : `<span class="t-${k}">${e}</span>`;
      });
    }
    return lines;
  }

  window.highlightRust = highlight;
})();
