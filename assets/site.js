/* Ambler website (R308; R313 redesign): story players (timed pictures, lit sentences, a docked bar), the small
   listen button, then-and-now, and the route map. No libraries. */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function hel(tag, attrs, parent) {   // an HTML element (el() makes SVG ones)
    var e = document.createElement(tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function fmt(t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ":" + ("0" + (t % 60)).slice(-2); }
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Visiting dates are Boston calendar days, including on a restored tab.
  var dated = document.querySelectorAll("[data-expires], [data-after]");
  if (dated.length) {
    function expireVisits() {
      var today;
      try { today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/New_York" }); }
      catch (e) { return; } // Keep the visible check dates if the clock is unavailable.
      if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return;
      dated.forEach(function (node) { node.hidden = node.dataset.after ? today < node.dataset.after : today >= node.dataset.expires; });
    }
    expireVisits();
    window.addEventListener("pageshow", expireVisits);
    document.addEventListener("visibilitychange", expireVisits);
    setInterval(expireVisits, 60000);
  }

  var sheet = document.querySelector("[data-print-sheet]");
  if (sheet && window.print) {
    sheet.hidden = false;
    sheet.addEventListener("click", function () {
      document.body.classList.add("printing-sheet");
      window.print();
    });
    window.addEventListener("afterprint", function () { document.body.classList.remove("printing-sheet"); });
  }

  // A Why answer reached from its parent idea should lead on to new questions.
  var parent = document.querySelector(".why .next-idea a");
  if (parent && document.referrer && parent.href === document.referrer.split(/[?#]/)[0]) {
    parent.closest(".next-idea").hidden = true;
  }

  if (location.hash === "#in-short") {        // a question that opens at the short answer
    var short = document.getElementById("in-short");
    if (short) { short.parentNode.open = true; short.parentNode.scrollIntoView(); }
  }

  if (location.hash === "#visiting") {        // hours and prices, from the search
    var visit = document.querySelector("#visiting details");
    if (visit) { visit.open = true; document.getElementById("visiting").scrollIntoView(); }
  }

  var deeper = document.querySelector("details#deeper");
  if (deeper) {
    function openPart() { if (location.hash === "#deeper") deeper.open = true; }
    openPart();
    window.addEventListener("hashchange", openPart);
    deeper.addEventListener("toggle", function () {
      if (!deeper.open) deeper.querySelectorAll("audio").forEach(function (a) { a.pause(); });
    });
  }

  var header = document.querySelector(".top");
  function measureHeader() {
    document.documentElement.style.setProperty("--top", Math.ceil(header.getBoundingClientRect().height) + "px");
  }
  if (header) {
    measureHeader();
    if ("ResizeObserver" in window) new ResizeObserver(measureHeader).observe(header);
    else window.addEventListener("resize", measureHeader);
  }

  function keyboardClick(node, action, own) {
    node.setAttribute("tabindex", "0");
    node.addEventListener("keydown", function (e) {
      if (own && e.target !== node) return;   // a definition inside a sentence keeps its own keys
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); action(); }
    });
  }

  // Fetch both sides together one viewport before either stop comparison appears.
  document.querySelectorAll(".stop .tn-sec").forEach(function (section) {
    function preload() {
      section.querySelectorAll("img").forEach(function (image) { image.loading = "eager"; });
    }
    if (!("IntersectionObserver" in window)) return preload();
    var observer = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      observer.disconnect();
      preload();
    }, { rootMargin: window.innerHeight + "px" });
    observer.observe(section);
  });

  document.querySelectorAll("template[data-module]").forEach(function (script) {
    var node = document.querySelector('[data-amb="' + script.dataset.module + '"]');
    function load() { import(new URL(script.content.querySelector("script").getAttribute("src"), document.baseURI).href); }
    if (script.dataset.module === "citymap" || !node || !("IntersectionObserver" in window)) return load();
    var observer = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      observer.disconnect();
      load();
    }, { rootMargin: script.dataset.module === "thennow" ? window.innerHeight + "px" : "600px" });
    observer.observe(node);
  });

  // ---------------------------------------------------------------- readers (R317)
  // A story without a published recording: the pictures follow the words as the reader scrolls.
  document.querySelectorAll(".player.reader").forEach(function (p) {
    var slides = Array.prototype.slice.call(p.querySelectorAll(".slide"));
    var sents = Array.prototype.slice.call(p.querySelectorAll(".transcript .s"));
    var sl = slides.map(function (s) { return parseFloat(s.dataset.t) || 0; });
    var cur = -1, curSlide = 0, ticking = false;
    function upd() {
      ticking = false;
      if (!p.getClientRects().length) return;
      var line = window.innerHeight * 0.45, stick = p.querySelector(".sp-stick");
      if (stick && getComputedStyle(stick).position === "sticky" && innerWidth <= 981) line = Math.max(line, stick.getBoundingClientRect().bottom + 60);
      var i = -1;
      for (var k = 0; k < sents.length; k++) { if (sents[k].getBoundingClientRect().top < line) i = k; else break; }
      if (i === cur) return;
      if (cur >= 0 && sents[cur]) sents[cur].classList.remove("now");
      cur = i;
      if (i >= 0) sents[i].classList.add("now");
      var t = i >= 0 ? parseFloat(sents[i].dataset.t) || 0 : 0, j = 0;
      for (var q = 0; q < sl.length; q++) if (sl[q] <= t + 0.05) j = q;
      if (slides.length && j !== curSlide) { slides[curSlide].classList.remove("on"); slides[j].classList.add("on"); curSlide = j; }
    }
    window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true });
    if (p.closest("details")) p.closest("details").addEventListener("toggle", upd);
    upd();
    // Keep the static sequence when two pictures would occupy the same cue.
    if (sents.length && sl.every(function (t, i) { return !i || t > sl[i - 1]; })) p.classList.add("slides-ready");
  });

  // ---------------------------------------------------------------- Listen (R317 round 1): a branded button for the
  // story stage's recording; the native control stays in the page for no-JS and is hidden once this runs
  document.querySelectorAll('[data-amb="story_stage"] audio').forEach(function (a) {
    if (a.closest('[lang="zh-Hans"]')) return; // keep localized native controls and seeking
    var wrap = hel("div", { "class": "amb-listen-wrap" });
    var b = hel("button", { "class": "amb-listen", type: "button" }, wrap);
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-play" d="M8 5v14l11-7z"/><path class="i-pause" d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/></svg><span>Listen</span>';
    var bar = hel("span", { "class": "amb-listen-bar" }, wrap); var fill = hel("i", {}, bar);
    var t = hel("small", { "class": "amb-listen-time" }, wrap);
    a.parentNode.insertBefore(wrap, a); a.classList.add("amb-hidden");
    b.addEventListener("click", function () { if (a.paused) a.play(); else a.pause(); });
    a.addEventListener("play", function () { b.classList.add("playing"); b.querySelector("span").textContent = "Pause"; });
    a.addEventListener("pause", function () { b.classList.remove("playing"); b.querySelector("span").textContent = "Listen"; });
    a.addEventListener("timeupdate", function () { if (a.duration) { fill.style.width = (a.currentTime / a.duration * 100) + "%"; t.textContent = fmt(a.currentTime) + " / " + fmt(a.duration); } });
    a.addEventListener("loadedmetadata", function () { t.textContent = fmt(a.duration); });
  });

  // ---------------------------------------------------------------- guesses (R317): pick, then the answer opens
  document.querySelectorAll(".act.guess").forEach(function (g) {
    g.querySelectorAll(".choices button").forEach(function (b) {
      b.addEventListener("click", function () {
        g.classList.add("answered");
        g.querySelectorAll(".choices button").forEach(function (x) { x.disabled = true; if (x.dataset.ok === "1") x.classList.add("right"); });
        if (b.dataset.ok !== "1") b.classList.add("wrong");
        var d = g.querySelector("details"); if (d) d.open = true;
      });
    });
  });

  // ---------------------------------------------------------------- players
  // One recording at a time across every mechanism (players, story stage, Chinese native controls).
  // "play" does not bubble, so listen in the capture phase.
  document.addEventListener("play", function (e) {
    document.querySelectorAll("audio").forEach(function (o) { if (o !== e.target && !o.paused) o.pause(); });
  }, true);
  var players = [], dockP = null;
  var dock = document.querySelector(".dock");
  var playName = dock && dock.dataset.playName, pauseName = dock && dock.dataset.pauseName;
  var dockPlay = dock && dock.querySelector(".play"), dockB = dock && dock.querySelector(".dtxt b"),
      dockS = dock && dock.querySelector(".dtxt small"), dockBar = dock && dock.querySelector(".dbar i");

  document.querySelectorAll(".player:not(.reader)").forEach(function (p) {
    var a = p.querySelector("audio"), play = p.querySelector(".play"), seek = p.querySelector(".seek"),
        time = p.querySelector(".time"), back = p.querySelector(".back"), bar = p.querySelector(".bar i");
    var slides = Array.prototype.slice.call(p.querySelectorAll(".slide"));
    var sents = Array.prototype.slice.call(p.querySelectorAll(".transcript .s"));
    var st = sents.map(function (s) { return parseFloat(s.dataset.t); });
    var sl = slides.map(function (s) { return parseFloat(s.dataset.t) || 0; });
    var cur = -1, curSlide = 0, seeking = false, userScroll = 0;
    var P = { p: p, a: a, title: p.dataset.title || "", label: p.dataset.label || "", visible: true };
    players.push(P);
    function last(arr, t) { var i = -1; for (var k = 0; k < arr.length; k++) if (arr[k] <= t + 0.05) i = k; return i; }
    function update() {
      var t = a.currentTime, d = a.duration;
      if (seek && !seeking && d) seek.value = (t / d) * 100;
      if (bar && d) bar.style.width = (t / d * 100) + "%";
      if (time) time.textContent = (t > 0 || !a.paused) ? fmt(t) + (d ? " / " + fmt(d) : "") : (time.dataset.d || fmt(d));
      var i = last(st, t);
      if (i !== cur) {
        sents.forEach(function (s, k) { s.classList.toggle("done", k < i); });
        if (cur >= 0) sents[cur].classList.remove("now");
        cur = i;
        if (i >= 0) {
          sents[i].classList.add("now");
          // follow the story down the page while it plays, unless the reader scrolled in the last 4 seconds
          if (!a.paused && Date.now() - userScroll > 4000) {
            var r = sents[i].getBoundingClientRect(), vh = window.innerHeight;
            // below a sticky stage (phone), the reading line sits a third of the way down the space left
            var stick = p.querySelector(".sp-stick"), sb = 70;
            if (stick && getComputedStyle(stick).position === "sticky" && innerWidth <= 980 + 1 && stick.getBoundingClientRect().top < 120) sb = stick.getBoundingClientRect().bottom;
            if (r.top < sb + 10 || r.bottom > vh - 110) {
              window.scrollBy({ top: r.top - (sb + (vh - sb) * 0.3), behavior: reduce ? "auto" : "smooth" });
              autoScrolled = Date.now();
            }
          }
        }
      }
      var j = Math.max(0, last(sl, t));
      if (slides.length && j !== curSlide) {
        slides[curSlide].classList.remove("on");
        slides[j].classList.add("on");
        curSlide = j;
      }
      if (dockP === P) dockUpdate();
    }
    var autoScrolled = 0;
    window.addEventListener("scroll", function () { if (Date.now() - autoScrolled > 900) userScroll = Date.now(); }, { passive: true });
    P.toggle = function () {
      if (a.paused) { players.forEach(function (o) { if (o !== P) o.a.pause(); }); a.play(); } else a.pause();
    };
    if (play) play.addEventListener("click", P.toggle);
    a.addEventListener("play", function () {
      p.classList.add("playing", "started", "open"); if (play) play.setAttribute("aria-label", pauseName);
      dockP = P; dockUpdate();
      document.querySelectorAll('[data-play="' + p.id + '"]').forEach(function (b) { b.classList.add("playing"); b.setAttribute("aria-label", pauseName); });
    });
    a.addEventListener("pause", function () {
      p.classList.remove("playing"); if (play) play.setAttribute("aria-label", playName); dockUpdate();
      document.querySelectorAll('[data-play="' + p.id + '"]').forEach(function (b) { b.classList.remove("playing"); b.removeAttribute("aria-label"); });
    });
    a.addEventListener("timeupdate", update);
    // a sample: stop after data-clip seconds (R317, the invitation's 20 seconds)
    if (p.dataset.clip) a.addEventListener("timeupdate", function () { if (a.currentTime >= +p.dataset.clip) { a.pause(); a.currentTime = 0; } });
    a.addEventListener("loadedmetadata", update);
    a.addEventListener("seeked", update);
    if (seek) {
      seek.addEventListener("input", function () { seeking = true; if (a.duration) a.currentTime = seek.value / 100 * a.duration; });
      seek.addEventListener("change", function () { seeking = false; });
    }
    if (back) back.addEventListener("click", function () { a.currentTime = Math.max(0, a.currentTime - 15); });
    P.back = function () { a.currentTime = Math.max(0, a.currentTime - 15); };
    sents.forEach(function (s, k) {
      function jump() { a.currentTime = st[k]; if (a.paused) P.toggle(); }
      s.setAttribute("role", "button");
      keyboardClick(s, jump, true);
      s.addEventListener("click", jump);
    });
    p.classList.add("slides-ready");
    // the dock shows while this player's own controls are off screen
    var watch = p.querySelector(".controls") || p;
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { P.visible = e.isIntersecting; }); dockUpdate(); });
      io.observe(watch);
    }
    if (play) a.controls = false;
  });

  function dockUpdate() {
    if (!dock || !dockP) return;
    var a = dockP.a, show = !dockP.visible && !dockP.p.closest("details:not([open])") && (!a.paused || a.currentTime > 0) && !a.ended;
    dock.hidden = !show;
    if (!show) return;
    dock.classList.toggle("playing", !a.paused);
    dockPlay.setAttribute("aria-label", a.paused ? playName : pauseName);
    dockB.textContent = dockP.title;
    dockS.textContent = fmt(a.currentTime) + (a.duration ? " / " + fmt(a.duration) : "") + (dockP.label ? " · " + dockP.label : "");
    if (a.duration) dockBar.style.width = (a.currentTime / a.duration * 100) + "%";
  }
  // toggle does not bubble: a closing Go deeper hides a dock that points into it
  document.addEventListener("toggle", dockUpdate, true);
  if (dock) {
    dockPlay.addEventListener("click", function () { if (dockP) dockP.toggle(); });
    dock.querySelector(".back").addEventListener("click", function () { if (dockP) dockP.back(); });
    dock.querySelector(".dtxt").addEventListener("click", function () { if (dockP) dockP.p.querySelector(".play").focus(); if (dockP) dockP.p.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); });
  }
  // buttons elsewhere that play a player (the tour hero's "Hear the welcome")
  document.querySelectorAll("[data-play]").forEach(function (b) {
    b.hidden = !players.some(function (x) { return x.p.id === b.dataset.play; });
    b.addEventListener("click", function () {
      var P = players.filter(function (x) { return x.p.id === b.dataset.play; })[0];
      if (!P) return;
      if (P.a.paused) P.p.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      P.toggle();
    });
  });

  document.querySelectorAll(".readmore").forEach(function (b) {
    b.addEventListener("click", function () { b.closest(".player").classList.add("open"); });
    b.hidden = false;
    b.closest(".player").classList.add("can-collapse");
  });
  document.querySelectorAll(".thread li.all button").forEach(function (b) {
    b.addEventListener("click", function () { b.closest("ol").classList.add("open"); });
    b.closest("li").hidden = false;
    b.closest("ol").classList.add("can-collapse");
  });

  // ---------------------------------------------------------------- then and now
  document.querySelectorAll(".tn").forEach(function (f) {
    var r = f.querySelector(".tn-range");
    r.addEventListener("input", function () { f.style.setProperty("--p", r.value + "%"); });
  });

  // ---------------------------------------------------------------- map
  var maps = [];
  var chosen = location.hash.startsWith("#walk-") ? location.hash.slice(6) : "";
  function initMap(box) {
    var D = JSON.parse(box.dataset.map), focus = box.dataset.focus, link = box.dataset.link;
    var svg = el("svg", { "class": "mv", preserveAspectRatio: "xMidYMid meet" });
    box.insertBefore(svg, box.firstChild);
    el("image", { href: box.dataset.base, width: D.w, height: D.h, preserveAspectRatio: "none" }, svg);
    if (D.spine) el("path", { d: D.spine, "class": "spine" }, svg);
    var lblG = el("g", {}, svg), lbls = [];
    (D.labels || []).forEach(function (l) {
      var t = el("text", { "class": "lbl", x: l.x, y: l.y }, lblG);
      var parts = l.name.replace(/^The /, "").split(" and ");
      parts.forEach(function (s, i) { var ts = el("tspan", { x: l.x, dy: i ? "1.2em" : 0 }, t); ts.textContent = (i ? "and " : "") + s; });
      lbls.push(t);
    });
    var routes = {};
    D.passes.forEach(function (p) {
      var g = el("g", { style: "display:none" }, svg);
      el("path", { d: p.d, "class": "route-case" }, g);
      el("path", { d: p.d, "class": "route" }, g);
      routes[p.id] = g;
    });
    var loopG = el("g", {}, svg);
    var loopEls = D.loops.filter(function (l) { return l.d; }).map(function (l) { return { l: l, e: el("path", { d: l.d, "class": "loop" }, loopG) }; });
    var leadG = el("g", {}, svg), mg = el("g", {}, svg), marks = {};
    D.stops.forEach(function (s) {
      var g = el("g", { "class": "mk", transform: "translate(" + s.x + "," + s.y + ")" }, mg);
      var inner = el("g", {}, g);
      el("circle", { r: 22, "class": "hit" }, inner);   // a 44 px tap target
      el("circle", { r: 11.5 }, inner);
      var tx = el("text", {}, inner);
      var lead = el("line", { "class": "lead", x1: s.x, y1: s.y, x2: s.x, y2: s.y, style: "display:none" }, leadG);
      marks[s.id] = { g: g, inner: inner, text: tx, s: s, lead: lead, x: s.x, y: s.y };
      g.setAttribute("role", "link");
      g.setAttribute("aria-label", s.name);
      keyboardClick(g, function () { go(s.id); });
      g.addEventListener("mouseenter", function () { tip(s, true); hl(s.id, true); });
      g.addEventListener("mouseleave", function () { tip(s, false); hl(s.id, false); });
    });
    // a trimmed preview (Tools/web/make_preview.py) lists the stop pages it holds in window.AMBLER_ONLY
    function go(id) {
      var only = window.AMBLER_ONLY;
      var stop = marks[id].s;
      if (stop.href && stop.href.startsWith("#")) { location.hash = stop.href; return; }
      var suffix = stop.n[pass] && D.passes.length > 1 ? "#walk-" + pass : "";
      location.href = only && only.indexOf(id) < 0 ? link + "../../../preview-note.html" :
        (stop.href || link + id + ".html") + suffix;
    }
    var tipEl = box.querySelector(".map-tip");
    function tip(s, on) {
      if (!on) { tipEl.hidden = true; return; }
      tipEl.innerHTML = "";
      var b = document.createElement("b"); b.textContent = s.name; tipEl.appendChild(b);
      var sm = document.createElement("small");
      sm.textContent = s.n[pass] ? (box.dataset.stopword || "Stop") + " " + s.n[pass] : "";
      tipEl.appendChild(sm);
      var m = marks[s.id].g.getBoundingClientRect(), br = box.getBoundingClientRect();
      tipEl.style.left = Math.max(8, Math.min(br.width - 250, m.left - br.left + 18)) + "px";
      tipEl.style.top = Math.max(8, m.top - br.top - 12) + "px";
      tipEl.hidden = false;
    }
    function hl(id, on) {
      marks[id].g.classList.toggle("hl", on);
      document.querySelectorAll('ol.stops li[data-id="' + id + '"]').forEach(function (li) { li.classList.toggle("hl", on); });
    }
    // view box: x, y, w, h in map metres
    var walkMap = box.classList.contains("tall"), overview = false;
    var vb = { x: 0, y: 0, w: D.w, h: D.h }, full = { x: 0, y: 0, w: D.w, h: D.h }, kNow = 1;
    function declutter(k) {
      // numbered pins of the chosen walk never sit on each other: nudge apart, with a thin leader to the true place
      var vis = D.stops.filter(function (s) { return s.n[pass] || s.id === focus; }).map(function (s) { return marks[s.id]; });
      var min = 27 * k;
      vis.forEach(function (m) { m.x = m.s.x; m.y = m.s.y; });
      for (var it = 0; it < 14; it++) {
        var movedAny = false;
        for (var i = 0; i < vis.length; i++) for (var j = i + 1; j < vis.length; j++) {
          var A = vis[i], B = vis[j], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy);
          if (d >= min) continue;
          if (d < 0.01) { dx = Math.cos(i + j); dy = Math.sin(i + j); d = 1; }
          var push = (min - d) / 2 + 0.01;
          A.x -= dx / d * push; A.y -= dy / d * push; B.x += dx / d * push; B.y += dy / d * push; movedAny = true;
        }
        // Repulsion can push an endpoint or a dense cluster out of frame.
        if (overview) vis.forEach(function (m) {
          m.x = Math.max(vb.x + 17*k, Math.min(m.x, vb.x + vb.w - 70*k));
          m.y = Math.max(vb.y + 17*k, Math.min(m.y, vb.y + vb.h - 68*k));
        });
        if (!movedAny) break;
      }
      D.stops.forEach(function (s) {
        var m = marks[s.id], on = vis.indexOf(m) >= 0;
        if (!on) { m.x = s.x; m.y = s.y; }
        m.g.setAttribute("transform", "translate(" + m.x + "," + m.y + ")");
        var far = on && Math.hypot(m.x - s.x, m.y - s.y) > 6 * k;
        m.lead.style.display = far ? "" : "none";
        if (far) { m.lead.setAttribute("x2", m.x); m.lead.setAttribute("y2", m.y); }
      });
      // a district name never sits under a pin or the zoom buttons
      var pad = 16 * k;
      lbls.forEach(function (t) {
        t.classList.remove("hide");
        var b; try { b = t.getBBox(); } catch (e) { return; }
        if (!b.width) return;
        var hit = vis.some(function (m) { return m.x > b.x - pad && m.x < b.x + b.width + pad && m.y > b.y - pad && m.y < b.y + b.height + pad; });
        var tools = b.x + b.width > vb.x + vb.w - 70 * k && b.y < vb.y + 170 * k;
        if (hit || tools) t.classList.add("hide");
      });
    }
    function apply() {
      if (walkMap) {
        vb.x = Math.max(0, Math.min(vb.x, full.w - vb.w));
        vb.y = Math.max(0, Math.min(vb.y, full.h - vb.h));
      } else if (focus) {
        // A stop near the edge of the drawn streets: slide the frame back over them.
        // What shows is the box grown to the frame's own shape, so measure that.
        var f = svg.getBoundingClientRect(), m = Math.max(vb.w / (f.width || 1), vb.h / (f.height || 1));
        var sw = m * (f.width || 1), sh = m * (f.height || 1);
        if (sw <= full.w) vb.x = Math.max((sw - vb.w) / 2, Math.min(vb.x, full.w - (sw + vb.w) / 2));
        if (sh <= full.h) vb.y = Math.max((sh - vb.h) / 2, Math.min(vb.y, full.h - (sh + vb.h) / 2));
      }
      svg.setAttribute("viewBox", vb.x + " " + vb.y + " " + vb.w + " " + vb.h);
      var r = svg.getBoundingClientRect();
      var k = Math.max(vb.w / (r.width || 1), vb.h / (r.height || 1));   // metres per screen pixel
      kNow = k;
      for (var id in marks) marks[id].inner.setAttribute("transform", "scale(" + k + ")");
      svg.style.setProperty("--k", k);
      // district names fade out when zoomed far in or the map is small
      lblG.style.display = r.width < 260 ? "none" : "";
      declutter(k);
    }
    function fit(b) {
      var r = svg.getBoundingClientRect(), ar = (r.width || 1) / (r.height || 1);
      var w = b.w, h = b.h;
      if (w / h > ar) h = w / ar; else w = h * ar;
      vb = { x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, w: w, h: h };
      apply();
    }
    function zoom(f, cx, cy) {
      overview = false;
      var nw = Math.min(walkMap ? full.w : full.w * 2, Math.max(120, vb.w * f)), k = nw / vb.w;
      vb = { x: cx - (cx - vb.x) * k, y: cy - (cy - vb.y) * k, w: nw, h: walkMap ? nw : vb.h * k };
      apply();
    }
    function toMap(e) {
      var r = svg.getBoundingClientRect();
      var s = Math.max(vb.w / r.width, vb.h / r.height);
      var ox = (r.width * s - vb.w) / 2, oy = (r.height * s - vb.h) / 2;
      return { x: vb.x - ox + (e.clientX - r.left) * s, y: vb.y - oy + (e.clientY - r.top) * s, s: s };
    }
    if (box.querySelector(".map-tools")) svg.addEventListener("wheel", function (e) {
      e.preventDefault();
      var p = toMap(e); zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y);
    }, { passive: false });
    var ptrs = {}, start = null, moved = false, pinch = null;
    svg.addEventListener("pointerdown", function (e) {
      ptrs[e.pointerId] = e; moved = false;
      // on a phone one finger scrolls the page (touch-action: pan-y); two fingers move and zoom the map
      if (Object.keys(ptrs).length === 1) start = e.pointerType === "touch" ? null : { e: e, vb: Object.assign({}, vb), s: toMap(e).s };
      else { var k = Object.keys(ptrs); start = null; pinch = { anchor: toMap(midpoint(ptrs[k[0]], ptrs[k[1]])), d: dist(ptrs[k[0]], ptrs[k[1]]), vb: Object.assign({}, vb) }; }
      svg.setPointerCapture(e.pointerId);
    });
    function midpoint(a, b) { return { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }; }
    function dist(a, b) { return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); }
    svg.addEventListener("pointermove", function (e) {
      if (!ptrs[e.pointerId]) return;
      ptrs[e.pointerId] = e;
      var k = Object.keys(ptrs);
      if (k.length === 2 && pinch) {
        var d = dist(ptrs[k[0]], ptrs[k[1]]);
        var mid = midpoint(ptrs[k[0]], ptrs[k[1]]);
        zoom(pinch.d / Math.max(1, d) * pinch.vb.w / vb.w, pinch.anchor.x, pinch.anchor.y);
        var p = toMap(mid);
        vb.x += pinch.anchor.x - p.x; vb.y += pinch.anchor.y - p.y;
        apply(); moved = true; return;
      }
      if (!start) return;
      var dx = e.clientX - start.e.clientX, dy = e.clientY - start.e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 4) { moved = true; svg.classList.add("drag"); }
      overview = false;
      vb = { x: start.vb.x - dx * start.s, y: start.vb.y - dy * start.s, w: vb.w, h: vb.h };
      apply();
    });
    function up(e) {
      delete ptrs[e.pointerId]; svg.classList.remove("drag");
      if (Object.keys(ptrs).length < 2) pinch = null;
      if (!Object.keys(ptrs).length) start = null;
      // a tap on a marker: pointer capture sends the click to the svg, so find the marker under the finger
      if (!moved && e.type === "pointerup") {
        var t = document.elementFromPoint(e.clientX, e.clientY), g = t && t.closest && t.closest(".mk");
        for (var id in marks) if (marks[id].g === g) go(id);
      }
    }
    svg.addEventListener("pointerup", up);
    svg.addEventListener("pointercancel", up);
    box.querySelectorAll(".map-tools button").forEach(function (b) {
      b.addEventListener("click", function () {
        var z = +b.dataset.z;
        if (!z) return fit(focus ? full : passBox(pass));
        zoom(z > 0 ? 1 / 1.5 : 1.5, vb.x + vb.w / 2, vb.y + vb.h / 2);
      });
    });
    var pass = D.passes.length ? D.passes[0].id : null;
    function stopBox(id) {
      var xs = [], ys = [];
      D.stops.forEach(function (s) { if (!id || s.n[id]) { xs.push(s.x); ys.push(s.y); } });
      if (!xs.length) return full;
      var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      var pad = Math.max(120, 0.08 * Math.max(x1 - x0, y1 - y0));
      var w = x1 - x0 + 2 * pad, h = y1 - y0 + 2 * pad;
      // room on the right for the zoom buttons and at the bottom for the legend
      return { x: x0 - pad, y: y0 - pad, w: w + 0.2 * w, h: h + 0.16 * h };
    }
    function passBox(id) {
      if (!walkMap) return stopBox(id);
      var walk = D.passes.find(function (p) { return p.id === id; });
      if (!walk || !walk.bounds) return full;
      overview = true;
      var b = walk.bounds, dx = b[2] - b[0], dy = b[3] - b[1];
      var size = Math.max(280, svg.getBoundingClientRect().width);
      // Reserve screen pixels for the buttons, legend and pin radii. Fit
      // bends and side loops as well as the numbered stops.
      var near = 18, far = 72;
      var side = Math.min(full.w, Math.max(dx, dy, 1) * size / (size - near - far));
      var offset = side * (0.5 - (far - near) / (2 * size));
      return { x: b[0] + dx / 2 - offset, y: b[1] + dy / 2 - offset, w: side, h: side };
    }
    function setPass(id) {
      if (!routes[id] || (focus && !marks[focus].s.n[id])) return;
      pass = id;
      for (var r in routes) routes[r].style.display = r === id ? "" : "none";
      loopEls.forEach(function (x) { x.e.style.display = x.l.passes.indexOf(id) >= 0 ? "" : "none"; });
      D.stops.forEach(function (s) {
        var m = marks[s.id], n = s.n[id];
        m.text.textContent = n || "";
        var cls = "mk " + (n ? "free" : "off") + (s.id === focus ? " cur" : "");
        m.g.setAttribute("class", cls);
      });
      // markers of the chosen walk on top, in order
      D.stops.filter(function (s) { return s.n[id]; }).sort(function (a, b) { return b.n[id] - a.n[id]; })
        .forEach(function (s) { mg.appendChild(marks[s.id].g); });
      if (focus && marks[focus]) mg.appendChild(marks[focus].g);
      if (!focus && vb) fit(passBox(id)); else apply();
    }
    if (focus && marks[focus]) {
      // a stop page: the walk that holds it (the first), centred on it
      var s = marks[focus].s;
      var home = D.passes.filter(function (p) { return s.n[p.id]; })[0];
      pass = home ? home.id : pass;
      setPass(pass);
      var home0 = { x: s.x - 420, y: s.y - 420, w: 840, h: 840 };
      fit(home0);
      requestAnimationFrame(function () { fit(home0); });
      window.addEventListener("load", function () { fit(home0); });
    } else {
      setPass(pass);
      fit(passBox(pass));
      requestAnimationFrame(function () { fit(passBox(pass)); });
      window.addEventListener("load", function () { fit(passBox(pass)); });
    }
    window.addEventListener("resize", function () { fit(overview ? passBox(pass) : vb); });
    setPass(chosen);
    box.classList.add("map-ready");
    maps.push({ setPass: setPass, hl: hl });
  }
  document.querySelectorAll(".map[data-map]").forEach(function (box) {
    box.hidden = false;
    if (!("IntersectionObserver" in window)) return initMap(box);
    var observer = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      observer.disconnect();
      initMap(box);
    }, { rootMargin: "400px" });
    observer.observe(box);
  });

  // ---------------------------------------------------------------- pass switch and list
  var tabs = Array.from(document.querySelectorAll(".switch button"));
  var variants = Array.from(document.querySelectorAll("body.stop [data-walk]"));
  function choose(id) {
    var active = tabs.find(function (b) { return b.dataset.pass === id; }) || tabs[0];
    var block = variants.find(function (v) { return v.dataset.walk === id; }) || variants[0];
    chosen = active ? active.dataset.pass : block ? block.dataset.walk : "";
    variants.forEach(function (v) { v.hidden = v.dataset.walk !== chosen; });
    document.querySelectorAll(".route-label").forEach(function (label) { label.hidden = true; });
    tabs.forEach(function (b) {
      var on = b === active;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      var panel = document.getElementById(b.getAttribute("aria-controls"));
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", b.id);
      panel.hidden = !on;
      panel.classList.toggle("on", on);
      if (on) {
        var start = document.querySelector(".tour-hero a.btn");
        if (start) start.href = panel.querySelector("a").href;
      }
    });
    maps.forEach(function (m) { m.setPass(chosen); });
  }
  tabs.forEach(function (b, i) {
    b.addEventListener("click", function () {
      choose(b.dataset.pass);
      history.replaceState(null, "", "#walk-" + chosen);
    });
    b.addEventListener("keydown", function (e) {
      var index = {ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:tabs.length-1}[e.key];
      if (index === undefined) return;
      e.preventDefault();
      var next = tabs[(index + tabs.length) % tabs.length];
      next.click(); next.focus();
    });
  });
  function openApproach() {
    if (!location.hash.startsWith("#along-")) return;
    var part = document.getElementById(location.hash.slice(1));
    if (!part || !part.matches("details.along")) return;
    var route = part.closest("ol[data-pass]");
    if (route) choose(route.dataset.pass);
    part.open = true;
    part.scrollIntoView();
  }
  choose(chosen);
  openApproach();
  window.addEventListener("hashchange", openApproach);
  if (tabs.length) tabs[0].parentNode.hidden = false;
  document.addEventListener("click", function (e) {
    var lang = e.target.closest("a.lang");
    if (lang && chosen && (variants.length || tabs.length) && !lang.href.endsWith("/zh/index.html"))
      lang.hash = "walk-" + chosen;
  });
  window.addEventListener("hashchange", function () {
    if (!location.hash || location.hash.startsWith("#walk-")) choose(location.hash.slice(6));
  });
  document.querySelectorAll("ol.stops li").forEach(function (li) {
    li.addEventListener("mouseenter", function () { maps.forEach(function (m) { try { m.hl(li.dataset.id, true); } catch (e) {} }); });
    li.addEventListener("mouseleave", function () { maps.forEach(function (m) { try { m.hl(li.dataset.id, false); } catch (e) {} }); });
  });
})();

