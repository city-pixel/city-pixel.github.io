/* Hands-on work 3 (reports/website/feel/WORK_3.md). The words are in the page; this file only draws and moves. */
(function () {
  "use strict";
  // ---- the frame and the engraver's hand: the same words in work3.js, work4.js and work5.js (tests/feel_works.mjs checks)
  var still = matchMedia("(prefers-reduced-motion: reduce)"), phone = matchMedia("(max-width: 720px)");
  var INK = "#2A2622", PAPER = "#EFE7D6", BRICK = "#9C3D2A";
  var SOFT = "cubic-bezier(.45,.05,.35,1)", PRESS = "cubic-bezier(.2,.7,.2,1)", SETTLE = "cubic-bezier(.16,1,.3,1)";
  var seed = 11;
  function r(a, b) { seed = (seed * 16807) % 2147483647; return a + seed / 2147483647 * (b - a); }
  function n(v) { return +v.toFixed(1); }
  function ink(d, w, o) { return '<path d="' + d + '" stroke-width="' + w + '"' + (o ? ' opacity="' + o + '"' : "") + "/>"; }
  function solid(d, w, fill) { return '<path d="' + d + '" fill="' + (fill || PAPER) + '" stroke-width="' + w + '"/>'; }
  function poly(p) { return "M" + p.map(function (q) { return n(q[0]) + " " + n(q[1]); }).join("L") + "Z"; }
  /* Lines across a shape at an angle, each a little unsure. o.cut breaks them, o.fade(x, y) from 0 to 1 is how often one is kept. */
  function hatch(p, gap, angle, o) {
    o = o || {};
    var c = Math.cos(angle), s = Math.sin(angle), d = "", v, i, j, lo = 1e9, hi = -1e9;
    var q = p.map(function (a) { var y = a[1] * c - a[0] * s; lo = Math.min(lo, y); hi = Math.max(hi, y); return [a[0] * c + a[1] * s, y]; });
    for (v = lo + gap * .6; v < hi; v += (typeof gap === "function" ? 1 : gap) * r(.88, 1.12)) {
      var cross = [];
      for (i = 0; i < q.length; i++) { var a = q[i], b = q[(i + 1) % q.length]; if ((a[1] > v) !== (b[1] > v)) cross.push(a[0] + (v - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
      cross.sort(function (m, k) { return m - k; });
      for (j = 0; j + 1 < cross.length; j += 2) for (var x = cross[j]; x < cross[j + 1];) {
        var e = o.cut ? Math.min(cross[j + 1], x + r(o.cut[0], o.cut[1])) : cross[j + 1], m = (x + e) / 2;
        if (!o.fade || r(0, 1) < o.fade(m * c - v * s, v * c + m * s)) {
          var w = o.cut ? r(-.5, .5) : 0;
          d += "M" + n(x * c - v * s) + " " + n(v * c + x * s) + "L" + n(e * c - (v + w) * s) + " " + n((v + w) * c + e * s);
        }
        x = e + (o.cut ? r(o.skip ? o.skip[0] : 3, o.skip ? o.skip[1] : 14) : 1e9);
      }
    }
    return d;
  }
  function box(x, y, w, h) { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; }

  /* The stage is a world of w by h units, scaled to fit. Things in it are layers that only turn, slide and fade. */
  function World(stage) { this.stage = stage; this.words = JSON.parse(stage.dataset.words); this.el = document.createElement("div"); this.el.className = "fw-world"; stage.appendChild(this.el); }
  World.prototype.open = function (w, h) {
    this.w = w; this.h = h; this.el.textContent = ""; this.el.style.width = w + "px"; this.el.style.height = h + "px"; this.fit();
  };
  World.prototype.fit = function () { var k = this.stage.clientWidth / this.w; this.k = k; this.el.style.transform = "scale(" + k + ")"; this.el.style.setProperty("--u", (1 / k).toFixed(4)); };
  World.prototype.layer = function (art, x, y, w, h, into, cls) {
    var e = document.createElement("div");
    e.className = "fw-l" + (cls ? " " + cls : "");
    e.style.cssText = "left:" + (x || 0) + "px;top:" + (y || 0) + "px;width:" + (w || this.w) + "px;height:" + (h || this.h) + "px";
    if (art) e.innerHTML = '<svg aria-hidden="true" focusable="false" width="' + (w || this.w) + '" height="' + (h || this.h) + '" fill="none" stroke="' + INK + '" stroke-linecap="round" stroke-linejoin="round">' + art + "</svg>";
    (into || this.el).appendChild(e);
    return e;
  };
  World.prototype.tag = function (key, x, y, side, cls) {
    var e = document.createElement("span");
    e.className = "fw-tag " + (side || "") + (cls ? " " + cls : ""); e.textContent = this.words[key] || ""; e.setAttribute("aria-hidden", "true");
    e.style.left = x + "px"; e.style.top = y + "px";
    this.el.appendChild(e);
    return e;
  };
  function put(e, t, o) { if (t != null) e.style.transform = t; if (o != null) e.style.opacity = o; }

  /* One showing: every movement is given its start time at once, so the browser can carry it by itself. */
  function Show() { this.moves = []; this.waits = []; }
  Show.prototype.to = function (e, frames, at, ms, ease) { this.moves.push(e.animate(frames, { delay: at, duration: ms, easing: ease || "linear", fill: "forwards" })); };
  Show.prototype.fade = function (e, from, to, at, ms) { this.to(e, [{ opacity: from }, { opacity: to }], at, ms || 350); };
  Show.prototype.at = function (ms, f) { this.waits.push(setTimeout(f, ms)); };
  Show.prototype.stop = function () { this.moves.forEach(function (m) { m.cancel(); }); this.waits.forEach(clearTimeout); };

  /* One button in one place: it starts the work, waits (aria-disabled, so it keeps the focus and the space bar) and offers it again. */
  function frame(work, world, scene) {
    var stage = world.stage, go = work.querySelector(".fl-go"), status = work.querySelector("[role=status]"), lead = work.querySelector(".fw-lead");
    var show = null, hint = null, touched = false, done = false, first = go.textContent, seen = stage.getAttribute("aria-label"), said = lead.textContent;
    work.querySelector(".fl-act").hidden = false;
    work.classList.add("fl-live");
    if (window.flMark) stage.querySelectorAll(".fw-tag").forEach(window.flMark);
    function say(text) { lead.textContent = text; if (window.flMark) window.flMark(lead); }
    function quiet() { touched = true; if (hint) hint.stop(); hint = null; }
    function clear() {
      status.classList.remove("on"); status.textContent = ""; lead.classList.remove("off"); say(said);
      if (seen) stage.setAttribute("aria-label", seen);
      done = false; scene.start();
    }
    function land() {
      var was = show, line = document.createElement("span");
      show = null; done = true; scene.end(); if (was) was.stop();
      if (status.dataset.first) { var f = document.createElement("span"); f.className = "fw-sr"; f.textContent = status.dataset.first + " "; status.appendChild(f); }
      line.textContent = status.dataset.line; status.appendChild(line);
      if (status.dataset.says) { var s = document.createElement("span"); s.className = "fl-says"; s.textContent = status.dataset.says; status.appendChild(document.createTextNode(" ")); status.appendChild(s); }
      if (window.flMark) window.flMark(status);
      lead.classList.add("off"); status.classList.add("on");
      stage.setAttribute("aria-label", stage.dataset.end);
      go.textContent = work.dataset.undo; go.removeAttribute("aria-disabled");
    }
    function play(x) {
      if (show) return;
      var again = done, mine = show = new Show();
      quiet();
      if (!scene.pick) go.textContent = first;
      go.setAttribute("aria-disabled", "true");
      if (still.matches) {
        clear();
        if (scene.now) scene.now(x);
        return again && !scene.now ? mine.at(1200, land) : land();
      }
      if (!again) { clear(); return mine.at(scene.play(mine, x) + 250, land); }
      mine.to(world.el, [{ opacity: 1 }, { opacity: 0 }], 0, 220);                        // again: the page is turned back first
      mine.at(230, function () { clear(); mine.to(world.el, [{ opacity: 0 }, { opacity: 1 }], 0, 320); });
      mine.at(620, function () { mine.at(scene.play(mine, x) + 250, land); });
    }
    function build() { quiet(); if (show) { show.stop(); show = null; status.textContent = ""; go.removeAttribute("aria-disabled"); } scene.build(!phone.matches); if (window.flMark) stage.querySelectorAll(".fw-tag").forEach(window.flMark); if (done) scene.end(); else scene.start(); }
    build(); phone.addEventListener("change", build);
    new ResizeObserver(function () { world.fit(); }).observe(stage);
    // one invitation: 0.6 s after 60% of the stage is on screen, a small part of the way and back, once
    var t = 0, eye = new IntersectionObserver(function (s) {
      clearTimeout(t);
      if (s[0].intersectionRatio < .6) return;
      t = setTimeout(function () { eye.disconnect(); if (touched || still.matches) return; hint = new Show(); scene.nudge(hint); }, 600);
    }, { threshold: [0, .6, 1] });
    eye.observe(stage);
    return { play: play, clear: function () { quiet(); clear(); }, quiet: quiet, say: say, busy: function () { return !!show; }, done: function () { return done; }, go: go };
  }
  function near(number, begin) {
    document.querySelectorAll('.fl-work[data-work="' + number + '"]').forEach(function (work) {
      var o = new IntersectionObserver(function (s) { if (s[0].isIntersecting) { o.disconnect(); begin(work); } }, { rootMargin: "100% 0px" });
      o.observe(work);
    });
  }
  // ---- end of the common part
  // ------------------------------------------------------------------ 3. Turn on the hose
  /* A cut through the ground: the church, granite, a bed of concrete and the trunks whose heads are set in it. The water is
     drawn whole and shown through a window that slides up while the drawing behind it stays put. */
  var BIG = { w: 960, h: 640, g: 300, cx: 372, s: 1, low: 508, high: 372, foot: 606, well: 716, deep: 572, tap: [872, 214], loop: 800, hose: 7,
    tower: [530, 88, "left", 530], granite: [372, 340], trunks: [372, 566], dry: [944, 474, "right"] };
  var SMALL = { w: 480, h: 600, g: 276, cx: 160, s: .8, low: 462, high: 340, foot: 566, well: 338, deep: 494, tap: [430, 190], loop: 386, hose: 6.5,
    tower: [470, 34, "right", 262], granite: [160, 309], trunks: [160, 530], dry: [394, 545, "mid"] };

  function hose(work) {
    var stage = work.querySelector(".fl-stage"), world = new World(stage), G, el = {}, me;

    function church() {                                                   // Trinity from the side: the great tower over gables and a porch
      var o = "", x, i, k;
      function P(a, b) { return [G.cx + a * G.s, G.g - b * G.s]; }
      function shape(list) { return list.map(function (q) { return P(q[0], q[1]); }); }
      function part(list, w) { return solid(poly(shape(list)), w || 1.5); }
      function lines(list, gap, a, w, opt) { return ink(hatch(shape(list), gap * Math.max(.86, G.s), a, opt), w || .8); }
      function arch(a, b, w, h) {                                         // a round-headed window, dark inside, with its ring of stones
        var p = P(a, b), W = w * G.s, H = h * G.s, d = "M" + n(p[0] - W / 2) + " " + n(p[1]) + "v" + n(-H) + "a" + n(W / 2) + " " + n(W / 2) + " 0 0 1 " + n(W) + " 0v" + n(H) + "Z";
        return '<path d="' + d + '" fill="' + INK + '" stroke="' + INK + '" stroke-width="' + n(3.4 * G.s) + '"/><path d="' + d + '" fill="none" stroke="' + PAPER + '" stroke-width="' + n(1.1 * G.s) + '"/>';
      }
      function courses(list, gap) { return lines(list, gap, 0, .6, { cut: [8, 34], skip: [2, 10] }); }
      function cone(a, b, w, h) { return part([[a - w / 2 - 2, b], [a, b + h], [a + w / 2 + 2, b]], 1.2) + lines([[a, b], [a, b + h], [a + w / 2, b]], 2.2, 1.35, .9) + ink("M" + P(a, b + h).map(n).join(" ") + "v" + n(-7 * G.s), 1.1); }
      // the long body behind: nave to the left, chancel to the right
      o += part([[-262, 0], [-262, 66], [-70, 66], [-70, 0]]) + part([[-268, 64], [-238, 112], [-60, 112], [-60, 64]]) + lines([[-268, 64], [-238, 112], [-60, 112], [-60, 64]], 4.2, 0, .8, { cut: [20, 80], skip: [2, 7] });
      o += courses([[-262, 0], [-262, 64], [-96, 64], [-96, 0]], 5.4);
      for (x = -240; x < -110; x += 34) o += arch(x, 18, 11, 24);
      o += part([[70, 0], [70, 62], [172, 62], [196, 44], [196, 0]]) + part([[60, 60], [60, 104], [142, 104], [178, 60]]) + lines([[60, 60], [60, 104], [142, 104], [178, 60]], 4, 0, .8, { cut: [20, 60], skip: [2, 7] }) + lines([[118, 60], [128, 104], [142, 104], [178, 60]], 3, 1.1, .8);
      o += courses([[96, 0], [96, 60], [192, 44], [192, 0]], 5.4) + lines([[150, 0], [150, 60], [196, 44], [196, 0]], 3.4, 1.2, .8);
      for (x = 114; x < 190; x += 27) o += arch(x, 16, 10, 22);
      // the tower
      var T = 66;
      o += part([[-T, 96], [-T, 204], [T, 204], [T, 96]], 1.8) + courses([[-T, 96], [-T, 200], [T, 200], [T, 96]], 4.8);
      o += lines([[24, 96], [24, 200], [T, 200], [T, 96]], 3, 1.25, .85);
      for (i = -1; i < 2; i++) o += arch(i * 31, 146, 19, 34);
      for (i = -3; i < 4; i++) o += arch(i * 14.5, 126, 7, 8);
      o += part([[-T - 4, 118], [-T - 4, 122], [T + 4, 122], [T + 4, 118]], 1) + part([[-T - 5, 198], [-T - 5, 206], [T + 5, 206], [T + 5, 198]], 1.2);
      o += part([[-T + 4, 206], [-20, 262], [20, 262], [T - 4, 206]], 1.7) + part([[-20, 262], [0, 280], [20, 262]], 1.5);
      o += lines([[-T + 4, 206], [-20, 262], [20, 262], [T - 4, 206]], 3.4, 0, .75, { cut: [10, 44], skip: [1.5, 5] }) + lines([[16, 206], [7, 262], [20, 262], [T - 4, 206]], 2.6, .98, .95) + ink("M" + P(-22, 206).map(n).join(" ") + "L" + P(-8, 262).map(n).join(" ") + "M" + P(22, 206).map(n).join(" ") + "L" + P(8, 262).map(n).join(" "), 1.1);
      o += part([[-10, 206], [-10, 224], [0, 236], [10, 224], [10, 206]], 1.1) + arch(0, 209, 7, 9);
      [-T, T].forEach(function (a) {                                      // the round turrets at its corners
        o += part([[a - 10, 100], [a - 10, 212], [a + 10, 212], [a + 10, 100]], 1.4) + lines([[a - 1, 100], [a - 1, 212], [a + 10, 212], [a + 10, 100]], 2.6, Math.PI / 2, .75) + part([[a - 12, 208], [a - 12, 213], [a + 12, 213], [a + 12, 208]], 1) + cone(a, 213, 22, 36);
      });
      o += ink("M" + P(0, 280).map(n).join(" ") + "v" + n(-15 * G.s) + "m" + n(-4 * G.s) + " " + n(6 * G.s) + "h" + n(8 * G.s), 1.4);
      // the transept in front, with its rose of lancets and the porch
      var F = [[-84, 0], [-84, 78], [0, 142], [84, 78], [84, 0]];
      o += part(F, 1.9) + courses(F, 5) + lines([[46, 0], [46, 106], [84, 78], [84, 0]], 3.1, 1.25, .9) + ink("M" + P(-90, 74).map(n).join(" ") + "L" + P(0, 146).map(n).join(" ") + "L" + P(90, 74).map(n).join(" "), 2.6);
      for (i = -1; i < 2; i++) o += arch(i * 23, 58, 13, i ? 28 : 38);
      o += arch(0, 118, 7, 7);
      for (k = -2; k < 3; k++) o += arch(k * 27, 0, 18, 22);
      o += part([[-88, 40], [-88, 45], [88, 45], [88, 40]], 1);
      return o;
    }
    function sky() { return ink(hatch(box(0, 14, G.w, G.g * .62), 9, 0, { cut: [60, 220], skip: [20, 110], fade: function (x) { return x > G.cx - 110 * G.s && x < G.cx + 110 * G.s ? 0 : .62; } }), .7, .45); }
    function soil() {                                                     // dry ground: turf, filled earth with stones, then finer beds
      var o = ink("M0 " + G.g + "H" + G.w, 2.2), d = "", x, y, i, st = "";
      for (x = -6; x < G.w; x += r(3.6, 5.6)) { var l = r(8, 20); d += "M" + n(x) + " " + n(G.g + r(1, 3)) + "l" + n(-l * .5) + " " + n(l); }
      for (x = 4; x < G.w; x += r(9, 26)) if (Math.abs(x - G.cx) > 270 * G.s) d += "M" + n(x) + " " + G.g + "l-2 -5M" + n(x + 3) + " " + G.g + "l1 -6";
      o += ink(d, 1.1);
      for (i = 0; i < G.w * .17; i++) { x = r(0, G.w); y = r(G.g + 26, G.g + 150); var q = r(1.4, 4.4); st += "M" + n(x - q) + " " + n(y) + "q" + n(q * .3) + " " + n(-q) + " " + n(q) + " " + n(-q * .8) + "q" + n(q) + " " + n(q * .1) + " " + n(q) + " " + n(q * .8) + "q" + n(-q) + " " + n(q * .7) + " " + n(-q * 2) + " 0"; }
      o += ink(st, .8) + ink(hatch(box(0, G.g + 24, G.w, G.low + 40 - G.g), 11, 0, { cut: [3, 16], skip: [12, 64] }), .85, .8);
      return o;
    }
    // where the trunks stand: x, half width, lean of the two sides (each a little its own tree)
    function trunks() { var t = [], x; seed = 77; for (x = -154; x <= 155; x += 25.7) t.push({ x: G.cx + (x + r(-1.2, 1.2)) * G.s, w: r(8.6, 10.4) * G.s, y: G.g + (100 + r(-2, 3)) * G.s, a: r(-1, 1), b: r(-1, 1) }); return t; }
    function under() {                                                    // granite, concrete, wood
      var s = G.s, g = G.g, o = "", bark = "", dark = "", top = g + 18 * s, base = g + 92 * s, bed = g + 124 * s, x, i;
      trunks().forEach(function (t) {
        var L = "M" + n(t.x - t.w) + " " + n(t.y) + "C" + n(t.x - t.w + t.a) + " " + n(t.y + 60) + " " + n(t.x - t.w + 1 - t.a) + " " + n(G.foot - 60) + " " + n(t.x - t.w * .74) + " " + n(G.foot - 16) + "L" + n(t.x - 1.5) + " " + n(G.foot + 4) + "h3L" + n(t.x + t.w * .74) + " " + n(G.foot - 16) + "C" + n(t.x + t.w - 1 + t.b) + " " + n(G.foot - 60) + " " + n(t.x + t.w - t.b) + " " + n(t.y + 60) + " " + n(t.x + t.w) + " " + n(t.y) + "Z";
        o += solid(L, 1.5);
        for (var y = t.y + 9; y < G.foot - 22; y += r(12, 24)) { var l = r(8, 22), k = r(-.55, .35) * t.w; bark += "M" + n(t.x + k) + " " + n(y) + "q" + n(r(-1.4, 1.4)) + " " + n(l / 2) + " " + n(r(-.6, .6)) + " " + n(l); }
        for (y = t.y + 5; y < G.foot - 16; y += r(4, 6.4)) dark += "M" + n(t.x + t.w * .92) + " " + n(y) + "l" + n(-t.w * r(.45, .8)) + " " + n(r(1.6, 3));
        if (r(0, 1) < .5) { var ky = r(t.y + 50, G.foot - 50); bark += "M" + n(t.x - 2) + " " + n(ky) + "q2 -4 4 0q-2 4 -4 0"; }
      });
      o += ink(bark, .8) + ink(dark, .85);
      // the bed of concrete, cut open: the heads of the trunks are seen inside it
      var B = box(G.cx - 176 * s, base, 352 * s, bed - base), peb = "";
      o += '<path d="' + poly(B) + '" fill="' + PAPER + '" fill-opacity=".72" stroke-width="1.700"/>';
      for (i = 0; i < 230 * s; i++) { x = r(B[0][0] + 3, B[1][0] - 3); var y = r(base + 3, bed - 3), q = r(.8, 2.6); peb += i % 3 ? "M" + n(x) + " " + n(y) + "h.1" : "M" + n(x) + " " + n(y) + "l" + n(q) + " " + n(-q) + "l" + n(q) + " " + n(q) + "z"; }
      o += ink(peb, 1);
      o += solid("M" + (G.cx - 128 * s) + " " + g + "h" + 256 * s + "v" + 18 * s + "h" + -256 * s + "Z", 1.5) + ink(hatch(box(G.cx - 128 * s, g, 256 * s, 18 * s), 3, 1.1), .9);
      [-84, 84].forEach(function (c) {                                    // two of the four pyramids, in courses of cut stone
        var X = G.cx + c * s, half = function (y) { return (17 + (y - top) / (base - top) * 58) * s; }, y, k = 0, h = (base - top) / 5, joint = "";
        o += solid(poly([[X - 17 * s, top], [X + 17 * s, top], [X + 75 * s, base], [X - 75 * s, base]]), 2);
        for (y = top; y < base - 1; y += h, k++) { joint += "M" + n(X - half(y + h)) + " " + n(y + h) + "H" + n(X + half(y + h)); for (var j = -half(y) + (k % 2 ? 11 : 20) * s; j < half(y); j += 27 * s) joint += "M" + n(X + j) + " " + n(y) + "v" + n(h); }
        o += ink(joint, 1.2) + ink(hatch([[X + 3 * s, top], [X + 17 * s, top], [X + 75 * s, base], [X + 24 * s, base]], 3.3, 1.02), 1) + ink(hatch([[X - 17 * s, top], [X, top], [X + 10 * s, base], [X - 75 * s, base]], 7, .02, { cut: [2, 9], skip: [9, 34] }), .8);
      });
      return o;
    }
    /* The water, engraved: long level lines that swell and thin, close at the surface and further apart below, with
       lights left open between them. */
    function wave(x, y, k) { return y + Math.sin(x / 61 + y * .11 + k) * 1.5 + Math.sin(x / 23 + y * .07) * .7; }
    function water(over) {
      var o = ["", "", ""], y = G.high + 5, i = 0;
      seed = 23;
      while (y < G.h + 4) {
        var gap = 4.2 + Math.min(5.4, (y - G.high) * .026);
        for (var x = r(-60, 0); x < G.w;) {
          var len = r(46, 210), e = Math.min(G.w + 8, x + len), d = "", q;
          for (q = x; q <= e; q += 13) d += (d ? "L" : "M") + n(q) + " " + n(wave(q, y, 0));
          if (d.indexOf("L") > 0) o[(i + Math.floor(x / 90)) % 3] += d;
          x = e + r(5, 26);
        }
        y += gap; i++;
      }
      if (over) return ink(o[0] + o[1], .8, ".5");
      return '<rect y="' + G.high + '" width="' + G.w + '" height="' + (G.h - G.high + 4) + '" fill="#D8D2C2" stroke="none"/>' + ink(o[0], .8) + ink(o[1], 1.2) + ink(o[2], 1.7) +
        '<g stroke="#FBF7EC">' + ink(hatch(box(0, G.high + 12, G.w, G.h - G.high), 13, 0, { cut: [16, 70], skip: [70, 210] }), 2) + "</g>";
    }
    function surface() {                                                  // the skin of the water: a bright edge and three swelling lines
      var W = G.w + 240, o = "", k, x, d;
      d = "M0 -3"; for (x = 0; x <= W; x += 10) d += "L" + x + " " + n(Math.sin(x / 38.2) * 2); d += "V9H0Z";
      o += '<path d="' + d + '" fill="#FBF7EC" stroke="none"/>';
      for (k = 0; k < 3; k++) { d = ""; for (x = 0; x <= W; x += 8) d += (d ? "L" : "M") + x + " " + n(Math.sin(x / 38.2 + k * .5) * (2 - k * .4) + k * 4.2); o += ink(d, [2.4, 1.3, .9][k]); }
      return o;
    }
    function wetwood() {                                                  // the same trunks, soaked
      var d = "", e = "";
      trunks().forEach(function (t) { d += hatch([[t.x - t.w, t.y], [t.x + t.w, t.y], [t.x + t.w * .74, G.foot - 16], [t.x - t.w * .74, G.foot - 16]], 2.7 * G.s, Math.PI / 2, { cut: [14, 60], skip: [2, 6] }); e += hatch([[t.x + t.w * .2, t.y], [t.x + t.w, t.y], [t.x + t.w * .74, G.foot - 16], [t.x + t.w * .1, G.foot - 16]], 3.4, .5); });
      return ink(d, 1.25) + ink(e, .9);
    }
    function pipe() {                                                     // the well: a narrow pipe with a lid laid open
      var x = G.well, o = "";
      o += ink("M" + (x - 11) + " " + (G.g - 5) + "V" + G.deep + "M" + (x + 11) + " " + (G.g - 5) + "V" + G.deep, 2.4) + ink("M" + (x - 15) + " " + (G.g - 5) + "h9M" + (x + 6) + " " + (G.g - 5) + "h9", 4);
      for (var y = G.deep - 48; y < G.deep; y += 6) o += ink("M" + (x - 11) + " " + y + "h6M" + (x + 11) + " " + y + "h-6", 1);
      o += ink(hatch([[x + 5, G.g], [x + 11, G.g], [x + 11, G.deep], [x + 5, G.deep]], 4, .4), .7);
      return o;
    }
    function run() {                                                      // where the hose lies
      var t = G.tap, g = G.g - 5, x = G.loop, w = G.well;
      if (G.w < 500) return "M" + (t[0] - 34) + " " + (t[1] + 42) + "C" + (t[0] - 38) + " " + (g - 4) + " " + (t[0] - 28) + " " + g + " " + (x + 6) + " " + g + "C" + (x - 14) + " " + g + " " + (w + 4) + " " + (g - 34) + " " + (w + 1) + " " + (g + 4) + "V" + (g + 34);
      return "M" + (t[0] - 34) + " " + (t[1] + 42) + "C" + (t[0] - 40) + " " + (g - 14) + " " + (t[0] - 10) + " " + (g + 1) + " " + (x + 26) + " " + g + "C" + (x + 2) + " " + g + " " + (x - 30) + " " + (g - 4) + " " + (x - 24) + " " + (g - 14) + "C" + (x - 16) + " " + (g - 25) + " " + (x + 22) + " " + (g - 22) + " " + (x + 20) + " " + (g - 11) + "C" + (x + 16) + " " + (g + 2) + " " + (x - 26) + " " + (g + 2) + " " + (w + 24) + " " + (g - 2) + "C" + (w + 8) + " " + (g - 6) + " " + (w + 2) + " " + (g - 26) + " " + (w + 1) + " " + (g + 2) + "V" + (g + 34);
    }
    function pressed(full) {
      var d = run(), w = G.hose;
      return full ? ink(d, w + 3) + '<path d="' + d + '" stroke="' + BRICK + '" stroke-width="' + w + '"/><path d="' + d + '" stroke="#F3D9CB" stroke-width="1.500" stroke-dasharray="15 9" transform="translate(-1 -1.500)"/>'
        : ink(d, w * .55 + 2.4) + '<path d="' + d + '" stroke="' + BRICK + '" stroke-width="' + n(w * .55) + '"/>';
    }
    function post() {
      var x = G.tap[0], y = G.tap[1], g = G.g;
      return solid("M" + (x - 6) + " " + g + "V" + (y + 20) + "q0 -9 6 -9t6 9V" + g + "Z", 1.8) + ink(hatch(box(x, y + 18, 6, g - y - 18), 3, .5), 1) + solid("M" + (x - 15) + " " + g + "l3 -8h24l3 8Z", 1.6) +
        solid("M" + (x - 4) + " " + (y + 22) + "H" + (x - 28) + "q-12 0 -12 13v7h12v-5q0 -3 4 -3H" + (x - 4) + "Z", 1.8) + ink("M" + (x - 41) + " " + (y + 41) + "h14", 3.4) + ink("M" + (x - 26) + " " + (y + 30) + "h18", 1);
    }
    function wheel() {
      var o = '<g transform="translate(32 32)"><circle r="24" stroke-width="9"/><circle r="24" stroke="' + BRICK + '" stroke-width="5.600"/><path d="M-19 -15A24 24 0 0 1 8 -23" stroke="#F3D9CB" stroke-width="1.300"/>';
      for (var i = 0; i < 4; i++) o += '<g transform="rotate(' + i * 90 + ')"><path d="M0 -5V-21" stroke-width="7"/><path d="M0 -5V-21" stroke="' + BRICK + '" stroke-width="3.800"/></g>';
      return o + '<circle r="7.500" fill="' + PAPER + '" stroke-width="2.200"/><circle r="2.500" fill="' + INK + '" stroke="none"/></g>';
    }
    function leader(a, b, c, d) { return ink("M" + a + " " + b + "L" + c + " " + d, 1.2) + '<circle cx="' + c + '" cy="' + d + '" r="2.600" fill="' + INK + '" stroke="none"/>'; }

    function level(y, m) {                                                // the window slides, the drawing in it stays
      return m ? "translateY(" + -y + "px)" : "translateY(" + y + "px)";
    }
    var scene = {
      build: function (wide) {
        G = wide ? BIG : SMALL; seed = 11;
        world.open(G.w, G.h);
        world.layer(sky() + soil() + church());
        function win(art, cls) { var out = world.layer("", 0, 0, 0, 0, null, "fw-clip fw-move"), inn = world.layer(art, 0, 0, 0, 0, out, "fw-move"); return [out, inn]; }
        el.fallbox = world.layer("", G.well - 5, G.g + 26, 10, G.low - G.g - 20, null, "fw-clip fw-move");
        el.fall = world.layer(ink(hatch(box(1.5, 0, 7, G.h), 3.4, Math.PI / 2, { cut: [16, 40], skip: [4, 12] }), 1.7), 0, -160, 10, G.h, el.fallbox, "fw-move");
        el.a = win(water());
        world.layer(under());
        el.b = win(wetwood() + water(true));
        el.skin = world.layer("", 0, 0, G.w, 14, null, "fw-move");
        el.drift = world.layer(surface(), -240, 0, G.w + 240, 14, el.skin, "fw-move");
        world.layer(pipe() + post());
        el.limp = world.layer(pressed(false), 0, 0, 0, 0, null, "fw-move");
        el.fullout = world.layer("", 0, 0, 0, 0, null, "fw-clip fw-move"); el.fullin = world.layer(pressed(true), 0, 0, 0, 0, el.fullout, "fw-move");
        var big = 29 / 24 * (wide ? 1 : 1.12);
        el.wheel = world.layer(wheel(), G.tap[0] - 32, G.tap[1] - 32, 64, 64, null, "fw-move"); el.big = big;
        var a = G.tower, c = G.granite, d = G.dry;
        world.layer(leader(a[3], a[1] + (wide ? 0 : 12), G.cx + 40 * G.s, G.g - 214 * G.s));
        world.tag("tower", a[0], a[1], a[2]); world.tag("granite", c[0], c[1], "mid"); world.tag("trunks", G.trunks[0], G.trunks[1], "mid");
        el.dry = world.tag("low", d[0], d[1], d[2] + (wide ? "" : " two")); if (!wide) el.dry.style.width = "156px";
        el.grab = document.createElement("div"); el.grab.className = "fw-grab"; world.el.appendChild(el.grab);
        var size = Math.max(64, 56 / world.k); el.grab.style.cssText = "width:" + size + "px;height:" + size + "px;left:" + (G.tap[0] - size / 2) + "px;top:" + (G.tap[1] - size / 2) + "px";
        el.grab.onpointerdown = down; el.grab.onpointermove = turn; el.grab.onpointerup = el.grab.onpointercancel = up;
      },
      at: function (y, on, turned) {
        [el.a, el.b].forEach(function (w) { put(w[0], level(y)); put(w[1], level(y, true)); });
        put(el.skin, "translateY(" + (y - 2) + "px)"); put(el.drift, "translateX(0)");
        put(el.fullout, "translateX(" + (on ? 0 : G.w) + "px)"); put(el.fullin, "translateX(" + (on ? 0 : -G.w) + "px)");
        put(el.wheel, "scale(" + el.big + ") rotate(" + turned + "deg)"); put(el.fallbox, null, 0); el.dry.style.opacity = on ? 0 : 1; el.dry.style.visibility = on ? "hidden" : "";
      },
      start: function () { scene.at(G.low, false, el.turned || 0); },
      end: function () { el.turned = 0; scene.at(G.high, true, 90); },
      nudge: function (s) { s.to(el.wheel, [0, 14, 0].map(function (a) { return { transform: "scale(" + el.big + ") rotate(" + a + "deg)", easing: "ease-in-out" }; }), 0, 1000); },
      play: function (s) {
        var from = el.turned || 0, t0 = 350, t1 = 1250, up = 4200, span = G.tap[0] - G.well + 60, x0 = G.tap[0] - 20, x1 = x0 - span;
        s.to(el.wheel, [{ transform: "scale(" + el.big + ") rotate(" + from + "deg)" }, { transform: "scale(" + el.big + ") rotate(90deg)" }], 0, 350, PRESS);
        s.to(el.fullout, [{ transform: "translateX(" + x0 + "px)" }, { transform: "translateX(" + x1 + "px)" }], t0, t1 - t0);
        s.to(el.fullin, [{ transform: "translateX(" + -x0 + "px)" }, { transform: "translateX(" + -x1 + "px)" }], t0, t1 - t0);
        s.fade(el.fallbox, 0, 1, t1 - 60, 120); s.to(el.fall, [{ transform: "translateY(0)" }, { transform: "translateY(155px)" }], t1 - 60, up);
        [el.a, el.b].forEach(function (w) {
          s.to(w[0], [{ transform: level(G.low) }, { transform: level(G.high) }], t1, up, SOFT);
          s.to(w[1], [{ transform: level(G.low, true) }, { transform: level(G.high, true) }], t1, up, SOFT);
        });
        s.to(el.skin, [{ transform: "translateY(" + (G.low - 2) + "px)" }, { transform: "translateY(" + (G.high - 2) + "px)" }], t1, up, SOFT);
        s.to(el.drift, [{ transform: "translateX(0)" }, { transform: "translateX(240px)" }], t1 - 200, up + 500, "cubic-bezier(.3,0,.5,1)");
        s.fade(el.dry, 1, 0, t1, 400); s.fade(el.fallbox, 1, 0, t1 + up - 260, 260);
        s.at(t0, function () { me.say(world.words.during); });
        return t1 + up + 100;
      }
    };
    // a hand on the wheel: a quarter turn, or a tap; letting go early finishes the turn
    var held = null;
    function angle(e) { var b = el.grab.getBoundingClientRect(); return Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2) * 57.3; }
    function down(e) { if (me.busy() || e.button) return; e.preventDefault(); if (me.done()) me.clear(); me.quiet(); held = { id: e.pointerId, a: angle(e) }; el.turned = 0; el.grab.setPointerCapture(e.pointerId); }
    function turn(e) { if (!held || e.pointerId !== held.id) return; var d = angle(e) - held.a; held.a = angle(e); if (d > 180) d -= 360; if (d < -180) d += 360; el.turned = Math.max(0, Math.min(90, el.turned + Math.abs(d))); put(el.wheel, "scale(" + el.big + ") rotate(" + el.turned + "deg)"); if (el.turned >= 90) up(e); }
    function up(e) { if (!held || e.pointerId !== held.id) return; held = null; me.play(); }
    me = frame(work, world, scene);
    me.go.addEventListener("click", function () { me.play(); });
  }
  near(3, hose);
})();
