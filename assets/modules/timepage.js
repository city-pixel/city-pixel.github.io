// Only populated decades get a tick. A span across decades is a separate choice.
import {clue, decade, decadeLabel, initialGuess, pickQuestion} from "./timeline.js";

export function years(groups) {
  return Object.keys(groups).map(Number).filter(d => d && groups[d].length).sort((a, b) => a - b);
}

export function closest(list, requested) {
  return list.reduce((best, y) => Math.abs(y - requested) < Math.abs(best - requested) ? y : best, list[0] || 0);
}

export function spot(groups, year, id, place) {
  const rows = [...years(groups), 0].flatMap(d => groups[d] || []);
  const named = rows.find(e => e.id === id);
  const same = place && rows.find(e => e.place === place);
  const d = year === 0 && groups[0] ? 0 : closest(years(groups), decade(year));
  return named || same || groups[d][0];
}

export function companion(groups, entry) {
  const candidates = Object.values(groups).flat().filter(p =>
    p.place === entry.place && p.id !== entry.id && p.group && p.group !== entry.group);
  const partner = {P3817: "P3821", P3821: "P3817"}[entry.id];
  return candidates.find(e => e.id === partner) || candidates[0];
}

function comparisons(page) {
  const dock = page.querySelector(".tp-dock");
  const home = dock?.querySelector(".tp-pair");
  if (!home) return;
  const index = page.querySelector(".tp-index");
  let slot;
  function restore() {
    if (!slot) return;
    slot.append(dock.firstElementChild);
    dock.append(home);
    slot = null;
  }
  index.addEventListener("click", event => {
    const link = event.target.closest("a");
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    restore();
    const pair = document.getElementById(link.hash.slice(1));
    if (pair !== home) {
      slot = pair.parentElement;
      dock.replaceChildren(pair);
    }
    index.open = false;
    const focus = pair.querySelector("input") || pair.querySelector("h3 a");
    focus.focus({preventScroll:true});
    page.querySelector("#then-now").scrollIntoView();
  });
  page.querySelector("#timeline").addEventListener("click", event => {
    if (event.target.closest(".tp-slot, .tp-local")) restore();
  });
  window.addEventListener("hashchange", restore);
}

function navigation(page) {
  const menu = page.querySelector(".tp-menu");
  const links = [...menu.querySelectorAll("a")];
  const chapters = links.map(a => document.getElementById(a.hash.slice(1)));
  const badge = menu.querySelector("b");
  const close = () => { menu.open = false; };
  document.addEventListener("click", event => {
    if (!menu.contains(event.target) || event.target.closest("a")) close();
  });
  menu.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      close();
      menu.querySelector("summary").focus();
    }
  });
  let current = -1;
  const update = () => {
    let at = 0;
    for (let i = 1; i < chapters.length; i++) {
      if (chapters[i].getBoundingClientRect().top <= innerHeight * .42) at = i;
    }
    if (at === current) return;
    links[current]?.removeAttribute("aria-current");
    links[at].setAttribute("aria-current", "location");
    badge.textContent = at ? String(at) : "";
    current = at;
  };
  // Use a one-pixel band. Percentage root margins vary with viewport width.
  let observer;
  function observe() {
    observer?.disconnect();
    const y = Math.floor(innerHeight * .42);
    observer = new IntersectionObserver(update, {rootMargin: `-${y}px 0px -${innerHeight-y-1}px 0px`});
    chapters.forEach(el => observer.observe(el));
    update();
  }
  window.addEventListener("resize", observe);
  observe();
}

async function load(src) {
  if (!/^(?:\.\.\/)*assets\/data\/timepage\.(en|zh-Hans)(\.[\w-]+)?\.json$/.test(src)) throw Error("Invalid URL");
  const response = await fetch(src, {mode: "same-origin", redirect: "error"});
  if (!response.ok) throw Error("Time data unavailable");
  return response.json();
}

