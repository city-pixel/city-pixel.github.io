// SVG coordinates already account for longitude scale and map orientation.
export function nearest(points, x, y) {
  let best = -1, distance = Infinity;
  points.forEach((p, i) => {
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < distance) {
      best = i;
      distance = d;
    }
  });
  return best;
}

export function progress(top, travel, reduced) {
  if (reduced || travel <= 0) return 1;
  return Math.min(1, Math.max(0, -top / travel));
}

export function yearIndex(key, current, count) {
  switch (key) {
    case "Home": return 0;
    case "End": return count - 1;
    case "ArrowLeft":
    case "ArrowUp": return (current + count - 1) % count;
    case "ArrowRight":
    case "ArrowDown": return (current + 1) % count;
    default: return current;
  }
}

function picker(el, svg) {
  const panel = el.querySelector(".tm-picker");
  if (!panel) return;
  const pins = [...el.querySelectorAll("li[data-x]")].map(item => ({
    x: Number(item.dataset.x), y: Number(item.dataset.y), item
  }));
  const select = panel.querySelector("select");
  const result = panel.querySelector('[role="status"]');
  const marker = svg.querySelector(".tm-point");
  pins.forEach(({item}, i) => {
    select.add(new Option(item.querySelector("strong, a").textContent, String(i)));
  });
  function choose(index) {
    result.replaceChildren();
    const pin = pins[index];
    if (!pin) {
      marker.setAttribute("visibility", "hidden");
      return;
    }
    select.value = String(index);
    marker.setAttribute("cx", pin.x);
    marker.setAttribute("cy", pin.y);
    marker.setAttribute("visibility", "visible");
    result.append(...pin.item.cloneNode(true).childNodes);
  }
  select.addEventListener("change", () => choose(select.selectedIndex - 1));
  function pick(event) {
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    choose(nearest(pins, p.x, p.y));
  }
  svg.querySelector('[data-layer="filled"]').addEventListener("click", pick);
  svg.querySelector('[data-layer="sites"]')?.addEventListener("click", pick);
  panel.hidden = false;
  el.dataset.pick = "";
}

async function shorelines(src, controls, layers) {
  const url = new URL(src, document.baseURI);
  if (url.origin !== location.origin || !/\/assets\/data\/timemap\.[\w-]+\.json$/.test(url.pathname)) return;
  const response = await fetch(url, {mode: "same-origin"});
  if (!response.ok) return;
  const years = await response.json();
  for (const [year, layer] of Object.entries(years)) {
    layers.set(year, layer);
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.year = button.textContent = year;
    button.setAttribute("aria-pressed", "false");
    const next = [...controls.children].find(b => b.dataset.year === "today" || +b.dataset.year > +year);
    controls.insertBefore(button, next);
  }
}

export function init(el) {
  const controls = el.querySelector(".tm-years");
  if (!controls || !controls.hidden) return;
  const svg = el.querySelector("svg");
  const old = svg.querySelector('[data-layer="1775"]');
  const modern = svg.querySelector('[data-layer="modern"]');
  const routes = svg.querySelector('[data-layer="routes"]');
  const hero = el.dataset.mode === "hero";
  const layers = new Map();
  const original = {path: old.getAttribute("d"), view: svg.getAttribute("viewBox")};
  let shown;

  function draw(t, year = t < .5 ? "1775" : "today") {
    if (shown !== year) {
      const layer = layers.get(year);
      if (layer || layers.has(shown)) {
        old.setAttribute("d", layer ? layer.path : original.path);
      }
      if (el.dataset.survey || layer || layers.has(shown)) {
        const view = year === "1775" && el.dataset.survey || original.view;
        svg.setAttribute("viewBox", layer ? `0 0 ${layer.width} 800` : view);
      }
      el.dataset.year = shown = year;
      for (const b of controls.children) {
        b.setAttribute("aria-pressed", String(b.dataset.year === year));
      }
    }
    // R328: today's city stays faintly visible under the 1775 town, so the gold reads as Boston, not as two shapes
    old.setAttribute("fill-opacity", .72 * (1 - t));
    modern.setAttribute("opacity", .35 + .65 * t);
    routes.setAttribute("opacity", t);
  }

  let chosen = false;
  controls.addEventListener("click", event => {
    const year = event.target.dataset.year;
    if (!year) return;
    chosen = true; // R362: the year a reader pressed stays; scrolling no longer changes it
    draw(Number(year === "today"), year);
  });
  controls.addEventListener("keydown", event => {
    const buttons = [...controls.children];
    const i = buttons.indexOf(event.target);
    const next = yearIndex(event.key, i, buttons.length);
    if (i < 0 || next === i) return; // Native buttons handle Enter and Space.
    event.preventDefault();
    buttons[next].focus({preventScroll: true});
    buttons[next].click();
  });
  controls.hidden = false;
  draw(1);
  picker(el, svg);
  if (el.dataset.shores) {
    shorelines(el.dataset.shores, controls, layers).catch(() => {}); // Keep the two local years.
  }
  if (!hero) return;

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const stage = el.querySelector(".tm-stage");
  let frame;
  function scrub() {
    frame = null;
    const box = el.getBoundingClientRect();
    draw(progress(box.top, box.height - stage.offsetHeight - el.querySelector("figcaption").offsetHeight,
                  motion.matches));
  }
  function schedule() {
    if (!frame && !chosen) frame = requestAnimationFrame(scrub);
  }
  function configure() {
    cancelAnimationFrame(frame);
    frame = null;
    el.toggleAttribute("data-scrub", !motion.matches);
    for (const event of ["scroll", "resize"]) {
      if (motion.matches) window.removeEventListener(event, schedule);
      else window.addEventListener(event, schedule, {passive: true});
    }
    scrub();
  }
  motion.addEventListener("change", configure);
  configure();
}

if (typeof document !== "undefined") {
  const maps = document.querySelectorAll('[data-amb="timemap"]');
  if (typeof IntersectionObserver === "undefined") maps.forEach(init);
  else {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          observer.unobserve(entry.target);
          init(entry.target);
        }
      }
    }, {rootMargin: "600px"});
    maps.forEach(el => observer.observe(el));
  }
}
