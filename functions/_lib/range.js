// R404: HTTP Range parsing for the audio function (Cloudflare Pages ignores Range on static files; Safari needs 206).
// parseRange(header, size) -> {kind: "none"} (serve the whole file), {kind: "unsatisfiable"} (416),
// or {kind: "range", start, end} with end inclusive. Several ranges, other units and malformed headers: "none" (RFC 9110 lets a server ignore them).
export function parseRange(header, size) {
  if (header == null) return { kind: "none" };
  const m = /^\s*bytes\s*=\s*(\d*)\s*-\s*(\d*)\s*$/i.exec(String(header));
  if (!m) return { kind: "none" };
  const [, a, b] = m;
  if (a === "" && b === "") return { kind: "none" };
  if (a === "") {                       // bytes=-n : the last n bytes
    const n = Number(b);
    if (n === 0 || size === 0) return { kind: "unsatisfiable" };
    return { kind: "range", start: Math.max(0, size - n), end: size - 1 };
  }
  const start = Number(a);
  const end = b === "" ? size - 1 : Number(b);
  if (b !== "" && end < start) return { kind: "none" };
  if (start >= size) return { kind: "unsatisfiable" };
  return { kind: "range", start, end: Math.min(end, size - 1) };
}

// If-Range holds an ETag or a date; the range is honoured only when it still names this version of the file.
export function ifRangeHolds(ifRange, etag, lastModified) {
  if (!ifRange) return true;
  const v = ifRange.trim();
  if (v.startsWith('"')) return etag != null && !etag.startsWith("W/") && v === etag;
  return lastModified != null && v === lastModified;
}
