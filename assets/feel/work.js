/* A hands-on work: one stage, one button, a landing line that stays and a fold.
   The words are in the page (feel_files/words/); this file only draws and moves. Nothing runs until it is needed. */
(function () {
  "use strict";
  var still = matchMedia("(prefers-reduced-motion: reduce)");
  var NS = "http://www.w3.org/2000/svg";
  var settle = function (t) { return 1 - Math.pow(2, -10 * t) * (1 - t); };          // cubic-bezier(.16,1,.3,1), near enough
  var even = function (t) { return t; };
  var soft = function (t) { return t * t * (3 - 2 * t); };
  var clamp = function (v) { return Math.max(0, Math.min(1, v)); };

  /* Time for one run of a work. stop() ends everything it started. */
  function Run() { this.live = true; this.rate = 1; this.wake = null; }
  Run.prototype.move = function (ms, ease, draw) {
    var run = this, last = 0, at = 0;
    return new Promise(function (done) {
      requestAnimationFrame(function step(now) {
        if (!run.live) return;
        if (last) at += Math.min(50, now - last) * run.rate;
        last = now;
        var t = Math.min(1, at / ms);
        draw(ease(t));
        if (t < 1) requestAnimationFrame(step); else done();
      });
    });
  };
  Run.prototype.wait = function (ms) {
    var run = this;
    return new Promise(function (done) {
      var t = setTimeout(go, ms);
      function go() { clearTimeout(t); run.wake = null; if (run.live) done(); }
      run.wake = go;
    });
  };
  Run.prototype.stop = function () { this.live = false; };

  // ------------------------------------------------------------------ the frame every work stands in
  /* One button in one place: it starts the work, waits (aria-disabled, so it keeps the focus and the space bar) and then
     offers the whole thing again. The landing line has its own room beside or under it. */
  function frame(box, scene) {
    var stage = box.querySelector(".fl-stage"), go = box.querySelector(".fl-go"), status = box.querySelector("[role=status]");
    var act = box.querySelector(".fl-act"), run = null, touched = false, done = false;
    var first = go.textContent, seen = stage.getAttribute("aria-label");
    act.hidden = false;
    box.classList.add("fl-live");

    function land() {
      var line = document.createElement("span"); line.textContent = status.dataset.line; status.appendChild(line);
      if (status.dataset.says) { var s = document.createElement("span"); s.className = "fl-says"; s.textContent = status.dataset.says; status.appendChild(document.createTextNode(" ")); status.appendChild(s); }
      if (window.flMark) window.flMark(status);
      status.classList.add("on");
      if (stage.dataset.end) stage.setAttribute("aria-label", stage.dataset.end);
      go.textContent = box.dataset.undo;
      go.removeAttribute("aria-disabled");
      run = null; done = true;
    }
    // from: where a hand let the paper go; nothing when the button was pressed
    function play(from) {
      touched = true;
      if (run) run.stop();
      run = new Run();
      var mine = run, again = done && !from;
      done = false;
      status.classList.remove("on"); status.textContent = "";
      if (seen) stage.setAttribute("aria-label", seen);
      if (box.dataset.again) go.textContent = box.dataset.again; else { go.textContent = first; go.setAttribute("aria-disabled", "true"); }
      if (still.matches) {
        if (!again) { scene.end(); return land(); }
        scene.start();
        return mine.wait(1200).then(function () { scene.end(); land(); });
      }
      (again ? scene.back(mine) : Promise.resolve()).then(function () { return scene.play(mine, from); })
        .then(function () { return mine.wait(250); }).then(land);
    }
    go.addEventListener("click", function () {
      if (run && !run.nudge) { if (scene.again) scene.again(run); return; }
      play();
    });
    if (scene.hand) scene.hand(function () { return !run || run.nudge; }, function () { touched = true; if (run) run.stop(); run = null; }, play);
    // one invitation: 0.6 s after 60% of the stage is on screen, 8% of the way and back, once
    if (!still.matches && "IntersectionObserver" in window) {
      var t = 0, eye = new IntersectionObserver(function (seen) {
        clearTimeout(t);
        if (seen[0].intersectionRatio < .6) return;
        t = setTimeout(function () {
          eye.disconnect();
          if (touched || run) return;
          run = new Run(); run.nudge = true; var mine = run;
          scene.nudge(run).then(function () { if (run === mine) run = null; });
        }, 600);
      }, { threshold: [0, .6, 1] });
      eye.observe(stage);
    }
  }

  function svg(name, at, into) {
    var e = document.createElementNS(NS, name);
    for (var k in at || {}) e.setAttribute(k, at[k]);
    if (into) into.appendChild(e);
    return e;
  }

  // ------------------------------------------------------------------ 1. Let the car go
  /* Drawn as an engraving: ink lines on paper, the darks made of closer lines. One colour, for the hilltop's earth:
     it is the cap of the hill, then the load in the car, then the layer under the street. The street is a photograph. */
  function cars(stage) {
    var INK = "#2A2622", PAPER = "#EFE7D6", EARTH = "#9C3D2A";
    var phone = matchMedia("(max-width: 720px)"), wide = innerWidth > 720;
    // two compositions: w, h of the picture; the hill from a (brow) to b (foot); the ground line; how far the view moves at the end
    var BIG = { w: 960, h: 640, a: 196, b: 566, flat: 524, hill: 292, low: 150, fill: 36, top: 262, foot: 556, car: 1.5, man: 1.12, wheel: 118, sea: 268, wet: 372, pan: 212, photo: [376, 560, 384], cut: [0, .035, .89, .93], tag: 17, men: [62, 172, 712], by: [818, 930] };
    var SMALL = { w: 480, h: 600, a: 88, b: 360, flat: 500, hill: 284, low: 140, fill: 32, top: 142, foot: 338, car: 1.22, man: .98, wheel: 40, sea: 232, wet: 340, pan: 252, photo: [84, 384, 392], cut: [0, 0, .652, 1], tag: 20, men: [-90, 84, 452], by: [520, 620] };
    var ZERO = { k: 0, f: 0, m2: 0, m3: 0, p: 0, near: true, load: 1, fresh: 0, tip: 0, spill: 0, gone: 0, rise: 0, dig: 0, slack: 1, jolt: 0 };
    var S = Object.assign({}, ZERO), G, el, ground;
    var root = svg("svg", { preserveAspectRatio: "xMidYMid slice", "aria-hidden": "true", focusable: "false" }, stage);

    // the ground, in numbers
    function under(h, cap, r) { return -r * Math.log(Math.exp(-h / r) + Math.exp(-cap / r)); }
    function hill(x, k) {
      var u = clamp((x - G.a) / (G.b - G.a)), h = G.hill * (1 - (.72 * u * u * (3 - 2 * u) + .28 * u)) - (x < G.a ? Math.pow((G.a - x) / 300, 2) * 20 : 0);
      return Math.max(0, under(h, G.hill + 44 - (G.hill + 44 - G.low - 5 * Math.sin(x / 47)) * k, 11));
    }
    function heap(x, at, m) { return soft(clamp((m * 130 - Math.abs(x - at)) / 64)) * clamp(m * 2.4); }
    function fill(x) {
      var from = G.b - 90;
      return G.fill * Math.max(soft(clamp((from + 70 + S.f * (G.w + G.pan - from + 40) - x) / 70)) * (x > from ? clamp(S.f * 6) : 0), heap(x, G.by[0] - 70, S.m2), heap(x, G.by[1] - 40, S.m3));
    }
    function y(x) { return G.flat - Math.max(hill(x, S.k), fill(x)); }
    function along(from, to, step, up) { var o = ""; for (var x = from; x <= to; x += step) o += (o ? "L" : "M") + x + " " + (y(x) - (up || 0)).toFixed(1); return o; }

    // the engraver's hand: the same picture every time
    var seed;
    function r(a, b) { seed = (seed * 16807) % 2147483647; return a + seed / 2147483647 * (b - a); }
    function n1(v) { return v.toFixed(1); }
    function ruled(o) {                                                 // level lines, broken, each a little unsure
      var d = "";
      for (var v = o.y0; v < o.y1; v += o.gap(v)) for (var x = o.x0 + r(0, 40); x < o.x1;) {
        var len = r(o.len[0], o.len[1]), end = Math.min(o.x1, x + len);
        if (!o.keep || o.keep(x, v, end)) d += "M" + n1(x) + " " + n1(v + r(-.6, .6)) + "Q" + n1((x + end) / 2) + " " + n1(v + r(-1.4, 1.4)) + " " + n1(end) + " " + n1(v + r(-.6, .6));
        x = end + r(o.skip[0], o.skip[1]);
      }
      return d;
    }
    function ink(d, w, o) { return '<path d="' + d + '" stroke-width="' + w + '"' + (o ? ' opacity="' + o + '"' : "") + "/>"; }

    function capLines() {                                               // the same light on the hilltop that will go
      var o = "", dark = "", x, q, a, d, t, b = G.b - (G.b - G.a) * .3;
      for (x = -110; x < G.a + 30; x += r(9, 15)) for (q = r(8, 30); q < G.hill - G.low; q += r(30, 62)) if (r(0, 1) < .5) o += "M" + n1(x) + " " + n1(G.flat - hill(x, 0) + q) + "q" + n1(r(6, 14)) + " " + n1(r(-3, 2)) + " " + n1(r(18, 40)) + " " + n1(r(0, 4));
      for (d = 5; d < 96; d += 4.6 + d * .05) for (x = G.a * .82 + d * .7 + r(0, 40); x < b;) {
        t = r(18, 64); a = "";
        for (q = 0; q <= t; q += 8) a += (a ? "L" : "M") + n1(x + q - d * .3) + " " + n1(G.flat - hill(x + q, 0) + d);
        if (r(0, 1) < 1.15 - d / 100) if (d < 40) dark += a; else o += a;
        x += t + r(4, 12 + d * .4);
      }
      return ink(o, .9) + ink(dark, 1.3);
    }
    function hillLines() {                                              // lines that follow the hill; closer and heavier on the side away from the light
      var o = ["", "", ""], s, x;
      for (s = .035; s < .97; s += .052 + s * .012) for (x = -120 + r(0, 30); x < G.b + 40;) {
        var len = r(26, 90), u = clamp((x - G.a * .55) / (G.b - G.a * .55)), d = "", t;
        if (r(0, 1) < .55 + u * .6) {
          for (t = 0; t <= len; t += 9) { var h = hill(x + t, 1); if (h < 5) break; d += (d ? "L" : "M") + n1(x + t) + " " + n1(G.flat - h * (1 - s) + r(-.5, .5)); }
          if (d.indexOf("L") > 0) o[u > .62 ? 2 : u > .3 ? 1 : 0] += d;
        }
        x += len + r(3, 26 - u * 18);
      }
      var fall = "";                                                    // and short strokes down the slope
      for (x = G.a + (G.b - G.a) * .3; x < G.b + 10; x += 5.2) {
        var h1 = hill(x, 1), a = clamp((x - G.a - (G.b - G.a) * .3) / 90);
        for (var q = r(3, 12); q < h1 * .92; q += r(20, 34)) { var l = r(9, 19); if (r(0, 1) < a) fall += "M" + n1(x) + " " + n1(G.flat - h1 + q) + "q" + n1(-l * .05) + " " + n1(l * .5) + " " + n1(-l * .42) + " " + n1(l); }
      }
      return ink(o[0], .9) + ink(o[1], 1.15) + ink(o[2], 1.5) + ink(fall, .9);
    }
    function tuft(x, v, s) { return "M" + n1(x) + " " + n1(v) + "q-1 " + n1(-5 * s) + " " + n1(-4 * s) + " " + n1(-8 * s) + "M" + n1(x) + " " + n1(v) + "q0 " + n1(-6 * s) + " " + n1(1 * s) + " " + n1(-11 * s) + "M" + n1(x) + " " + n1(v) + "q1 " + n1(-5 * s) + " " + n1(5 * s) + " " + n1(-7 * s); }
    function sloop(x, v, s) {
      return '<g transform="translate(' + x + " " + v + ") scale(" + s + ')"><path d="M-19 -4Q-8 1 17 -5L13 2H-15Z" fill="' + INK + '"/><path d="M-1 -3V-47M-1 -44L-17 -6H-3M1 -40Q17 -24 15 -8H1M1 -28L13 -20M1 -18L15 -13M-5 -30L-7 -8M-9 -20L-11 -8" stroke-width="1.5"/></g>';
    }
    function view() {                                                   // the river, the wet flats, the far shore: all of it goes under
      var W = G.w + 20, far = "", trees = "", reeds = "", chan = "", x;
      for (x = G.a; x <= W; x += 14) far += (far ? "L" : "M") + x + " " + n1(G.sea - 7 - 5 * Math.sin(x / 83) - 3 * Math.sin(x / 31));
      for (x = G.a; x <= W; x += 4.6) { var fy = G.sea - 7 - 5 * Math.sin(x / 83) - 3 * Math.sin(x / 31); trees += "M" + n1(x) + " " + n1(fy) + "l" + n1(r(-2.5, -1)) + " " + n1(r(3, 8)); if (r(0, 1) < .16) trees += "M" + n1(x - 3) + " " + n1(fy) + "q3 -7 7 0"; }
      for (var i = 0; i < 26; i++) { var ry = r(G.wet + 24, G.flat - 8); reeds += tuft(r(G.a + 160, W), ry, .5 + (ry - G.wet) / (G.flat - G.wet) * .75); }
      [[G.wet + 34, .3, 1], [G.wet + 74, .42, 1.6], [G.wet + 116, .3, 2.2]].forEach(function (c, j) {
        var cx = G.b + (W - G.b) * c[1] - j * 30, L = (W - G.b) * .5;
        chan += "M" + n1(cx - 60) + " " + n1(c[0] + 6) + "C" + n1(cx + L * .2) + " " + n1(c[0] - 12) + " " + n1(cx + L * .5) + " " + n1(c[0] + 14) + " " + n1(W) + " " + n1(c[0] - 4) + "M" + n1(cx - 34) + " " + n1(c[0] + 10) + "C" + n1(cx + L * .25) + " " + n1(c[0] - 5) + " " + n1(cx + L * .5) + " " + n1(c[0] + 20) + " " + n1(W) + " " + n1(c[0] + 3);
      });
      return ink(far, 1.1) + ink(trees, .8) +
        ink(ruled({ x0: G.a, x1: W, y0: G.sea + 3, y1: G.wet, gap: function (v) { return 3.6 + (v - G.sea) * .035; }, len: [40, 190], skip: [6, 40], keep: function (a, v) { return Math.sin(v * .9 + a * .008) > -.75; } }), .85) +
        ink(ruled({ x0: G.a, x1: W, y0: G.wet + 6, y1: G.flat - 3, gap: function (v) { return 8 + (v - G.wet) * .04; }, len: [14, 88], skip: [18, 90] }), 1) +
        ink(chan, 1.2) + ink(reeds, 1.1) +
        (wide ? sloop(700, G.sea + 26, 1.25) + sloop(842, G.sea + 8, .7) : sloop(404, G.sea + 22, .95));
    }
    function sky() {
      var W = G.w + 20, b = wide ? [[610, 128, 1], [648, 112, .8], [676, 138, .7]] : [[318, 92, 1], [350, 76, .8]];
      return ink(ruled({ x0: -10, x1: W, y0: 16, y1: G.sea - 40, gap: function (v) { return 7 + v * .022; }, len: [70, 260], skip: [14, 90],
        keep: function (a, v, e) { var m = (a + e) / 2, c = Math.pow((m - G.w * .72) / (G.w * .3), 2) + Math.pow((v - G.sea * .46) / (G.sea * .24), 2); return c > 1; } }), .7, .5) +
        b.map(function (g) { return '<path transform="translate(' + g[0] + " " + g[1] + ") scale(" + g[2] + ')" d="M-13 -5Q-6 -9 0 0Q5 -9 14 -7" stroke-width="1.7"/>'; }).join("");
    }
    function below() {                                                  // the old bottom, cut through: dark at the top, thinning down
      var W = G.w + G.pan + 20;
      var d = "", x;
      for (x = -30; x < W; x += r(3.6, 5.6)) { var l = r(12, 32); d += "M" + n1(x) + " " + n1(G.flat + r(1, 4)) + "q" + n1(-l * .2) + " " + n1(l * .55) + " " + n1(-l * .62) + " " + n1(l); }
      return ink(d, 1.25) + ink(ruled({ x0: -20, x1: W, y0: G.flat + 22, y1: G.h - 6, gap: function (v) { return 6.5 + (v - G.flat - 22) * .07; }, len: [16, 130], skip: [10, 70] }), 1);
    }

    /* A tip-car: planks, iron straps, spoked wheels. */
    function carSvg() {
      return '<g class="body"><path class="heap" d="M-34 -36C-30 -45 -22 -47 -15 -54C-8 -59 0 -55 6 -57C15 -58 19 -50 26 -47C32 -45 35 -40 36 -36Z" fill="url(#c-earth)" stroke-width="1.100"/>' +
        '<path d="M-40 -38H40L34 -12H-34Z" fill="' + PAPER + '" stroke-width="1.700"/><path d="M-38.500 -31.500H38.500M-37 -25H37M-35.500 -18.500H35.500" stroke-width=".9"/><path d="M-25 -38L-21.500 -12M25 -38L21.500 -12M0 -38V-12" stroke-width="2.200"/>' +
        '<path d="M6 -35H22M4 -33.200H20M5 -28.500H21M27 -34.500H36M27 -28H35M26 -22H33M4 -22H19M5 -15.200H18M25 -15.200H31M-19 -15.200H-4" stroke-width=".7"/></g>' +
        '<path d="M-34 -10.500H34" stroke-width="3.600"/>' + [-20, 20].map(function (x) { return '<g class="wheel" data-x="' + x + '"><circle r="9" fill="' + PAPER + '" stroke-width="2.200"/><path d="M0 -8V8M-8 0H8M-5.600 -5.600L5.600 5.600M-5.600 5.600L5.600 -5.600" stroke-width=".9"/><circle r="2" fill="' + INK + '" stroke="none"/></g>'; }).join("");
    }
    /* Men at work, seen from a way off: dark breeches and hat, light shirt. Each limb is drawn in ink, then lightened inside. */
    var POSE = {
      dig: { legs: "M-3 -27L-9 -14L-13 -1h5M-3 -27L8 -15L6 -1h6", back: "M-3 -28Q0 -40 9 -47", arms: "M7 -44L14 -31L22 -28M8 -45L5 -32L12 -23", head: [15, -52], tool: "M5 -34L33 -10", blade: "M31 -13L42 -9L38 0L28 -6Z" },
      haul: { legs: "M0 -28L-9 -15L-17 -2h5M0 -28L6 -14L4 -1h6", back: "M0 -29Q3 -40 1 -50", arms: "M1 -47L13 -41L24 -43M1 -46L11 -36L22 -37", head: [4, -58], tool: "", blade: "" },
      wait: { legs: "M-1 -29L-4 -15L-5 -1h6M-1 -29L5 -15L6 -1h6", back: "M-1 -30Q0 -41 1 -51", arms: "M2 -48L10 -39L15 -45M0 -47L-6 -37L1 -30", head: [3, -59], tool: "M16 -50L20 -5", blade: "M16 -8L25 -9L24 2L20 5L16 2Z" },
      push: { legs: "M-6 -28L-13 -14L-22 -2h5M-6 -28L3 -16L-1 -1h6", back: "M-6 -29Q-3 -41 4 -48", arms: "M3 -45L9 -33L16 -25M2 -45L5 -32L13 -24", head: [10, -54], tool: "M12 -25L46 -13", blade: "" }
    };
    function man(kind, flip) {
      var p = POSE[kind], h = p.head, s = G.man;
      return '<g transform="scale(' + (flip ? -s : s) + " " + s + ')"><path d="' + p.legs + '" stroke-width="5.200"/>' +
        '<g class="arm">' + (p.tool ? '<path d="' + p.tool + '" stroke-width="2"/>' : "") + (p.blade ? '<path d="' + p.blade + '" fill="' + PAPER + '" stroke-width="1.500"/>' : "") +
        (kind === "push" ? '<path d="M20 -30H54L46 -13H29Z" fill="' + PAPER + '" stroke-width="1.500"/><path d="M23 -25H52M26 -19H49" stroke-width=".8"/><path d="M22 -30C27 -39 34 -37 39 -41S50 -36 53 -30Z" fill="url(#c-earth)" stroke-width="1"/><circle cx="50" cy="-7" r="7" fill="' + PAPER + '" stroke-width="1.700"/><path d="M50 -13V-1M44 -7H56M30 -14L27 -1" stroke-width="1.100"/>' : "") + "</g>" +
        '<path d="' + p.back + '" stroke-width="13"/><path d="' + p.arms + '" stroke-width="5.400"/><path d="' + p.back + '" stroke="' + PAPER + '" stroke-width="10.200"/><path d="' + p.arms + '" stroke="' + PAPER + '" stroke-width="2.800"/>' +
        '<path d="' + p.back + '" stroke-width="8" stroke-dasharray=".8 2.600" stroke-linecap="butt" transform="translate(' + "-2 1" + ')"/>' +
        '<circle cx="' + h[0] + '" cy="' + h[1] + '" r="4" fill="' + PAPER + '" stroke-width="1.300"/><path d="M' + (h[0] - 8) + " " + (h[1] - 2.5) + "Q" + h[0] + " " + (h[1] - 4.5) + " " + (h[0] + 8.5) + " " + (h[1] - 1.5) + "M" + (h[0] - 4) + " " + (h[1] - 4) + "Q" + (h[0] - 3.5) + " " + (h[1] - 9.5) + " " + (h[0] + .5) + " " + (h[1] - 9) + "Q" + (h[0] + 4.5) + " " + (h[1] - 9) + " " + (h[0] + 4.5) + " " + (h[1] - 3.5) + 'Z" fill="' + INK + '" stroke-width="1.500"/></g>';
    }

    function build() {
      wide = !phone.matches; G = wide ? BIG : SMALL; seed = 11; ground = "";
      root.setAttribute("viewBox", "0 0 " + G.w + " " + G.h);
      var W = G.w + G.pan + 20, i, t = "", c = "", save = S; S = ZERO;
      for (i = -14; i < 90; i += 4.4) for (var q = -6; q <= 246; q += 9) t += (q === -6 ? "M" : "L") + q + " " + n1(i - q * 13.2 / 240 + 1.5 * Math.sin(q * Math.PI / 60) + 1.1 * Math.sin(q * Math.PI / 24 + 1) + .7 * Math.sin(q * Math.PI / 120));
      for (i = 0; i < 24; i++) c += "M" + n1(r(4, 228)) + " " + n1(r(6, 60)) + "l" + n1(r(3, 8)) + " " + n1(r(-1, 2));
      var low = "", x, P = G.photo, cut = G.cut, top = G.flat - G.fill - P[2];
      for (x = -120; x <= G.b + 60; x += 8) low += (low ? "L" : "M") + x + " " + n1(G.flat - hill(x, 1));
      var iw = P[1] / (cut[2] - cut[0]), ih = P[2] / (cut[3] - cut[1]);
      root.innerHTML = '<defs><pattern id="c-earth" width="240" height="66" patternUnits="userSpaceOnUse"><rect width="240" height="66" fill="#E3BFA6"/><path d="' + t + '" fill="none" stroke="' + EARTH + '" stroke-width="2.900"/><path d="' + c + '" stroke="#5E2117" stroke-width="1.300"/></pattern>' +
        '<clipPath id="c-body"><path d="' + low + "V" + G.flat + 'H-120Z"/></clipPath><clipPath id="c-cap"><path/></clipPath><clipPath id="c-photo"><rect x="' + P[0] + '" y="' + top + '" width="' + P[1] + '" height="' + P[2] + '"/></clipPath><clipPath id="c-up"><rect x="0" y="0" width="' + G.w + '" height="' + (G.flat - G.fill) + '"/></clipPath></defs>' +
        '<rect width="' + G.w + '" height="' + G.h + '" fill="' + PAPER + '"/><g fill="none" stroke="' + INK + '" stroke-linecap="round" stroke-linejoin="round">' +
        '<g class="sky">' + sky() + '</g><g class="view">' + view() + "</g>" +
        '<g clip-path="url(#c-up)"><g class="street"><rect x="' + (P[0] - 7) + '" y="' + (top - 7) + '" width="' + (P[1] + 14) + '" height="' + (P[2] + 20) + '" fill="#FBF7EC" stroke-width="1.200"/>' +
        '<g clip-path="url(#c-photo)"><image x="' + n1(P[0] - cut[0] * iw) + '" y="' + n1(top - cut[1] * ih) + '" width="' + n1(iw) + '" height="' + n1(ih) + '" preserveAspectRatio="xMidYMid slice"/></g>' +
        '<text x="' + (P[0] + P[1]) + '" y="' + (top - 17) + '" text-anchor="end" fill="' + INK + '" stroke="none" font-family="Newsreader, Georgia, serif" font-style="' + (/[a-z]/.test(stage.dataset.tag) ? "italic" : "normal") + '" font-size="' + G.tag + '">' + (stage.dataset.tag || "") + "</text></g></g>" +
        '<g class="world"><path class="made" fill="url(#c-earth)" stroke-width="1.500"/><path class="cap" fill="url(#c-earth)" stroke="none"/><g class="capink" clip-path="url(#c-cap)">' + capLines() + '</g><path d="' + low + "V" + (G.h + 9) + 'H-120Z" fill="' + PAPER + '" stroke="none"/><path d="M-120 ' + G.flat + "H" + W + "V" + (G.h + 9) + 'H-120Z" fill="' + PAPER + '" stroke="none"/>' +
        '<g clip-path="url(#c-body)">' + hillLines() + "</g>" + below() + ink("M" + (G.b - 26) + " " + G.flat + "H" + W, 1.5) + ink(low, 1.1) +
        '<path class="turf" stroke-width="2"/><path class="grass" stroke-width="1.100"/><g class="rig"><path class="t1" stroke-width=".9"/><path class="r1" stroke-width="1.600"/><g class="car1">' + carSvg() + '</g><path class="rope" stroke-width="1.500"/>' +
        '<g class="post"><path d="M-17 1L-2 -58M17 1L2 -58M-11 -20H11M-24 1H24" stroke-width="4.600"/><path d="M-17 1L-2 -58M17 1L2 -58M-11 -20H11M-24 1H24" stroke="' + PAPER + '" stroke-width="2"/><circle cy="-58" r="19" fill="' + PAPER + '" stroke-width="2.400"/><circle cy="-58" r="15" stroke-width=".9"/><g class="spin"><path d="M0 -76V-40M-18 -58H18M-12.700 -70.700L12.700 -45.300M-12.700 -45.300L12.700 -70.700" stroke-width="1.300"/></g><circle cy="-58" r="3" fill="' + INK + '"/></g>' +
        '<g class="man">' + man("dig") + '</g><g class="man">' + man("haul", true) + '</g><path class="r2" stroke-width="2"/><path class="t2" stroke-width="2.200"/><g class="car2">' + carSvg() + '</g><path class="clods" fill="' + EARTH + '" stroke="none"/><path class="dust" stroke="' + EARTH + '" stroke-width="1.200"/>' +
        '<g class="man">' + man("wait", true) + '</g><g class="man">' + man("push", true) + '</g><g class="man">' + man("push", true) + "</g></g></g></g>";
      el = {}; ["world", "view", "sky", "street", "made", "cap", "capink", "turf", "grass", "rig", "r1", "t1", "r2", "t2", "rope", "post", "spin", "clods", "dust"].forEach(function (q) { el[q] = root.querySelector("." + q); });
      el.capclip = root.querySelector("#c-cap path");
      el.cars = [".car2", ".car1"].map(function (q) { var g = root.querySelector(q); return { g: g, body: g.querySelector(".body"), heap: g.querySelector(".heap"), wheels: [].slice.call(g.querySelectorAll(".wheel")) }; });
      el.men = [].slice.call(root.querySelectorAll(".man")).map(function (g) { return { g: g, arm: g.querySelector(".arm") }; });
      if (stage.dataset.photo) root.querySelector("image").setAttribute("href", stage.dataset.photo);
      S = save; draw();
    }

    function ties(up, l) { var o = ""; for (var x = G.top - 74 * G.car / 1.5; x < G.foot + 64; x += 17) o += "M" + (x - 2) + " " + n1(y(x) - up + 1) + "l" + l + " " + (l + 2); return o; }
    function bed() { var o = ""; for (var x = G.top - 74 * G.car / 1.5; x < G.foot + 64; x += 8.5) o += "M" + n1(x) + " " + n1(y(x) - 26) + "L" + n1(x + 7) + " " + n1(y(x + 7) - 4); return o; }
    function place(c, p, up, full, tip, jolt) {
      var s = G.car, x = G.top + (G.foot - G.top) * p, w = 20 * s, a = Math.atan2(y(x + w) - y(x - w), 2 * w);
      c.x = x; c.a = a; c.y = (y(x + w * .8) + y(x - w * .8)) / 2 - up;
      c.g.setAttribute("transform", "translate(" + x.toFixed(2) + " " + c.y.toFixed(2) + ") rotate(" + (a * 57.3).toFixed(2) + ") scale(" + s + ")");
      c.body.setAttribute("transform", "translate(0 " + n1(-jolt * 2) + ") rotate(" + n1(tip * (54 - a * 57.3) - jolt * 2.4) + " 32 -11)");
      c.heap.setAttribute("transform", "translate(0 " + n1(-(1 - full) * 36 - jolt * 2) + ") scale(1 " + Math.max(.01, full).toFixed(3) + ")");
      c.heap.style.opacity = full < .04 ? 0 : 1;
      c.wheels.forEach(function (e) { e.setAttribute("transform", "translate(" + e.dataset.x + " -9) rotate(" + (x / 9 / s * 57.3).toFixed(0) + ")"); });
    }
    function stand(i, x, swing) {
      el.men[i].g.setAttribute("transform", "translate(" + n1(x) + " " + n1(y(x) - (i === 1 ? 5 : 0)) + ")");
      el.men[i].arm.setAttribute("transform", "rotate(" + n1(swing || 0) + " 4 -40)");
    }
    function draw() {
      var key = [S.k, S.f, S.m2, S.m3].join(), x, o, last = G.w + G.pan + 20;
      if (key !== ground) {                                             // the ground, only when it changes
        ground = key;
        for (o = "", x = -120; x <= G.b + 60; x += 8) o += (o ? "L" : "M") + x + " " + n1(G.flat - hill(x, S.k));
        o += "V" + (G.flat + 1) + "H-120Z"; el.cap.setAttribute("d", o); el.capclip.setAttribute("d", o); el.capink.style.display = S.k >= 1 ? "none" : ""; el.cap.style.display = S.k >= 1 ? "none" : "";
        for (o = "", x = G.b - 100; x <= last; x += 7) o += (o ? "L" : "M") + x + " " + n1(G.flat - fill(x));
        el.made.setAttribute("d", o + "V" + (G.flat + 3) + "H" + (G.b - 100) + "Z"); el.made.style.display = S.f + S.m2 + S.m3 > .001 ? "" : "none";
        el.turf.setAttribute("d", along(-120, G.b - 4, 7, 0));
        for (o = "", x = -112; x < G.b - 30; x += 13 + (x * 7 % 9)) if (S.k === 0 || hill(x, 0) - hill(x, S.k) < 3) o += "M" + x + " " + n1(y(x)) + "l-2 -5M" + (x + 3) + " " + n1(y(x + 3)) + "l1 -6";
        el.grass.setAttribute("d", o);
        el.r1.setAttribute("d", along(G.top - 80, G.foot + 66, 8, 27)); el.t1.setAttribute("d", bed());
        el.r2.setAttribute("d", along(G.top - 80, G.foot + 66, 8, 3)); el.t2.setAttribute("d", ties(3, 5));
        el.view.style.opacity = 1 - .5 * S.f;
      }
      var down = el.cars[S.near ? 0 : 1], up = el.cars[S.near ? 1 : 0], dn = S.near ? 3 : 27, un = S.near ? 27 : 3;
      place(down, S.p, dn, S.load, S.tip, S.jolt); place(up, 1 - S.p, un, S.fresh, 0, S.jolt * .5);
      var wx = G.wheel, wy = y(wx) - 58 * G.car / 1.5, R = 19 * G.car / 1.5;
      el.post.setAttribute("transform", "translate(" + wx + " " + n1(y(wx)) + ") scale(" + (G.car / 1.5).toFixed(2) + ") rotate(" + (1.6 * (1 - S.slack)).toFixed(2) + ")");
      function tow(c, off, from) {                                      // off the wheel, over the brow, down to the car; slack, it hangs
        var x1 = c.x - 37 * G.car * Math.cos(c.a), y1 = c.y - 37 * G.car * Math.sin(c.a) - 13 * G.car * Math.cos(c.a), o = "M" + n1(wx + 6) + " " + n1(from), x0 = wx + 6, sag = 26 * S.slack;
        if (x1 < G.a + 90) return o + "Q" + n1((x0 + x1) / 2) + " " + n1((from + y1) / 2 + sag) + " " + n1(x1) + " " + n1(y1);
        for (var x = G.a + 40; x < x1 - 24; x += 14) o += "L" + n1(x) + " " + n1(y(x) - off - 7 + sag * .3 * Math.abs(Math.sin(x / 26)));
        return o + "L" + n1(x1) + " " + n1(y1);
      }
      el.rope.setAttribute("d", tow(el.cars[1], 27, wy - R) + tow(el.cars[0], 6, wy + R * .8));
      el.spin.setAttribute("transform", "rotate(" + (S.p * 700 * (S.near ? 1 : -1)).toFixed(0) + " 0 -58)");
      stand(0, G.men[0], Math.sin(S.dig) * 11); stand(1, G.men[1], 0); stand(2, G.men[2], 0);
      stand(3, G.w + 60 - (G.w + 60 - G.by[0]) * clamp(S.m2 * 2.2), S.m2 > .5 ? -13 : 0); stand(4, G.w + 90 - (G.w + 90 - G.by[1]) * clamp(S.m3 * 2.2), S.m3 > .5 ? -13 : 0);
      el.men[3].g.style.display = S.m2 > 0 ? "" : "none"; el.men[4].g.style.display = S.m3 > 0 ? "" : "none";
      var fly = "", dust = "";
      if (S.spill > 0 && S.spill < 1) {
        var s = G.car, sx = down.x + 40 * s, sy = down.y - 30 * s, floor = y(sx + 20 * s) - 2;
        for (var i = 0; i < 26; i++) {
          var born = i * .021, t = S.spill * 1.35 - born; if (t <= 0) continue;
          var vx = 8 + (i * 37 % 54), cx = sx + vx * t * s, cy = Math.min(floor - (i * 13 % 9), sy + (i * 29 % 16) - 14 * t * s + 130 * t * t * s), q = (1.7 + (i * 17 % 5) * .65) * s;
          fly += "M" + n1(cx - q) + " " + n1(cy) + "l" + n1(q * .6) + " " + n1(-q * .8) + "l" + n1(q) + " " + n1(q * .2) + "l" + n1(q * .3) + " " + n1(q * .7) + "l" + n1(-q * 1.1) + " " + n1(q * .4) + "Z";
          if (i % 3 === 0 && t > .35) { var g = (t - .35) * 60 * s; dust += "M" + n1(cx + g * .4) + " " + n1(floor - 6 - g * .5 - i) + "q" + n1(6 * s) + " " + n1(-7 * s) + " " + n1(13 * s) + " " + n1(-1); }
        }
      }
      el.clods.setAttribute("d", fly); el.dust.setAttribute("d", dust); el.dust.style.opacity = n1(1 - S.spill);
      el.rig.style.opacity = 1 - S.gone; el.rig.style.display = S.gone >= 1 ? "none" : "";
      el.view.style.display = S.gone >= 1 ? "none" : ""; if (S.gone) el.view.style.opacity = .5 * (1 - S.gone);
      el.sky.style.opacity = 1 - .75 * S.gone;
      var u = soft(clamp(S.rise * 1.5)), v = settle(clamp((S.rise - .3) / .7));
      el.world.setAttribute("transform", "translate(" + n1(-G.pan * u) + " 0)");
      el.street.style.display = S.rise > .3 ? "" : "none"; stage.classList.toggle("fl-shown", S.rise > .3); el.street.setAttribute("transform", "translate(0 " + n1((1 - v) * (G.photo[2] + 40)) + ")");
    }
    function set(o) { for (var k in o) S[k] = o[k]; }
    build(); phone.addEventListener("change", build);

    /* The ride itself: the loaded car pulls the empty one, so it is slow off the level top, gathers on the slope and is
       braked at the foot. Worked out from the ground as it is now, then read back as "how far, at this moment". */
    function ride(from) {
      var x = from, v = .05, dt = .01, out = [x], L = G.foot - G.top;
      function fall(p) { var at = G.top + L * p; return (y(at + 6) - y(at - 6)) / 12; }
      while (x < .999 && out.length < 900) {
        var a = 1.05 * fall(x) - .42 * fall(1 - x) + .04 - .16 * v, left = 1 - x;
        if (v * v / 3.4 > left) a = -v * v / (2 * Math.max(.004, left));
        v = Math.max(.03, v + a * dt); x = Math.min(1, x + v * dt); out.push(x);
      }
      out.push(1);
      return function (t) { var i = t * (out.length - 1), j = Math.floor(i); return out[j] + ((out[j + 1] || 1) - out[j]) * (i - j); };
    }
    function tighten(run) {                                             // the rope takes the weight, the car starts with a jolt
      return run.move(300, even, function (t) { S.slack = 1 - t * t; draw(); })
        .then(function () { return run.move(210, even, function (t) { S.jolt = Math.sin(t * Math.PI * 2) * (1 - t); S.p = .02 * Math.sin(Math.min(1, t * 1.5) * Math.PI / 2); draw(); }); }).then(function () { S.jolt = 0; });
    }
    function load(run, ms, to) {
      var from = Object.assign({}, S), quick = ms < 1200;
      return run.move(ms, ride(S.p), function (p) { S.p = p; S.slack = 0; S.dig += quick ? .3 : .07; if (quick) spread(from, to, p * .5); draw(); }).then(function () {
        return run.move(quick ? 130 : 640, even, function (t) {
          S.tip = Math.sin(Math.min(1, t * 1.7) * Math.PI / 2) * (t < .82 ? 1 : (1 - t) / .18); S.spill = clamp((t - .12) * 1.2); S.load = 1 - clamp((t - .1) * 2);
          spread(from, to, quick ? .5 + t * .5 : soft(clamp(t * 1.4 - .4))); S.dig += .1; draw();
        });
      }).then(function () { set({ near: !S.near, p: 0, load: 0, fresh: 0, tip: 0, spill: 0 }); return run.move(quick ? 60 : 260, even, function (t) { S.load = t; S.dig += .25; if (!quick) S.slack = t; draw(); }); });
    }
    function spread(a, b, t) { ["k", "f", "m2", "m3"].forEach(function (n) { if (b[n] != null) S[n] = a[n] + (b[n] - a[n]) * t; }); }
    var STEPS = [{ k: .3, f: .24, m2: .3 }, { k: .5, f: .4, m2: .62, m3: .35 }, { k: .72, f: .62, m2: .9, m3: .75 }, { k: 1, f: 1, m2: 1, m3: 1 }];
    return {
      start: function () { set(ZERO); draw(); },
      end: function () { set(ZERO); set({ k: 1, f: 1, m2: 1, m3: 1, gone: 1, rise: 1 }); draw(); },
      nudge: function (run) { return run.move(1100, even, function (t) { var u = Math.sin(t * Math.PI); S.slack = 1 - clamp(u * 2.4); S.p = .07 * clamp(u * 1.5 - .5); draw(); }); },
      again: function (run) { if (run.wake) run.wake(); else if (run.rate < 2) run.rate = 2; },
      play: function (run) {
        S.p = 0;
        var go = tighten(run).then(function () { return load(run, 1800, { k: .13, f: .1 }); }).then(function () { run.rate = 1; return run.wait(1500); });
        STEPS.forEach(function (s, i) { go = go.then(function () { run.rate = 1; return load(run, 400 - i * 50, s); }); });
        return go.then(function () { run.rate = 1; return run.move(1560, even, function (t) { S.gone = clamp(t * 3.6); S.rise = clamp((t - .1) / .9); draw(); }); });
      },
      back: function (run) {
        var from = Object.assign({}, S);
        set({ p: 0, near: true, load: 1, fresh: 0, tip: 0, spill: 0, slack: 1, jolt: 0 });
        return run.move(900, soft, function (t) { spread(from, ZERO, clamp(t * 1.6 - .6)); S.rise = from.rise * clamp(1 - t * 1.4); S.gone = from.gone * (1 - clamp(t * 2 - 1)); draw(); });
      }
    };
  }

  // ------------------------------------------------------------------ 2. Keep the deed
  function deed(stage) {
    var paper = stage.querySelector(".fl-paper"), ways = stage.querySelector(".fl-ways"), stops = {}, at = { x: 0, y: 0 };
    stage.querySelectorAll(".fl-stop").forEach(function (s) { stops[s.dataset.at] = s; });
    function spot(name) {
      var a = stops[name].querySelector(".fl-slot").getBoundingClientRect(), b = ways.getBoundingClientRect();
      return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2 };
    }
    function put(p, turn, lift) { at = p; paper.style.transform = "translate(" + p.x.toFixed(1) + "px," + p.y.toFixed(1) + "px) translate(-50%,-50%) rotate(" + (turn || 0).toFixed(2) + "deg) scale(" + (1 + (lift || 0) * .035).toFixed(4) + ")"; paper.style.setProperty("--lift", (lift || 0).toFixed(2)); }
    function mix(a, b, t) { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
    function home() { put(spot("keep"), -2.2, 0); stage.classList.remove("first"); }
    function clear() { home(); stage.classList.remove("past"); }
    function away(t) { return 1 - Math.pow(1 - t, 2.4); }
    function over(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    clear();
    var resting = true;
    new ResizeObserver(function () { if (resting) home(); }).observe(stage);
    return {
      start: clear, end: function () { home(); stage.classList.add("past"); },
      nudge: function (run) { var a = spot("keep"), b = spot("first"); return run.move(1000, even, function (t) { var u = Math.sin(t * Math.PI); put(mix(a, b, .08 * u * 1.6), -2.2 + u, u * .6); }); },
      // The paper goes to him, his line appears and stays; the paper itself comes back to Mrs. Swan.
      play: function (run, from) {
        resting = false;
        var o = from ? at : spot("keep"), a = spot("keep"), b = spot("first"), c = spot("second"), go = Promise.resolve();
        if (from !== "second") go = run.move(from ? 350 : 1150, soft, function (t) { put(mix(o, b, t), -2.2 + 3 * t, from ? 1 : Math.sin(Math.min(1, t * 1.2) * Math.PI / 2)); if (t > .72) stage.classList.add("first"); });
        return go.then(function () { var s = from === "second" ? o : b; return run.move(from === "second" ? 350 : 1250, away, function (t) { put(mix(s, c, t), .8 + 1.4 * t, 1 - t); if (t > .3) stage.classList.add("past"); if (t > .5) stage.classList.remove("first"); }); })
          .then(function () { return run.wait(3000); })
          .then(function () { return run.move(1500, over, function (t) { put(mix(c, a, t), 2.2 - 4.4 * t, Math.sin(t * Math.PI)); }); })
          .then(function () { resting = true; home(); });
      },
      back: function () { clear(); return Promise.resolve(); },
      // A finger or the mouse can carry the paper. free(): may it be taken now; take(): it was; drop(where): let go there.
      hand: function (free, take, drop) {
        var held = null;
        paper.addEventListener("pointerdown", function (e) {
          if (held || e.button || !free()) return;
          e.preventDefault(); take();
          held = { id: e.pointerId, x: e.clientX - at.x, y: e.clientY - at.y, fx: e.clientX, fy: e.clientY, far: false };
          paper.setPointerCapture(e.pointerId);
          resting = false; stage.classList.add("held");
        });
        paper.addEventListener("pointermove", function (e) {
          if (!held || e.pointerId !== held.id) return;
          if (!held.far && Math.hypot(e.clientX - held.fx, e.clientY - held.fy) < 5) return;
          if (!held.far) { held.far = true; stage.classList.remove("past"); }
          var b = ways.getBoundingClientRect(), s = stage.getBoundingClientRect(), w = paper.offsetWidth / 2, t = paper.offsetHeight / 2;
          put({ x: Math.max(s.left - b.left + w, Math.min(s.right - b.left - w, e.clientX - held.x)), y: Math.max(s.top - b.top + t, Math.min(s.bottom - b.top - t, e.clientY - held.y)) }, .6, 1);
        });
        function up(e) {
          if (!held || e.pointerId !== held.id) return;
          var far = held.far, best = "keep", near = paper.offsetWidth;        // farther from every place than its own width: it goes home
          held = null; stage.classList.remove("held");
          if (!far && e.type === "pointerup") { resting = true; return drop(); }         // a tap is a press
          if (e.type === "pointerup") ["keep", "first", "second"].forEach(function (n) { var p = spot(n), d = Math.hypot(p.x - at.x, p.y - at.y); if (d < near) { near = d; best = n; } });
          if (best !== "keep") return drop(best);
          var from = at, run = new Run(), a = spot("keep");
          resting = true;
          if (still.matches) return home();
          run.move(350, soft, function (t) { if (!held && resting) put(mix(from, a, t), .6 - 2.8 * t, 1 - t); });
        }
        paper.addEventListener("pointerup", up); paper.addEventListener("pointercancel", up);
      }
    };
  }

  function begin(box) { frame(box, (box.dataset.work === "1" ? cars : deed)(box.querySelector(".fl-stage"))); }
  document.querySelectorAll(".fl-work").forEach(function (box) {
    if (!("IntersectionObserver" in window)) return begin(box);
    var near = new IntersectionObserver(function (seen) { if (seen[0].isIntersecting) { near.disconnect(); begin(box); } }, { rootMargin: "100% 0px" });
    near.observe(box);
  });
})();
