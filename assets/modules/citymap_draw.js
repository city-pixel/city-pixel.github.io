// The drawing under the Map page (R398): our own vector Boston on one canvas, with a camera you can drag, pinch and fly.
// No tiles from anyone else. Geometry: data/citymap (OpenStreetMap, ODbL). Units are metres, x east and y south.
export const INK = {
  land: "#F6F1E9", water: "#C3D6D8", shore: "#1F4E5F", park: "#CFDCC8", road: "#FFFFFF", edge: "#DDD3C4", path: "#CDBFA9",
  fill: "#B8892B", route: "#9C3D2A", text: "#5f6569",
};

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);

/** Steps ([x0,y0,dx,dy,...]) appended to a path. */
export function trace(path, a, u = 1, from = 0, close = false) {
  let x = a[from] * u, y = a[from + 1] * u;
  path.moveTo(x, y);
  for (let i = from + 2; i < a.length; i += 2) { x += a[i] * u; y += a[i + 1] * u; path.lineTo(x, y); }
  if (close) path.closePath();
  return path;
}
export function points(a, u = 1, from = 0) {
  const out = [[a[from] * u, a[from + 1] * u]];
  for (let i = from + 2; i < a.length; i += 2) { const p = out[out.length - 1]; out.push([p[0] + a[i] * u, p[1] + a[i + 1] * u]); }
  return out;
}
const area = (polys, u) => { const p = new Path2D(); for (const poly of polys) for (const r of poly) trace(p, r, u, 0, true); return p; };
const roads = (list, u, from) => { const p = new Path2D(); for (const r of list) trace(p, r, u, from); return p; };

export const LIMITS = [-26500, -14500, 11000, 14900];

// Keep only the best segment per named road with the decoded paths.
function segments(tile) {
  const result = [];
  for (const group of tile.r.slice(0, 4)) for (const road of group) {
    const name = tile.n[road[0]];
    if (!name) continue;
    let x = road[1], y = road[2], best = 0, segment;
    for (let i = 3; i < road.length; i += 2) {
      const dx = road[i], dy = road[i + 1], length = Math.hypot(dx, dy);
      if (length > best) {
        best = length;
        segment = { name, length, x: x + dx / 2, y: y + dy / 2, angle: Math.atan2(dy, dx) };
      }
      x += dx; y += dy;
    }
    if (segment) result.push(segment);
  }
  return result;
}

