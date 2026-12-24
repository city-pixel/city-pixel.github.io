// The Map page (R398). Pictures of every place on our own drawing of Boston; one panel says what you touched.
// The map is the whole window; what you can choose floats in one dock, and a place opens beside itself.
// The page's list is the data: names, hooks and links are read from it, so the page works without this file.
import { Drawing, points, trace, clamp, INK, LIMITS } from "./citymap_draw.js";

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const btn = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; };
const link = (cls, text, href) => { const a = el("a", cls, text); a.href = href; return a; };
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? "");

/** Which pictures fit: the best first, each above its place, or moved a little way off on a thin line. No two overlap. */
export function layout(items, { w, h, pad, size, reach, max, dots = [], blocks = [], taken = [], foot = 0, keep = new Map() }) {
  const out = new Map(), boxes = [...taken], lines = [], half = foot ? 20 : 0;
  const hit = (a, b, g) => a[0] < b[2] + g && a[2] > b[0] - g && a[1] < b[3] + g && a[3] > b[1] - g;
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const cross = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  const through = (a, b, box) => { for (let t = .15; t < 1; t += .17) { const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; if (x > box[0] && x < box[2] && y > box[1] && y < box[3]) return true; } return false; };
  for (const it of items) {
    if (out.size >= max) break;
    const { i, x, y, must } = it;
    if (x < pad.l - 4 || x > w - pad.r + 4 || y < pad.t - 4 || y > h - pad.b + 4) continue;
    const s = it.size || size, tries = [[0, -s / 2 - 9, 0]], old = keep.get(i);
    if (old) tries.unshift([old[0], old[1], -14]);
    for (const r of reach) for (let a = 0; a < 16; a++) tries.push([Math.cos(a * Math.PI / 8) * r * s, Math.sin(a * Math.PI / 8) * r * s, r * s * .55]);
    let best = null, cost = must ? 1e9 : 150;
    for (const [dx, dy, c0] of tries) {
      const cx = x + dx, cy = y + dy, b = [cx - s / 2 - half, cy - s / 2, cx + s / 2 + half, cy + s / 2 + foot];
      if (b[0] < pad.l + 6 || b[2] > w - pad.r - 6 || b[1] < pad.t + 6 || b[3] > h - pad.b - 6) continue;
      if (boxes.some((o) => hit(b, o, 7))) continue;
      const far = Math.hypot(dx, dy) > s * .8;
      if (far && (lines.some((l) => cross([x, y], [cx, cy], l[0], l[1])) || boxes.some((o) => through([x, y], [cx, cy], o)))) continue;
      if (lines.some((l) => through(l[0], l[1], b))) continue;
      let c = c0;
      for (const d of dots) if (d[0] > b[0] && d[0] < b[2] && d[1] > b[1] && d[1] < b[3]) c += 11;
      for (const l of blocks) if (hit(b, l, 2)) c += 55;
      if (c < cost) { cost = c; best = [dx, dy, b]; }
    }
    if (!best) continue;
    boxes.push(best[2]);
    if (Math.hypot(best[0], best[1]) > s * .8) lines.push([[x, y], [x + best[0], y + best[1]]]);
    out.set(i, [best[0], best[1], s]);
  }
  return out;
}

/** Crowded places that have no picture: groups of neighbours, the fullest first. Two count only when they all but touch. */
export function crowds(pts, reach) {
  const near = pts.map((p) => pts.filter((q) => Math.hypot(q[1] - p[1], q[2] - p[2]) <= reach)), left = new Set(pts), out = [];
  while (left.size) {
    let best = null, n = 1;
    pts.forEach((p, i) => { if (!left.has(p)) return; near[i] = near[i].filter((q) => left.has(q)); if (near[i].length > n) { n = near[i].length; best = near[i]; } });
    if (!best) break;
    if (n === 2 && Math.hypot(best[0][1] - best[1][1], best[0][2] - best[1][2]) > 13) { left.delete(best[0]); continue; }
    best.forEach((q) => left.delete(q));
    out.push({ ids: best.map((q) => q[0]), x: best.reduce((a, q) => a + q[1], 0) / n, y: best.reduce((a, q) => a + q[2], 0) / n });
  }
  return out;
}
/** Which numbers of a walk fit without touching: the open place, the first and the last always come first. */
export function spaced(pts, gap, open = -1) {
  const order = [...new Set([open, 0, pts.length - 1, ...pts.keys()])].filter((n) => n >= 0 && n < pts.length), out = [];
  for (const n of order) if (out.every((m) => Math.hypot(pts[m][0] - pts[n][0], pts[m][1] - pts[n][1]) >= gap)) out.push(n);
  return new Set(out);
}

