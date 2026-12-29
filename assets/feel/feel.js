/* The opening line, the Hill map's 1775 and Today, and links that open the fold they point into. */
(function () {
  "use strict";
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // the opening line draws once a visit; it stands finished in the page
  var open = document.querySelector(".fl-open");
  if (open && !still) try {
    if (!sessionStorage.getItem("fl-line")) { sessionStorage.setItem("fl-line", "1"); open.classList.add("fl-draw"); }
  } catch (e) {}

  // a link into a fold opens it
  function reveal() {
    var id = decodeURIComponent(location.hash.slice(1)), at = id && document.getElementById(id), folded = false;
    for (var p = at; p; p = p.parentElement) if (p.tagName === "DETAILS" && !p.open) { p.open = true; folded = true; }
    if (folded) requestAnimationFrame(function () { at.scrollIntoView(); });
  }
  addEventListener("hashchange", reveal);
  document.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest('a[href^="#"]'); if (a && a.hash === location.hash) setTimeout(reveal); });
  reveal();

  /* A Chinese heading breaks between words, never inside one, inside a name, or before a single last character.
     The browser knows the words; a run of single characters is a name it doesn't know, so it stays whole. */
  if (document.documentElement.lang.slice(0, 2) === "zh" && window.Intl && Intl.Segmenter) {
    var words = new Intl.Segmenter("zh", { granularity: "word" }), len = function (s) { return s.replace(/[^\p{L}\p{N}]/gu, "").length; };
    var TAIL = /^[的了着过吗呢吧得地们里上下年月日]$/, PLACE = /^(街|山|湾|港|教堂|广场|公园|大学|医院|市场|图书馆)$/;
    // words the browser's dictionary cuts in two
    var KEEP = /戛然而止|工程师|理发师|本垒打|里维尔|英国兵|低矮型|偷走了|上哪儿|女儿房子|新来者|担保人|一个人|如今卷饼店的租金/g;
    var chunks = window.flChunks = function (text, narrow) {
      // glue: the last piece wants the next word (it is a single character, a dot of a name or an opening quote)
      var out = [], glue = false, soft = false;
      var kept = {}, at = 0;
      text.replace(KEEP, function (k, from) { for (var i = 1; i < k.length; i++) kept[from + i] = true; });
      Array.from(words.segment(text.replace(/(\d) (?=[\u4e00-\u9fff])/g, "$1\u00a0"))).forEach(function (w) {
        var s = w.segment, i = out.length - 1, n = len(s), inside = kept[at];
        at += s.length;
        if (!n) {
          if (i < 0 || /^[“‘（《]/.test(s)) { out.push(s); glue = true; } else { out[i] += s; glue = s === "·"; }
          soft = false; return;
        }
        var one = n === 1 && !/\d/.test(s), tail = one && TAIL.test(s), after = i >= 0 && !/[，。？！；：、”’）》\s]$/.test(out[i]);
        var place = after && PLACE.test(s);
        if (i >= 0 && (inside || (glue && len(out[i]) + n < 9) || (after && (tail || (place && len(out[i]) < 9) || (soft && len(out[i]) + n < 7))))) out[i] += s;
        else out.push(s);
        glue = one && !tail && !place; soft = s === "的";
      });
      for (var i = out.length - 1; i > 0; i--) if (len(out[i]) < 2) { out[i - 1] += out[i]; out.splice(i, 1); }
      // a dotted name stays whole; where the room is narrow, or the name long, it may break after a dot
      return out.map(function (c) { return c.replace(/·/g, !narrow && len(c) <= 7 ? "\u2060·\u2060" : "\u2060·"); });
    };
    window.flMark = function (e) {
      if (e.querySelector(".fl-q") || e.flWords === e.textContent) return;
      var walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), all = [], n;
      while ((n = walk.nextNode())) if (/[\u4e00-\u9fff]{2}/.test(n.data)) all.push(n);
      all.forEach(function (n) {
        var f = document.createDocumentFragment();
        chunks(n.data, !!e.closest(".fl-stage")).forEach(function (c, i) { if (i) f.appendChild(document.createElement("wbr")); f.appendChild(document.createTextNode(c)); });
        n.replaceWith(f);
      });
      e.classList.add("fl-worded");
      e.flWords = e.textContent;
    };
    document.querySelectorAll("main :is(h1, h2, h3, h4), main summary, .fl-to a, .fl-sub, .fl-then, .hm-line b, .fl-landing, .fl-stop b, .fl-sitter figcaption").forEach(window.flMark);
    // the opening cards change their words later
    var front = document.querySelector(".hm-front");
    if (front) new MutationObserver(function () { front.querySelectorAll(".hm-line b").forEach(window.flMark); }).observe(front, { childList: true, subtree: true, characterData: true });
  }

  var holder = document.querySelector("[data-fl-ground]");
  if (!holder) return;
  var G = JSON.parse(holder.dataset.flGround), box = holder.querySelector(".map"), when = holder.querySelector(".fl-when");
  var NS = "http://www.w3.org/2000/svg", old, chosen = false, timer = 0;
  document.body.classList.add("fl-map");
  function svg(name, at, into) { var e = document.createElementNS(NS, name); for (var k in at) e.setAttribute(k, at[k]); into.appendChild(e); return e; }
  function show(year, slow) {
    if (!old) return;
    old.style.transition = slow && !still ? "opacity 1.4s linear" : "opacity .35s cubic-bezier(.2,.7,.2,1)";
    old.style.opacity = year === "1775" ? 1 : 0;
    box.dataset.year = year;
    when.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.when === year)); });
  }
  function mine() { chosen = true; clearTimeout(timer); }
  function hill() {
    var tab = document.getElementById("tab-" + G.tab), on = !tab || tab.getAttribute("aria-selected") === "true";
    holder.closest(".route").dataset.flWalk = on ? "hill" : "bay";
    when.hidden = !on || !old;
    if (old) old.style.display = on ? "" : "none";
    return on;
  }
  function lay() {
    var map = box.querySelector("svg.mv"), today = map.querySelector("image");
    var g = document.createElementNS(NS, "g"); g.setAttribute("aria-hidden", "true");
    map.insertBefore(g, today.nextSibling);
    old = document.createElementNS(NS, "g"); g.appendChild(old);
    var edge = Math.max(0, G.edge);
    svg("rect", { x: -G.w, y: -G.h, width: G.w + edge, height: G.h * 3, fill: "#F6F1E9" }, old);
    svg("rect", { x: edge, y: -G.h, width: G.w * 2, height: G.h * 3, fill: "#C6D6D9" }, old);
    svg("path", { d: G.land, fill: "#E9E3D8", "fill-rule": "evenodd" }, old);
    (G.lines || []).forEach(function (d, i) { svg("path", { d: d, "class": "fl-lining", opacity: .62 - i * .13 }, old); });
    svg("path", { d: "M" + edge + " " + -G.h + "V" + G.h * 2, "class": "fl-edge" }, old);
    var t = svg("text", { "class": "fl-beyond", transform: "translate(" + (edge - 22) + " 640) rotate(-90)" }, old); t.textContent = G.beyond;
    G.names.forEach(function (n, i) { svg("text", { x: G.at[i][0], y: G.at[i][1], "class": "fl-old-name" + (i ? "" : " fl-river") }, old).innerHTML = n.split("|").map(function (w, j) { return '<tspan x="' + G.at[i][0] + '" dy="' + (j ? "1.15em" : 0) + '">' + w + "</tspan>"; }).join(""); });
    svg("path", { d: G.shore, "class": "fl-shore" }, g);
    hill();
    show(still || chosen ? "today" : "1775");
    if (still) return;
    new IntersectionObserver(function (seen) {
      clearTimeout(timer);
      if (seen[0].intersectionRatio >= .6 && !chosen) timer = setTimeout(function () { if (!chosen && hill()) { chosen = true; show("today", true); } }, 2500);
    }, { threshold: [0, .6, 1] }).observe(box);
    // a hand on the map leaves it as it is
    ["pointerdown", "wheel", "keydown", "touchstart"].forEach(function (k) { holder.addEventListener(k, mine, { passive: true }); });
  }
  when.addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { mine(); show(b.dataset.when); } });
  var tab = document.getElementById("tab-" + G.tab);
  if (tab) new MutationObserver(hill).observe(tab, { attributes: true, attributeFilter: ["aria-selected"] });
  hill();
  if (box.classList.contains("map-ready")) lay();
  else { var w = new MutationObserver(function () { if (box.classList.contains("map-ready")) { w.disconnect(); lay(); } }); w.observe(box, { attributes: true, attributeFilter: ["class"] }); }
})();
