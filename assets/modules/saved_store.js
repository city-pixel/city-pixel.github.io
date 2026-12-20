// Shared by the header and the two editors. Only an access error blocks a save.
export const KEY = "ambler.saved";
export const valid = id => typeof id === "string" && /^[\w-]{1,128}$/.test(id);
export const unique = ids => [...new Set(ids)];

export function read(storage) {
  let raw;
  try { raw = (storage ?? localStorage).getItem(KEY); }
  catch { return {ids: [], state: "blocked"}; }
  try {
    const ids = JSON.parse(raw ?? "[]");
    if (Array.isArray(ids)) return {ids: unique(ids.filter(valid)), state: "ok"};
  } catch { /* The next explicit edit replaces malformed data. */ }
  return {ids: [], state: "corrupt"};
}

export function change(edit, storage) {
  const current = read(storage);
  if (current.state === "blocked") return current;
  const ids = edit(current.ids);
  try { (storage ?? localStorage).setItem(KEY, JSON.stringify(ids)); }
  catch { return {ids, state: "blocked"}; }
  if (typeof document !== "undefined") refreshMark();
  return {ids, state: "ok"};
}

function refreshMark() {
  const mark = document.querySelector(".top .saved-mark");
  if (!mark) return;
  const count = read().ids.length;
  mark.hidden = !count;
  mark.querySelector("b").textContent = count;
  mark.setAttribute("aria-label", document.documentElement.lang.startsWith("zh")
    ? `已收藏${count}个地点` : `Saved places, ${count}`);
}

if (typeof document !== "undefined") {
  refreshMark();
  for (const event of ["storage", "pageshow"]) window.addEventListener(event, refreshMark);
}