/** The address: what is shown, what is open and where the map stands. `at` = latitude, longitude, metres across. */
export function readHash(hash) {
  const q = new URLSearchParams(hash.replace(/^#/, "")), at = (q.get("at") || "").split(",").map(Number), out = {};
  for (const k of ["walk", "lens", "kind", "year", "place", "story", "date", "photo"]) if (q.get(k) && /^[\w-]{1,60}$/.test(q.get(k))) out[k] = q.get(k);
  if (q.has("pictures")) out.mode = "pictures";
  if (q.has("walks")) out.mode = "walks"; if (q.has("lenses")) out.mode = "lenses"; if (q.has("kinds")) out.mode = "kinds";
  if (at.length === 3 && at.every(Number.isFinite) && at[2] > 0) {
    const [x, y] = toXY(at[0], at[1]);
    // The extract has a step in the southwest at 71.2 W, 42.34 N.
    if (x >= LIMITS[0] && x <= LIMITS[2] && y >= LIMITS[1] && y <= LIMITS[3]
        && (at[1] >= -71.2 || at[0] >= 42.34)) out.at = at;
  }
  return out;
}
export function writeHash(s) {
  const q = [];
  for (const k of ["walk", "lens", "kind", "year", "place", "story", "date", "photo"]) if (s[k]) q.push(`${k}=${encodeURIComponent(s[k])}`);
  if (!s.walk && !s.lens && !s.kind && !s.year && s.mode && s.mode !== "all") q.push(s.mode);
  if (s.at) q.push(`at=${s.at[0].toFixed(5)},${s.at[1].toFixed(5)},${Math.round(s.at[2])}`);
  return q.length ? "#" + q.join("&") : "";
}

/** Old pictures for a moment in time: the nearest in years, one a place, no picture twice, at most n. Ten years either way
 *  around the Revolution; further back only where pictures are few, and never much later than the year asked for. */
export function around(old, year, same = {}, n = 22) {
  const [back, on] = year < 1765 ? [35, 10] : year <= 1790 ? [10, 10] : year < 1850 ? [15, 12] : [8, 8], seen = new Set(), out = [], off = (r) => Math.max(r[0] - year, year - (r[7] || r[0]), 0) + (r[5] ? 20 : 0);
  for (const r of old.filter((o) => (o[7] || o[0]) >= year - back && o[0] <= year + on).sort((a, b) => off(a) - off(b))) {
    const f = same[r[2]] || r[2];
    if (seen.has(r[1]) || seen.has(f)) continue;
    seen.add(r[1]); seen.add(f); out.push(r);
    if (out.length === n) break;
  }
  return out;
}

const LON0 = -71.06, LAT0 = 42.355, KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KY = 110574;
const toXY = (lat, lon) => [(lon - LON0) * KX, (LAT0 - lat) * KY];
const toLL = (x, y) => [LAT0 - y / KY, LON0 + x / KX];

class CityMap {
  constructor(root, d, base) {
    this.root = root; this.d = d; this.T = d.ui; this.P = d.places;
    this.pre = root.dataset.aroot; this.stage = root.querySelector(".cm-stage"); this.card = root.querySelector(".cm-card"); this.dock = root.querySelector(".cm-dock"); this.panel = root.querySelector(".cm-rail");
    this.list = document.querySelector(".cm-list"); this.bar = document.querySelector("body > .top");
    this.box = root.querySelector(".cm-map"); this.listname = this.list.querySelector("h2").textContent;
    this.phone = matchMedia("(max-width: 799px)");
    this.by = new Map(this.P.map((p, i) => [p.i, i]));
    document.querySelectorAll(".cm-list li[data-i]").forEach((li) => {
      const p = this.P[this.by.get(li.dataset.i)], a = li.querySelector("a");
      if (p) Object.assign(p, { n: a.textContent, u: a.getAttribute("href"), h: li.querySelector("span")?.textContent || "" });
    });
    this.s = { mode: "all", place: null, pick: null, year: null, pairs: false };
    this.all = this.P.map((_, i) => i); this.pins = new Map(); this.heaps = new Map(); this.heaped = new Set(); this.off = new Map(); this.old = null; this.glow = 0;
    // a walk stands on the map as a picture too, at the middle of its line, until one is chosen
    this.ways = d.walks.map((w) => { const m = this.P[w.p[Math.floor(w.p.length / 2)]]; return this.P.push({ x: m.x, y: m.y, f: this.P[w.p[0]].f, n: w.t, walk: w.id }) - 1; });
    this.lines = d.walks.map((w) => w.r.map((r) => trace(new Path2D(), r)));
    this.pinbox = this.box.querySelector(".cm-pins");
    this.D = new Drawing(this.box, {
      data: `${this.pre}assets/citymap/`, labels: d.labels, waters: d.waters,
      onmove: () => this.place(), onstill: () => this.still(), ontap: (x, y) => this.tap(x, y),
    });
    this.D.under.push((c, D, px) => this.shore(c, D, px));
    this.D.over.push((c, D, px) => this.marks(c, D, px));
    this.controls();
    this.pads();
    const resize = () => { this.render(); this.D.settle(); };
    if (this.phone.addEventListener) this.phone.addEventListener("change", resize);
    else this.phone.addListener?.(resize);
    this.D.setBase(base);
    this.open(readHash(location.hash), false);
    this.lay();
    // Two things are steps for the Back button: an open card (1) and its story (2). Back closes the top one and the map stays as it is.
    this.level = history.state?.cm || 0; if (history.state?.cm == null) history.replaceState({ cm: 0 }, "");
    addEventListener("popstate", (e) => {
      const q = readHash(location.hash), at = e.state?.cm, was = this.level; this.level = at || 0;
      if (at == null || at >= was) return this.open(q, true);
      this.unread(true);
      const place = at === 1 && this.D.privateView ? this.privateCard : this.by.get(q.place);
      if (place == null) {
        if (this.s.place != null) this.shut();
      } else if (place !== this.s.place) {
        this.s.place = place; this.old = null; this.render(); this.lay();
        this.card.querySelector(".cm-main")?.focus({ preventScroll: true });
      }
      this.save();
    });
    addEventListener("hashchange", () => { if (location.hash !== this.wrote) this.open(readHash(location.hash), true); });
    this.list.hidden = true;
    root.classList.add("cm-on");
    document.body.classList.add("cm-active");
  }

  // ------------------------------------------------ what is shown
  get set() {
    const { mode, pick } = this.s, d = this.d;
    if (mode === "walks" && pick) return d.walks.find((w) => w.id === pick).p;
    if (mode === "lenses" && pick) return d.lenses.find((l) => l.id === pick).p;
    if (mode === "kinds" && pick) return this.all.filter((i) => this.P[i].k === pick);
    if (mode === "pictures") return this.visiblePictures || [];
    if (mode === "time") return this.s.pairs ? Object.keys(d.pairs).map(Number) : this.now.map((r) => r[1]);
    return this.all;
  }
  get now() {
    if (this._y !== this.s.year) { this._y = this.s.year; this._now = around(this.d.old, this.s.year, this.d.same); }
    return this._now;
  }
  get ordered() { return (this.s.mode === "walks" || this.s.mode === "lenses") && this.s.pick; }

  open(q, moved) {
    const s = this.s, d = this.d; this.me = this.nearby = this.old = null;
    s.pairs = false; s.place = q.place && this.by.has(q.place) ? this.by.get(q.place) : null; s.pick = null; s.year = null; s.mode = q.mode || "all";
    if (s.mode === "pictures") {
      s.place = null;
      this.loadPictures(q);
    } else if (q.walk && d.walks.some((w) => w.id === q.walk)) { s.mode = "walks"; s.pick = q.walk; }
    else if (q.lens && d.lenses.some((l) => l.id === q.lens)) { s.mode = "lenses"; s.pick = q.lens; }
    else if (q.kind && d.kinds.some((k) => k[0] === q.kind)) { s.mode = "kinds"; s.pick = q.kind; }
    else if (q.year) { s.mode = "time"; s.pairs = q.year === "pairs"; s.year = clamp(parseInt(q.year, 10) || 1775, 1630, 1975); }
    this.render();
    if (q.story && s.place != null) this.read(this.P[s.place].u, true); else this.unread(true);
    if (q.at) {
      const [x, y] = toXY(q.at[0], q.at[1]), k = Math.min(this.D.w, this.D.h) / q.at[2];
      this.publicView({ x, y, k }, moved ? undefined : 0);
    } else if (s.place != null) {
      const p = this.P[s.place]; this.publicView({ x: p.x, y: p.y, k: .32 }, moved ? undefined : 0);
    } else this.frame(moved ? undefined : 0);
  }
  save(push) {
    const { mode, pick, year, place, pairs } = this.s, D = this.D, at = toLL(D.cam.x, D.cam.y);
    const o = { mode, place: place == null ? "" : this.P[place].i, at: [...at, Math.min(D.w, D.h) / D.cam.k], story: this.reading ? "open" : "" };
    if (mode === "walks") o.walk = pick; if (mode === "lenses") o.lens = pick; if (mode === "kinds") o.kind = pick;
    if (mode === "pictures") {
      o.date = this.pictureDate;
      o.photo = this.P[place]?.current?.id;
    }
    if (mode === "time") o.year = pairs ? "pairs" : String(year);
    // A private camera can outlive the nearby panel (interrupted flight, pan, Back, Share).
    // Omit the selected place too. History only needs the overlay depth.
    if (D.privateView && !this.reading) this.privateCard = place;
    this.wrote = writeHash(D.privateView ? {} : o);
    if (push) this.level = push;
    if (push || location.hash !== this.wrote) history[push ? "pushState" : "replaceState"]({ cm: this.level }, "", this.wrote || location.pathname + location.search);
  }
  /** The card is gone: the step it made goes too, so the next Back leaves the map. */
  drop() { if (this.level === 1) history.back(); else this.save(); }
  // Only a completed move to a wholly public target can release the camera.
  // A cancelled RAF never runs this callback. Pans, zooms and card offsets don't qualify.
  publicView(target, ms) {
    this.D.fly(target, ms, () => {
      if (!this.D.privateView || this.nearby || this.s.place != null) return;
      this.D.privateView = false; this.privateCard = null;
      this.off.clear(); this.D.mute = null; this.offered = null;
      this.render();
    });
  }
  frame(ms) {
    const { mode, pick, pairs } = this.s; let set = this.set;
    if (mode === "time") { const o = this.d.oldtown; return this.publicView(pairs || this.s.year > 1800 ? this.home() : this.D.fitted(o, 6), ms); }
    if (!pick) return this.publicView(this.home(), ms);
    const far = (i) => this.P[i].y < -8500, near = set.filter((i) => !far(i));   // a lens that also reaches Concord opens on Boston
    if (near.length && near.length < set.length) set = near;
    const xs = set.map((i) => this.P[i].x), ys = set.map((i) => this.P[i].y);
    const f = this.D.fitted([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], this.phone.matches ? 34 : 70);
    this.publicView({ ...f, k: Math.min(f.k, .4) }, ms);
  }
  home() { return this.D.fitted([-5300, -3000, 4200, 6300], 4); }

  mode(m) {
    const was = this.s.pick; this.me = this.nearby = this.old = null; this.offered = null;
    Object.assign(this.s, { mode: m, pick: null, place: null, pairs: false, year: m === "time" ? 1775 : null });
    if (m === "pictures") this.loadPictures({});
    const held = this.held(); this.render(); this.frame(); this.drop();
    if (held && was) this.panel.querySelector(`[data-id="${was}"] button`)?.focus({ preventScroll: true });
  }
  choose(id) {
    const held = this.held(); this.s.pick = id; this.s.place = null; this.render(); this.frame(); this.drop(); this.panel.scrollTop = 0;
    if (held) this.panel.querySelector("h2, [aria-pressed=true]")?.focus({ preventScroll: true });
  }
  /** Is the keyboard in something about to be redrawn? Then it has to land somewhere sensible after. */
  held() { return this.panel.contains(document.activeElement) || this.byKey && this.pinbox.contains(document.activeElement); }
  at(year) { this.s.year = year; this.s.pairs = false; this.old = null; this.D.draw(true); this.lay(); this.moment(); clearTimeout(this.yt); this.yt = setTimeout(() => this.save(), 250); }
  pickPlace(i, old) {
    if (this.P[i].walk) return this.choose(this.P[i].walk);
    if (this.s.mode === "pictures" && !this.P[i].shots) this.s.mode = "all";
    const was = this.s.place, p = this.P[i]; if (was == null) {
      this.from = document.activeElement;
      this.filterIndex = this.s.mode === "pictures" ? [...this.panel.querySelectorAll("select")].indexOf(this.from) : -1;
    }
    const step = document.activeElement?.closest?.(".cm-step") ? document.activeElement.getAttribute("aria-label") : null;
    if (!step) this.folded = false; this.s.place = i; this.old = old || null; this.render();
    const D = this.D, ph = this.phone.matches;
    // The outer harbor islands lie east of the pan limit. Keep their real
    // positions on screen even when arriving from a close view of downtown.
    const k = p.shots ? this.pictureZoom(p.x, D.cam.k) : this.ordered ? Math.max(D.cam.k, .16) : D.cam.k;
    let x = D.sx(p.x), y = D.sy(p.y); const m = ph ? 44 : 60, free = ph ? 0 : this.card.offsetWidth + 70;
    const seen = x > m && x < D.w - m && y > D.pad.t + m && y < D.h - D.pad.b - (ph ? 20 : m) && (ph || x > free || x < D.w - free);
    if (!seen || k !== D.cam.k) {
      if (ph || k !== D.cam.k) D.fly({ x: p.x + (ph ? 0 : 190 / k), y: p.y - (ph ? 26 / k : 0), k });
      else D.fly({ x: D.cam.x + (x - clamp(x, m, D.w - free)) / k, y: D.cam.y + (y - clamp(y, D.pad.t + m, D.h - D.pad.b - m)) / k, k });
    } else { D.draw(true); this.lay(); }
    this.save(was == null && !this.level ? 1 : 0);
    this.say(p.n);
    if (this.byKey) ((step && [...this.card.querySelectorAll(".cm-step button")].find((b) => b.getAttribute("aria-label") === step && !b.disabled)) || this.card.querySelector("h2"))?.focus({ preventScroll: true });
  }
  close() { this.shut(); this.drop(); }
  shut() {
    this.unread(true); this.s.place = null; this.old = null; this.folded = false; this.render(); this.D.draw(true); this.lay();
    const filter = this.panel.querySelectorAll("select")[this.filterIndex];
    if (filter) filter.value = this.from.value;
    (!this.byKey ? this.box : this.from?.isConnected ? this.from : filter || this.panel.querySelector("h2, button") || this.box).focus({ preventScroll: true });
  }
  /** On a phone the card folds down to its handle and name, so the map is free while the place stays chosen. */
  fold(on) {
    this.folded = on; this.card.classList.toggle("cm-fold", on); const g = this.card.querySelector(".cm-grip"); g.setAttribute("aria-expanded", !on);
    this.card.scrollTop = 0; this.pads(); this.D.draw(true); this.lay();
  }
  /** The story itself, over the map. The map stays as it was, and closing (or Back) returns to exactly that view. */
  read(href, quiet) {
    if (this.reading) return;
    if (!quiet) this.save();
    if (typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) {
      location.assign(href);
      return;
    }
    const box = this.reading = el("dialog", "cm-story"), f = el("iframe"), x = btn("cm-x", "×", () => (this.level === 2 ? history.back() : this.unread()));
    box.setAttribute("aria-label", this.P[this.s.place].n); x.setAttribute("aria-label", this.T.back); x.title = this.T.back;
    f.title = this.P[this.s.place].n; f.src = href;
    f.addEventListener("load", () => {
      const d = f.contentDocument; if (!d) return;
      const c = d.createElement("style"); c.textContent = "body>.top,body>.foot,body>.skip{display:none!important}html{--top:0px!important}"; d.head.append(c);
      d.addEventListener("keydown", (e) => { if (e.key === "Escape" && !e.defaultPrevented) x.click(); });
      d.addEventListener("click", (e) => { const a = e.target.closest?.("a[href]"); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || a.getAttribute("href").startsWith("#")) return;
        if (!/\/stops\//.test(a.pathname)) { a.target ||= "_top"; return; }
        e.preventDefault();                    // another story: the map goes there too, and Back still returns to the map
        const path = (url) => new URL(url, location.href).pathname.replace(/\.html$/, "");
        const i = this.P.findIndex((p) => p.u && path(p.u) === path(a.href));
        if (i >= 0) { this.s.place = i; this.old = null; this.render(); const p = this.P[i]; this.D.fly({ x: p.x, y: p.y, k: Math.max(this.D.cam.k, .2) }); box.setAttribute("aria-label", f.title = p.n); }
        f.contentWindow.location.replace(a.href); this.save();
      }, true);
      box.classList.add("ready");
    });
    this.invoker = document.activeElement;
    box.addEventListener("cancel", (e) => { e.preventDefault(); x.click(); });
    box.append(x, f); this.stage.append(box); this.root.classList.add("cm-reading");
    box.showModal();
    if (!quiet) this.save(2);
    x.focus({ preventScroll: true });
  }
  unread(quiet) {
    if (!this.reading) return;
    this.reading.close(); this.reading.remove(); this.reading = null; this.root.classList.remove("cm-reading");
    if (!quiet) this.save();
    (this.card.contains(this.invoker) ? this.invoker : this.card.querySelector(".cm-main"))?.focus({ preventScroll: true });
  }

  // ------------------------------------------------ the map's marks
  shore(c, D, px) {
    const o = this.d.old1775, want = this.s.mode === "time" && !this.s.pairs ? (this.s.year <= 1800 ? 1 : 0) : 0;
    if (Math.abs(want - this.glow) > .01) {
      this.glow = D.still.matches ? want : this.glow + clamp(want - this.glow, -.06, .06);
      if (!this.gr) this.gr = requestAnimationFrame(() => { this.gr = 0; D.draw(); });
    }
    if (this.glow < .02) return;
    this.land ||= (() => { const p = new Path2D(); for (const g of o.l) for (const r of g) trace(p, r, 1, 0, true); return p; })();
    this.sea ||= (() => { const p = new Path2D(), [a, b, e, f] = o.b; p.rect(a, b, e - a, f - b); for (const g of o.l) for (const r of g) trace(p, r, 1, 0, true); return p; })();
    const old = clamp((this.glow - .35) / .65, 0, 1), [a, b, e, f] = o.b;
    c.save(); c.beginPath(); c.rect(a, b, e - a, f - b); c.clip();          // the survey says nothing outside its sheet
    c.globalAlpha = old * .86; c.fillStyle = INK.water; c.fill(this.sea, "evenodd");
    c.globalAlpha = old; c.strokeStyle = "rgba(31,78,95,.45)"; c.lineWidth = px; c.setLineDash([5 * px, 5 * px]); c.strokeRect(a, b, e - a, f - b); c.setLineDash([]);
    c.globalAlpha = clamp(this.glow * 1.4, 0, 1); c.strokeStyle = INK.fill; c.lineWidth = 2.2 * px; c.lineJoin = "round"; c.stroke(this.land);
    c.restore(); c.globalAlpha = 1;
    if (old > .6 && D.cam.k > .13) {
      c.setTransform(D.d, 0, 0, D.d, 0, 0); c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
      for (const m of this.d.made) {
        const x = D.sx(m[1]), y = D.sy(m[2]);
        c.font = 'italic 600 13px ui-serif, "New York", Georgia, serif'; c.strokeStyle = "rgba(246,241,233,.9)"; c.lineWidth = 4; c.strokeText(m[0], x, y); c.fillStyle = "#7a5810"; c.fillText(m[0], x, y);
      }
    }
  }
  marks(c, D, px) {
    const s = this.s, set = this.set, inSet = new Set(set), k = D.cam.k, P = this.P;
    if (s.mode === "walks") {
      this.d.walks.forEach((w, n) => {
        const on = s.pick === w.id, some = !!s.pick;
        c.lineJoin = c.lineCap = "round";
        for (const p of this.lines[n]) {
          if (on || !some) { c.strokeStyle = "#fff"; c.lineWidth = (on ? 7.5 : 5.5) * px; c.stroke(p); }
          c.strokeStyle = on || !some ? INK.route : "rgba(156,61,42,.22)"; c.lineWidth = (on ? 4 : some ? 2 : 3) * px;
          if (on && this.drawnLine < 1) { c.setLineDash([w.len * this.drawnLine, w.len * 2]); c.stroke(p); c.setLineDash([]); } else c.stroke(p);
        }
      });
    }
    c.setTransform(D.d, 0, 0, D.d, 0, 0);
    const visible = (x, y) => x >= -16 && y >= -16 && x <= D.w + 16 && y <= D.h + 16;
    const dot = (i, r, ink, ring) => {
      const x = D.sx(P[i].x), y = D.sy(P[i].y);
      if (!visible(x, y)) return;
      c.beginPath(); c.arc(x, y, r, 0, 7); if (ring) { c.strokeStyle = ring; c.lineWidth = 2.4; c.stroke(); } c.fillStyle = ink; c.fill(); };
    if (s.mode !== "pictures" && set.length < this.all.length) for (const i of this.all) if (!inSet.has(i)) dot(i, 2, "rgba(29,35,39,.28)");
    for (const [i, o] of this.off) {
      const x = D.sx(P[i].x), y = D.sy(P[i].y);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + o[0], y + o[1]); c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 3; c.stroke(); c.strokeStyle = "rgba(29,35,39,.62)"; c.lineWidth = 1; c.stroke();
    }
    const r = k < .05 ? 2.7 : k < .1 ? 3.4 : 4.8, num = s.mode === "walks" && s.pick && k > .1;
    for (const i of set) if (!this.heaped.has(i)) dot(i, r, INK.route, "#fff");
    if (num) {
      c.font = "700 10.5px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      const at = set.map((i) => [D.sx(P[i].x), D.sy(P[i].y)]), pics = [...this.off].map(([i, o]) => [D.sx(P[i].x) + o[0], D.sy(P[i].y) + o[1], o[2] / 2 + 8]);
      const free = at.map((p, n) => n).filter((n) => visible(...at[n]) && (set[n] === s.place || !pics.some((q) => Math.abs(q[0] - at[n][0]) < q[2] && Math.abs(q[1] - at[n][1]) < q[2])));      // never half under a picture
      const fit = new Set([...spaced(free.map((n) => at[n]), k < .22 ? 32 : 21, free.indexOf(set.indexOf(s.place)))].map((n) => free[n]));      // the rest get theirs as you come closer
      set.forEach((i, n) => { if (!fit.has(n)) return; dot(i, 9, INK.route, "#fff"); c.fillStyle = "#fff"; c.fillText(n + 1, D.sx(P[i].x), D.sy(P[i].y) + .5); });
    }
    if (s.place != null) { dot(s.place, 7, INK.route, "#fff"); c.beginPath(); c.arc(D.sx(P[s.place].x), D.sy(P[s.place].y), 11.5, 0, 7); c.strokeStyle = INK.route; c.lineWidth = 2; c.stroke(); }
    if (this.me) { c.beginPath(); c.arc(D.sx(this.me[0]), D.sy(this.me[1]), 16, 0, 7); c.fillStyle = "rgba(31,78,95,.18)"; c.fill(); c.beginPath(); c.arc(D.sx(this.me[0]), D.sy(this.me[1]), 7, 0, 7); c.strokeStyle = "#fff"; c.lineWidth = 4; c.stroke(); c.fillStyle = INK.shore; c.fill(); }
  }
  lay() {
    const D = this.D, s = this.s, P = this.P, set = this.set, ph = this.phone.matches, k = D.cam.k;
    const size = ph ? 54 : 66, big = ph ? 68 : 88, item = (i, n) => ({ i, x: D.sx(P[i].x), y: D.sy(P[i].y), size: n < 5 ? big : size });
    const ways = s.mode === "walks" && !s.pick, foot = k > .26 || ways ? 30 : 0, card = s.place != null && !ph ? this.anchor() : null;
    const shown = new Set(), face = (i) => { const f = P[i].f; return (this.d.same || {})[f] || f; }, time = s.mode === "time"; if (s.place != null && !time) shown.add(face(s.place));
    const items = (ways ? this.ways : set).filter((i) => {       // no picture twice, and in the wide view only those that say something at this size
      if (i === s.place || (P[i].z && s.mode === "all" && k < .16)) return false;
      if (time || ways) return true;
      const f = face(i); if (shown.has(f)) return false; shown.add(f); return true;
    }).map(item);
    if (this.ordered) items.forEach((it) => { it.size = size; });
    if (s.place != null) items.unshift({ ...item(s.place, 0), size: big, must: true });
    const all = set.map((i) => [D.sx(P[i].x), D.sy(P[i].y)]), area = (D.w - D.pad.l - D.pad.r) * (D.h - D.pad.t - D.pad.b);
    const max = ways ? 9 : clamp(Math.round(area / (size * size * (ph ? 4.6 : 6.4))), 5, 34);
    this.off = layout(items, { w: D.w, h: D.h, pad: D.pad, size, reach: k < .08 ? (ph ? [.95, 1.35, 1.8] : [.95, 1.4, 1.9, 2.4]) : [.95, 1.35], max, foot, taken: [card, this.west.hidden ? null : [this.west.offsetLeft, this.west.offsetTop, this.west.offsetLeft + this.west.offsetWidth, this.west.offsetTop + this.west.offsetHeight], this.tools.offsetHeight ? [this.tools.offsetLeft, this.tools.offsetTop, this.tools.offsetLeft + this.tools.offsetWidth, this.tools.offsetTop + this.tools.offsetHeight] : null].filter(Boolean), dots: all, blocks: D.labelled || [], keep: this.off });
    // a name shows only where no picture, crowd of dots or edge would cut it
    const boxes = [...this.off].map(([i, o]) => { const x = D.sx(P[i].x) + o[0], y = D.sy(P[i].y) + o[1], q = o[2] / 2; return [x - q, y - q, x + q, y + q + foot]; });
    this.heap(set, ways || (s.mode === "walks" && s.pick), boxes);
    D.mute = new Set((D.labelled || []).filter((l) => l[0] < D.pad.l + 4 || l[2] > D.w - 4 || l[1] < D.pad.t || l[3] > D.h - D.pad.b
      || boxes.some((o) => l[0] < o[2] && l[2] > o[0] && l[1] < o[3] && l[3] > o[1])
      || all.filter((q) => q[0] > l[0] && q[0] < l[2] && q[1] > l[1] && q[1] < l[3]).length > 1).map((l) => l[4]));
    const stamp = new Map(s.mode === "time" && !s.pairs ? this.now.map((r) => [r[1], r]) : []);
    for (const [i, b] of this.pins) if (!this.off.has(i)) { b.remove(); this.pins.delete(i); }
    for (const [i, o] of this.off) {
      let b = this.pins.get(i);
      const old = stamp.get(i), pair = s.pairs && this.d.pairs[i], f = old ? old[2] : P[i].f, key = `${!!D.privateView}|${f}|${old?.[0] || ""}|${pair ? 1 : 0}|${this.ordered ? set.indexOf(i) : ""}|${k > .1}`;
      if (!b) { b = btn("cm-pin", null, (e) => { if (e.detail && this.D.dragged) return; this.pickPlace(i, b.old); }); this.pins.set(i, b); this.pinbox.append(b); }
      if (b.key !== key) {
        b.key = key; b.old = old || null; b.textContent = ""; b.tag_ = null; b.setAttribute("aria-label", P[i].n + (old ? `, ${old[6] || old[0]}` : ""));
        const im = (file, cls) => { const m = el("img", cls); m.alt = ""; m.decoding = "async"; m.draggable = false; this.picture(m, file); b.append(m); };
        if (pair) { im(pair[0], "half a"); im(pair[1], "half b"); } else if (f) im(f);
        if (old) b.append(el("i", "yr", old[6] || old[0])); else if (this.ordered && s.mode === "walks" && k <= .1) b.append(el("i", "no", set.indexOf(i) + 1));
      }
      if (foot && !b.tag_) b.append(b.tag_ = el("span", "", P[i].n)); else if (!foot && b.tag_) { b.tag_.remove(); b.tag_ = null; }
      b.classList.toggle("sel", i === s.place);
      b.style.width = b.style.height = `${o[2]}px`;
    }
    this.place();
    D.draw(true);
    this.offer();
    if (this.into) { const b = this.into.map((i) => this.pins.get(i)).find(Boolean); this.into = null; (b || this.box).focus({ preventScroll: true }); }
  }
  /** A number stands for the dots too close together to touch. The pictures choose their room first; a number takes what is left, or the dots stay. */
  heap(set, none, boxes) {
    const D = this.D, P = this.P, r = this.phone.matches ? 15 : 14, here = new Map(); this.heaped = new Set();
    const pts = none ? [] : set.filter((i) => !this.off.has(i) && i !== this.s.place).map((i) => [i, D.sx(P[i].x), D.sy(P[i].y)])
      .filter(([, x, y]) => x >= 0 && x <= D.w && y >= 0 && y <= D.h), full = [...boxes];
    if (!this.dock.hidden && this.s.place == null) { const w = this.dock.offsetWidth, l = (D.w - w) / 2; full.push([l, D.h - D.pad.b, l + w, D.h]); }
    for (const h of crowds(pts, this.phone.matches ? 30 : 34)) {
      const tries = [[h.x, h.y], ...h.ids.map((i) => [D.sx(P[i].x), D.sy(P[i].y)])]; for (const q of [20, 32]) for (let a = 0; a < 8; a++) tries.push([h.x + Math.cos(a * Math.PI / 4) * q, h.y + Math.sin(a * Math.PI / 4) * q]);
      const inside = h.x > 0 && h.x < D.w && h.y > D.pad.t && h.y < D.h, at = tries.find(([x, y]) => (!inside || x > r + 3 && x < D.w - r - 3 && y > D.pad.t + r) && full.every((b) => x + r + 3 < b[0] || x - r - 3 > b[2] || y + r + 3 < b[1] || y - r - 3 > b[3]));
      if (!at) continue;
      const b = [at[0] - r, at[1] - r, at[0] + r, at[1] + r]; full.push(b); boxes.push(b);
      h.ids.forEach((i) => this.heaped.add(i)); here.set(h.ids.slice().sort((a, c) => a - c).join(), { ids: h.ids, x: D.mx(at[0]), y: D.my(at[1]) });
    }
    for (const [k, h] of this.heaps) if (!here.has(k)) { h.b.remove(); this.heaps.delete(k); }
    for (const [k, h] of here) {
      const had = this.heaps.get(k); if (had) { had.x = h.x; had.y = h.y; continue; }
      h.b = btn("cm-heap", h.ids.length, (e) => { if (e.detail && this.D.dragged) return; this.enter(h.ids); }); h.b.setAttribute("aria-label", fill(this.T.more, { n: h.ids.length })); h.b.title = fill(this.T.more, { n: h.ids.length });
      this.heaps.set(k, h); this.pinbox.append(h.b);
    }
  }
  /** Into a number: as close as it takes to tell its places apart. Where no distance would, the first one opens; its card names its neighbours. */
  enter(ids) {
    const D = this.D, xs = ids.map((i) => this.P[i].x), ys = ids.map((i) => this.P[i].y), x = [Math.min(...xs), Math.max(...xs)], y = [Math.min(...ys), Math.max(...ys)];
    if (D.cam.k > .3 && Math.max(x[1] - x[0], y[1] - y[0]) < 60) return this.pickPlace(ids[0], this.s.mode === "time" && !this.s.pairs ? this.now.find((r) => r[1] === ids[0]) : null);
    const k = clamp(D.fitted([x[0], y[0], x[1], y[1]], this.phone.matches ? 70 : 130).k, D.cam.k * 2, Math.max(D.cam.k * 2, .6));
    if (this.byKey) this.into = ids;
    D.fly({ x: (x[0] + x[1]) / 2, y: (y[0] + y[1]) / 2, k });
  }
  /** Where the open card stands on a computer: beside its place, on the side with room, never off the window. */
  anchor() {
    const D = this.D, p = this.P[this.s.place], x = D.sx(p.x), y = D.sy(p.y), w = this.card.offsetWidth, h = this.card.offsetHeight, gap = 56;
    const right = x + gap + w < D.w - 14, left = x - gap - w > 14;
    if (this.side?.[0] !== this.s.place) { const n = (a) => this.set.filter((i) => { const q = D.sx(this.P[i].x); return q > a && q < a + w; }).length; this.side = [this.s.place, n(x + gap) > n(x - gap - w)]; }   // where it hides less
    const l = left && (this.side[1] || !right) ? x - gap - w : right ? x + gap : D.w - w - 14;
    const a = clamp(l, 14, D.w - w - 14), b = clamp(y - h * .42, D.pad.t + 6, Math.max(D.pad.t + 6, D.h - D.pad.b - h - 2));
    return [a, b, a + w, b + h];
  }
  /** What the dock offers follows the map: the best story you can see, or the walks and lenses that cross the window. */
  offer() {
    const s = this.s, D = this.D, P = this.P, T = this.T; if (s.place != null) return;
    const inside = (i) => { const x = D.sx(P[i].x), y = D.sy(P[i].y); return x > 0 && x < D.w && y > D.pad.t && y < D.h - D.pad.b; };
    if (s.mode === "all" && !this.nearby) {
      const cx = D.w / 2, cy = (D.pad.t + D.h - D.pad.b) / 2, wide = D.cam.k < .13;
      const i = [...this.off.keys()].sort((a, b) => wide ? a - b : Math.hypot(D.sx(P[a].x) - cx, D.sy(P[a].y) - cy) - Math.hypot(D.sx(P[b].x) - cx, D.sy(P[b].y) - cy)).find((j) => P[j].h && /[?？]$/.test(P[j].h) && P[j].h.length < 84);
      let pick = i, far = 0;
      if (i == null) { const d = (j) => Math.hypot(P[j].x - D.cam.x, P[j].y - D.cam.y); if (this.off.size) pick = [...this.off.keys()][0]; else { pick = this.all.reduce((a, j) => (d(j) < d(a) ? j : a), 0); far = d(pick); } }
      if (pick === this.offered && !far && this.panel.children.length) return; this.offered = pick;
      this.panel.textContent = "";
      const p = P[pick], b = btn("cm-offer", null, () => this.pickPlace(pick)), m = el("img"), t = el("span"); m.alt = ""; this.picture(m, p.f); t.append(el("b", "", p.h || p.n), el("small", "", far ? `${T.closest}: ${p.n}, ${this.dist(far)}` : `${p.n} · ${p.w}`)); b.append(m, t); this.panel.append(b);
    } else if ((s.mode === "walks" || s.mode === "lenses") && !s.pick) {
      const rows = this.d[s.mode], n = new Map(rows.map((w) => [w.id, w.p.filter(inside).length]));
      const order = [...rows].sort((a, b) => (n.get(b.id) > 0) - (n.get(a.id) > 0)), key = order.map((w) => w.id).join();
      const ul = this.panel.querySelector("ul"); if (!ul || ul.key === key || ul.contains(document.activeElement) && this.byKey) return;
      ul.key = key; for (const w of order) ul.append(ul.querySelector(`[data-id="${w.id}"]`)); ul.scrollLeft = 0;
    }
  }
  picture(img, file, large = false) {
    if (!file) return;
    const head = large && this.d.heads?.[file];
    img.style.setProperty("--head", head?.head || "");
    if (head?.whole) img.dataset.whole = head.whole; else delete img.dataset.whole;
    if (this.D.privateView) {
      // No network fallback. Use the local square even on a private place card.
      img.dataset.local = file;
      if (this.localPins?.[file]) img.src = "data:image/webp;base64," + this.localPins[file];
    } else if (this.d.previewPins) {
      img.src = "data:image/webp;base64," + this.d.previewPins[file.replace(/\.\w+$/, "")];
    } else {
      img.src = large || this.s.mode === "pictures" ? `${this.pre}media/thumb/${file}` : `${this.pre}media/pin/${file.replace(/\.\w+$/, "")}.webp`;
    }
  }
  place() {
    const D = this.D;
    if (this.s.place != null && !this.phone.matches) { const a = this.anchor(); this.card.style.transform = `translate(${a[0].toFixed(1)}px,${a[1].toFixed(1)}px)`; }
    this.root.classList.toggle("cm-moving", this.box.classList.contains("moving"));
    for (const [i, b] of this.pins) { const o = this.off.get(i); if (o) b.style.transform = `translate(${(D.sx(this.P[i].x) + o[0] - o[2] / 2).toFixed(1)}px,${(D.sy(this.P[i].y) + o[1] - o[2] / 2).toFixed(1)}px)`; }
    const top = this.box.classList.contains("moving") ? 0 : D.pad.t;
    for (const h of this.heaps.values()) { const x = D.sx(h.x), y = D.sy(h.y); h.b.hidden = x < 0 || x > D.w || y < top || y > D.h - D.pad.b; h.b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }      // the keyboard meets only what can be seen
    if (this.west) this.west.hidden = D.cam.y < -6000 || D.cam.k > .1 || this.s.place != null || !this.set.some((i) => this.P[i].y < -8500);
  }
  still() { this.root.classList.remove("cm-moving"); this.lay(); if (this.ready) this.save(); this.ready = true; }
  tap(x, y) {
    const D = this.D, set = this.set; let best = null, bd = 24;
    for (const i of set) { const d = Math.hypot(D.sx(this.P[i].x) - x, D.sy(this.P[i].y) - y); if (d < bd) { bd = d; best = i; } }
    const crowd = set.filter((i) => Math.hypot(D.sx(this.P[i].x) - x, D.sy(this.P[i].y) - y) < 17);
    if (crowd.length > 3 && D.cam.k < .3 && !(this.s.mode === "walks" && !this.s.pick)) {        // a crowd of dots: come closer instead of guessing which
      const k = Math.min(D.cam.k * 3, .34), c = crowd.map((i) => this.P[i]), m = (v) => c.reduce((a, q) => a + q[v], 0) / c.length; return D.fly({ x: m("x"), y: m("y"), k });
    }
    if (best != null) { const old = this.s.mode === "time" && !this.s.pairs ? this.now.find((r) => r[1] === best) : null; return this.pickPlace(best, old); }
    if (this.s.mode === "walks") {
      const c = D.ctx; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.lineWidth = 26 / D.cam.k;
      const n = this.lines.findIndex((ls) => ls.some((p) => c.isPointInStroke(p, D.mx(x), D.my(y)))); c.restore();
      if (n >= 0 && this.d.walks[n].id !== this.s.pick) return this.choose(this.d.walks[n].id);
    }
    if (this.s.mode === "time" && this.s.year <= 1800 && !this.s.pairs && D.cam.k > .13) {
      const m = this.d.made.find((q) => Math.abs(D.sx(q[1]) - x) < q[0].length * 5 + 10 && Math.abs(D.sy(q[2]) - y) < 18);
      if (m) return this.moment(m);
    }
    if (this.s.place != null) this.close();
  }

  // ------------------------------------------------ controls
  controls() {
    const T = this.T, tabs = this.root.querySelector(".cm-tabs"), svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
    const tool = (at, label, d, fn, cls) => { const b = btn(cls || "cm-icon", null, fn); b.innerHTML = svg(d); b.setAttribute("aria-label", label); b.title = label; at.append(b); return b; };
    this.near = tool(tabs, T.near, "M12 3v3M12 18v3M3 12h3M18 12h3M12 7a5 5 0 1 0 0 10a5 5 0 0 0 0-10z", () => this.locate());
    this.tabs = [["all", T.all], ["walks", T.walks], ["pictures", T.pictures], ["lenses", T.lenses], ["time", T.time], ["kinds", T.kinds]]
      .filter(([m]) => m === "pictures" ? this.root.dataset.pictures : m !== "lenses" || this.d.lenses.length).map(([m, t]) => { const b = btn("", t, () => this.mode(m)); b.dataset.m = m; tabs.append(b); return b; });
    const spots = tabs.querySelector(".cm-spots");
    if (spots) tabs.insertBefore(spots, tabs.querySelector('[data-m="walks"]'));
    this.sharer = () => tool(document.createDocumentFragment(), T.share, "M12 15V4M8 7.5l4-4l4 4M5 12v7h14v-7", () => this.share(), "cm-icon cm-share");
    tabs.append(this.sharer());
    tool(tabs, T.list, "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01", () => this.listed(true));
    const z = this.tools = this.root.querySelector(".cm-tools"), zoom = (f) => { const D = this.D; D.fly({ k: D.cam.k * f, x: D.cam.x, y: D.cam.y }, 220); };
    tool(z, T.in, "M12 5v14M5 12h14", () => zoom(1.9)); tool(z, T.out, "M5 12h14", () => zoom(1 / 1.9));
    z.append(this.sharer());      // a phone shows only this one: fingers do the rest
    this.west = btn("cm-west", `↖ ${T.west}`, () => { const D = this.D; D.fly({ ...D.fitted([-24200, -12700, -13200, -9400], this.phone.matches ? 30 : 60) }); });
    this.west.dataset.over = ""; this.box.append(this.west);
    this.live = this.root.querySelector(".cm-live");
    const x = btn("cm-x", "×", () => this.listed(false)); x.setAttribute("aria-label", T.close); this.list.prepend(x);
    this.list.querySelectorAll("li[data-i] a").forEach((a) => a.addEventListener("click", (e) => { if (!this.root.citymap || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); this.listed(false); const p = this.P[this.by.get(a.parentNode.dataset.i)]; this.D.set({ x: p.x, y: p.y, k: .3 }, true); this.byKey = !e.detail; this.pickPlace(this.by.get(p.i)); this.D.settle(); }));
    document.querySelectorAll('a[href="#places"]').forEach((a) => a.addEventListener("click", (e) => { if (this.root.citymap) { e.preventDefault(); this.listed(true); } }));
    this.box.addEventListener("keydown", (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const D = this.D, m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (m) { D.fly({ x: D.cam.x + m[0] * D.w * .22 / D.cam.k, y: D.cam.y + m[1] * D.h * .22 / D.cam.k }, 180); e.preventDefault(); }
      else if (e.key === "+" || e.key === "=") zoom(1.6); else if (e.key === "-" || e.key === "_") zoom(1 / 1.6); else if (e.key === "0") this.frame();
    });
    addEventListener("keydown", (e) => {
      if (!this.root.citymap) return;
      this.byKey = true; if (e.key !== "Escape" || e.defaultPrevented) return;
      if (this.reading) { e.preventDefault(); this.reading.querySelector(".cm-x").click(); } else if (!this.list.hidden) this.listed(false); else if (this.s.place != null) this.close();
    });
    addEventListener("pointerdown", () => { this.byKey = false; }, true);
    // the sheet on a phone: its handle folds it away and opens it again
    this.card.addEventListener("pointerdown", (e) => { if (this.phone.matches && (e.target.closest(".cm-grip") || this.folded && !e.target.closest("button"))) { this.grab = e.clientY; this.card.setPointerCapture(e.pointerId); } });
    this.card.addEventListener("pointermove", (e) => { if (this.grab != null) this.card.style.translate = `0 ${this.folded ? clamp(e.clientY - this.grab, -30, 0) : Math.max(0, e.clientY - this.grab)}px`; });
    for (const t of ["pointerup", "pointercancel"]) this.card.addEventListener(t, (e) => { if (this.grab == null) return; const d = e.clientY - this.grab; this.grab = null; this.card.style.translate = ""; if (t === "pointercancel") return; if (Math.abs(d) < 7) this.fold(!this.folded); else if (d > 40 || d < -20) this.fold(d > 0); });
    this.card.addEventListener("click", (e) => { if (e.target.closest(".cm-grip") && !e.detail) this.fold(!this.folded); else if (this.folded && e.target.closest(".cm-words")) e.preventDefault(); }, true);
  }
  listed(on) {
    if (on) {      // the list holds what the map holds: all of it, or this walk, lens, kind or time
      this.opener = document.activeElement; const s = this.s, set = new Set(this.set), some = s.mode !== "pictures" && set.size < this.all.length;
      this.list.querySelectorAll("li[data-i]").forEach((li) => { li.hidden = some && !set.has(this.by.get(li.dataset.i)); });
      this.list.querySelectorAll(".cm-cols section").forEach((q) => { q.hidden = ![...q.querySelectorAll("li")].some((li) => !li.hidden); });
      const name = s.mode === "time" ? (s.pairs ? this.T.pairs : `${this.T.time}: ${s.year}`) : s.mode === "kinds" ? this.d.kinds.find((k) => k[0] === s.pick)?.[1] : this.d[s.mode]?.find((q) => q.id === s.pick)?.t;
      this.list.querySelector("h2").textContent = some && name ? name : this.listname;
      this.list.scrollTop = 0;
    }
    this.list.hidden = !on; for (const n of [this.stage, this.bar]) if (n) n.inert = on;
    if (on) this.list.querySelector(".cm-x").focus(); else (this.opener?.isConnected && this.opener !== document.body ? this.opener : this.box).focus({ preventScroll: true });
  }
  pads() {
    const ph = this.phone.matches, up = this.s.place != null && ph ? this.card : this.dock, top = (this.bar?.offsetHeight || 0) + 12;
    const b = Math.min(up.offsetHeight + (ph ? 6 : 22), this.D.h * .62), was = this.D.pad.b;
    this.root.style.setProperty("--cm-bar", `${top}px`); this.D.pad = { l: 0, r: 0, t: top, b };
    if (was && Math.abs(was - b) > 1) this.D.cam.y -= (was - b) / 2 / this.D.cam.k;       // the city stays where it was when the dock grows
  }
  say(t) { this.live.textContent = t; }
  async share() {
    this.save();
    const url = this.D.privateView ? new URL("./", location.href).href : location.href;
    const name = !this.D.privateView && this.s.place != null ? this.P[this.s.place].n : document.title;
    if (navigator.share && this.phone.matches) { try { await navigator.share({ title: name, url }); return; } catch (e) { if (e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(url); this.toast(this.T.copied); } catch { this.toast(this.T.inbar); }
  }
  toast(t) { this.tip?.remove(); this.tip = el("p", "cm-toast", t); this.stage.append(this.tip); this.say(t); clearTimeout(this.tt); this.tt = setTimeout(() => this.tip.remove(), 3600); }
  locate() {
    if (!navigator.geolocation) return this.toast(this.T.nogeo);
    this.near.classList.add("busy");
    navigator.geolocation.getCurrentPosition((g) => {
      this.near.classList.remove("busy");
      const [x, y] = toXY(g.coords.latitude, g.coords.longitude), all = this.all.map((i) => [i, Math.hypot(this.P[i].x - x, this.P[i].y - y)]).sort((a, b) => a[1] - b[1]);
      this.D.privateStreets();
      if (!this.localPins) {
        fetch(`${this.pre}assets/citymap/pins.json`).then((r) => r.json()).then((pins) => {
          this.localPins = pins;
          if (this.D.privateView) this.root.querySelectorAll("img[data-local]").forEach((img) => this.picture(img, img.dataset.local));
        }).catch(() => {}); // names and dots still work offline
      }
      if (all[0][1] > 12000) return this.toast(this.T.far);
      this.D.privateView = true;
      this.me = [x, y]; this.old = null; this.nearby = all.slice(0, 3);
      Object.assign(this.s, { mode: "all", pick: null, place: null, year: null, pairs: false }); this.render(); this.drop();
      const far = this.nearby[this.nearby.length - 1][1]; this.D.fly(this.D.fitted([x - far, y - far, x + far, y + far], 40)); this.say(`${this.T.nearest}: ${this.P[all[0][0]].n}`);
    }, () => { this.near.classList.remove("busy"); this.toast(this.T.nogeo); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  }
  dist(m) { return this.T.zh ? (m < 950 ? `${Math.round(m / 50) * 50 || 50} 米` : `${(m / 1000).toFixed(1)} 公里`) : (m < 320 ? `${Math.max(50, Math.round(m * 3.281 / 50) * 50)} ft` : `${(m / 1609).toFixed(1)} mi`); }

  // ------------------------------------------------ the panel
  head(title, text) { const p = el("p", "cm-line"); p.append(el("b", "", title), text ? ` ${text}` : ""); this.panel.append(p); }
  small(i, note) {
    const p = this.P[i], li = el("li"), b = btn("", null, () => { this.pickPlace(i); });
    const m = el("img"); m.alt = ""; m.loading = "lazy"; m.width = m.height = 56; this.picture(m, p.f);
    const t = el("span"); t.append(el("b", "", p.n), el("small", "", note)); b.append(m, t); li.append(b); return li;
  }
  render() {
    const { mode, pick, place } = this.s, T = this.T, box = this.panel, d = this.d;
    this.tabs.forEach((b) => { const on = b.dataset.m === mode; b.setAttribute("aria-pressed", on); if (on && this.phone.matches) b.parentNode.scrollTo({ left: b.offsetLeft - 70, behavior: this.D.still.matches ? "auto" : "smooth" }); });
    const open = place != null; this.card.hidden = !open; this.card.classList.toggle("cm-fold", !!this.folded); this.card.textContent = ""; this.card.style.transform = ""; this.root.classList.toggle("cm-open", open);
    box.textContent = ""; this.offered = null;
    if (open) { this.fillCard(place); this.pads(); return; }
    if (mode === "walks" || mode === "lenses") {
      const rows = d[mode];
      if (!pick) {
        const ul = el("ul", "cm-cards");
        for (const w of rows) {
          const b = btn("", null, () => this.choose(w.id)), m = el("img"), t = el("span"); m.alt = ""; this.picture(m, this.P[w.p[0]].f); t.append(el("b", "", w.t), el("small", "", w.soon ? T.soon : mode === "walks" ? w.info.split(" · ")[0].replace(/ \(.*/, "") : w.q)); b.append(m, t);
          const li = el("li"); li.dataset.id = w.id; li.append(b); ul.append(li);
        }
        box.append(ul);
      } else {
        const w = rows.find((q) => q.id === pick), top = el("div", "cm-pickd"), t = el("div");
        t.append(el("h2", "", w.t), el("p", "", w.q)); t.firstChild.tabIndex = -1; if (w.info) t.append(el("small", "", w.info + (w.soon ? ` · ${T.soon}` : "")));
        const go = el("div", "cm-go"); go.append(btn("cm-main", T.start, () => this.pickPlace(w.p[0]))); if (w.u) go.append(link("more-link", mode === "walks" ? T.openwalk : T.openlens, w.u));
        const x = btn("cm-x", "×", () => this.mode(mode)); x.setAttribute("aria-label", mode === "walks" ? T.allwalks : T.alllenses);
        top.append(t, this.sharer(), x); box.append(top, go); if (mode === "walks") this.run(w);
      }
    } else if (mode === "kinds") {
      const ul = el("ul", "cm-kinds"); for (const [k, t] of d.kinds) { const b = btn("", t, () => (pick === k ? this.mode("kinds") : this.choose(k))); b.setAttribute("aria-pressed", pick === k); const li = el("li"); li.dataset.id = k; li.append(b); ul.append(li); } box.append(ul);
      const on = ul.querySelector("[aria-pressed=true]"); if (on) ul.scrollLeft = on.offsetLeft - 60;
    } else if (mode === "pictures") this.pictureControls();
    else if (mode === "time") this.time();
    else if (this.nearby) { this.head(T.nearest, T.stays); const ul = el("ul", "cm-cards"); this.nearby.forEach(([i, m]) => ul.append(this.small(i, this.dist(m)))); box.append(ul); }
    this.pads();
  }
  run(w) {    // the walk's line draws itself once when you choose it
    if (w.len == null) w.len = Math.max(...w.r.map((r) => points(r).reduce((s, p, i, a) => s + (i ? Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) : 0), 0)));
    this.drawnLine = this.D.still.matches ? 1 : 0; const t0 = performance.now();
    const go = (n) => { this.drawnLine = clamp((n - t0 - 300) / 1500, 0, 1); this.D.draw(); if (this.drawnLine < 1 && this.s.pick === w.id) requestAnimationFrame(go); else this.drawnLine = 1; };
    if (this.drawnLine < 1) requestAnimationFrame(go);
  }
  // Keep the public map and its small nearby bundle independent of the archive.
  async loadPictures(q) {
    this.pictureRequest = q;
    this.pictureDate = q.date || "";
    this.pictureFailed = false;
    try {
      this.pictureData ||= fetch(this.root.dataset.pictures).then(r => {
        if (!r.ok) throw Error(r.status);
        return r.json();
      });
      const rows = await this.pictureData;
      if (this.pictureRequest !== q || this.s.mode !== "pictures") return;
      if (!this.picturePlaces) {
        this.picturePlaces = rows.map(p => this.P.push({...p, point: [p.x, p.y]}) - 1);
        this.pictureYears = [...new Set(rows.flatMap(p => p.shots.flatMap(a => a.year ? Array.from({length: (a.end || a.year) - a.year + 1}, (_, i) => a.year + i) : [])).filter(Boolean))].sort((a,b) => a-b);
      }
    } catch (err) {
      this.pictureData = null;
      if (this.s.mode !== "pictures" || this.pictureRequest !== q) return;
      this.pictureFailed = true;
      this.render();
      return;
    }
    this.filterPictures(q);
  }
  pictureZoom(east, k) {
    return east > LIMITS[2] ? Math.min(k, this.D.w * .3 / (east - LIMITS[2])) : k;
  }
  showShot(p, shot) {
    p.current = shot;
    p.f = shot?.f;
    [p.x, p.y] = shot?.camera || p.point;
  }
  filterPictures(q) {
    this.pictureDate = this.pictureYears.includes(Number(q.date)) ? Number(q.date) : null;
    this.visiblePictures = this.picturePlaces.filter(i => {
      const p = this.P[i];
      p.matches = p.shots.filter(a => !this.pictureDate || (a.year <= this.pictureDate && (a.end || a.year) >= this.pictureDate));
      this.showShot(p, p.matches.find(a => p.i === q.place && a.id === q.photo) || p.matches[0]);
      return p.current || (!this.pictureDate && p.text);
    });
    this.render();
    this.lay();
    const picked = this.set.find(i => this.P[i].i === q.place);
    if (picked != null) this.pickPlace(picked);
    else if (!q.at && this.pictureDate) {
      const xs = this.set.map(i => this.P[i].x), ys = this.set.map(i => this.P[i].y);
      const target = this.D.fitted([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], 40);
      this.publicView({...target, k: this.pictureZoom(Math.max(...xs), Math.min(.3, target.k))});
    } else if (!q.at) this.frame();
    this.save();
  }
  pictureControls() {
    const zh = this.T.zh, box = this.panel;
    if (this.pictureFailed) {
      box.append(btn("cm-main", zh ? "重新加载图片" : "Retry pictures", () => this.loadPictures(this.pictureRequest)));
      return;
    }
    if (!this.picturePlaces) return this.head(zh ? "正在加载图片…" : "Loading pictures…");
    const filters = el("div", "cm-filters");
    const select = (title, items, change) => {
      const node = el("select");
      node.setAttribute("aria-label", title);
      for (const [value, label] of [["", title], ...items]) {
        const option = el("option", "", label);
        option.value = value;
        node.append(option);
      }
      node.addEventListener("change", () => change(node));
      filters.append(node);
      return node;
    };
    const dates = select(zh ? "所有年份" : "All years", this.pictureYears.map(y => [y, y]), node => {
      this.filterPictures({date: node.value});
      box.querySelector("select")?.focus({preventScroll:true});
    });
    dates.value = this.pictureDate || "";
    const places = this.set.map(i => [i, this.P[i].n + (zh && this.P[i].lang === "en" ? "（英文原文）" : "")]).sort((a,b) => a[1].localeCompare(b[1], zh ? "zh" : "en"));
    select(zh ? "选个地点" : "Choose a place", places, node => {
      if (node.value) this.pickPlace(Number(node.value));
    });
    box.append(filters);
  }
  pictureCard(i, top) {
    const p = this.P[i], a = p.current, T = this.T, zh = T.zh;
    const j = p.matches.indexOf(a), count = p.matches.length;
    const basis = {camera: zh ? "拍摄地点" : "Camera position", estimate: zh ? "估计的拍摄地点" : "Estimated camera position"};
    top.append(el("span", "cm-where", basis[a?.camera?.[2]] || T.told));
    if (count > 1) {
      const steps = el("span", "cm-step");
      const step = (delta, label) => {
        const b = btn("", delta < 0 ? "←" : "→", () => {
          this.showShot(p, p.matches[(j + delta + count) % count]);
          this.pickPlace(i);
          this.card.scrollTop = 0;
        });
        b.setAttribute("aria-label", label);
        steps.append(b);
      };
      step(-1, T.prev);
      steps.append(el("span", "", (j + 1) + " / " + count));
      step(1, T.next);
      top.append(steps);
      top.style.flexWrap = "wrap";
    }
    const close = btn("cm-x", "×", () => this.close());
    close.setAttribute("aria-label", T.close);
    top.append(this.sharer(), close);
    this.card.append(top);
    const english = zh && p.lang === "en";
    if (english) top.firstChild.textContent += " · 英文原文";
    if (a) {
      const fig = el("figure", "cm-fig fit"), img = el("img"), caption = el("figcaption");
      img.alt = a.caption;
      this.picture(img, a.f, true);
      if (a.stamp) caption.append(el("b", "", a.stamp + " "));
      const line = el("span", "", a.caption);
      if (english) line.lang = "en";
      const credit = a.source ? link("cr", a.credit, a.source) : el("span", "cr", a.credit);
      credit.title = a.full;
      caption.append(line, credit);
      if (!this.D.privateView) {
        const full = link("cm-full", zh ? "查看大图" : "Full size", this.pre + "media/img/" + a.f);
        caption.append(full);
      }
      fig.append(img, caption);
      this.card.append(fig);
    }
    const words = el("div", "cm-words"), name = el("h2", "", a?.title || p.n);
    name.tabIndex = -1;
    if (english) name.lang = "en";
    words.append(name);
    if (a?.u) words.append(link("cm-main", T.read, a.u));
    if (a?.time) words.append(link("cm-also", zh ? "在时间页查看" : "View in Time", a.time));
    if (p.text) {
      const text = el("p", "cm-hook", p.text);
      text.lang = p.lang;
      words.append(text);
    }
    this.card.append(words);
  }
  fillCard(i) {
    const T = this.T, box = this.card, p = this.P[i], set = this.set, n = set.indexOf(i), pair = !this.D.privateView && this.d.pairs[i], old = !this.D.privateView && this.old;
    const grip = btn("cm-grip", null, () => {}); grip.setAttribute("aria-label", T.fold); grip.setAttribute("aria-expanded", !this.folded); box.append(grip); const top = el("div", "cm-cardtop");
    if (p.shots) return this.pictureCard(i, top);
    const seq = this.ordered ? (this.s.mode === "walks" ? this.d.walks : this.d.lenses).find((q) => q.id === this.s.pick) : null;
    if (seq) {
      const name = btn("cm-back", `‹ ${seq.t}`, () => { this.close(); this.frame(); }); top.append(name);
      if (n >= 0) { const nav = el("span", "cm-step"), go = (s, t, j) => { const b = btn("", t, () => this.pickPlace(set[j])); b.setAttribute("aria-label", s); b.disabled = j < 0 || j >= set.length; nav.append(b); }; go(T.prev, "←", n - 1); nav.append(el("span", "", fill(T.of, { a: n + 1, b: set.length }))); go(T.next, "→", n + 1); top.append(nav); }
    } else top.append(el("span", "cm-where", p.w || ""));
    const x = btn("cm-x", "×", () => this.close()); x.setAttribute("aria-label", T.close); top.append(this.sharer(), x); box.append(top);
    const pic = (file, alt) => { const m = el("img"); m.alt = alt; this.picture(m, file, true); m.decoding = "async"; return m; };
    const fig = el("figure", "cm-fig"), cr = el("figcaption");
    if (old) { fig.append(pic(old[2], old[3])); fig.classList.add("fit"); cr.append(el("b", "", old[8] || old[0]), ` ${old[3]} `, el("span", "cr", old[4])); }
    else if (pair) {
      const f = el("div", "cm-wipe"), r = el("input"); r.type = "range"; r.min = 0; r.max = 100; r.value = 50; r.setAttribute("aria-label", fill(T.wipe, { y: pair[2] || T.then }));
      f.append(pic(pair[1], pair[5] || T.today), pic(pair[0], pair[2] || T.then), el("i"), el("b", "l", pair[2] || T.then), el("b", "r", pair[5] || T.today), r);
      const on = () => f.style.setProperty("--at", `${r.value}%`); r.addEventListener("input", on); on(); fig.append(f); cr.append(el("span", "cr", `${pair[3]} / ${pair[4]}`));
    } else { fig.append(pic(p.f, p.n)); cr.append(el("span", "cr", p.c)); }
    fig.append(cr);
    const words = el("div", "cm-words"), t = el("h2"); t.tabIndex = -1; t.append(link("", p.n, p.u)); words.append(t);
    if (p.h) words.append(el("p", "cm-hook", p.h));
    const go = link("cm-main", p.en ? T.readen : T.read, p.u); if (p.en) go.hreflang = "en"; words.append(go);
    words.addEventListener("click", (e) => { const a = e.target.closest("a"); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); if (!this.folded) this.read(a.getAttribute("href")); });
    for (const m of p.m || []) words.append(link("cm-also", m[0], m[1]));
    box.append(fig, words);
    const near = set.filter((j) => j !== i && (!seq || j !== set[n + 1])).map((j) => [j, Math.hypot(this.P[j].x - p.x, this.P[j].y - p.y)]).sort((q, r) => q[1] - r[1]).slice(0, 2);
    const ul = el("ul", "cm-next"); if (seq && set[n + 1] != null) ul.append(this.small(set[n + 1], T.nextup)); if (seq) near.length = Math.min(near.length, 1); for (const [j, m] of near) ul.append(this.small(j, fill(T.away, { d: this.dist(m) })));
    if (ul.children.length) box.append(ul);
  }
  time() {
    const T = this.T, box = this.panel, { pairs } = this.s;
    const w = el("div", "cm-year"), out = el("output"), r = el("input"), bars = el("div", "cm-bars");
    const dec = Array(35).fill(0); for (const o of this.d.old) if (o[0] >= 1630) dec[Math.min(34, Math.floor((o[0] - 1630) / 10))] += 1; const top = Math.max(...dec);
    dec.forEach((n) => { const b = el("i"); b.style.height = `${n ? 14 + 86 * Math.sqrt(n / top) : 4}%`; bars.append(b); });
    Object.assign(r, { type: "range", min: 1630, max: 1975, step: 5, value: this.s.year }); r.setAttribute("aria-label", T.yearq);
    r.addEventListener("input", () => { chip.setAttribute("aria-pressed", false); this.at(+r.value); });
    this.out = out; w.append(out, bars, r); box.append(w);
    const cs = el("div", "cm-cent"), chip = btn("", T.pairs, () => { this.s.pairs = !this.s.pairs; chip.setAttribute("aria-pressed", this.s.pairs); this.D.draw(true); this.frame(); this.lay(); this.moment(); this.save(); }); chip.setAttribute("aria-pressed", pairs); cs.append(chip); for (const [y, t] of [[1675, "1600s"], [1775, "1775"], [1850, "1850"], [1900, "1900"], [1950, "1950"]]) cs.append(btn("", this.T.zh && t === "1600s" ? "17 世纪" : t, () => { r.value = y; chip.setAttribute("aria-pressed", false); this.at(y); if (y === 1775) this.frame(); }));
    box.append(cs);
    this.mo = el("div", "cm-moment"); box.append(this.mo); this.moment();
  }
  moment(made) {
    const T = this.T, y = this.s.year, m = this.mo; if (!m?.isConnected) return;
    this.dock.classList.toggle("cm-pairs", this.s.pairs); this.out.textContent = this.s.pairs ? T.pairs : y; m.textContent = "";
    if (made) { m.append(el("h3", "", `${made[0]}${made[3] ? `, ${made[3]}` : ""}`), el("p", "", made[4])); if (made[5] != null) { const ul = el("ul", "cm-next"); ul.append(this.small(made[5], T.told)); m.append(ul); } this.pads(); return; }
    if (this.s.pairs) { m.append(el("p", "", T.pairq)); this.pads(); return; }
    if (y >= 1770 && y <= 1800) {
      const shore = el("p", "", T.shore);
      shore.append(" ", link("more-link", T.zh ? "输入地址查一查" : "Look up your street", this.root.dataset.root + "your-street/index.html"));
      m.append(shore); this.pads(); return;
    }
    if (y < 1770) m.append(el("p", "", T.gold));
    const ev = this.d.events.map((e) => [Math.abs(e[0] - y), e]).filter((e) => e[0] <= 14).sort((a, b) => a[0] - b[0]).slice(0, 1);
    for (const [, e] of ev) { const b = btn("cm-ev", null, () => this.pickPlace(e[1])); b.append(el("b", "", e[0]), ` ${e[2]}`); m.append(b); }
    this.pads();
  }
}

export async function start(root) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  const get = (u) => fetch(u, { signal: controller.signal }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))));
  try {
    const [d, base, old] = await Promise.all([get(root.dataset.src), get(`${root.dataset.aroot}assets/citymap/base.json`), get(`${root.dataset.aroot}assets/citymap/old.json`)]);
    d.old1775 = old; d.oldtown = old.b;
    root.citymap = new CityMap(root, d, base);
  } catch (e) {
    controller.abort();
    root.querySelector("dialog")?.remove();
    root.classList.remove("cm-on");
    document.body.classList.remove("cm-active");
    const list = document.querySelector(".cm-list");
    list.hidden = list.inert = false;
    list.querySelector(".cm-x")?.remove();
    for (const n of document.querySelectorAll(".cm-stage, body > .top")) n.inert = false;
    root.classList.add("cm-failed");
    console.error(e);
  } finally { clearTimeout(timer); }
}
if (typeof document !== "undefined") document.querySelectorAll('[data-amb="citymap"]').forEach((r) => start(r));
