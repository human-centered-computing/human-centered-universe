/* Visible-text pagination; only the reader's three recognized inline styles. */
(function exposeBookInline(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.HCUBookInline = api;
})(typeof window === "object" ? window : globalThis, function bookInline() {
  "use strict";

  function tokenize(source, compact = false) {
    const trimmed = String(source).trim();
    const normalized = compact ? trimmed : trimmed.replace(/\s+/g, " ");
    // Match complete runs in the original block. Unmatched or adjacent excess delimiters remain literal.
    const marks = new RegExp("(?<!\\*)\\*\\*([^*]+)\\*\\*(?!\\*)|(?<!\\*)\\*([^*]+)\\*(?!\\*)|(?<!\x60)\x60([^\x60]+)\x60(?!\x60)", "g");
    let visible = "", rawAt = 0;
    const spans = [];
    function append(text, tag) {
      if (!text) return;
      const start = visible.length;
      visible += text;
      spans.push({start, end:visible.length, tag});
    }
    for (const m of normalized.matchAll(marks)) {
      append(normalized.slice(rawAt, m.index), "");
      append(m[1] ?? m[2] ?? m[3], m[1] !== undefined ? "strong" : m[2] !== undefined ? "em" : "code");
      rawAt = m.index + m[0].length;
    }
    append(normalized.slice(rawAt), "");
    const starts = [], ends = [];
    if (compact) {
      let offset = 0;
      // Match the prior CJK code-point pagination, without counting syntax or injecting spaces.
      for (const point of visible) { starts.push(offset); offset += point.length; ends.push(offset); }
    } else {
      for (const m of visible.matchAll(/\S+/g)) { starts.push(m.index); ends.push(m.index + m[0].length); }
    }

    function slice(from, to = starts.length) {
      if (from >= to || from >= starts.length) return {text:"", runs:[]};
      const first = starts[from], last = ends[Math.min(to, ends.length) - 1];
      let low = 0, high = spans.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (spans[middle].end <= first) low = middle + 1;
        else high = middle;
      }
      const runs = [];
      for (let i = low; i < spans.length && spans[i].start < last; i++) {
        const {start, end, tag} = spans[i];
        runs.push({tag, text:visible.slice(Math.max(first, start), Math.min(last, end))});
      }
      return {text:visible.slice(first, last), runs};
    }

    return {count:starts.length, slice};
  }

  return {tokenize};
});
