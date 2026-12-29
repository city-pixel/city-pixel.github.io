/* Hands-on work 6 (reports/website/feel/CARDS_NEXT.md, card 1). The words are in the page; this file only draws and moves. */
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
  // ------------------------------------------------------------------ 6. Touch what stayed
  /* Two photographs, whole. From the finger a clean-edged opening grows until the newer one fills the frame. Nothing in
     either picture is recoloured or faded; the one red line on each is ours and can be switched off. */
  function stayed(work) {
    var stage = work.querySelector(".fl-stage"), words = JSON.parse(stage.dataset.words), pair = words.pair, el = {}, me, answer = "", at = pair.peek;
    var world = { stage: stage, words: words, w: pair.w, h: pair.h, el: document.createElement("div"), fit: function () { this.k = stage.clientWidth / this.w; } };
    world.el.className = "fw-pair"; stage.appendChild(world.el);

    function photo(src, line, year, cls) {
      var e = document.createElement("div"), d = "M" + line.map(function (p) { return p.join(" "); }).join("L");
      e.className = "fw-photo " + cls;
      e.innerHTML = '<img alt="" draggable="false" decoding="async"><svg class="fw-line" viewBox="0 0 ' + pair.w + " " + pair.h + '" aria-hidden="true" focusable="false" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="' + d + '" stroke="#FBF7EC" stroke-width="8" vector-effect="non-scaling-stroke"/><path d="' + d + '" stroke="' + BRICK + '" stroke-width="4" vector-effect="non-scaling-stroke"/></svg><span class="fw-tag fw-year" aria-hidden="true"></span>';
      e.firstChild.src = src; e.lastChild.textContent = year;
      world.el.appendChild(e);
      return { box: e, line: e.children[1] };
    }
    function inside(p, x, y) { var c = false; for (var i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }
    function reply(x, y) {
      var hit = pair.areas.filter(function (a) { return a[1].some(function (p) { return inside(p, x, y); }); })[0];
      return hit ? hit[0] : inside(pair.outline.old.concat(pair.close), x, y) ? "gable" : "other";
    }
    function hole(R) { return "circle(" + n(R) + "px at " + n(at[0] * world.k) + "px " + n(at[1] * world.k) + "px)"; }
    function far() { return Math.hypot(Math.max(at[0], pair.w - at[0]), Math.max(at[1], pair.h - at[1])) * world.k + 2; }

    var scene = {
      pick: true,
      build: function () {
        if (el.old) return;
        el.old = photo(stage.dataset.old, pair.outline.old, words.old, "fw-then");
        el.now = photo(stage.dataset.new, pair.outline.new, words.new, "fw-now");
        el.marks = document.createElement("label"); el.marks.className = "fw-marks";
        el.marks.innerHTML = '<input type="checkbox" checked><span></span>'; el.marks.lastChild.textContent = words.marks;
        el.marks.firstChild.addEventListener("change", function () { stage.classList.toggle("fw-bare", !this.checked); });
        stage.appendChild(el.marks);
      },
      set: function (end) { el.now.box.style.visibility = end ? "" : "hidden"; el.now.box.style.clipPath = "none"; el.old.line.style.opacity = 0; el.old.box.lastChild.style.visibility = end ? "hidden" : ""; el.marks.style.visibility = end ? "" : "hidden"; stage.classList.toggle("fw-open", end); },
      start: function () { world.fit(); scene.set(false); }, end: function () { scene.set(true); },
      nudge: function (s) { at = pair.peek; el.now.box.style.visibility = ""; el.now.box.style.clipPath = hole(0); s.to(el.now.box, [hole(0), hole(70 * world.k), hole(70 * world.k), hole(0)].map(function (c) { return { clipPath: c, easing: "ease-in-out" }; }), 0, 1500); },
      play: function (s) {
        el.now.box.style.visibility = ""; el.now.box.style.clipPath = hole(0);
        s.fade(el.old.line, 0, 1, 0, 200);
        s.to(el.now.box, [{ clipPath: hole(0) }, { clipPath: hole(far()) }], 550, 1400, "cubic-bezier(.45,0,.55,1)");
        return Math.max(3300, 1700 + answer.length * (/[\u4e00-\u9fff]/.test(answer) ? 170 : 55));      // long enough to read the answer to the touch
      }
    };
    function open(x, y, what) { if (me.busy() || me.done()) return; at = [x, y]; answer = words[what]; me.play(); if (!me.done()) me.say(answer); }
    me = frame(work, world, scene);
    var first = me.go.textContent, down = null;
    me.go.addEventListener("click", function () {
      if (me.busy()) return;
      if (me.done()) { me.clear(); me.go.textContent = first; return; }
      open(pair.outline.old[3][0], pair.outline.old[3][1] + 170, "other");
    });
    // a tap opens it; more than 10 px of movement is a scroll or a drag, and opens nothing
    stage.addEventListener("pointerdown", function (e) { down = e.isPrimary && !e.button ? [e.clientX, e.clientY] : null; });
    stage.addEventListener("click", function (e) {
      if (!down || el.marks.contains(e.target) || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 10) return;
      var b = world.el.getBoundingClientRect(), x = (e.clientX - b.left) / world.k, y = (e.clientY - b.top) / world.k;
      open(x, y, reply(x, y));
    });
  }
  near(6, stayed);
})();
