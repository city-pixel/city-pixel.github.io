// The photo owns horizontal comparison. The caption and controls own next/previous.
// Neither surface cancels a vertical gesture, including a drag starting on the seam.
import { keyPosition, valueText } from "./thennow.js";

export function swipe(dx, dy) {
  return Math.abs(dx) >= 44 && Math.abs(dx) > 1.6 * Math.abs(dy) ? (dx < 0 ? "next" : "prev") : null;
}

export function nearest(pins, lat, lon) {
  const rad = Math.PI / 180;
  let best = null, distance = Infinity;
  for (const pin of pins) {
    const d = Math.sin((pin.lat - lat) * rad / 2) ** 2 +
      Math.cos(pin.lat * rad) * Math.cos(lat * rad) * Math.sin((pin.lon - lon) * rad / 2) ** 2;
    if (d < distance) { best = pin; distance = d; }
  }
  return best;
}

export function neighbors(pins, x, y, radius) {
  const dist = p => Math.hypot(p.x - x, p.y - y);
  return pins.filter(p => dist(p) <= radius).sort((a, b) => dist(a) - dist(b));
}

// Two different views fill an upright phone one above the other, so there is
// nothing to wipe and a swipe on the pictures goes to the next spot.
const stacked = frame => Boolean(frame.parentElement?.matches?.(".side") &&
  globalThis.matchMedia?.("(orientation: portrait)").matches);

export function compare(article) {
  const range = article.querySelector("input");
  const frame = range.parentElement;
  const { old, new: today } = range.dataset;
  const hook = article.querySelector(".hook"), question = article.querySelector(".question");
  const year = article.querySelector(".years span");
  const guess = article.dataset.guess;
  if (guess) {
    hook.hidden = true;
    question.hidden = false;
    if (guess === "year") year.textContent = "?";
    frame.querySelectorAll("img").forEach(img => img.setAttribute("aria-hidden", "true"));
    article.querySelector(".credits").hidden = true;
  }
  function set(value, reveal = true) {
    if (reveal && guess && hook.hidden) {
      hook.hidden = false;
      question.hidden = true;
      year.textContent = old;
      article.querySelector(".credits").hidden = false;
      frame.querySelectorAll("img").forEach(img => img.removeAttribute("aria-hidden"));
      article.querySelector(".answer").textContent = guess === "year" ? old : hook.textContent;
    }
    range.value = value;
    frame.style.setProperty("--cut", range.value + "%");
    range.setAttribute("aria-valuetext", valueText(+range.value, year.textContent, today));
  }
  range.hidden = false;
  range.oninput = () => set(range.value);
  range.onkeydown = event => {
    const value = keyPosition(+range.value, event.key);
    if (value === null) return;
    event.preventDefault();
    set(value);
  };
  // Keep native keyboard/assistive input. Pointer capture on the frame avoids a
  // native thumb jump on touch-down before the browser has chosen a scroll.
  let start, dragging;
  function move(event) {
    const box = frame.getBoundingClientRect();
    set(Math.round(100 * (event.clientX - box.left) / box.width));
  }
  frame.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0 || stacked(frame)) return;
    start = e;
    dragging = false;
    frame.setPointerCapture(e.pointerId);
  };
  frame.onpointermove = e => {
    if (start?.pointerId !== e.pointerId) return;
    if (Math.abs(e.clientX - start.clientX) > Math.max(4, Math.abs(e.clientY - start.clientY))) dragging = true;
    if (dragging) move(e);
  };
  frame.onpointerup = e => {
    if (start?.pointerId !== e.pointerId) return;
    if (dragging || Math.abs(e.clientY - start.clientY) < 8) {
      move(e);
      range.focus({ preventScroll: true });
    }
    start = null;
  };
  frame.onpointercancel = () => { start = null; };
  article.classList.add("ready");
  set(50, false);
}

function gestures(rail, root = rail, active = () => true) {
  let start, swiped = false;
  rail.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button !== 0 || !active()) return;
    swiped = false;
    start = e;
    e.target.setPointerCapture(e.pointerId);
  });
  rail.addEventListener("pointercancel", () => { start = null; });
  rail.addEventListener("pointerup", e => {
    if (start?.pointerId !== e.pointerId) return;
    const dir = swipe(e.clientX - start.clientX, e.clientY - start.clientY);
    start = null;
    if (dir) {
      swiped = true;
      root.querySelector("." + dir)?.click();
    }
  });
  rail.addEventListener("click", e => {
    if (swiped && e.detail) { e.preventDefault(); e.stopPropagation(); }
  }, true);
}

export function bindGestures(article) {
  compare(article);
  gestures(article.querySelector(".rail"));
  const frame = article.querySelector(".frame");
  gestures(frame, article, () => stacked(frame));
}

async function share(article, url, zh) {
  const text = article.querySelector(".hook").textContent;
  const notice = article.querySelector(".notice");
  if (navigator.share) {
    try { await navigator.share({ title: document.title, text, url }); return; }
    catch (error) { if (error.name === "AbortError") return; }
  }
  try {
    await navigator.clipboard.writeText(text + " " + url);
    notice.textContent = zh ? "链接已复制" : "Link copied";
  } catch {
    const field = document.createElement("input");
    field.readOnly = true;
    field.value = url;
    field.setAttribute("aria-label", zh ? "复制链接" : "Copy link");
    notice.replaceChildren(field);
    field.select();
  }
}