function browse(page, city) {
  const {root, aroot, first, src} = page.dataset;
  const {words: w} = city;
  const zh = document.documentElement.lang.startsWith("zh");
  const get = selector => page.querySelector(selector);
  const area = get(".tp-area"), menu = get(".tp-decade"), rail = get(".tp-track input");
  const [before, after] = page.querySelectorAll(".tp-scale button");
  const controls = get(".tp-controls"), more = get(".tp-more"), jump = get(".tp-jump");
  const view = get(".tp-view"), stamp = get(".tp-stamp"), story = get(".tp-story");
  const status = get(".tp-status"), event = get(".tp-event"), guess = get(".tp-guess");
  const cache = new Map([["", city]]);
  const label = d => d ? decadeLabel(d, zh) : w.ranges;
  let data, current, ticks, selection = "", pending = 0, timer;
  let displayed = first;

  function remember() {
    const url = new URL(location.href);
    url.searchParams.delete("place");
    url.searchParams.set("year", current.group);
    url.searchParams.set("picture", current.id);
    if (selection) url.searchParams.set("area", selection);
    else url.searchParams.delete("area");
    url.hash = "";
    history.replaceState(history.state, "", url);
  }

  function showPicture(e) {
    const a = view.querySelector("a");
    a.href = e.href.startsWith("#") ? e.href : root + e.href;
    view.dataset.fit = e.cover ? "cover" : "contain";
    if (displayed !== e.id) {
      // Replace the node so a slow old photograph cannot acquire the new date.
      const img = new Image();
      img.decoding = "async";
      img.alt = e.caption;
      img.style.setProperty("--head", e.head || e.focus + "% 50%");
      if (e.whole) img.dataset.whole = e.whole;
      img.sizes = "(min-width: 850px) 64vw, 100vw";
      const media = aroot + "media/";
      const large = media + "img/" + e.file;
      if (!e.preview) img.srcset = media + "thumb/" + e.file + " 480w, " + large + ".webp 720w, " + large + " 1280w";
      img.src = e.preview ? "data:image/jpeg;base64," + e.preview : media + "thumb/" + e.file;
      a.replaceChildren(img);
      displayed = e.id;
    }
    a.querySelector("img").alt = e.caption;
    const by = get(".tp-credit .cr");
    by.title = e.full;
    by.textContent = e.credit;
    if (e.url) {
      const link = document.createElement("a");
      link.href = e.url;
      link.textContent = e.credit;
      by.replaceChildren(link);
    }
    get(".tp-credit span").textContent = e.certainty;
    stamp.textContent = e.stamp;
    get(".tp-place").textContent = e.areaName;
    const heading = get(".tp-copy h2");
    heading.textContent = e.hook || e.title;
    heading.classList.toggle("tp-long", heading.textContent.length > 95);
    get(".tp-caption").textContent = e.caption;
    story.textContent = (e.title || w.story) + " →";
    story.href = a.href;
    const other = companion(data.groups, e);
    jump.hidden = !other;
    if (other) {
      const where = {P3821: w.storyHour, P3817: w.tables}[other.id] || w.jump;
      jump.textContent = where + " · " + other.stamp + " →";
      jump.onclick = () => {
        show(other);
        a.focus({preventScroll:true});
        archive.scrollIntoView();
      };
    }
  }

  function show(e, save = true) {
    clearTimeout(timer);
    status.classList.remove("tp-error");
    current = e;
    const d = e.group, i = ticks.indexOf(d);
    const set = data.groups[d], j = set.indexOf(e);
    menu.value = String(d);
    get(".tp-scale").hidden = !d || ticks.length < 2;
    rail.disabled = !d || ticks.length < 2;
    rail.value = Math.max(i, 0);
    rail.setAttribute("aria-valuetext", label(d));
    before.disabled = i < 1;
    after.disabled = i < 0 || i >= ticks.length - 1;
    get(".tp-track").style.setProperty("--at", 100 * Math.max(i, 0) / Math.max(1, ticks.length - 1) + "%");
    more.hidden = set.length < 2;
    more.querySelector("span").textContent = w.counter.replace("{n}", j + 1).replace("{total}", set.length);
    const advance = step => show(set[(j + step + set.length) % set.length]);
    more.firstElementChild.onclick = () => advance(-1);
    more.lastElementChild.onclick = () => advance(1);
    showPicture(e);
    status.textContent = [label(d), e.stamp, e.title, e.caption].join(" · ");
    const also = data.events[d];
    event.replaceChildren();
    if (also && also.href !== e.href) {
      const a = document.createElement("a");
      a.href = root + also.href;
      a.textContent = also.line;
      event.append(w.also + " · " + also.year + "  ", a);
    }
    if (save) remember();
  }

  function select(d) {
    show(data.groups[d][0]);
  }

  function setArea(key, year, id, place, save) {
    data = cache.get(key);
    selection = area.value = key;
    ticks = years(data.groups);
    menu.replaceChildren();
    for (const d of ticks) {
      menu.add(new Option(label(d), String(d)));
    }
    if (data.groups[0]) menu.add(new Option(w.ranges, "0"));
    rail.max = Math.max(0, ticks.length - 1);
    get(".tp-ends").firstElementChild.textContent = ticks[0] || "";
    get(".tp-ends").lastElementChild.textContent = ticks[ticks.length - 1] || "";
    show(spot(data.groups, year, id, place), save);
  }

  async function change(key, year, id, place, save = true) {
    const ticket = ++pending;
    controls.setAttribute("aria-busy", "true");
    try {
      if (!cache.has(key)) {
        const next = await load(src.replace(/\.json$/, "." + key + ".json"));
        cache.set(key, next);
      }
      if (ticket === pending) setArea(key, year, id, place, save);
    } catch {
      if (ticket !== pending) return;
      area.value = selection;
      status.textContent = w.error;
      status.classList.add("tp-error");
    } finally {
      if (ticket === pending) controls.removeAttribute("aria-busy");
    }
  }

  const params = new URLSearchParams(location.search);
  const place = params.get("place");
  const requested = params.get("area") || city.places[place] || "";
  const year = params.has("year") ? Number(params.get("year")) : 1890;
  const id = params.get("picture") || (params.has("year") || place ? null : first);
  setArea("", year, id, place, false);
  if (requested && [...area.options].some(o => o.value === requested)) change(requested, year, id, place, false);
  area.onchange = () => change(area.value, current.group, current.id);
  menu.onchange = () => select(Number(menu.value));
  before.onclick = () => select(ticks[Number(rail.value) - 1]);
  after.onclick = () => select(ticks[Number(rail.value) + 1]);
  rail.oninput = () => {
    const d = ticks[Number(rail.value)];
    menu.value = String(d);
    rail.setAttribute("aria-valuetext", label(d));
    // Skip transient downloads when the thumb flies over a dozen ticks.
    clearTimeout(timer);
    timer = setTimeout(() => select(d), 55);
  };
  rail.onchange = () => select(ticks[Number(rail.value)]);
  get(".tp-fallback").hidden = true;
  controls.hidden = false;

  const eligible = Object.values(city.groups).flat().filter(e => e.exact && e.cover);
  const archive = get(".tp-archive");
  if (eligible.length < 2) return;
  guess.hidden = false;
  let active;
  const question = (pool, host) => {
    if (active) active(false);
    ++pending;
    controls.removeAttribute("aria-busy");
    area.value = selection;
    const alternatives = pool.filter(e => e.id !== displayed);
    const answer = pickQuestion(alternatives.length ? alternatives : pool, Math.random());
    const masked = clue({...answer, kind: "photo", thumb: "media/thumb/" + answer.file}, w.guess);
    const img = new Image();
    img.alt = masked.caption;
    img.src = answer.preview ? "data:image/jpeg;base64," + answer.preview : aroot + masked.thumb;
    const form = document.createElement("form");
    form.className = "tp-question";
    const label = document.createElement("label"), range = document.createElement("input");
    const output = document.createElement("output"), submit = document.createElement("button");
    const close = document.createElement("button");
    range.type = "range";
    range.setAttribute("aria-label", w.year);
    range.min = Math.min(...pool.map(e => e.year)) - 1;
    range.max = Math.max(...pool.map(e => e.year)) + 1;
    range.value = initialGuess(+range.min, +range.max, answer.year);
    range.oninput = () => { output.value = range.value; };
    range.oninput();
    label.append(w.year + " ", output, range);
    submit.textContent = w.answer;
    close.type = "button";
    close.textContent = w.cancel;
    const credit = document.createElement("small");
    credit.className = "cr";
    credit.textContent = masked.credit;
    const link = document.createElement("a");
    link.href = root + answer.href;
    link.append(img);
    form.append(link, credit, label, submit, close);
    function finish(reveal) {
      active = null;
      form.remove();
      get("#archive-view").hidden = false;
      guess.hidden = false;
      host.hidden = false;
      if (host !== guess && !reveal) {
        host.focus();
        return;
      }
      archive.open = true;
      if (reveal) setArea("", answer.year, answer.id, null, true);
      get(".tp-view a").focus();
      archive.scrollIntoView();
    }
    active = finish;
    close.onclick = () => finish(false);
    form.onsubmit = ev => { ev.preventDefault(); finish(true); };
    guess.hidden = true;
    get("#archive-view").hidden = true;
    host.hidden = true;
    if (host === guess) archive.prepend(form);
    else host.after(form);
    range.focus();
    form.scrollIntoView();
  };
  guess.onclick = () => question(eligible, guess);
  for (const button of page.querySelectorAll(".tp-test")) {
    const pool = eligible.filter(e => e.year >= +button.dataset.start && e.year <= +button.dataset.end);
    if (!pool.length) continue;
    button.hidden = false;
    button.onclick = () => question(pool, button);
  }
}

