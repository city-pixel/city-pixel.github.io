/* Hands-on work 5 (reports/website/feel/WORK_5.md). The words are in the page; this file only draws and moves. */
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
  // ------------------------------------------------------------------ 5. Pick a day for spaghetti
  /* Flat scenery, like a paper theatre: brick houses one behind another up an alley, and a washing line between each pair.
     The seven cloths on the first line are the buttons. */
  var BIG = { w: 960, h: 640, vx: 480, vy: -40, line: 376, edge: 398, cloth: [98, 128], rows: [[150, 376], [260, 376], [370, 376], [480, 376], [590, 376], [700, 376], [810, 376]], back: { w: 96, h: 124, step: 110, s: .7, q: .7 }, slip: 584, plate: 1, prince: 532 };
  var SMALL = { w: 480, h: 600, vx: 240, vy: -30, line: 272, edge: 226, cloth: [98, 114], rows: [[72, 272], [184, 272], [296, 272], [408, 272], [128, 420], [240, 420], [352, 420]], back: { w: 55, h: 74, step: 62, s: .8, q: .7 }, slip: 568, plate: 1, prince: 402 };
  var WED = 2;

  function spaghetti(work) {
    var stage = work.querySelector(".fl-stage"), world = new World(stage), G, el = {}, me, days = world.words.days, picked = 0;

    function bricks(x, y, w, h, s, weight) {                              // courses with their joints; some bricks darker
      var c = 9 * s, d = "", j = "", dark = "", k = 0, v, u;
      for (v = y; v < y + h; v += c, k++) {
        d += "M" + n(x) + " " + n(v + r(-.3, .3)) + "H" + n(x + w);
        for (u = x + (k % 2 ? 11 : 0) * s; u < x + w; u += 22 * s) { if (u > x + 1) j += "M" + n(u) + " " + n(v) + "v" + n(c); if (r(0, 1) < .16) dark += hatch(box(Math.max(x, u), v, Math.min(22 * s, x + w - Math.max(x, u)), c), Math.max(1.6, 2.2 * s), .5); }
      }
      return ink(d + j, weight) + ink(dark, weight);
    }
    function windowAt(x, y, w, h, s, flip) {
      var o = solid(poly(box(x - 3 * s, y - 5 * s, w + 6 * s, h + 10 * s)), 1.2 * s + .3) + '<path d="' + poly(box(x, y, w, h)) + '" fill="' + INK + '" stroke="none"/>';
      o += '<path stroke="' + PAPER + '" stroke-width="' + n(1.7 * s) + '" d="M' + n(x + w / 2) + " " + n(y) + "v" + n(h) + "M" + n(x) + " " + n(y + h / 2) + "h" + n(w) + '"/><path stroke="' + PAPER + '" stroke-width="' + n(.8 * s) + '" opacity=".7" d="' + hatch(box(x + 2 * s, y + 2 * s, w - 4 * s, h * .45), 4 * s, -.9) + '"/>';
      o += solid(poly(box(x - 6 * s, y + h + 4 * s, w + 12 * s, 5 * s)), 1.2 * s + .3);
      var q = flip ? x + w + 4 * s : x - 4 * s - w * .5;                   // one shutter, folded back
      return o + solid(poly(box(q, y - 2 * s, w * .5, h + 4 * s)), 1.1 * s + .3) + ink(hatch(box(q + 2 * s, y + 1 * s, w * .5 - 4 * s, h - 2 * s), 3.4 * s, 0), .9 * s + .2);
    }
    function houses() {
      var o = "", k, s = [1], i;
      for (i = 0; i < 7; i++) s.push(G.back.s * Math.pow(G.back.q, i));
      function edge(z) { return G.edge * z; }
      for (k = s.length - 1; k >= 0; k--) {                               // the far ones first
        var z = s[k], out = k ? edge(s[k - 1]) : G.vx + 4, inn = edge(z), w = out - inn, foot = k ? G.vy + (G.h + 40 - G.vy) * z : G.h + 4, light = .35 + .75 * z;
        [-1, 1].forEach(function (side) {
          var x = side < 0 ? G.vx - out : G.vx + inn, ww = 34 * Math.sqrt(z);
          o += solid(poly(box(x, -6, w, foot + 6)), .6 + 1.2 * z) + '<g opacity="' + n(.55 + .45 * z) + '">' + bricks(x, -4, w, foot + 4, .45 + .55 * z, light * .8);
          for (var y = (k % 2 ? 66 : 26) * z + (k ? 0 : 40); y < foot - 90 * z; y += 172 * Math.max(.34, z)) if (w > 26) o += windowAt(x + w / 2 - ww / 2 * Math.min(1, w / 80), y, ww * Math.min(1, w / 80), 60 * z * Math.min(1, w / 60), Math.min(z, w / 80), side > 0);
          o += "</g>" + (side < 0 ? "" : ink(hatch(box(x, -4, Math.min(w, 9 + 10 * z), foot), 3, 1.1), light));
        });
      }
      return o;
    }
    function paving() {                                                   // worn stones, climbing the alley
      var o = "", d = "", in_ = "", y = 0, k = 0;
      while (y < G.h + 6) {
        var z = (y - G.vy) / (G.h + 40 - G.vy), H = Math.max(3, 19 * z), half = G.edge * Math.min(1, z * 1.45) + 4, u = 44 * z;
        for (var x = G.vx - half + (k % 2 ? 0 : -u / 2); x < G.vx + half; ) {
          var w = u * r(.8, 1.2), c = Math.min(3.4, 5 * z);
          d += "M" + n(x + c + 1) + " " + n(y + 1) + "h" + n(w - 2 * c - 2) + "q" + n(c) + " 0 " + n(c) + " " + n(c) + "v" + n(H - 2 * c - 1) + "q0 " + n(c) + " " + n(-c) + " " + n(c) + "h" + n(-w + 2 * c + 2) + "q" + n(-c) + " 0 " + n(-c) + " " + n(-c) + "v" + n(-H + 2 * c + 1) + "q0 " + n(-c) + " " + n(c) + " " + n(-c);
          if (z > .3 && r(0, 1) < .6) in_ += "M" + n(x + w * .3) + " " + n(y + H - 4 * z - 1) + "h" + n(w * r(.3, .5)) + (r(0, 1) < .5 ? "M" + n(x + w * .5) + " " + n(y + H - 7 * z - 1) + "h" + n(w * .3) : "");
          x += w;
        }
        y += H; k++;
      }
      return ink(d, .8, ".6") + ink(in_, .9, ".6");
    }
    function rope(x0, x1, y, w) { return ink("M" + n(x0) + " " + n(y - 5) + "Q" + n((x0 + x1) / 2) + " " + n(y + 7) + " " + n(x1) + " " + n(y - 5), w); }
    function clothPath(w, h, long) { return "M" + n(-w / 2) + " 0Q" + n(-w / 4) + " 4 0 1.500T" + n(w / 2) + " 0C" + n(w / 2 - 2) + " " + n(h * .4) + " " + n(w / 2 + 2) + " " + n(h * .7) + " " + n(w / 2 - 1) + " " + n(h) + "Q" + n(w * .36) + " " + n(h + 5) + " " + n(w * .2) + " " + n(h - 1) + "T" + n(-w * .12) + " " + n(h + 1) + "T" + n(-w / 2 + 1) + " " + n(h - 1) + "C" + n(-w / 2 - 3) + " " + n(h * .6) + " " + n(-w / 2 + 3) + " " + n(h * .4) + " " + n(-w / 2) + " 0Z"; }
    function cloth(w, h, far) {
      var o = '<path d="' + clothPath(w, h) + '" fill="#0F0E0D" fill-opacity=".16" stroke="none" transform="translate(' + n(w * .05) + " " + n(h * .05) + ')"/><path d="' + clothPath(w, h) + '" fill="#FBF7EC" stroke-width="' + (far ? 1.1 : 1.7) + '"/>', d = "", i;
      for (i = -4; i < 4; i++) d += "M" + n(w * (i + .5) / 9) + " " + n(h - 3 + (i % 2 ? 2 : 0)) + "q" + n(r(-2, 1)) + " " + n(-h * .06) + " " + n(r(-1, 2)) + " " + n(-h * r(.07, .16));
      for (i = 0; i < 3; i++) d += "M" + n(-w * .47 + i * 3) + " " + n(h * (.06 + .05 * i)) + "q" + 3 + " " + n(h * .2) + " 1 " + n(h * (.5 - i * .1)) + "M" + n(w * .42 + i * 2.500) + " " + n(h * .05) + "q-3 " + n(h * .4) + " 1 " + n(h * (.84 - i * .06));
      for (i = h * .14; i < h - 5; i += far ? 5 : 3.6) d += "M" + n(w / 2 - 2.500) + " " + n(i) + "l" + n(-w * r(.03, .08)) + " 1.500";
      o += ink(d, .75, ".75");
      [-.36, .36].forEach(function (q) { o += solid("M" + n(w * q - 2.4) + " " + n(far ? 5 : 9) + "v" + (far ? -10 : -17) + "q2.400 -3 4.800 0v" + (far ? 10 : 17) + "Z", far ? .8 : 1.2); });
      return o;
    }
    function dish(few) {                                                  // a plate from a little above, heaped high; the sauce is the only red
      var o = '<ellipse cy="5" rx="45" ry="20" fill="#0F0E0D" fill-opacity=".22" stroke="none"/><ellipse rx="44" ry="19.500" fill="' + PAPER + '" stroke-width="2"/><ellipse cy="-1" rx="37" ry="14.500" stroke-width=".9"/>', d = "", i, t;
      if (!few) o += ink(hatch([[4, 14], [38, 3], [42, 5], [30, 14], [8, 18]], 2.6, -.5), .8);
      o += solid("M-35 1C-37 -9 -30 -19 -21 -26C-13 -36 9 -38 19 -28C29 -21 37 -10 35 0C27 10 -25 11 -35 1Z", 1.7, "#FBF1D6");
      seed = 41; o += ink(hatch([[8, -30], [22, -24], [34, -3], [30, 5], [14, 7]], 3, .9), few ? .8 : 1);
      function strand(p) { o += few ? ink(p, 1.3) : ink(p, 3.900) + '<path d="' + p + '" stroke="#FFF8E2" stroke-width="2.300"/>'; }
      for (i = 0; i < (few ? 8 : 24); i++) {                              // long strands that loop over the heap
        var a = r(0, 6.283), q = r(.1, .8), x = Math.cos(a) * 24 * q, y = -11 + Math.sin(a) * 13 * q, w = r(10, 17), v = r(6, 11), f = r(0, 1) < .5 ? -1 : 1;
        strand("M" + n(x - w * f) + " " + n(y + v * .4) + "C" + n(x - w * .7 * f) + " " + n(y - v) + " " + n(x + w * .5 * f) + " " + n(y - v * 1.1) + " " + n(x + w * .8 * f) + " " + n(y) + (i % 2 ? "" : "C" + n(x + w * f) + " " + n(y + v) + " " + n(x) + " " + n(y + v * .9) + " " + n(x - w * .2 * f) + " " + n(y + v * .1)));
      }
      if (!few) { strand("M-31 -3C-43 3 -44 13 -35 15C-29 16 -28 10 -32 9"); strand("M28 0C39 3 42 12 34 14"); strand("M-16 4C-18 13 -8 17 -4 12S4 7 9 13"); }
      o += '<path d="M-21 -22C-20 -31 -10 -37 1 -37C13 -37 21 -30 20 -22C19 -16 15 -20 13 -16C11 -8 7 -10 6 -16C4 -20 0 -20 -2 -14C-4 -8 -8 -10 -9 -16C-11 -20 -20 -16 -21 -22Z" fill="' + BRICK + '" stroke-width="1.500"/><path d="M-9 -28C-6 -33 -1 -34 3 -33M-3 -24C1 -27 5 -28 9 -26" stroke="#F3D9CB" stroke-width="1.200"/>';
      if (!few) o += solid("M19 -33L41 -58Q46 -60 45 -55L24 -29Z", 1.3) + solid("M12 -24Q12 -32 19 -34L25 -28Q22 -22 14 -21Z", 1.3) + ink("M13 -23l-7 7M15 -22l-6 7M18 -22l-5 7", 1.7);
      return o;
    }
    function fish() {                                                     // Friday: a cod, dark along the back
      var B = [[-43, 1], [-36, -8], [-24, -14], [-8, -16], [10, -11], [25, -5], [25, 4], [10, 9], [-8, 14], [-24, 13], [-36, 8]];
      var o = solid("M24 -4L42 -15C38 -5 38 5 43 15L24 4Z", 1.7) + ink("M26 -2L39 -11M26 0H38M26 2L39 11M26 -1L38 -6M26 1L38 6", .8);
      o += solid("M-19 -14L-10 -23L-2 -15ZM1 -14L9 -21L14 -11ZM-10 14L-6 20L4 11Z", 1.3) + ink("M-14 -15l4 -6M-9 -16l1 -5M5 -14l4 -5M9 -13l1 -5M-5 14l1 4M-1 13l-1 4", .8);
      o += solid("M-43 1C-37 -10 -23 -17 -7 -16C8 -14 17 -7 27 -5V4C16 6 8 13 -7 14C-23 16 -36 11 -43 1Z", 1.9);
      o += ink(hatch([[-32, -10], [-8, -16], [10, -11], [25, -5], [25, -1], [4, -4], [-20, -5]], 2.3, .5), 1.1) + ink(hatch(B, 5, .06, { cut: [3, 7], skip: [4, 9] }), .8) + ink(hatch([[-26, 9], [6, 8], [18, 5], [4, 11], [-10, 14], [-24, 13]], 2.4, -.5), .8);
      return o + ink("M-20 -2C-8 -5 8 -3 25 0", 1) + ink("M-24 -13C-17 -5 -18 6 -25 12", 1.6) + solid("M-17 3Q-8 2 -6 8Q-13 9 -17 3Z", 1.1) + ink("M-43 1Q-38 5 -34 4M-37 7l-1 5", 1.1) + '<circle cx="-32" cy="-4" r="3.600" fill="' + PAPER + '" stroke-width="1.200"/><circle cx="-32" cy="-4" r="1.600" fill="' + INK + '" stroke="none"/>';
    }
    function sheet() {                                                    // Monday: a bed sheet, wet and heavy
      var w = G.cloth[0] + 8, h = G.cloth[1] + 24, o = '<path d="' + clothPath(w, h) + '" fill="#FBF7EC" stroke-width="1.900"/>', d = "";
      for (var x = -w / 2 + 9; x < w / 2 - 3; x += 9.5) d += "M" + n(x) + " " + n(r(40, 54)) + "q" + n(r(-4, 4)) + " " + n(h * .3) + " " + n(r(-2, 2)) + " " + n(h * .56 - r(0, 16));
      o += ink(d, 1) + ink("M" + n(-w / 2 + 2) + " " + n(h - 14) + "q" + n(w * .25) + " 6 " + n(w * .5) + " 1t" + n(w * .5 - 4) + " 0M" + n(-w / 2 + 2) + " " + n(h - 11) + "q" + n(w * .25) + " 6 " + n(w * .5) + " 1t" + n(w * .5 - 4) + " 0", .9) + ink(hatch([[w / 2 - 15, 8], [w / 2 - 2, 8], [w / 2 - 2, h - 16], [w / 2 - 12, h - 16]], 3, .5), .9);
      [-26, 4, 31].forEach(function (q, i) { o += solid("M" + q + " " + (h + 7 + i * 3) + "q-3.500 6 0 8q3.500 -2 0 -8Z", 1.1); });
      [-.36, .36].forEach(function (q) { o += solid("M" + n(w * q - 2.4) + " 9v-17q2.400 -3 4.800 0v17Z", 1.2); });
      return o;
    }
    function week(z) {                                                    // one line further up the alley, spaghetti on its Wednesday
      var b = G.back, y = G.vy + (G.line - G.vy) * z, o = rope(G.vx - G.edge * z, G.vx + G.edge * z, y, .5 + z), i;
      for (i = 0; i < 7; i++) o += '<g transform="translate(' + n(G.vx + (i - 3) * b.step * z) + " " + n(y) + ") scale(" + z.toFixed(3) + ')">' + cloth(b.w, b.h, true) + (i === WED ? '<g transform="translate(0 ' + n(b.h * .72) + ") scale(" + n(b.w / 102) + ')">' + dish(z < .5) + "</g>" : "") + "</g>";
      return o;
    }

    function spot(i, high) { var two = i === 6; return "translate(" + (G.rows[i][0] + (two ? 25 : 0)) + "px," + (G.rows[i][1] + G.cloth[1] * .76 - (high || 0)) + "px) scale(" + G.plate * (two ? .56 : 1) + ")"; }   // Sunday already has its own plate: two small ones, side by side
    var scene = {
      pick: true,
      build: function (wide) {
        G = wide ? BIG : SMALL; seed = 9; var i;
        world.open(G.w, G.h);
        world.layer('<rect width="' + G.w + '" height="' + G.h + '" fill="' + PAPER + '" stroke="none"/>' + paving() + houses());
        el.weeks = [];
        for (i = 5; i >= 0; i--) { seed = 90 + i; el.weeks[i] = world.layer(week(G.back.s * Math.pow(G.back.q, i)), 0, 0, 0, 0, null, "fw-move"); }
        el.front = world.layer("", 0, 0, 0, 0, null, "fw-move"); el.front.style.transformOrigin = "50% " + G.line + "px";
        var ropes = rope(G.vx - G.edge, G.vx + G.edge, G.rows[0][1], 2.4) + (G.rows[6][1] !== G.rows[0][1] ? rope(G.vx - G.edge, G.vx + G.edge, G.rows[6][1], 2.4) : "");
        world.layer(ropes, 0, 0, 0, 0, el.front);
        el.days = days.map(function (d, k) {
          var b = document.createElement("button"), w = G.cloth[0], h = G.cloth[1];
          b.type = "button"; b.className = "fw-day"; b.style.cssText = "pointer-events:auto;left:" + (G.rows[k][0] - w / 2) + "px;top:" + (G.rows[k][1]) + "px;width:" + w + "px;height:" + h + "px";
          b.innerHTML = '<svg aria-hidden="true" focusable="false" width="' + w + '" height="' + h + '" style="overflow:visible;display:block" fill="none" stroke="' + INK + '" stroke-linecap="round" stroke-linejoin="round"><g transform="translate(' + w / 2 + ' 0)">' + cloth(w, h) + "</g></svg>";
          var s = document.createElement("span"); s.textContent = d.name; b.appendChild(s);
          b.addEventListener("click", function () { pick(k); });
          el.front.appendChild(b); return b;
        });
        function on(k, art, y) { return world.layer('<g transform="translate(' + G.rows[k][0] + " " + (G.rows[k][1] + (y || 0)) + ')">' + art + "</g>", 0, 0, 0, 0, null, "fw-move"); }
        el.sheet = on(0, sheet() + '<text y="' + n(27 / Math.max(.7, world.k)) + '" text-anchor="middle" fill="#1D2327" stroke="none" font-weight="650" style="font-family:var(' + (/[a-z]/.test(days[0].name) ? "--serif" : "--sans") + ')" font-size="' + n(17 / world.k) + '">' + days[0].name + "</text>");
        el.fish = on(4, fish(), G.cloth[1] * .64); el.sunday = on(6, '<g transform="translate(-25 0) scale(' + G.plate * .56 + ')">' + dish() + "</g>", G.cloth[1] * .76);
        el.plate = world.layer(dish(), 0, 0, 1, 1, null, "fw-move");
        el.answer = world.tag("", G.vx, G.slip, "mid", "fw-answer"); el.answer.removeAttribute("aria-hidden"); el.answer.setAttribute("role", "status");
        el.prince = world.tag("prince", G.rows[WED][0], G.prince, "mid");
      },
      set: function (end) {
        put(el.plate, spot(WED), end ? 1 : 0); [el.sheet, el.fish, el.sunday].forEach(function (e) { e.style.opacity = 0; }); el.weeks.forEach(function (e) { put(e, "none", end ? 1 : 0); });
        el.prince.style.opacity = end ? 1 : 0; el.answer.style.opacity = end && still.matches ? 1 : 0; put(el.front, "none");
        el.days.forEach(function (b) { b.removeAttribute("aria-disabled"); });
      },
      start: function () { scene.set(false); }, end: function () { scene.set(true); if (!still.matches) el.answer.textContent = ""; },
      say: function (i) { el.answer.textContent = days[i].answer; if (window.flMark) window.flMark(el.answer); },
      now: function (i) { scene.say(i); },
      nudge: function (s) { s.to(el.front, [0, .9, -.5, 0].map(function (a) { return { transform: "skewX(" + a + "deg)", easing: "ease-in-out" }; }), 0, 1300); },
      play: function (s, i) {
        var other = { 0: el.sheet, 4: el.fish }[i], go = 2500, t;
        el.days.forEach(function (b) { b.setAttribute("aria-disabled", "true"); });
        scene.say(i);
        if (i === 6) s.fade(el.sunday, 0, 1, 0, 120);
        s.fade(el.plate, 0, 1, 60, 140); s.to(el.plate, [{ transform: spot(i, 90) }, { transform: spot(i) }], 60, 350, "cubic-bezier(.3,0,.4,1.35)");
        s.fade(el.answer, 0, 1, 300, 200);
        if (other) { s.fade(el.plate, 1, 0, 620, 200); s.fade(other, 0, 1, 560, 260); s.fade(other, 1, 0, go - 160, 200); s.fade(el.plate, 0, 1, go - 200, 160); }
        if (i !== WED) {
          s.fade(el.answer, 1, 0, go - 100, 200);
          s.to(el.plate, [{ transform: spot(i), easing: "cubic-bezier(.5,0,.3,1)" }, { transform: spot(WED) }], go, 900);
          if (i === 6) s.fade(el.sunday, 1, 0, go + 300, 400);
          t = go + 900;
        } else { t = go; s.fade(el.answer, 1, 0, t - 100, 200); }
        s.fade(el.prince, 0, 1, t, 300); t += 500;
        el.weeks.forEach(function (e, k) { s.fade(e, 0, 1, t + k * 300, 200); s.to(e, [{ transform: "translateY(-14px)" }, { transform: "translateY(0)" }], t + k * 300, 420, PRESS); });
        return t + 2000;
      }
    };
    function pick(i) { if (me.busy()) return; picked = i; me.play(i); }
    me = frame(work, world, scene);
    var first = me.go.textContent;
    me.go.addEventListener("click", function () {
      if (me.busy()) return;
      if (me.done()) { me.clear(); el.answer.textContent = ""; me.go.textContent = first; return; }
      pick(Math.floor(Math.random() * 7));
    });
  }
  near(5, spaghetti);
})();