function init(main) {
  const zh = document.documentElement.lang.startsWith("zh");
  const root = main.dataset.root;
  const pins = [...main.querySelectorAll("[data-pin]")].map(li => {
    const [lat, lon, x, y] = li.dataset.pin.split(",").map(Number);
    return { lat, lon, x, y, link: li.firstElementChild };
  });
  const links = new Map([...main.querySelectorAll("#spots [data-go]")].map(a => [a.dataset.go, a]));
  const chart = main.querySelector(".chart"), here = main.querySelector("#here");
  const choices = main.querySelector("#choices"), status = main.querySelector("#status");
  const near = main.querySelector("#near"), privacy = status.textContent;
  let article = main.querySelector("article"), deck, atlas, serial = 0;
  const load = async path => {
    const r = await fetch(path, { mode: "same-origin" });
    if (!r.ok) throw Error("Missing comparison");
    return r.json();
  };
  function prepare(url, next) {
    bindGestures(article);
    const id = article.dataset.id;
    const button = article.querySelector(".share");
    button.hidden = false;
    button.onclick = () => share(article, url, zh);
    const fit = article.querySelector(".fit");
    fit.hidden = false;  // Stacked portrait photos are cropped too.
    fit.onclick = () => {
      const full = article.classList.toggle("full");
      fit.setAttribute("aria-pressed", String(full));
      article.scrollIntoView();
    };
    for (const a of links.values()) {
      if (a.dataset.go === id) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    const pin = pins.find(p => p.link.dataset.go === id);
    here.toggleAttribute("hidden", !pin);
    if (pin) {
      here.setAttribute("cx", pin.x);
      here.setAttribute("cy", pin.y);
    }
    choices.replaceChildren();
    // Wait for the current pair before warming just the next two files.
    const current = article;
    Promise.all([...article.querySelectorAll("img")].map(img => img.decode().catch(() => {}))).then(() => {
      if (article !== current) return;
      for (const file of next) {
        const img = new Image();
        img.fetchPriority = "low";
        img.src = root + "media/same-spot/" + file;
      }
    });
  }

  function panel(item) {
    // Same-origin, escaped build output. Templates do not request pictures.
    const tpl = document.createElement("template");
    tpl.innerHTML = item.panel;
    return tpl.content.firstElementChild;
  }
  async function go(id, mode = "push") {
    const ticket = ++serial;
    const local = mode === "near";
    if (!links.has(id)) return;
    try {
      deck ??= load(main.dataset.src);
      if (local) atlas ??= load(root + "assets/data/same_spot.near.json");
      const [data, small] = await Promise.all([deck, local ? atlas : null]);
      if (ticket !== serial) return;
      const item = data[id], view = panel(item);
      if (local) {
        for (const img of view.querySelectorAll("img")) {
          img.src = "data:image/webp;base64," + small[img.dataset.file];
        }
      }
      const next = data[view.querySelector(".next")?.dataset.go];
      const warm = !local && next ? [...panel(next).querySelectorAll("img")].map(img => img.dataset.file) : [];
      if (mode === "push") {
        const target = new URL(item.url);
        history.pushState({ spot: id }, "", target.origin === location.origin ? target.href : links.get(id).href);
      }
      article.replaceWith(view);
      article = view;
      document.title = item.title;
      const cite = document.querySelector("footer [data-cite]");
      if (cite && item.cite) cite.outerHTML = item.cite;
      prepare(item.url, warm);
      status.textContent = privacy;
      window.scrollTo(0, 0);
      article.focus({ preventScroll: true });
      if (local) article.querySelector(".notice").textContent = zh ? "最近的地点 · 小图" : "Nearest spot · compact view";
    } catch {
      if (ticket !== serial) return;
      deck = null;
      if (local) {
        atlas = null;
        status.textContent = zh ? "小图加载失败，请重试。" : "Couldn’t load the pictures. Try again.";
      } else location.assign(links.get(id).href);
    }
  }

  main.addEventListener("click", e => {
    if (e.target.closest(".mini")) {
      e.preventDefault();
      const map = main.querySelector("#spots");
      map.focus({ preventScroll: true });
      map.scrollIntoView();
      return;
    }
    const a = e.target.closest("a[data-go]");
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    go(a.dataset.go);
  });
  history.replaceState({ spot: article.dataset.id }, "");
  addEventListener("popstate", e => {
    const id = e.state?.spot;
    if (id && id !== article.dataset.id) go(id, "back");
  });
  chart.onclick = event => {
    const matrix = chart.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const group = neighbors(pins, p.x, p.y, 19 / matrix.a);
    if (group.length === 1) return go(group[0].link.dataset.go);
    choices.replaceChildren(...group.map(pin => pin.link.cloneNode(true)));
    choices.scrollTop = 0;
    if (group.length) choices.scrollIntoView({ block: "nearest" });
  };

  near.hidden = !pins.length;
  near.onclick = () => {
    const ticket = ++serial;
    const fail = () => {
      if (ticket === serial) status.textContent = zh ? "未能定位，可以直接点地图。" : "Location unavailable. Pick a spot on the map.";
    };
    if (!navigator.geolocation) return fail();
    status.textContent = zh ? "正在查找最近的地点…" : "Finding the nearest spot…";
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (ticket !== serial) return;
      const pin = nearest(pins, coords.latitude, coords.longitude);
      go(pin.link.dataset.go, "near");
    }, fail, { timeout: 10000, maximumAge: 30000 });
  };
  prepare(document.querySelector('[rel="canonical"]').href, main.dataset.next.split(",").filter(Boolean));
}

if (typeof document !== "undefined") document.querySelectorAll('[data-amb="same_spot"]').forEach(init);
