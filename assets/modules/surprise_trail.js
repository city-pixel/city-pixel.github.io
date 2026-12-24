const KEY = "ambler.trail";
const FREEDOM = "boston-freedom-trail";
const SVG = "http://www.w3.org/2000/svg";
const radians = Math.PI / 180;

function valid(v) {
  return v && typeof v.id === "string" && v.id &&
    (v.district == null || typeof v.district === "string") &&
    Number.isFinite(v.lat) && Math.abs(v.lat) <= 90 &&
    Number.isFinite(v.lon) && Math.abs(v.lon) <= 180;
}

export function record(visits, {id, district, lat, lon}) {
  return [...visits.filter(v => v.id !== id), {id, district, lat, lon}].slice(-500);
}

export function readTrail(storage) {
  try {
    const visits = JSON.parse((storage ?? window.localStorage).getItem(KEY));
    return Array.isArray(visits) ? visits.filter(valid).slice(-500) : [];
  } catch {
    return [];
  }
}

export function forget(storage) {
  try {
    (storage ?? window.localStorage).removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}

// Apply the cap again after filtering and weighting by the reader's history.
export function choices(stops, visits, mood = "") {
  const seen = new Set(visits.map(v => v.id));
  const opened = new Set(stops.filter(s => seen.has(s.id)).map(s => s.tour));
  const counts = new Map();
  for (const {district} of visits) {
    if (district) counts.set(district, (counts.get(district) || 0) + 1);
  }
  let trail = 0, other = 0;
  const list = [];
  for (const s of stops) {
    if (seen.has(s.id) || !(s.weight > 0) || (mood && !s.tags.includes(mood))) continue;
    const weight = s.weight / (1 + (counts.get(s.district) || 0)) / (opened.has(s.tour) ? 2 : 1);
    list.push({stop: s, weight});
    if (s.tour === FREEDOM) trail += weight;
    else other += weight;
  }
  // A Trail-only mood cannot satisfy the cap. The nearest link can still
  // lead to those places independently of the die.
  if (!other) return [];
  if (trail * 3 > other) {
    for (const item of list) {
      if (item.stop.tour === FREEDOM) item.weight *= other / (3 * trail);
    }
  }
  return list;
}

export function pick(stops, visits, mood = "", random = Math.random) {
  const list = choices(stops, visits, mood);
  let draw = random() * list.reduce((sum, item) => sum + item.weight, 0);
  for (const {stop, weight} of list) {
    draw -= weight;
    if (draw < 0) return stop;
  }
  return list.at(-1)?.stop ?? null;
}

export function nearest(stops, visits) {
  const from = visits.at(-1);
  if (!from) return null;
  const seen = new Set(visits.map(v => v.id));
  let best = null, distance = Infinity;
  for (const s of stops) {
    if (seen.has(s.id)) continue;
    // The haversine is monotone in great-circle distance.
    const d = Math.sin((s.lat - from.lat) * radians / 2) ** 2 +
      Math.cos(from.lat * radians) * Math.cos(s.lat * radians) *
      Math.sin((s.lon - from.lon) * radians / 2) ** 2;
    if (d < distance) {
      best = s;
      distance = d;
    }
  }
  return best;
}

// Fit the district outlines and all visits, including outlying day trips.
export function project(districts, visits) {
  const rings = Object.values(districts);
  const dots = visits.map(v => [v.lat, v.lon]);
  const points = [...rings.flat(), ...dots];
  const xs = points.map(p => p[1]), ys = points.map(p => p[0]);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.max(...ys), bottom = Math.min(...ys);
  const aspect = Math.cos((top + bottom) / 2 * radians);
  const scale = Math.min(304 / ((right - left) * aspect), 164 / (top - bottom), 1e6);
  const xy = ([lat, lon]) => [
    160 + (lon - (left + right) / 2) * aspect * scale,
    90 + ((top + bottom) / 2 - lat) * scale,
  ];
  return {rings: rings.map(r => r.map(xy)), dots: dots.map(xy)};
}

function draw(svg, data, visits) {
  const {rings, dots} = project(data.districts, visits);
  const names = new Map(data.stops.map(s => [s.id, s.title]));
  svg.replaceChildren();
  for (const ring of rings) {
    const shape = document.createElementNS(SVG, "polygon");
    shape.setAttribute("points", ring.join(" "));
    svg.append(shape);
  }
  const labels = [];
  dots.forEach(([x, y], i) => {
    const pin = document.createElementNS(SVG, "circle");
    pin.setAttribute("cx", x);
    pin.setAttribute("cy", y);
    pin.setAttribute("r", 4);
    const name = names.get(visits[i].id);
    if (name) {
      const title = document.createElementNS(SVG, "title");
      title.textContent = name;
      labels.push(name);
      pin.append(title);
    }
    svg.append(pin);
  });
  svg.setAttribute("aria-label", labels.join(", ") || svg.parentElement.getAttribute("aria-label"));
}

const requests = new Map();

export function loadPool(src) {
  if (!/^(?:\.\.\/)*assets\/data\/surprise(?:\.zh-Hans)?\.json$/.test(src)) {
    throw new Error("Invalid surprise asset");
  }
  const url = new URL(src, location.href);
  if (url.origin !== location.origin) throw new Error("Invalid surprise origin");
  if (!requests.has(url.href)) {
    requests.set(url.href, fetch(url, {
      mode: "same-origin", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
    }).then(response => {
      if (!response.ok) throw new Error("Missing surprise asset");
      return response.json();
    }));
  }
  return requests.get(url.href);
}

// A blocked or full store still allows this page to exclude its own story.
let temporary = null;
const currentVisits = () => temporary ?? readTrail();
const refresh = new Set();

function update() {
  const visits = currentVisits();
  for (const render of refresh) render(visits);
}

// Use the existing local trail and public, language-specific pool. Keep the
// server card when it is fresh, storage is blocked, or the pool runs out.
export function freshWild(stops, visits, current, target, linked) {
  if (!visits.some(v => v.id === target)) return null;
  const here = stops.find(s => s.id === current);
  if (!here) return null;
  return nearest(stops.filter(s =>
    s.tour !== here.tour && s.tour !== FREEDOM && !linked.has(s.id) &&
    s.thumb && s.thumb !== here.thumb && s.credit && s.teaser &&
    (!s.place || s.place !== here.place) &&
    (s.lat !== here.lat || s.lon !== here.lon)), [...visits, here]);
}

function refreshWild(el, stops, visits) {
  const card = el.ownerDocument.querySelector('.pull[data-kind="wild"]');
  const image = card?.querySelector("img");
  if (!image) return;
  const stopId = link => link.pathname.match(/\/stops\/([\w-]+)\.html$/)?.[1];
  const linked = new Set([...card.parentElement.querySelectorAll("a")].map(stopId));
  const current = JSON.parse(el.dataset.visit).id;
  // Preserve the companion chapter of the Revolution lesson on return visits.
  if (["ft-08", "ft-10"].includes(current)) return;
  const next = freshWild(stops, visits, current, stopId(card), linked);
  if (!next) return;
  const {root, src} = el.dataset;
  card.href = root + next.url;
  card.querySelector("strong").textContent = next.title;
  card.querySelector(".hook").textContent = next.teaser;
  const label = card.querySelector("figcaption");
  label.removeAttribute("title");
  label.textContent = next.credit;
  image.dataset.credit = next.credit;
  image.alt = next.title;
  image.removeAttribute("srcset");
  image.style.setProperty("--head", next.head || "");
  image.dataset.whole = next.whole || "";
  image.src = src.split("assets/")[0] + next.thumb;
}

function init(el) {
  const {src, root} = el.dataset;
  const trail = el.querySelector('[data-amb="trail"]');
  const fallback = el.querySelector(".st-fallback");
  // Keep the street lookup within its cold transfer budget. The ordinary
  // link also works without scripts, on modified clicks or if the pool fails.
  if (fallback && el.closest?.("body.your-street")) {
    fallback.addEventListener("click", async event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const pool = await loadPool(src).catch(() => null);
      const stop = pool && pick(pool.stops, currentVisits());
      location.assign(stop ? root + stop.url : fallback.href);
    });
    return;
  }
  const buttons = el.querySelectorAll('[data-amb="surprise"], [data-mood]');
  let data;
  for (const button of buttons) {
    button.addEventListener("click", () => {
      const stop = pick(data.stops, currentVisits(), button.dataset.mood);
      if (stop) location.assign(root + stop.url);
      else update();
    });
  }
  if (trail) {
    const status = el.querySelector('[role="status"]');
    trail.querySelector(".st-forget").addEventListener("click", () => {
      const cleared = forget();
      if (cleared) temporary = null;
      status.textContent = cleared ? status.dataset.forgot : status.dataset.error;
      update();
      status.focus();
    });
    trail.querySelector(".st-plan").addEventListener("click", event => {
      const plan = new CustomEvent("ambler:plan", {
        detail: currentVisits().map(v => v.id), bubbles: true, cancelable: true,
      });
      if (!event.currentTarget.dispatchEvent(plan)) event.preventDefault();
    });
  }

  refresh.add(visits => {
    if (data) {
      if (el.dataset.visit && el.ownerDocument) refreshWild(el, data.stops, visits);
      if (fallback) fallback.hidden = true;
      for (const button of buttons) {
        button.hidden = !choices(data.stops, visits, button.dataset.mood).length;
      }
    }
    if (!trail) return;
    const svg = trail.querySelector("svg");
    const link = trail.querySelector(".st-next");
    trail.hidden = !visits.length;
    svg.toggleAttribute("hidden", !data);
    if (data && visits.length) {
      draw(svg, data, visits);
    } else {
      svg.replaceChildren();
      svg.setAttribute("aria-label", trail.getAttribute("aria-label"));
    }
    const next = data && nearest(data.stops, visits);
    link.parentElement.hidden = !next;
    if (next) {
      link.href = root + next.url;
      const hook = next.teaser;
      link.textContent = hook && !/[\p{N}%％]/u.test(hook) ? next.title + " · " + hook : next.title;
    } else {
      link.removeAttribute("href");
      link.textContent = "";
    }
  });
  update();
  loadPool(src).then(pool => {
    data = pool;
    update();
  }, () => {}); // Keep the server-rendered link and local controls offline.
}

export function start(doc) {
  const elements = doc.querySelectorAll('[data-amb="surprise_trail"]');
  // Record a story on arrival, even if its pull screen is never approached.
  for (const el of elements) {
    if (!el.dataset.visit) continue;
    const visit = JSON.parse(el.dataset.visit);
    const visits = record(currentVisits(), visit);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(visits));
    } catch {
      temporary = visits;
    }
    break;
  }
  window.addEventListener("storage", e => {
    if (!e.key || e.key === KEY) {
      temporary = null;
      update();
    }
  });
  window.addEventListener("pageshow", update);
  if (!("IntersectionObserver" in window)) {
    elements.forEach(init);
    return;
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      init(entry.target);
    }
  }, {rootMargin: "600px"});
  elements.forEach(el => observer.observe(el));
}

if (typeof document !== "undefined") start(document);