// R328: a long walk shows its first six stops, then "Show all N stops" (the whole list stays in the page for search and no-JS readers)
(function () {
  var zh = document.documentElement.lang === "zh-Hans";
  document.querySelectorAll("ol.stops").forEach(function (ol) {
    var n = ol.children.length;
    if (n <= 8) return;
    ol.classList.add("folded");
    var p = document.createElement("p"), b = document.createElement("button");
    p.className = "show-all";
    b.type = "button";
    b.textContent = zh ? "显示全部 " + n + " 站" : "Show all " + n + " stops";
    b.setAttribute("aria-expanded", "false");
    b.onclick = function () { ol.classList.remove("folded"); p.remove(); };
    p.appendChild(b);
    ol.after(p);
  });
})();

// R337 glossary: keep a definition on screen (shift it left near the right edge); a tap never starts the player
(function () {
  document.querySelectorAll("dfn.gl").forEach(function (d) {
    function place() {
      d.style.removeProperty("--gl-x");
      var r = d.getBoundingClientRect(), w = Math.min(280, innerWidth * 0.82), over = r.left + w - (innerWidth - 12);
      if (over > 0) d.style.setProperty("--gl-x", (-over) + "px");
    }
    d.addEventListener("mouseenter", place);
    d.addEventListener("focus", place);
    d.addEventListener("click", function (e) { e.stopPropagation(); place(); d.classList.toggle("open"); if (!d.classList.contains("open")) d.blur(); });
    d.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); place(); d.classList.toggle("open"); }
      else if (e.key === "Escape") d.classList.remove("open");
    });
    d.addEventListener("blur", function () { d.classList.remove("open"); });
  });
})();

