/* Hands-on work 8 (reports/website/feel/CARDS_NEXT.md, card 3). The words are in the page; this file only draws and moves. */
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
  // ------------------------------------------------------------------ 8. Rub the new land away
  /* Two maps on top of each other. Below: the ground as the 1775 map has it, with today's streets still on it wherever
     that map already shows land. Above: today's map, which the finger rubs off. So old land "won't rub", and new land
     gives way to water. Where we know a district's history but our 1775 map doesn't reach, only a round patch about the dot rubs, down to plain paper.
     Where we don't know the ground the lookup answers by itself and never comes here.
     The page's own lookup (static/modules/yourstreet.js) says which spot; nothing about it is stored or sent. */
  function street(work) {
    var stage = work.querySelector(".fl-stage"), page = document.querySelector("[data-amb=yourstreet]"), world = new World(stage), W = world.words;
    var status = work.querySelector("[role=status]"), lead = work.querySelector(".fw-lead"), el = {}, G, me, town = null, info = null, rings = {}, spot = null;
    var BIG = { w: 960, h: 560, m: 1.05 }, SMALL = { w: 480, h: 460, m: .86 }, SHEET = "#FBF7EC", LAND = "#F3ECDC", SEA = "#D8D2C4";
    var R = 32, cells = [], rubbed = 0, need = 0, far = 0, byHand = false;                                 // the rubber is 64 screen pixels across
    var base = page.dataset.src.replace(/[^/]*$/, "");
    function get(file) { return fetch(base + file + ".json", { mode: "same-origin", credentials: "omit", referrerPolicy: "no-referrer" }).then(function (r) { if (!r.ok) throw 0; return r.json(); }); }
    function walk(flat, from) { var x = 0, y = 0, out = []; for (var i = from; i < flat.length; i += 2) out.push([x += flat[i], y += flat[i + 1]]); return out; }
    function X(p) { return [(p[0] - spot.point[0]) * G.m + G.w / 2, (p[1] - spot.point[1]) * G.m + G.h * .48]; }
    function line(p, shut) { return p.map(function (q, i) { q = X(q); return (i ? "L" : "M") + n(q[0]) + " " + n(q[1]); }).join("") + (shut ? "Z" : ""); }
    function all(list) { return list.map(function (p) { var q = p.map(X), x = q.map(function (v) { return v[0]; }), y = q.map(function (v) { return v[1]; }); return Math.max.apply(0, x) < 0 || Math.min.apply(0, x) > G.w || Math.max.apply(0, y) < 0 || Math.min.apply(0, y) > G.h ? "" : line(p, true); }).join(""); }
    function inside(q, list) { var hit = false; list.forEach(function (p) { for (var i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > q[1]) !== (p[j][1] > q[1]) && q[0] < (p[j][0] - p[i][0]) * (q[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) hit = !hit; }); return hit; }
    // the part of today's city our 1775 map covers: the same limits as survey() in yourstreet.js
    function drawn(q) { return q[0] > info.cell[0] && q[1] <= 980 && q[1] > -1700 && !(q[0] > 500 && q[1] > 100); }
    function charted() { return drawn(spot.point) && spot.area !== "unknown"; }

    /* A list of strokes and fills, so that the same picture can go on a canvas or, for the page without scripts, into a file. */
    function art() { return { w: G.w, h: G.h, list: [] }; }
    function add(a, d, o) { o.d = d; a.list.push(o); }
    function paint(c, a, dpr) {
      var g = c.getContext("2d");
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, a.w, a.h); g.lineCap = g.lineJoin = "round";
      a.list.forEach(function (o) {
        g.save();
        (o.clip || []).forEach(function (d) { g.clip(new Path2D(d), "evenodd"); });
        if (o.at) {
          g.font = o.font; g.textAlign = "center"; g.textBaseline = "middle"; g.translate(o.at[0], o.at[1]); g.rotate(o.turn || 0);
          g.lineWidth = 4 * o.u; g.strokeStyle = SHEET; g.strokeText(o.text, 0, 0); g.fillStyle = INK; g.fillText(o.text, 0, 0);
        } else {
          var p = new Path2D(o.d); g.globalAlpha = o.o || 1;
          if (o.fill) { g.fillStyle = o.fill; g.fill(p, "evenodd"); }
          if (o.w) { g.lineWidth = o.w; g.strokeStyle = o.line || INK; if (o.dash) g.setLineDash(o.dash); g.stroke(p); }
        }
        g.restore();
      });
    }
    function waves(y0, gap) {      // water, as an engraver rules it
      var d = "", x, y; seed = 29;
      for (y = y0; y < G.h; y += gap) for (x = -r(0, 60); x < G.w;) { var e = x + r(30, 150); d += "M" + n(x) + " " + n(y) + "q" + n((e - x) / 4) + " " + n(r(-1.6, 1.6)) + " " + n((e - x) / 2) + " 0T" + n(e) + " " + n(y); x = e + r(5, 26); }
      return d;
    }
    var FRAME = function () { return poly(box(0, 0, G.w, G.h)); };
    /* Today's map. clip keeps it to old land, and a name is only written where all of it fits (fits). */
    function today(a, clip, fits) {
      var k = 1 / world.k, taken = [[-40, -26], [0, -26], [40, -26]].map(function (q) { return [G.w / 2 + q[0] * k, G.h * .48 + q[1] * k]; }), names = [], given = {};      // the dot's own name keeps its room
      function o(v) { v.clip = clip; return v; }
      add(a, FRAME(), o({ fill: SHEET }));
      if (!spot.lots) {
        add(a, all(rings.parks), o({ fill: "#E6E3D2" })); add(a, all(rings.water), o({ fill: SEA })); add(a, waves(4, 9), { w: .8, o: .5, clip: clip.concat([all(rings.water)]) });
        [[0, 7], [1, 9.5], [2, 12]].forEach(function (z) {
          var d = ""; Object.keys(town.streets).forEach(function (s) { town.streets[s].forEach(function (p) { if (p[0] === z[0]) { p = p.line || (p.line = walk(p, 1)); d += bits(p); } }); });
          add(a, d, o({ w: z[1] * G.m, line: "#8C857A" })); add(a, d, o({ w: z[1] * G.m - 2.2, line: "#FFFFFF" }));
        });
        Object.keys(town.streets).forEach(function (s) { if (s) town.streets[s].forEach(function (p) { p = p.line; if (p) names = names.concat(runs(s, p)); }); });
      } else {
        // outside the old town: the main roads the page already has, and this street's own house numbers where they stand
        el.roads = el.roads || ((page.querySelector(".ys-roads") || {}).getAttribute ? page.querySelector(".ys-roads").getAttribute("d") : "");
        var roads = el.roads.split("M").slice(1).map(function (s) { return s.split(" ").map(function (q) { return q.split(",").map(Number); }); }).filter(function (p) { return p.length > 1; }).map(function (p) { return line(p); }).join("");
        add(a, roads, o({ w: 13 * G.m, line: "#8C857A" })); add(a, roads, o({ w: 13 * G.m - 2.2, line: "#FFFFFF" }));
        spot.lots.forEach(function (q) {
          var p = X([q[2], q[3]]), s = 13 * k;
          if (!seen([q[2], q[3]]) || taken.some(function (t) { return Math.abs(t[0] - p[0]) < 40 * k && Math.abs(t[1] - p[1]) < 24 * k; }) || Math.hypot(p[0] - G.w / 2, p[1] - G.h * .48) < 34 * k) return;
          taken.push(p); add(a, poly(box(p[0] - s / 2, p[1] - s / 2, s, s)), o({ fill: "#E9E1CF", w: 1.2 * k }));
          add(a, "", { at: [p[0], p[1] + 15 * k], text: q[0].toUpperCase(), font: "600 " + n(12 * k) + "px " + face(), u: k, clip: clip });
        });
        spot.crossings.forEach(function (c) { if (c[0] && seen([c[1], c[2]])) names.push([99, c[0], X([c[1], c[2]]), 0]); });
      }
      names.sort(function (b, c) { return c[0] - b[0]; }).forEach(function (m) {
        var g = el.pen, text = W.streets ? W.streets[m[1]] : m[1], size = 13 * k, half, c = Math.cos(m[3]), s = Math.sin(m[3]);
        if (!text) return;      // the Chinese map is all Chinese: a street we have no Chinese name for goes without a label
        g.font = "600 " + n(size) + "px " + face(); half = g.measureText(text).width / 2 + 4;
        if (m[0] < half * 2 && m[0] !== 99) return;
        var ends = [-1, -.5, 0, .5, 1].map(function (t) { return [m[2][0] + c * half * t, m[2][1] + s * half * t]; });
        if (ends.some(function (q) { return q[0] < 6 || q[1] < 14 || q[0] > G.w - 6 || q[1] > G.h - 14 || Math.hypot(q[0] - G.w / 2, q[1] - G.h * .48) < 40 * k || taken.some(function (t) { return Math.hypot(t[0] - q[0], t[1] - q[1]) < 30 * k; }); })) return;
        if ((given[m[1]] || []).some(function (q) { return Math.hypot(q[0] - m[2][0], q[1] - m[2][1]) < 330; })) return;
        (given[m[1]] = given[m[1]] || []).push(m[2]); ends.forEach(function (q) { taken.push(q); });
        if (!fits || ends.every(fits)) add(a, "", { at: m[2], turn: m[3], text: text, font: g.font, u: k, clip: [] });
      });
    }
    function seen(p) { p = X(p); return p[0] > -60 && p[1] > -60 && p[0] < G.w + 60 && p[1] < G.h + 60; }
    function bits(p) { return p.map(function (q, i) { return i && (seen(q) || seen(p[i - 1]) || crosses(X(p[i - 1]), X(q))) ? line([p[i - 1]]) + line([q]).replace("M", "L") : ""; }).join(""); }      // only the pieces in the picture
    function crosses(a, b) { return Math.min(a[0], b[0]) < G.w && Math.max(a[0], b[0]) > 0 && Math.min(a[1], b[1]) < G.h && Math.max(a[1], b[1]) > 0; }
    function face() { return getComputedStyle(stage).getPropertyValue(document.documentElement.lang.indexOf("zh") ? "--serif" : "--sans") || "serif"; }
    function runs(name, p) {      // straight stretches long enough to carry a name
      var out = [], i;
      for (i = 1; i < p.length; i++) { var a = X(p[i - 1]), b = X(p[i]), L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]); if (t > Math.PI / 2) t -= Math.PI; if (t <= -Math.PI / 2) t += Math.PI; out.push([L, name, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], t]); }
      return out;
    }

    /* The lower map. */
    function under(a) {
      var c = [G.w / 2, G.h * .48], k = 1 / world.k, wide, d;
      if (!charted()) {      // a round hole down to plain paper, its edge left ragged
        today(a, []);
        seed = 7; wide = Math.min(G.w, G.h) * .36; d = [];
        for (var i = 0; i < 40; i++) { var t = i / 40 * 2 * Math.PI, f = wide * r(.95, 1.04); d.push([c[0] + f * Math.cos(t), c[1] + f * Math.sin(t)]); }
        add(a, poly(d), { fill: LAND, w: 1.4 * k, dash: [7 * k, 6 * k] });
        return;
      }
      var old = all(rings.old), sheet = poly(box.apply(null, edge()));
      add(a, FRAME(), { fill: LAND });                                                       // beyond the sheet: plain paper
      add(a, sheet, { fill: SEA }); add(a, waves(4, 8), { w: 1, o: .62, clip: [sheet] });
      today(a, [sheet, old], function (q) { q = [(q[0] - G.w / 2) / G.m + spot.point[0], (q[1] - G.h * .48) / G.m + spot.point[1]]; return drawn(q) && inside(q, rings.old); });
      var shore = line(info.shore) + line(info.pond, true);
      if (spot.area === "edge") {      // too close to call: nothing is drawn as land or water inside the doubt
        var doubt = "M" + n(c[0] - near() * G.m) + " " + n(c[1]) + "a" + n(near() * G.m) + " " + n(near() * G.m) + " 0 1 0 " + n(2 * near() * G.m) + " 0a" + n(near() * G.m) + " " + n(near() * G.m) + " 0 1 0 " + n(-2 * near() * G.m) + " 0Z";
        add(a, shore, { w: 3.4, clip: [FRAME() + doubt] });
        add(a, doubt, { fill: LAND, w: 1.4 * k, dash: [7 * k, 6 * k] }); add(a, hatch(box(0, 0, G.w, G.h), 13, .8), { w: 1, o: .5, clip: [doubt] });
      } else add(a, shore, { w: 3.4 });
    }
    function near() { return 60 + Math.min(spot.error, 120); }
    function edge() { var a = X([info.cell[0], -1700]), b = X([spot.point[0] > 500 ? 5000 : 5000, 980]); return [Math.max(-9, a[0]), Math.max(-9, a[1]), Math.min(G.w + 9, b[0]) - Math.max(-9, a[0]), Math.min(G.h + 9, b[1]) - Math.max(-9, a[1])]; }

    function canvas(cls) { var c = document.createElement("canvas"); c.className = cls; c.setAttribute("aria-hidden", "true"); world.el.appendChild(c); return c; }
    function size(c, dpr) { c.width = Math.round(G.w * dpr); c.height = Math.round(G.h * dpr); c.style.width = G.w + "px"; c.style.height = G.h + "px"; }
    function draw() {
      if (!spot) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1) * world.k, a = art(), b = art(), p, x, y;
      rings.old = rings.old || info.old.map(turn); rings.parks = rings.parks || town.parks.map(function (q) { return walk(q, 0); }); rings.water = rings.water || town.water.map(function (q) { return walk(q, 0); });
      [el.low, el.top].forEach(function (c) { size(c, dpr); }); size(el.keep, dpr);
      under(a); today(b, []); paint(el.low, a, dpr); paint(el.keep, b, dpr); el.low.fwArt = a; el.top.fwArt = b; el.dpr = dpr;
      // what there is to rub: spots of the picture where the two maps differ
      cells = []; need = 0;
      for (y = 20; y < G.h; y += 40) for (x = 20; x < G.w; x += 40) {
        p = [(x - G.w / 2) / G.m + spot.point[0], (y - G.h * .48) / G.m + spot.point[1]];
        if (charted() ? !(drawn(p) && inside(p, rings.old)) : Math.hypot(x - G.w / 2, y - G.h * .48) < Math.min(G.w, G.h) * .34) cells.push([x, y, 0]);
      }
      need = Math.max(3, Math.ceil(cells.length * (charted() ? .28 : .5)));
      var wide = Math.min(spot.error, 120) * G.m; el.near.style.cssText = "left:" + n(G.w / 2 - wide) + "px;top:" + n(G.h * .48 - wide) + "px;width:" + n(2 * wide) + "px;height:" + n(2 * wide) + "px";
      el.name.textContent = spot.tag; if (window.flMark) window.flMark(el.name);
      el.note.textContent = charted() ? "" : W.patch[spot.area] || W.patch.other; el.note.hidden = charted(); if (window.flMark) window.flMark(el.note);
    }
    function turn(flat) { var x = 0, y = 0, out = [], c = info.cell; for (var i = 0; i < flat.length; i += 2) out.push([c[0] + c[2] * (x += flat[i]), c[1] + c[3] * (y += flat[i + 1])]); return out; }

    /* Rubbing: one thick round stroke that takes the top map away. */
    function home() { return [G.w / 2 + 74 / world.k, G.h * .48 + 62 / world.k]; }
    function hold(p) { el.at = p; put(el.hand, "translate(" + n(p[0]) + "px," + n(p[1]) + "px)"); }
    function rub(p) {
      var g = el.top.getContext("2d"), q = el.at, wide = R / world.k;
      g.setTransform(el.dpr, 0, 0, el.dpr, 0, 0); g.globalCompositeOperation = "destination-out"; g.lineCap = "round"; g.lineWidth = 2 * wide;
      g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(p[0] + .01, p[1]); g.stroke(); g.globalCompositeOperation = "source-over";
      far += Math.hypot(p[0] - q[0], p[1] - q[1]) * world.k;
      for (var i = 0, L = Math.hypot(p[0] - q[0], p[1] - q[1]), m = Math.max(1, Math.ceil(L / wide)); i <= m; i++) {
        var x = q[0] + (p[0] - q[0]) * i / m, y = q[1] + (p[1] - q[1]) * i / m;
        cells.forEach(function (c) { if (!c[2] && Math.hypot(c[0] - x, c[1] - y) < wide) { c[2] = 1; rubbed++; } });
      }
      hold(p);
    }
    function fresh() { var g = el.top.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, el.top.width, el.top.height); if (el.keep.width) g.drawImage(el.keep, 0, 0); cells.forEach(function (c) { c[2] = 0; }); rubbed = far = 0; }
    function talk() {      // the line under the map, and what a listener is told, are this spot's own
      if (!spot || !spot.asked) return;
      lead.textContent = spot.lead; if (window.flMark) window.flMark(lead);
      stage.setAttribute("aria-label", W.stage.replace("{street}", spot.tag)); stage.dataset.end = W.after.replace("{street}", spot.tag) + " " + W.landing[spot.area];
      status.dataset.line = W.landing[spot.area]; status.dataset.says = spot.own || spot.roll || W.says[spot.area] || "";
      status.dataset.first = "";
    }

    var scene = {
      pick: true,
      build: function (big) {
        G = big ? BIG : SMALL; world.open(G.w, G.h); stage.style.aspectRatio = G.w + " / " + G.h;
        el.low = canvas("fw-map"); el.top = canvas("fw-map fw-move"); el.keep = document.createElement("canvas"); el.pen = document.createElement("canvas").getContext("2d");
        el.near = world.layer("", 0, 0, 1, 1, null, "fw-near"); el.dot = world.layer("", G.w / 2, G.h * .48, 0, 0, null, "fw-dot");
        el.name = world.tag("none", G.w / 2, G.h * .48 - 26 / world.k, "mid", "fw-at"); el.note = world.tag("none", G.w / 2, G.h * .48 + 62 / world.k, "mid two", "fw-note");
        el.hand = world.layer("", 0, 0, 0, 0, null, "fw-rub"); hold(home()); draw(); hands(el.hand);
      },
      set: function (end) { put(el.top, null, end ? 0 : 1); put(el.hand, null, end ? 0 : 1); el.hand.style.visibility = end ? "hidden" : ""; put(el.note, null, end ? 1 : 0); },
      start: function () { if (!byHand) { if (spot) fresh(); hold(home()); } scene.set(false); talk(); },
      end: function () { scene.set(true); },
      nudge: function (s) { var p = home(); s.to(el.hand, [[0, 0], [16, -9], [-10, 6], [0, 0]].map(function (d) { return { transform: "translate(" + n(p[0] + d[0]) + "px," + n(p[1] + d[1]) + "px)", easing: "ease-in-out" }; }), 0, 1300); },
      play: function (s, mine) {
        var t = 0, way = [], from = el.at, on = true;
        if (!mine) {      // the button rubs for you: to and fro across the middle
          var c = [G.w / 2, G.h * .48], w = Math.min(G.w * .3, 250), v = Math.min(G.h * .3, 150);
          way = [from]; for (var i = 0; i < 7; i++) way.push([c[0] + (i % 2 ? w : -w), c[1] - v + i * v / 3]);
          t = 1900;
          var began = performance.now(), total = way.length - 1;
          (function step(now) {
            if (!on) return;
            var u = Math.max(0, Math.min(1, (now - began) / t)) * total, i = Math.min(total - 1, Math.floor(u)), f = u - i; f = f * f * (3 - 2 * f);
            rub([way[i][0] + (way[i + 1][0] - way[i][0]) * f, way[i][1] + (way[i + 1][1] - way[i][1]) * f]);
            if (u < total) requestAnimationFrame(step);
          })(began);
          s.moves.push({ cancel: function () { on = false; } });
        }
        s.fade(el.top, 1, 0, t + 80, 700); s.fade(el.hand, 1, 0, t, 260); s.fade(el.note, 0, 1, t + 450, 350);
        return t + 850;
      }
    };
    function hands(e) {
      var held = null, off;
      function place(v) { var b = world.el.getBoundingClientRect(); return [Math.max(0, Math.min(G.w, (v.clientX - b.left) / world.k - off[0])), Math.max(0, Math.min(G.h, (v.clientY - b.top) / world.k - off[1]))]; }
      e.addEventListener("pointerdown", function (v) {
        if (v.button || held !== null || me.busy() || me.done() || !spot) return;
        v.preventDefault(); me.quiet(); held = v.pointerId; e.setPointerCapture(v.pointerId); off = [0, 0]; var p = place(v); off = [p[0] - el.at[0], p[1] - el.at[1]]; e.classList.add("held"); rub(el.at);
      });
      e.addEventListener("pointermove", function (v) {
        if (v.pointerId !== held) return;
        rub(place(v));
        // enough of the new land is gone, or the old land has been rubbed long enough to show that it stays
        if (rubbed >= need || far > (cells.length < 12 ? 500 : 1500)) { up(v); byHand = true; me.play(true); byHand = false; }
      });
      function up(v) { if (v.pointerId !== held) return; held = null; e.classList.remove("held"); }
      e.addEventListener("pointerup", up); e.addEventListener("pointercancel", up);
      e.addEventListener("contextmenu", function (v) { v.preventDefault(); });
    }

    function show(d, asked) {
      var name = d.street || "";
      spot = { point: d.point, error: Math.max(20, Math.min(150, d.error || 45)), area: W.landing[d.area] ? d.area : "unknown", asked: asked,
        tag: d.tag || (name ? W.streets ? W.streets[name] || W.found : name : W.here), own: d.own || "", roll: d.roll || "", lots: null, crossings: d.crossings || [],
        lead: asked ? d.title + (document.documentElement.lang.indexOf("zh") ? ". " : "。") + (d.own || W.ask) : "" };
      var B = town.box, p = d.point;
      if (p[0] < B[0] + 250 || p[0] > B[2] - 250 || p[1] < B[1] + 200 || p[1] > B[3] - 200) spot.lots = d.lots || [];
    }
    Promise.all([get("town"), get(page.dataset.lang)]).then(function (got) {
      town = got[0]; info = got[1];
      show(W.example, false);
      me = frame(work, world, scene);
      var first = me.go.textContent;
      me.go.addEventListener("click", function () {
        if (me.busy()) return;
        if (me.done()) { me.clear(); me.go.textContent = first; return; }
        me.play();
      });
      page.addEventListener("ys:spot", function (e) {
        e.preventDefault(); me.quiet();
        show(e.detail, true); draw(); me.clear(); me.go.textContent = first;
        work.scrollIntoView({ block: "start" }); me.go.focus({ preventScroll: true });
      });
    }).catch(function () { work.classList.add("fw-lost"); });
  }
  near(8, street);
})();