export class Drawing {
  constructor(box, { data, limits = LIMITS, onmove = () => {}, onstill = () => {}, ontap = () => {}, labels = [], waters = [], interactive = true, streetNames = true }) {
    this.streetNames = streetNames;
    Object.assign(this, { box, data, limits, onmove, onstill, ontap, labels, waters });
    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("aria-hidden", "true");
    box.prepend(this.canvas);
    this.ctx = this.canvas.getContext("2d", { alpha: false });
    this.cam = { x: 600, y: 0, k: .05 };
    this.tiles = new Map();
    this.pad = { l: 0, t: 0, r: 0, b: 0 };   // what panels cover, so "centre" means the part you can see
    this.over = [];                           // draw(ctx, drawing) layers above the streets
    this.under = [];                          // and between land and streets
    this.cost = 0;
    this.still = matchMedia("(prefers-reduced-motion: reduce)");
    new ResizeObserver(() => this.resize()).observe(box);
    this.resize();
    if (interactive) this.gestures();
  }
  setBase(b) {
    this.base = { u: b.u, cell: b.cell, have: new Set(b.t), water: area(b.w, b.u), park: area(b.p, b.u), roads: b.r.map((r) => roads(r, b.u, 0)), st: b.s, e: b.e };
    this.draw(true);
    const go = () => this.country(); setTimeout(() => (window.requestIdleCallback || setTimeout)(go), 2500);
  }
  /** The country north and west of the city: its own file, after the first pictures, or at once when the map gets there. */
  country(force = false) {
    if (this.gone || !force && (this.privateView || navigator.connection?.saveData && !this.out)) return;
    this.gone = true;
    fetch(`${this.data}far.json`).then((r) => (r.ok ? r.json() : Promise.reject())).then((f) => {
      const b = this.base; b.far = { water: area(f.w, b.u), park: area(f.p, b.u), roads: f.r.map((r) => roads(r, b.u, 0)) }; this.draw(true);
    }).catch(() => { this.gone = false; });
  }
  get out() { return this.mx(0) < this.base.e[3] || this.my(0) < -7187; }
  resize() {
    const r = this.box.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    if (!r.width || !r.height) return;
    const first = !this.w;
    this.w = r.width; this.h = r.height; this.d = d;
    this.canvas.width = Math.round(r.width * d); this.canvas.height = Math.round(r.height * d);
    this.canvas.style.cssText = `width:${r.width}px;height:${r.height}px`;
    if (!first) { this.draw(true); this.settle(); }
  }
  // screen <-> metres. The camera's point sits in the middle of the uncovered part.
  get cx() { return this.pad.l + (this.w - this.pad.l - this.pad.r) / 2; }
  get cy() { return this.pad.t + (this.h - this.pad.t - this.pad.b) / 2; }
  sx(x) { return (x - this.cam.x) * this.cam.k + this.cx; }
  sy(y) { return (y - this.cam.y) * this.cam.k + this.cy; }
  mx(px) { return (px - this.cx) / this.cam.k + this.cam.x; }
  my(py) { return (py - this.cy) / this.cam.k + this.cam.y; }
  bounded(cam) {
    const L = this.limits;
    return { x: clamp(cam.x, L[0], L[2]), y: clamp(cam.y, L[1], L[3]), k: clamp(cam.k, .009, 1.6) };
  }
  set(cam, quiet) {
    this.cam = this.bounded(cam);
    this.draw();
    if (!quiet) this.settle();
  }
  settle() { clearTimeout(this.t); this.t = setTimeout(() => { this.draw(true); this.load(); this.onstill(this.cam); }, 90); }
  fitted(b, margin = 40) {
    const w = Math.max(80, this.w - this.pad.l - this.pad.r - margin * 2), hh = Math.max(80, this.h - this.pad.t - this.pad.b - margin * 2);
    return { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, k: Math.min(w / Math.max(60, b[2] - b[0]), hh / Math.max(60, b[3] - b[1])) };
  }
  /** Fly: out, across and in again when the way is long (van Wijk and Nuij's path), plain when it is short. */
  fly(to, ms, arrived) {
    cancelAnimationFrame(this.raf); clearTimeout(this.t);
    to = this.bounded({ ...this.cam, ...to });
    if (this.still.matches || ms === 0 || document.hidden) { this.set(to); arrived?.(); return; }
    const from = { ...this.cam }, W = Math.max(this.w, this.h), w0 = W / from.k, w1 = W / to.k;
    const dx = to.x - from.x, dy = to.y - from.y, u1 = Math.hypot(dx, dy), rho = 1.3, r2 = rho * rho;
    let S, at;
    if (u1 < w0 * .02) {
      S = Math.abs(Math.log(w1 / w0)) / rho; const sg = w1 < w0 ? -1 : 1;
      at = (s) => [S ? s / S : 1, w0 * Math.exp(sg * rho * s)];
    } else {
      const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * u1 * u1) / (2 * w0 * r2 * u1), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * u1 * u1) / (2 * w1 * r2 * u1);
      const r = (b) => Math.log(Math.sqrt(b * b + 1) - b), r0 = r(b0), r1 = r(b1);
      S = (r1 - r0) / rho;
      at = (s) => [w0 / r2 * (Math.cosh(r0) * Math.tanh(rho * s + r0) - Math.sinh(r0)) / u1, w0 * Math.cosh(r0) / Math.cosh(rho * s + r0)];
    }
    const T = ms || clamp(S * 420, 260, 1500), t0 = performance.now();
    const step = (now) => {
      const t = clamp((now - t0) / T, 0, 1), [f, w] = at(S * ease(t));
      this.cam = t === 1 ? to : { x: from.x + dx * f, y: from.y + dy * f, k: W / w };
      this.draw();
      if (t < 1) this.raf = requestAnimationFrame(step); else { arrived?.(); this.settle(); }
    };
    this.raf = requestAnimationFrame(step);
  }
  zoomAt(px, py, f) {
    const x = this.mx(px), y = this.my(py), k = clamp(this.cam.k * f, .009, 1.6);
    this.set({ x: x - (px - this.cx) / k, y: y - (py - this.cy) / k, k });
  }

  gestures() {
    const el = this.box, p = new Map();
    let moved = 0, last = null, span = 0, tapT = 0, tapP = null, downAt = 0, drag = null;
    const at = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const two = () => { const [a, b] = [...p.values()]; return { m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s: Math.hypot(a[0] - b[0], a[1] - b[1]) }; };
    el.addEventListener("pointerdown", (e) => {
      if (e.button || e.target.closest("[data-over]")) return;
      cancelAnimationFrame(this.raf); clearTimeout(this.t);
      p.set(e.pointerId, at(e)); moved = p.size > 1 ? 99 : 0; if (p.size === 1) this.dragged = false; downAt = performance.now(); last = p.size === 2 ? two() : null; this.trail = [];
      const q = at(e);
      drag = e.pointerType === "touch" && tapP && performance.now() - tapT < 280 && Math.hypot(q[0] - tapP[0], q[1] - tapP[1]) < 40 ? { y: q[1], k: this.cam.k, p: q } : null;
    });
    addEventListener("pointermove", (e) => {
      const a = p.get(e.pointerId);
      if (!a) return;
      const b = at(e);
      p.set(e.pointerId, b);
      moved += Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
      if (moved < 7) return;
      this.dragged = true;                     // a hand that starts on a picture still moves the map
      el.classList.add("moving");
      if (!this.held) { this.held = true; try { el.setPointerCapture(e.pointerId); } catch { /* gone */ } }
      if (p.size >= 2) {
        const n = two();
        if (last) {
          const x = this.mx(last.m[0]), y = this.my(last.m[1]), k = clamp(this.cam.k * n.s / (last.s || n.s), .009, 1.6);
          this.set({ x: x - (n.m[0] - this.cx) / k, y: y - (n.m[1] - this.cy) / k, k }, true);
        }
        last = n;
      } else if (drag) {                       // tap, then hold and slide: one-thumb zoom
        const k = clamp(drag.k * 2 ** ((b[1] - drag.y) / 110), .009, 1.6), x = this.mx(drag.p[0]), y = this.my(drag.p[1]);
        this.set({ x: x - (drag.p[0] - this.cx) / k, y: y - (drag.p[1] - this.cy) / k, k }, true);
      } else {
        this.set({ ...this.cam, x: this.cam.x - (b[0] - a[0]) / this.cam.k, y: this.cam.y - (b[1] - a[1]) / this.cam.k }, true);
        this.trail.push([performance.now(), b[0], b[1]]);
        if (this.trail.length > 6) this.trail.shift();
      }
    });
    const up = (e) => {
      if (!p.has(e.pointerId)) return;
      const q = at(e), now = performance.now();
      p.delete(e.pointerId);
      last = null;
      if (p.size) return;
      this.held = false;
      el.classList.remove("moving");
      if (e.type === "pointercancel") { this.settle(); return; }
      if (moved < 7 && now - downAt < 600) {
        this.settle(); // replace the cancelled refresh, even if the tap hits nothing (fly takes over if needed)
        if (drag) { const f = this.cam.k * 2, x = this.mx(q[0]), y = this.my(q[1]); tapP = null; this.fly({ x: x - (q[0] - this.cx) / f, y: y - (q[1] - this.cy) / f, k: f }, 260); return; }
        if (e.target.closest?.("button, a")) return;      // its own click says so
        tapT = now; tapP = q;
        this.ontap(q[0], q[1], e);
        return;
      }
      tapP = null;
      const t = this.trail || [], z = t[0];
      if (!drag && z && t.length > 2 && now - t[t.length - 1][0] < 60 && !this.still.matches) {
        const dt = Math.max(16, t[t.length - 1][0] - z[0]);
        let vx = (t[t.length - 1][1] - z[1]) / dt, vy = (t[t.length - 1][2] - z[2]) / dt, l = performance.now();
        const glide = (n) => {
          const d = Math.min(40, n - l), f = Math.exp(-d / 260); l = n; vx *= f; vy *= f;
          this.set({ ...this.cam, x: this.cam.x - vx * d / this.cam.k, y: this.cam.y - vy * d / this.cam.k }, true);
          if (Math.hypot(vx, vy) > .03) this.raf = requestAnimationFrame(glide); else this.settle();
        };
        this.raf = requestAnimationFrame(glide);
      } else this.settle();
    };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    el.addEventListener("wheel", (e) => {
      if (e.target.closest("[data-scroll]")) return;
      e.preventDefault();
      cancelAnimationFrame(this.raf);
      const q = at(e), d = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaY;
      this.zoomAt(q[0], q[1], Math.exp(-clamp(d, -160, 160) * (e.ctrlKey ? .011 : .0022)));
    }, { passive: false });
    el.addEventListener("dblclick", (e) => {
      if (e.target.closest("[data-over], button") || e.sourceCapabilities?.firesTouchEvents) return;
      const q = at(e), k = this.cam.k * 2, x = this.mx(q[0]), y = this.my(q[1]);
      this.fly({ x: x - (q[0] - this.cx) / k, y: y - (q[1] - this.cy) / k, k }, 280);
    });
  }

  // The same files for every location. Never fall back to a square request on failure.
  privateStreets() {
    this.country(true);
    if (this.streets || this.pending) return;
    this.pending = fetch(`${this.data}streets.json`).then((r) => {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then((data) => { this.streets = data; this.load(); })
      .catch(() => {}).finally(() => { this.pending = null; });
  }
  get close() { return this.cam.k > .1; }
  load() {
    if (!this.base) return;
    if (!this.privateView && this.out) this.country();
    if (!this.close || !this.privateView && navigator.connection?.saveData && this.cam.k < .2) return;
    const c = this.base.cell, x0 = Math.floor(this.mx(-40) / c), x1 = Math.floor(this.mx(this.w + 40) / c), y0 = Math.floor(this.my(-40) / c), y1 = Math.floor(this.my(this.h + 40) / c);
    const visible = new Set();
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const id = `${x}_${y}`;
      if (!this.base.have.has(id)) continue;
      visible.add(id);
      const cached = this.tiles.get(id);
      if (cached) { this.tiles.delete(id); this.tiles.set(id, cached); continue; }
      if (this.privateView && !this.streets) continue;
      const tile = { x: x * c, y: y * c, at: 0 };
      this.tiles.set(id, tile);
      const source = this.streets ? Promise.resolve().then(() => JSON.parse(this.streets[id]))
        : fetch(`${this.data}t/${id}.json`).then((r) => (r.ok ? r.json() : Promise.reject()));
      source.then((t) => {
        if (this.tiles.get(id) !== tile) return;
        Object.assign(tile, { water: area(t.w, 1), park: area(t.p, 1), roads: t.r.map((r) => roads(r, 1, 1)), names: segments(t), at: performance.now() });
        this.fade();
      }).catch(() => { if (this.tiles.get(id) === tile) this.tiles.delete(id); });
    }
    for (const id of this.tiles.keys()) {
      if (this.tiles.size <= 24) break;
      if (!visible.has(id)) this.tiles.delete(id);
    }
  }
  fade() {
    if (this.fading) return;
    const go = () => { this.draw(); this.fading = [...this.tiles.values()].some((t) => t.at && performance.now() - t.at < 260) ? requestAnimationFrame(go) : 0; if (!this.fading) this.draw(true); };
    this.fading = requestAnimationFrame(go);
  }

  draw(full) {
    if (!this.w) return;
    const t0 = performance.now(), { ctx, cam, d } = this;
    // A slow phone moves the last picture while the hand moves, and redraws ten times a second.
    if (!full && this.cost > 17 && this.drawn && t0 - this.drawnAt < 100 && this.drawn.k / cam.k < 2 && cam.k / this.drawn.k < 2) {
      const s = cam.k / this.drawn.k, x = this.cx - (cam.x - this.drawn.x) * cam.k - this.cx * s, y = this.cy - (cam.y - this.drawn.y) * cam.k - this.cy * s;
      this.canvas.style.transform = `translate(${x}px,${y}px) scale(${s})`;
      this.onmove(cam);
      return;
    }
    this.canvas.style.transform = "";
    const metres = () => ctx.setTransform(cam.k * d, 0, 0, cam.k * d, (this.cx - cam.x * cam.k) * d, (this.cy - cam.y * cam.k) * d);
    const px = 1 / cam.k;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = INK.land;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const b = this.base;
    if (b) {
      metres();
      ctx.lineJoin = ctx.lineCap = "round";
      const all = b.far && this.out ? [b.far, b] : [b];
      ctx.fillStyle = INK.park; for (const q of all) ctx.fill(q.park, "evenodd");
      ctx.fillStyle = INK.water; for (const q of all) ctx.fill(q.water, "evenodd");
      const near = this.close ? [...this.tiles.values()].filter((t) => t.at && this.sx(t.x + b.cell) > 0 && this.sx(t.x) < this.w && this.sy(t.y + b.cell) > 0 && this.sy(t.y) < this.h) : [];
      const now = performance.now();
      const wide = clamp((cam.k - .012) / .05, .5, 1);
      for (const q of all) this.street(ctx, q.roads[2], (cam.k > .03 ? .9 : .5) * wide * px, cam.k < .1 ? "#FBF8F2" : INK.road);
      for (const q of all) this.street(ctx, q.roads[1], 1.5 * wide * px, INK.road);
      for (const q of all) this.street(ctx, q.roads[0], 2.2 * wide * px, INK.road, (cam.k > .02) && INK.edge, 1 * px);
      // the extracts end in the north, west and south, and in a step in the south-west: the drawing thins out there
      const [W, N, S, W2, S2] = b.e, soft = 900, far = 60000, wash = (x0, y0, x1, y1, r) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, INK.land); g.addColorStop(1, "rgba(246,241,233,0)"); ctx.fillStyle = g; ctx.fillRect(...r); };
      const left = this.mx(0), top = this.my(0), foot = this.my(this.h);
      if (left < W + soft) wash(W, 0, W + soft, 0, [W - 10, N, soft + 10, S2 - N]);
      if (top < N + soft) wash(0, N, 0, N + soft, [W, N - 10, far, soft + 10]);
      if (foot > S - soft) wash(0, S, 0, S - soft, [W2, S - soft, far, soft + 10]);
      if (foot > S2 - soft && left < W2 + soft) { wash(0, S2, 0, S2 - soft, [W, S2 - soft, W2 - W, soft + 10]); wash(W2, 0, W2 + soft, 0, [W2 - 10, S2, soft + 10, S - S2]); }
      for (const t of near) {
        ctx.save();
        ctx.globalAlpha = this.still.matches ? 1 : clamp((now - t.at) / 240, 0, 1);
        const e = [this.sx(t.x), this.sy(t.y), this.sx(t.x + b.cell), this.sy(t.y + b.cell)].map((v) => Math.round(v * d));   // whole pixels: no seams
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(e[0], e[1], e[2] - e[0], e[3] - e[1]); ctx.clip(); metres();
        ctx.fillStyle = INK.land; ctx.fillRect(t.x - 1, t.y - 1, b.cell + 2, b.cell + 2);
        const land = () => {
          ctx.fillStyle = INK.park; ctx.fill(t.park, "evenodd");
          ctx.fillStyle = INK.water; ctx.fill(t.water, "evenodd");
          ctx.strokeStyle = "rgba(31,78,95,.30)"; ctx.lineWidth = 1 * px; ctx.stroke(t.water);
        };
        const w = [17, 13, 8.5, 6, 1.5], min = [2.6, 2.2, 1.3, 1.1, .8], f = cam.k > .22;
        const paint = (list) => {
          if (f) for (const c of list) { ctx.strokeStyle = INK.edge; ctx.lineWidth = Math.max(w[c], min[c] * px) + 1.6 * px; ctx.stroke(t.roads[c]); }
          for (const c of list) { ctx.strokeStyle = INK.road; ctx.lineWidth = Math.max(w[c], min[c] * px); ctx.stroke(t.roads[c]); }
        };
        const trails = () => { if (cam.k > .2) { ctx.setLineDash([3 * px, 3 * px]); ctx.lineCap = "butt"; ctx.strokeStyle = INK.path; ctx.lineWidth = Math.max(w[4], px); ctx.stroke(t.roads[4]); ctx.setLineDash([]); ctx.lineCap = "round"; } };
        const ends = [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(([i, j]) => !b.have.has(`${t.x / b.cell + i}_${t.y / b.cell + j}`));
        if (ends.length) {                     // the last square: its small streets thin out toward the edge, the land and the big roads go on
          trails(); paint([3, 2]);
          for (const [i, j] of ends) {
            const x0 = i < 0 ? t.x : i > 0 ? t.x + b.cell : 0, y0 = j < 0 ? t.y : j > 0 ? t.y + b.cell : 0, g = ctx.createLinearGradient(x0, y0, x0 - i * 1100, y0 - j * 1100);
            g.addColorStop(0, INK.land); g.addColorStop(1, "rgba(246,241,233,0)"); ctx.fillStyle = g; ctx.fillRect(t.x - 1, t.y - 1, b.cell + 2, b.cell + 2);
          }
          land(); paint([1, 0]);
        } else { land(); trails(); paint([3, 2, 1, 0]); }
        ctx.restore();
      }
      for (const f of this.under) { metres(); f(ctx, this, px); }
      ctx.setTransform(d, 0, 0, d, 0, 0);
      if (this.streetNames && near.length && cam.k > .3) this.names(ctx, near);
      this.words(ctx);
      for (const f of this.over) { metres(); f(ctx, this, px); ctx.setTransform(d, 0, 0, d, 0, 0); }
    }
    this.drawn = { ...cam }; this.drawnAt = t0;
    this.onmove(cam);
    const cost = performance.now() - t0;
    this.cost = this.cost ? this.cost * .7 + cost * .3 : cost;
  }
  street(ctx, p, w, ink, edge, e) {
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = w + e; ctx.stroke(p); }
    ctx.strokeStyle = ink; ctx.lineWidth = w; ctx.stroke(p);
  }
  /** Street names along their streets, once each, where the street is long enough to carry them. */
  names(ctx, tiles) {
    const size = 11, used = [], seen = new Map();
    ctx.font = `500 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    for (const t of tiles) for (const segment of t.names) {
      const { name, length, angle } = segment;
      const wide = (this.wide ||= new Map()).get(name) ?? this.wide.set(name, ctx.measureText(name).width).get(name);
      if (length * this.cam.k < wide * .8) continue;
      const x = this.sx(segment.x), y = this.sy(segment.y);
      if (x < 0 || y < 0 || x > this.w || y > this.h) continue;
      if ((seen.get(name) || []).some((q) => Math.hypot(q[0] - x, q[1] - y) < 320)) continue;
      if (used.some((q) => Math.abs(q[0] - x) < (q[2] + wide) / 2 && Math.abs(q[1] - y) < 16)) continue;
      used.push([x, y, wide]); seen.set(name, [...(seen.get(name) || []), [x, y]]);
      let g = angle;
      if (g > Math.PI / 2) g -= Math.PI; if (g < -Math.PI / 2) g += Math.PI;
      ctx.save(); ctx.translate(x, y); ctx.rotate(g);
      ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 3; ctx.strokeText(name, 0, 0);
      ctx.fillStyle = INK.text; ctx.fillText(name, 0, 0); ctx.restore();
    }
  }
  /** Waters in italics, neighbourhoods in small letters, each within its own range of scales. */
  words(ctx) {
    const { cam } = this;
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    this.labelled = [];
    for (const [name, x, y, from, to, size, turn] of this.waters) {
      if (cam.k < from || cam.k > to) continue;
      const px = this.sx(x), py = this.sy(y);
      if (px < -90 || py < -60 || px > this.w + 90 || py > this.h + 60) continue;
      ctx.save(); ctx.translate(px, py); if (turn) ctx.rotate(turn);
      ctx.font = `italic ${size}px ui-serif, "New York", Georgia, serif`; ctx.fillStyle = "rgba(31,78,95,.78)";
      if ("letterSpacing" in ctx) ctx.letterSpacing = "1.5px";
      const w = ctx.measureText(name).width / 2, a = Math.abs(turn || 0), hw = w * Math.cos(a), hh = w * Math.sin(a) + size * .6;
      if (!this.mute?.has(name)) ctx.fillText(name, 0, 0);
      ctx.restore();
      this.labelled.push([px - hw, py - hh, px + hw, py + hh, name]);
    }
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    for (const [name, x, y, from, to] of this.labels) {
      if (cam.k < from || cam.k > to) continue;
      const px = this.sx(x), py = this.sy(y);
      if (px < -60 || py < -20 || px > this.w + 60 || py > this.h + 20) continue;
      ctx.font = `650 ${cam.k < .04 ? 12 : 13.5}px ui-serif, "New York", Georgia, serif`;
      if (!this.mute?.has(name)) {
        ctx.strokeStyle = "rgba(246,241,233,.92)"; ctx.lineWidth = 4; ctx.strokeText(name, px, py);
        ctx.fillStyle = "#1D2327"; ctx.fillText(name, px, py);
      }
      const w = ctx.measureText(name).width;
      this.labelled.push([px - w / 2, py - 9, px + w / 2, py + 9, name]);
    }
  }
}