// R381: the homepage lens switch (without script every lens shows, one under the other)
(function () {
  var box = document.querySelector(".hm-lens");
  if (!box) return;
  var tabs = [].slice.call(box.querySelectorAll('[role="tab"]')), panels = [].slice.call(box.querySelectorAll('[role="tabpanel"]'));
  box.querySelector(".hm-lens-panels").classList.add("js");
  var list = box.querySelector(".hm-lens-list"); if (list) list.hidden = true;
  var bar = box.querySelector(".hm-lens-tabs"); if (bar) bar.hidden = false;
  function show(i, focus) {
    tabs.forEach(function (t, j) { t.setAttribute("aria-selected", j === i ? "true" : "false"); t.tabIndex = j === i ? 0 : -1; });
    panels.forEach(function (p, j) { p.hidden = j !== i; });
    if (focus) tabs[i].focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { show(i); });
    t.addEventListener("keydown", function (e) {
      var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (d) { e.preventDefault(); show((i + d + tabs.length) % tabs.length, true); }
    });
  });
  show(0);
})();

// On an error page a base URL points links at the site root.
document.querySelector("[data-skip-main]")?.addEventListener("click", function () {
  var main = document.getElementById("main");
  main.tabIndex = -1;
  main.focus();
  main.scrollIntoView();
});
