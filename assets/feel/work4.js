/* Hands-on work 4 (reports/website/feel/WORK_4.md). The words are in the page; this file only draws and moves. */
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
  // ------------------------------------------------------------------ 4. Stop Revere
  /* The road from above, at night: a white-line engraving, moonlight cut out of the dark. The men are only lights, the
     patrol only marks. Nobody recorded the exact paths, so they are drawn as plain easy curves. */
  var NIGHT = "#22201E", LIGHT = "#FFF6DC";
  var BIG = { w: 960, h: 640, road: 436, half: 27, shut: 452, gap: [566, 628], wall: [[318, 404], [296, 330], [262, 236], [250, 130], [222, -10]], wood: [704, 0, 256, 232], canopy: 27,
    wait: [[404, -66], [436, -84], [398, 62], [430, 80]], start: { r: 730, p: 846, d: 908 }, stop: { r: 512, p: 566, d: 634 },
    field: { r: [556, 306], p: [510, 322] }, caught: [668, 238], jump: [262, 236], over: [[168, 262], [112, 338]], west: 86, east: 878,
    trees: [[70, 90, 24], [118, 62, 19], [96, 128, 17], [404, 372, 0], [360, 540, 25], [402, 566, 19], [752, 556, 27], [800, 584, 20], [46, 560, 22], [384, 60, 15], [604, 60, 17]],
    tags: { west: [18, 528, "left"], east: [942, 528, "right"], wood: [838, 92, "mid"], reached: [18, 338, "left"] } };
  var SMALL = { w: 480, h: 600, road: 414, half: 27, shut: 176, gap: [252, 312], wall: [[122, 384], [112, 320], [92, 244], [88, 120], [70, -10]], wood: [322, 0, 160, 204], canopy: 25,
    wait: [[134, -68], [164, -86], [128, 62], [160, 82]], start: { r: 262, p: 368, d: 436 }, stop: { r: 232, p: 276, d: 330 },
    field: { r: [270, 292], p: [216, 306] }, caught: [286, 208], jump: [92, 244], over: [[46, 276], [38, 340]], west: 64, east: 420,
    trees: [[30, 80, 22], [44, 118, 15], [170, 540, 24], [204, 566, 18], [370, 560, 24], [168, 62, 15], [250, 44, 16]],
    tags: { west: [12, 520, "left"], east: [468, 520, "right"], wood: [404, 74, "mid"], reached: [12, 330, "left"] } };

  function revere(work) {
    var stage = work.querySelector(".fl-stage"), world = new World(stage), G, el = {}, me, way = {};
    function road(x) { return G.road + 15 * Math.sin(x / 150 + .6) + 5 * Math.sin(x / 57); }
    function band(up, from, to) { var d = ""; for (var x = from; x <= to; x += 10) d += (d ? "L" : "M") + x + " " + n(road(x) + up); return d; }

    function tree(x, y, R) {                                              // a crown from above, moonlit at the upper left
      var o = '<path d="M' + n(x + R * .25) + " " + n(y + R * .3) + "m" + n(-R) + " 0a" + R + " " + R + " 0 1 0 " + 2 * R + " 0a" + R + " " + R + " 0 1 0 " + -2 * R + ' 0" fill="#100F0E" stroke="none"/>';
      var k = Math.max(8, Math.round(R * .5)), d = "", i, a, p = [], lit = "", dim = "";
      for (i = 0; i < k; i++) { a = i / k * 6.283 + r(-.1, .1); p.push([x + Math.cos(a) * R * r(.88, 1.04), y + Math.sin(a) * R * r(.88, 1.04)]); }
      for (i = 0; i < k; i++) { var q = p[(i + 1) % k]; d += (i ? "" : "M" + n(p[0][0]) + " " + n(p[0][1])) + "A" + n(R * .3) + " " + n(R * .3) + " 0 0 1 " + n(q[0]) + " " + n(q[1]); }
      o += '<path d="' + d + 'Z" fill="' + NIGHT + '" stroke-width="1.300"/>';
      for (i = 0; i < R * 1.9; i++) {                                     // leaves: small curved cuts, thick toward the moon
        a = r(0, 6.283); var m = Math.sqrt(r(0, .82)) * R, lx = x + Math.cos(a) * m, ly = y + Math.sin(a) * m, side = (Math.cos(a) + Math.sin(a)) * m / R;
        if (side > .5 && r(0, 1) < .7) continue;
        var c = "M" + n(lx - 3) + " " + n(ly + 1.5) + "q" + n(2) + " " + n(-4) + " 6 " + n(-2.6);
        if (side < -.15) lit += c; else dim += c;
      }
      return o + ink(lit, 1.5) + ink(dim, .7, ".7");
    }
    function wall() {                                                     // a low wall of field stones, laid along a bent line
      var o = '<g fill="' + PAPER + '" stroke="none">', p = G.wall, dark = "", i, s;
      for (i = 0; i + 1 < p.length; i++) {
        var a = p[i], b = p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
        dark += (i ? "L" : "M") + (a[0] + 5) + " " + (a[1] + 4) + "L" + (b[0] + 5) + " " + (b[1] + 4);
        for (s = 0; s < L; s += r(6.5, 10)) [-3.6, 3.6].forEach(function (side) {
          var x = a[0] + ux * s - uy * (side + r(-1, 1)), y = a[1] + uy * s + ux * (side + r(-1, 1)), w = r(3, 4.8), h = r(2.4, 3.4);
          o += '<path opacity="' + n(side < 0 ? r(.6, .8) : r(.85, 1)) + '" d="M' + n(x - w) + " " + n(y) + "l" + n(w * .5) + " " + n(-h) + "l" + n(w * 1.1) + " " + n(-h * .1) + "l" + n(w * .5) + " " + n(h) + "l" + n(-w * .6) + " " + n(h * .8) + "l" + n(-w) + " " + n(h * .1) + 'z"/>';
        });
      }
      return '<path d="' + dark + '" stroke="#0E0D0C" stroke-width="11"/>' + o + "</g>";
    }
    function fence() {
      var o = "", post = "", x, a = G.wall[0][0] + 12;
      [[a, G.gap[0]], [G.gap[1], G.w + 10]].forEach(function (s) {
        o += band(-G.half - 14, s[0], s[1]) + band(-G.half - 10.5, s[0], s[1]);
        for (x = s[0]; x <= s[1]; x += 21) post += "M" + n(x) + " " + n(road(x) - G.half - 17) + "v9";
      });
      for (x = 0; x < 3; x++) post += "M" + (G.gap[0] - 34 + x * 3) + " " + n(road(G.gap[0]) - G.half - 25 - x * 5) + "l40 -5";       // the bars, taken down
      return ink(o, 1) + ink(post, 2.4);
    }
    function ground() {
      var o = '<rect width="' + G.w + '" height="' + G.h + '" fill="' + NIGHT + '" stroke="none"/>', x, y, i, w = G.wall, top = G.road - G.half - 14, d = "", hot = "";
      function wx(v) { for (i = 0; i + 1 < w.length; i++) if (v <= w[i][1] && v >= w[i + 1][1]) return w[i][0] + (w[i][1] - v) / (w[i][1] - w[i + 1][1]) * (w[i + 1][0] - w[i][0]); return w[0][0]; }
      // the pasture: tufts in loose rows, brighter where the moon falls
      for (y = 10; y < G.road + 10; y += 10.5) for (x = wx(Math.min(y, w[0][1])) + 12 + r(0, 14); x < G.w; x += r(10, 24)) {
        if (y > road(x) - G.half - 20 || (x > G.wood[0] - 6 && y < G.wood[3] - 10)) continue;
        var g = Math.pow((x - G.w * .5) / (G.w * .26), 2) + Math.pow((y - G.road * .42) / (G.road * .4), 2), t = "M" + n(x) + " " + n(y + r(-2, 2)) + "l" + n(r(-2.4, -.6)) + " " + n(r(-6, -3.4)) + "m" + n(r(1.6, 2.8)) + " 5l" + n(r(.4, 1.6)) + " " + n(r(-6.4, -4));
        if (g < 1 ? r(0, 1) < .85 : r(0, 1) < .5) { if (g < 1) hot += t; else d += t; }
      }
      o += ink(hot, 1, ".85") + ink(d, .8, ".5");
      // west of the wall: a mown field, cut in long swathes
      var F = [[-10, -10]].concat(w.slice().reverse().map(function (p) { return [p[0] - 9, p[1]]; }), [[w[0][0] - 10, road(w[0][0]) - G.half - 6], [-10, road(0) - G.half - 6]]);
      o += ink(hatch(F, 8.4, 1.18, { cut: [20, 90], skip: [4, 16] }), .8, ".55");
      // south of the road: ploughed ground in two pieces, a grass strip between
      var cut = G.w * .52, S = [], E = [];
      for (x = -10; x <= cut - 14; x += 20) S.push([x, road(x) + G.half + 12]); S.push([cut - 60, G.h + 10], [-10, G.h + 10]);
      for (x = cut + 14; x <= G.w + 20; x += 20) E.push([x, road(x) + G.half + 12]); E.push([G.w + 20, G.h + 10], [cut - 30, G.h + 10]);
      o += ink(hatch(S, 7.6, -.24, { cut: [40, 170], skip: [3, 12] }), 1, ".6") + ink(hatch(E, 7.6, .5, { cut: [40, 170], skip: [3, 12] }), .9, ".5");
      for (d = "", y = G.road + 46; y < G.h + 8; y += 9) for (x = cut - 10 - (y - G.road) * .22 + r(0, 6); x < cut + 8 - (y - G.road) * .16; x += r(7, 12)) d += "M" + n(x) + " " + n(y) + "l" + n(r(-2, 0)) + " -6M" + n(x + 2.500) + " " + n(y) + "l" + n(r(0, 2)) + " -5";
      o += ink(d, .9, ".75");
      // the road: worn pale by wheels
      o += '<path d="' + band(-G.half, -10, G.w + 10) + "L" + band(G.half, -10, G.w + 10).slice(1).split("L").reverse().join("L") + 'Z" fill="#3B362F" stroke="none"/>';
      var rut = "";
      [-15, -11, 9, 13].forEach(function (u) { for (x = r(-20, 0); x < G.w; x += r(8, 26)) { var l = r(20, 90); rut += band(u + r(-1.5, 1.5), Math.max(-10, Math.round(x)), Math.min(G.w + 10, Math.round(x + l))); x += l; } });
      for (i = 0; i < G.w * .16; i++) { x = r(0, G.w); rut += "M" + n(x) + " " + n(road(x) + r(-22, 22)) + "h" + n(r(.4, 3)); }
      return o + ink(rut, .9, ".6") + ink(band(-G.half, -10, G.w + 10) + band(G.half, -10, G.w + 10), 1.7);
    }
    function woods() {
      var o = "", a = G.wood, x, y, R = G.canopy, row = 0;
      for (y = a[3] - R; y > -R; y -= R * 1.45, row++) for (x = a[0] + R + (row % 2 ? R * .8 : 0) + (row === 0 ? R * .6 : 0); x < G.w + R; x += R * 1.72) o = tree(n(x + r(-4, 4)), n(y + r(-4, 4)), n(R * r(.86, 1.12))) + o;
      return o + G.trees.map(function (t) { return t[2] ? tree(t[0], t[1], t[2]) : ""; }).join("");
    }

    // a smooth way through some points, as [x, y] at every part of it
    function curve(p) {
      var out = [], i, t;
      for (i = 0; i + 1 < p.length; i++) { var a = p[i - 1] || p[i], b = p[i], c = p[i + 1], d = p[i + 2] || c; for (t = 0; t < 1; t += .05) out.push([0, 1].map(function (k) { return .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); })); }
      out.push(p[p.length - 1]);
      var long = [0]; for (i = 1; i < out.length; i++) long.push(long[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
      return function (u) { var L = u * long[long.length - 1]; for (var j = 1; j < long.length - 1 && long[j] < L; j++); var f = (L - long[j - 1]) / (long[j] - long[j - 1] || 1); return [out[j - 1][0] + (out[j][0] - out[j - 1][0]) * f, out[j - 1][1] + (out[j][1] - out[j - 1][1]) * f]; };
    }
    function to(p) { return "translate(" + n(p[0]) + "px," + n(p[1]) + "px)"; }
    function travel(s, e, c, at, ms) { var f = [], i; for (i = 0; i <= 36; i++) { var t = i / 36; f.push({ transform: to(c(t * t * (3 - 2 * t) * .7 + t * .3)) }); } s.to(e, f, at, ms); }
    function onRoad(a, b, u) { var p = [], k = Math.max(2, Math.ceil(Math.abs(b - a) / 40)); for (var i = 0; i <= k; i++) { var x = a + (b - a) * i / k; p.push([x, road(x) + (u || 0)]); } return p; }
    function trail(pts) { var c = curve(pts), d = "", k = 0; for (var i = 0; i <= 200; i++) { var p = c(i / 200); d += (i ? "L" : "M") + n(p[0]) + " " + n(p[1]); } return '<path d="' + d + '" stroke="' + NIGHT + '" stroke-width="5" opacity=".8"/><path d="' + d + '" stroke="' + LIGHT + '" stroke-width="2.200" stroke-dasharray="1 7"/>'; }
    function lamp(key, side) {
      var e = world.layer('<circle r="25" fill="url(#rv-glow)" stroke="none"/><circle r="6.500" fill="' + LIGHT + '" stroke="' + NIGHT + '" stroke-width="1.500"/>', 0, 0, 1, 1, null, "fw-move"), t = world.tag(key, 0, side, "mid");
      e.appendChild(t); e.lift = e.firstChild; return e;
    }
    function mark() { return world.layer('<circle r="7" fill="' + BRICK + '" stroke="' + PAPER + '" stroke-width="2.400"/>', 0, 0, 1, 1, null, "fw-move"); }

    var scene = {
      build: function (wide) {
        G = wide ? BIG : SMALL; seed = 5;
        world.open(G.w, G.h);
        world.layer('<defs><radialGradient id="rv-glow"><stop offset="0" stop-color="#FFF6DC" stop-opacity=".75"/><stop offset=".45" stop-color="#FFF6DC" stop-opacity=".22"/><stop offset="1" stop-color="#FFF6DC" stop-opacity="0"/></radialGradient></defs><g stroke="' + PAPER + '">' + ground() + wall() + fence() + woods() + "</g>");
        var mid = (G.gap[0] + G.gap[1]) / 2, gate = [mid, road(mid) - G.half - 14], R = G.stop, F = G.field;
        way.r1 = onRoad(G.start.r, R.r); way.p1 = onRoad(G.start.p, R.p, -6); way.d1 = onRoad(G.start.d, R.d, 7);
        way.r2 = [way.r1[way.r1.length - 1], [mid - 12, road(mid) - 8], gate, F.r]; way.p2 = [way.p1[way.p1.length - 1], [mid + 6, road(mid) - 12], [gate[0] - 6, gate[1] - 6], F.p];
        way.p3 = [F.p, [(F.p[0] + G.jump[0]) / 2, (F.p[1] + G.jump[1]) / 2 - 6], G.jump].concat(G.over, [[G.west, road(G.west)]]);
        way.r3 = [F.r, [(F.r[0] + G.caught[0]) / 2 - 10, (F.r[1] + G.caught[1]) / 2], G.caught]; way.d2 = onRoad(R.d, G.east, 7);
        el.lines = [trail(way.r1.concat(way.r2.slice(1), way.r3.slice(1))), trail(way.p1.concat(way.p2.slice(1), way.p3.slice(1))), trail(way.d2)].map(function (t) { return world.layer(t, 0, 0, 0, 0, null, "fw-move"); });
        world.tag("west", G.tags.west[0], G.tags.west[1], "left"); world.tag("east", G.tags.east[0], G.tags.east[1], "right"); world.tag("wood", G.tags.wood[0], G.tags.wood[1], "mid");
        el.ring = world.layer('<circle r="34" stroke="' + PAPER + '" stroke-width="2" stroke-dasharray="5 6"/>', G.shut, road(G.shut), 1, 1, null, "fw-move");
        el.men = G.wait.map(mark); el.six = [0, 1, 2, 3, 4, 5].map(mark);
        var off = 13 + 15 / world.k; el.d = lamp("dawes", off); el.p = lamp("prescott", -off); el.r = lamp("revere", -off);
        function also(key, e, y) { var t = world.tag(key, 0, y, "mid"); e.appendChild(t); return t; }
        el.caught = also("caught", el.r, off); el.away = also("away", el.d, -off); el.reached = world.tag("reached", G.tags.reached[0], G.tags.reached[1], "left");
        if (el.grab) el.grab.remove();
        el.grab = document.createElement("div"); el.grab.className = "fw-grab"; world.el.appendChild(el.grab);
        var size = Math.max(70, 56 / world.k); el.grab.style.cssText = "width:" + size + "px;height:" + size + "px;left:" + (G.shut - size / 2) + "px;top:" + (road(G.shut) - size / 2) + "px";
        hold(el.grab);
      },
      men: function (i, shut) { var w = G.wait[i]; return shut ? [G.shut + (i % 2 ? 3 : -3), road(G.shut) + [-7.5, -23, 7.5, 23][i]] : [w[0], G.road + w[1]]; },
      hidden: function (i) { return [G.wood[0] + 40 + (i % 3) * 30, G.wood[3] - 74 + (i % 2) * 30]; },
      round: function (i) { var x = 36 + 13 / world.k; return [G.caught[0] + [x, x * .8, x, -x, -x * .8, -x][i], G.caught[1] + [-22, 0, 22, 22, 0, -22][i]]; },
      set: function (end) {
        put(el.r, to(end ? G.caught : way.r1[0])); put(el.p, to(end ? [G.west, road(G.west)] : way.p1[0])); put(el.d, to(end ? way.d2[way.d2.length - 1] : way.d1[0]));
        el.men.forEach(function (e, i) { put(e, to(scene.men(i, end))); }); el.six.forEach(function (e, i) { put(e, to(end ? scene.round(i) : scene.hidden(i)), end ? 1 : 0); });
        el.lines.concat([el.caught, el.away, el.reached]).forEach(function (e) { e.style.opacity = end ? 1 : 0; });
        put(el.ring, "scale(1)", end ? 0 : 1);
      },
      start: function () { scene.set(false); }, end: function () { scene.set(true); },
      nudge: function (s) { el.men.forEach(function (e, i) { var a = scene.men(i), b = scene.men(i, true); s.to(e, [a, [a[0] + (b[0] - a[0]) * .12, a[1] + (b[1] - a[1]) * .12], a].map(function (p) { return { transform: to(p), easing: "ease-in-out" }; }), 0, 1000); }); },
      play: function (s) {
        el.men.forEach(function (e, i) { s.to(e, [{ transform: to(scene.men(i)) }, { transform: to(scene.men(i, true)) }], i * 40, 350, PRESS); });
        s.to(el.ring, [{ transform: "scale(1)" }, { transform: "scale(.86)" }], 0, 350, PRESS);
        travel(s, el.r, curve(way.r1), 100, 1300); travel(s, el.p, curve(way.p1), 100, 1500); travel(s, el.d, curve(way.d1), 100, 1600);
        travel(s, el.r, curve(way.r2), 1650, 1150); travel(s, el.p, curve(way.p2), 1750, 1150);
        travel(s, el.d, curve(way.d2), 2000, 1700); s.fade(el.lines[2], 0, 1, 2600, 900); s.fade(el.away, 0, 1, 3500);
        travel(s, el.p, curve(way.p3), 2950, 2500);                        // over the wall, about a third of the way along
        s.to(el.p.lift, [0, 1, 0].map(function (u) { return { transform: "translateY(" + -12 * u + "px) scale(" + (1 + .5 * u) + ")", easing: u ? "ease-in" : "ease-out" }; }), 2950 + (G.w > 500 ? 1000 : 760), 520);
        travel(s, el.r, curve(way.r3), 4300, 1100);
        el.six.forEach(function (e, i) { s.fade(e, 0, 1, 4900 + i * 40, 200); s.to(e, [{ transform: to(scene.hidden(i)) }, { transform: to(scene.round(i)) }], 4950 + i * 40, 620, SOFT); });
        s.fade(el.lines[0], 0, 1, 5200, 500); s.fade(el.lines[1], 0, 1, 4600, 900); s.fade(el.caught, 0, 1, 5800); s.fade(el.reached, 0, 1, 6250); s.fade(el.ring, 1, 0, 5800, 400);
        return 6700;
      }
    };
    /* Holding: a press closes the road. Letting go early changes nothing, so the story always finishes. */
    function hold(e) {
      var late = 0;
      e.style.touchAction = "none";
      e.addEventListener("pointerdown", function (v) { if (v.button || me.busy()) return; me.go.classList.add("held"); clearTimeout(late); late = setTimeout(me.play, v.pointerType === "touch" ? 90 : 0); });
      ["pointerup", "pointercancel", "pointerleave"].forEach(function (k) { e.addEventListener(k, function (v) { if (k === "pointercancel") clearTimeout(late); me.go.classList.remove("held"); }); });
      e.addEventListener("contextmenu", function (v) { v.preventDefault(); });
    }
    me = frame(work, world, scene);
    hold(me.go);
    me.go.addEventListener("keydown", function (e) { if ((e.key === " " || e.key === "Enter") && !e.repeat && !me.busy()) { me.go.classList.add("held"); me.play(); } });
    me.go.addEventListener("keyup", function () { me.go.classList.remove("held"); });
    me.go.addEventListener("click", function (e) { if (!e.detail && !me.done()) me.play(); });
  }
  near(4, revere);
})();