export async function init(page) {
  const {root, aroot, src} = page.dataset;
  if (![root, aroot].every(prefix => /^(?:\.\.\/)*$/.test(prefix))) return;
  try {
    browse(page, await load(src));
  } catch {
    // The dated lead, native decade disclosures, map and comparisons stand alone.
    page.querySelector(".tp-fallback").hidden = false;
  }
}

if (typeof document !== "undefined") {
  document.querySelectorAll('[data-amb="timepage"]').forEach(page => {
    comparisons(page);
    const archive = page.querySelector(".tp-archive");
    const params = new URLSearchParams(location.search);
    if (["area","place","picture","year"].some(key => params.has(key))) {
      archive.open = true;
      archive.scrollIntoView();
    }
    if (!("IntersectionObserver" in window)) return init(page);
    navigation(page);
    let started = false;
    function start() {
      if (started) return;
      started = true;
      init(page);
    }
    archive.addEventListener("toggle", () => { if (archive.open) start(); });
    if (archive.open) start();
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      observer.disconnect();
      start();
    }, {rootMargin: "600px"});
    // A hidden quiz button has no intersection box. Observe its chapter.
    page.querySelectorAll(".tp-test").forEach(b => observer.observe(b.closest(".tp-chapter")));
    observer.observe(archive);
  });
}
