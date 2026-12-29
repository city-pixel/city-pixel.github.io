/* Hands-on work 7 (reports/website/feel/CARDS_NEXT.md, card 2). The words are in the page; this file only draws and moves. */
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
  // ------------------------------------------------------------------ 7. Sign for him
  /* A sheet on a desk, engraved. Whatever is written on the second line is ink on the screen and nothing else: it is held
     in one drawn path, never stored or sent, and wiped when it is taken back or the page is left. */
  var BIG = { w: 960, h: 640, sheet: [270, 34], cols: 13, cell: [44, 55], step: [64, 70], from: [70, 96], count: [480, 46], unsaid: [902, 612, "right"], pile: "translate(-200px, -40px) rotate(-9deg) scale(.42)", wide: true, mine: [452, 350, .29, -6] };
  var SMALL = { w: 480, h: 600, sheet: [30, 20], cols: 7, cell: [52, 28], step: [64, 37], from: [22, 72], count: [240, 36], unsaid: [458, 574, "right"], pile: "translate(-6px, 40px) rotate(-6deg) scale(.24)", mine: [92, 311, .27, -6] };
  var ALL = 91, SAID = 50, BOX = [24, 262, 372, 108];

  function sign(work) {
    var stage = work.querySelector(".fl-stage"), world = new World(stage), G, el = {}, me, d = "", held = null, late = 0, mine = false, kept = "";

    function desk() {                                                     // boards seen from above, the grain cut in long lines
      var o = "", y = 0, i;
      for (i = 0; y < G.h; i++) {
        var b = r(88, 124);
        o += ink("M0 " + n(y) + "H" + G.w, 1.8) + ink("M0 " + n(y + 3) + "H" + G.w, .7);
        var g = "", x, v, ky = y + r(30, b - 30), kx = r(40, G.w - 40);
        for (v = y + 9; v < y + b - 4; v += r(5, 8)) for (x = r(-60, 0); x < G.w;) {
          var len = r(50, 240), e = Math.min(G.w + 4, x + len), bend = "";
          for (var q = x; q <= e; q += 12) { var near_ = Math.exp(-Math.pow((q - kx) / 34, 2)) * Math.max(0, 1 - Math.abs(v - ky) / 40); bend += (bend ? "L" : "M") + n(q) + " " + n(v + Math.sin(q / 90 + i) * 1.6 + near_ * 11 * (v < ky ? -1 : 1)); }
          g += bend; x = e + r(8, 60);
        }
        o += ink(g, .8, ".55") + ink("M" + n(kx - 9) + " " + n(ky) + "q9 -7 18 0q-9 7 -18 0M" + n(kx - 4) + " " + n(ky) + "q4 -3 8 0q-4 3 -8 0", 1, ".7");
        y += b;
      }
      return '<rect width="' + G.w + '" height="' + G.h + '" fill="#E2D7C0" stroke="none"/>' + o;
    }
    function shade(x, y, w, h, k) { return ink(hatch([[x + w, y + k], [x + w + k, y + k], [x + w + k, y + h + k], [x + k, y + h + k], [x + k, y + h], [x + w, y + h]], 3, .8), 1.1); }
    function scrawl(x, y, s, seedling) {                                   // a signature nobody can read
      var o = "M" + n(x) + " " + n(y - 8 * s), i, keep = seed; seed = seedling;
      o += "c" + n(4 * s) + " " + n(-34 * s) + " " + n(26 * s) + " " + n(-40 * s) + " " + n(20 * s) + " " + n(-8 * s) + "c" + n(-3 * s) + " " + n(16 * s) + " " + n(-22 * s) + " " + n(22 * s) + " " + n(-16 * s) + " " + n(6 * s);
      for (i = 0; i < 9; i++) o += "q" + n(r(4, 11) * s) + " " + n(-r(5, 20) * s) + " " + n(r(9, 14) * s) + " " + n(r(-2, 3) * s) + "q" + n(r(-4, 3) * s) + " " + n(r(4, 9) * s) + " " + n(r(3, 8) * s) + " " + n(r(-2, 1) * s);
      o += "c" + n(20 * s) + " " + n(-16 * s) + " " + n(46 * s) + " " + n(-6 * s) + " " + n(18 * s) + " " + n(9 * s) + "s" + n(-120 * s) + " " + n(8 * s) + " " + n(-150 * s) + " " + n(6 * s);
      seed = keep; return o;
    }
    function sheet() {
      var o = shade(0, 0, 420, 560, 13) + solid("M0 3Q110 -3 212 1T420 0Q423 140 419 286T421 560Q300 556 206 561T1 558Q-3 400 1 270T0 3Z", 1.8, "#FBF7EC");
      o += ink("M210 2Q212 280 209 559M1 281Q210 284 420 280", .7, ".45") + ink(hatch([[210, 3], [218, 3], [217, 558], [209, 558]], 6, .4), .6, ".45") + ink(hatch([[1, 282], [420, 281], [420, 288], [1, 289]], 7, 1.1), .6, ".45");      // folded twice
      o += ink(hatch([[396, 6], [417, 6], [417, 552], [404, 552]], 5, .5, { cut: [6, 16] }), .7, ".5");
      return o + ink("M40 226H380", 1.6) + ink("M40 352H380", 1.6) + ink(scrawl(66, 218, 1.05, 71), 2.5);
    }
    function well() {                                                     // an inkwell and the pen standing in it
      var o = ink(hatch([[882, 470], [936, 500], [930, 532], [840, 532]], 3.4, .25), 1.1);
      o += solid("M800 478Q798 524 812 531Q846 541 884 531Q897 524 894 478Q872 462 846 462T800 478Z", 2) + ink(hatch([[858, 468], [893, 478], [893, 518], [882, 530], [852, 534]], 3, 1.2), 1.1) + ink(hatch([[802, 482], [820, 474], [822, 530], [806, 520]], 6, 1.5, { cut: [8, 20] }), .8);
      o += '<ellipse cx="847" cy="463" rx="30" ry="9" fill="' + PAPER + '" stroke-width="1.900"/><ellipse cx="847" cy="463" rx="20" ry="5.500" fill="' + INK + '"/>';
      return o;
    }
    function quill() {
      function s(t) { return [844 + 26 * t + 44 * t * t, 462 - 322 * t]; }                // the shaft, from the ink to the tip
      var a = [], b = [], o = "", barbs = "", t, p;
      for (t = .26; t <= 1.001; t += .037) { p = s(t); var w = Math.sin(Math.pow((t - .26) / .74, .7) * 3.02) * 27 + 1; a.push([p[0] - w * .8 - 3 * Math.sin(t * 41), p[1] - 13]); b.push([p[0] + w + 2.5 * Math.sin(t * 57), p[1] - 9]); }
      o += solid(poly(a.concat(b.slice().reverse())), 1.4, "#FBF7EC");
      for (t = .27; t < 1; t += .011) { p = s(t); var u = Math.sin(Math.pow((t - .26) / .74, .7) * 3.02) * 27; if (u < 2) continue; barbs += "M" + n(p[0]) + " " + n(p[1]) + "q" + n(-u * .5) + " " + n(-6) + " " + n(-u * r(.55, .8)) + " " + n(-14) + "M" + n(p[0]) + " " + n(p[1]) + "q" + n(u * .6) + " -3 " + n(u * r(.75, .98)) + " " + n(-11); }
      o += ink(barbs, .8);
      var e = "M844 462"; for (t = .05; t <= 1; t += .05) { p = s(t); e += "L" + n(p[0]) + " " + n(p[1]); }
      return o + ink(e, 4.6) + '<path d="' + e + '" stroke="#FBF7EC" stroke-width="2.200"/>';
    }
    function pile() { var o = ""; [[-7, 40, 296], [5, 48, 288], [-2, 44, 282]].forEach(function (p) { o += '<g transform="translate(' + p[1] + " " + p[2] + ") rotate(" + p[0] + ')">' + shade(0, 0, 176, 235, 7) + solid(poly(box(0, 0, 176, 235)), 1.5, "#FBF7EC") + ink("M20 96H154M20 148H154", 1.1) + ink(scrawl(32, 94, .45, 30 + p[2]) + scrawl(38, 146, .45, 90 + p[2]), 1.2) + ink("M88 2V233M2 118H174", .6, ".4") + "</g>"; }); return o; }

    // one loan, one small sheet
    function place(i) { var c = i % G.cols, q = Math.floor(i / G.cols); return [G.from[0] + c * G.step[0], G.from[1] + q * G.step[1]]; }
    function slip(fill, line) {
      var w = G.cell[0], h = G.cell[1], y1 = h * .5, y2 = h * .78, o = shade(0, 0, w, h, 3) + solid(poly(box(0, 0, w, h)), 1.4, fill), q = "M" + n(w * .22) + " " + n(y1 - 2) + "q3 -7 5 -1t5 -1t5 0t4 0M" + n(w * .26) + " " + n(y2 - 2) + "q3 -6 5 0t4 -1t6 0";
      return o + '<g stroke="' + line + '">' + ink("M" + n(w * .14) + " " + n(y1) + "H" + n(w * .86) + "M" + n(w * .14) + " " + n(y2) + "H" + n(w * .86), 1) + ink(q, 1.2) + (h > 40 ? ink("M" + n(w * .14) + " " + n(h * .16) + "H" + n(w * .8) + "M" + n(w * .14) + " " + n(h * .27) + "H" + n(w * .6), .8) : "") + "</g>";
    }
    function text(key, y, size, cls) { var e = document.createElement("span"); e.className = "fw-text" + (cls ? " " + cls : ""); e.textContent = world.words[key]; e.style.cssText = "left:34px;width:352px;top:" + y + "px;font-size:calc(" + size + "px * var(--u))"; el.sheet.appendChild(e); return e; }
    function wipe() { d = kept = ""; mine = false; clearTimeout(late); held = null; if (el.pen) { el.pen.setAttribute("d", ""); el.wet.setAttribute("d", ""); el.name.setAttribute("d", ""); } }
    function squiggle() { return scrawl(74, 344, 1.1, 53); }

    var scene = {
      build: function (wide) {
        G = wide ? BIG : SMALL; seed = 17; var name = kept; wipe(); kept = name;      // a turned phone keeps what was signed

        var i, q, rows = Math.ceil(ALL / G.cols), art;
        world.open(G.w, G.h);
        world.layer(desk());
        el.props = world.layer(G.wide ? pile() + well() : "", 0, 0, 0, 0, null, "fw-move");
        el.quill = world.layer(G.wide ? quill() : "", 0, 0, 0, 0, null, "fw-move"); el.quill.style.transformOrigin = "846px 462px";
        el.rows = []; el.red = [];
        for (q = 0; q < rows; q++) {
          art = ""; for (i = q * G.cols; i < Math.min(ALL, (q + 1) * G.cols); i++) art += '<g transform="translate(' + (place(i)[0] - G.from[0] + 2) + ' 2)">' + slip("#D9D5CC", "#55504A") + "</g>";
          el.rows.push(world.layer(art, G.from[0] - 2, place(q * G.cols)[1] - 2, G.cols * G.step[0] + 4, G.cell[1] + 10, null, "fw-move"));
        }
        for (i = 0; i < SAID; i++) el.red.push(world.layer('<g transform="translate(2 2)">' + slip(BRICK, "#FBF1E4") + "</g>", place(i)[0] - 2, place(i)[1] - 2, G.cell[0] + 9, G.cell[1] + 9, null, "fw-move"));
        el.count = world.tag("count", G.count[0], G.count[1], "mid", "fw-count"); el.unsaid = world.tag("unsaid", G.unsaid[0], G.unsaid[1], "right");
        el.key = world.layer('<g transform="translate(2 2) scale(.5)">' + slip("#D9D5CC", "#55504A") + "</g>", 0, G.unsaid[1] - G.cell[1] / 4 - 2, 32, 34, null, "fw-move");
        // your own slip: the strip you signed, laid where the red sheets meet the grey ones, on some of each, so it says neither
        var m = G.mine, w = 420 * m[2], t = 118 * m[2];
        el.mine = world.layer(shade(0, 0, w, t, 4) + solid(poly(box(0, 0, w, t)), 2.2, "#FFFDF6") + '<g transform="scale(' + m[2] + ") translate(0 " + -(BOX[1] - 5) + ')"><path d="M40 352H380" stroke-width="5"/><path class="fw-name" stroke-width="9"/></g>', m[0], m[1], w, t, null, "fw-move fw-mine"); el.mine.style.transformOrigin = "50% 50%"; el.name = el.mine.querySelector(".fw-name");
        el.sheet = world.layer(sheet(), G.sheet[0], G.sheet[1], 420, 560, null, "fw-move fw-sheet");
        el.box = document.createElement("div"); el.box.className = "fw-write"; el.box.style.cssText = "left:" + BOX[0] + "px;top:" + BOX[1] + "px;width:" + BOX[2] + "px;height:" + BOX[3] + "px"; el.sheet.appendChild(el.box);
        el.out = world.layer("", BOX[0], BOX[1], BOX[2], BOX[3], el.sheet, "fw-clip fw-move"); el.inn = world.layer('<g transform="translate(' + -BOX[0] + " " + -BOX[1] + ')">' + ink(squiggle(), 2.6) + "</g>", 0, 0, BOX[2], BOX[3], el.out, "fw-move fw-auto");
        el.own = world.layer('<path stroke-width="3"/><path stroke="#F4ECDD" stroke-width="1"/>', 0, 0, 420, 560, el.sheet, "fw-own"); el.pen = el.own.querySelector("path"); el.wet = el.own.querySelectorAll("path")[1]; el.wet.style.transform = "translate(-.6px,-.7px)";
        text("who", 40, 19); text("risk", 388, 19, "strong");
        hand(el.box);
      },
      set: function (end) {
        put(el.sheet, end ? G.pile : "none", end ? 0 : 1); el.sheet.style.visibility = end ? "hidden" : "";
        put(el.out, "translateX(" + -BOX[2] + "px)"); put(el.inn, "translateX(" + BOX[2] + "px)");
        el.rows.concat(el.red, [el.count, el.unsaid, el.key]).forEach(function (e) { e.style.opacity = end ? 1 : 0; });
        put(el.props, null, end ? 0 : 1); put(el.quill, "none", end ? 0 : 1); put(el.wet, null, 1);
        put(el.mine, "rotate(" + G.mine[3] + "deg)", end ? 1 : 0);
        el.key.style.left = G.unsaid[0] - el.unsaid.offsetWidth - (G.cell[0] / 2 + 14) + "px";
      },
      start: function () { if (!mine) wipe(); scene.set(false); }, end: function () { var name = d || kept || squiggle(); wipe(); kept = name; el.name.setAttribute("d", name); scene.set(true); },
      nudge: function (s) {
        s.to(el.quill, [0, -3.5, 1.5, 0].map(function (a) { return { transform: "rotate(" + a + "deg)", easing: "ease-in-out" }; }), 0, 1300);
        s.to(el.box, [{ backgroundColor: "rgba(156,61,42,.05)" }, { backgroundColor: "rgba(156,61,42,.16)" }, { backgroundColor: "rgba(156,61,42,.05)" }], 0, 1300);
      },
      play: function (s) {
        var t = 0, one = 45;
        if (!mine) {                                                      // the button signs with a squiggle
          s.to(el.out, [{ transform: "translateX(" + -BOX[2] + "px)" }, { transform: "translateX(0)" }], 0, 900, "ease-in-out");
          s.to(el.inn, [{ transform: "translateX(" + BOX[2] + "px)" }, { transform: "translateX(0)" }], 0, 900, "ease-in-out");
          t = 900;
        }
        s.fade(el.wet, 1, 0, t + 150, 500); t += 750;                      // the ink dries
        s.to(el.sheet, [{ transform: "none" }, { transform: G.pile }], t, 700, "cubic-bezier(.5,0,.2,1)"); t += 640;
        s.fade(el.sheet, 1, 0, t + 60, 260); s.fade(el.props, 1, 0, t, 350); s.fade(el.quill, 1, 0, t, 350);
        el.rows.forEach(function (e, i) { s.fade(e, 0, 1, t + 120 + i * 50, 240); }); t += 500 + el.rows.length * 50;
        el.red.forEach(function (e, i) { s.fade(e, 0, 1, t + i * one, 160); }); t += SAID * one + 160;
        s.fade(el.count, 0, 1, t, 300); s.fade(el.unsaid, 0, 1, t + 150, 300); s.fade(el.key, 0, 1, t + 150, 300);
        el.name.setAttribute("d", d || squiggle());                         // last of all, yours
        t += 500; s.fade(el.mine, 0, 1, t, 180); s.to(el.mine, [{ transform: "translateY(-46px) rotate(" + (G.mine[3] - 9) + "deg) scale(1.7)" }, { transform: "rotate(" + G.mine[3] + "deg)" }], t, 620, SETTLE);
        return t + 900;
      }
    };
    /* Writing: any stroke counts, even a dot. After the last one it waits a little, for a name of several strokes. */
    function hand(e) {
      function spot(v) { var b = e.getBoundingClientRect(); return n(BOX[0] + Math.max(2, Math.min(BOX[2] - 2, (v.clientX - b.left) / world.k))) + " " + n(BOX[1] + Math.max(2, Math.min(BOX[3] - 2, (v.clientY - b.top) / world.k))); }
      function show() { el.pen.setAttribute("d", d); el.wet.setAttribute("d", d); }
      e.addEventListener("pointerdown", function (v) {
        if (v.button || held !== null || me.busy() || me.done()) return;
        v.preventDefault(); me.quiet(); clearTimeout(late); held = v.pointerId; mine = true; e.setPointerCapture(v.pointerId);
        d += "M" + spot(v) + "l.1 0"; show();
      });
      e.addEventListener("pointermove", function (v) { if (v.pointerId === held) { d += "L" + spot(v); show(); } });
      function up(v) { if (v.pointerId !== held) return; held = null; clearTimeout(late); late = setTimeout(function () { me.play(); }, still.matches ? 500 : 900); }
      e.addEventListener("pointerup", up); e.addEventListener("pointercancel", up);
      e.addEventListener("contextmenu", function (v) { v.preventDefault(); });
    }
    addEventListener("pagehide", function () { wipe(); });
    scene.pick = true;
    me = frame(work, world, scene);
    var first = me.go.textContent;
    me.go.addEventListener("click", function () {
      if (me.busy()) return;
      clearTimeout(late); held = null;
      if (me.done()) { wipe(); me.clear(); me.go.textContent = first; return; }
      me.play();
    });
  }
  near(7, sign);
})();
