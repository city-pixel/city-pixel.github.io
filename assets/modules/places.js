// Only remember the previous cover. The location belongs to this page instance.
export function choose(covers, last, random = Math.random) {
  const other = covers.filter(id => id !== last);
  return other.length ? other[Math.floor(random() * other.length)] : covers[0];
}

export function meters(a, b) {
  const rad = Math.PI / 180;
  const d = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) *
    Math.sin((b.lon - a.lon) * rad / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, d)));
}

export function matches(places, kind, wish, origin, order = []) {
  const today = wish && new Date().toLocaleDateString("sv-SE", {timeZone: "America/New_York"});
  const found = places.filter(p => (!kind || p.kind === kind) &&
    (!wish || (p.wishes.includes(wish) && (!p.ends?.[wish] || today < p.ends[wish]))));
  if (!origin && order.length) {
    const rank = new Map(order.map((id, index) => [id, index]));
    found.sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
  }
  if (!origin) return found;
  return found.map(p => ({...p, distance: meters(origin, p)})).sort((a, b) => a.distance - b.distance);
}

// Feet and miles in English, as on the map; meters and kilometers in Chinese.
export function away(m, zh) {
  if (zh) return m >= 1000 ? (m / 1000).toFixed(1) + " 公里" : Math.round(m / 10) * 10 + " 米";
  const ft = m * 3.28084;
  return ft >= 1000 ? (ft / 5280).toFixed(1) + " mi" : Math.round(ft / 50) * 50 + " ft";
}

function init(page) {
  const find = s => page.querySelector(s);
  const zh = document.documentElement.lang.startsWith("zh");
  const say = (en, cn) => zh ? cn : en;
  const cover = find(".pl-cover");
  const covers = [...cover.querySelectorAll("template[data-cover]")];
  const key = "amb-places-cover";
  let last;
  try { last = localStorage.getItem(key); } catch {}
  const id = choose(covers.map(t => t.dataset.cover), last);
  const pick = covers.find(t => t.dataset.cover === id);
  if (pick) {
    cover.replaceChildren(pick.content);
    try { localStorage.setItem(key, id); } catch {}
  }

  // Native lazy loading can fetch several screens ahead on a fast connection.
  const show = frame => {
    const t = frame.querySelector("template");
    if (t) frame.replaceChildren(t.content);
  };
  const images = page.querySelectorAll(".pl-frame, .pl-view");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        show(entry.target);
        observer.unobserve(entry.target);
      }
    }, {rootMargin:"140px 0px"});
    images.forEach(frame => observer.observe(frame));
  } else images.forEach(show);

  const places = [...page.querySelectorAll("[data-place]")].map(node => {
    const d = node.dataset;
    return {node, id:d.place, home:node.parentNode, kind:d.kind, wishes:(d.wishes || "").split(" "), ends:JSON.parse(d.wishEnds || "{}"), lat:+d.lat, lon:+d.lon};
  });
  const areas = find(".pl-areas");
  const results = find(".pl-results");
  const jump = find(".pl-jump");
  const kind = find("select");
  const near = find(".pl-near");
  const status = find('[role="status"]');
  const wishes = [...page.querySelectorAll("[data-wish]")];
  let chosen = null, origin = null, locating = null;

  function update() {
    const active = !!(kind.value || chosen || origin);
    const order = chosen?.dataset.order;
    const found = active ? matches(places, kind.value, chosen?.dataset.wish, origin, order ? order.split(" ") : []) : [];
    const note = [];
    if (locating) note.push(say("Finding your location…", "正在定位……"));
    if (active) {
      note.push(found.length ? say(found.length === 1 ? "1 place." : found.length + " places.", "共 " + found.length + " 处。") :
        say("No matches. Try another kind or clear the wish.", "没有符合这两个条件的地点。换个类型，或取消刚才的选择。"));
      if (found.length && chosen) note.push(chosen.dataset.note);
      if (origin) note.push(say("Approximate straight-line distances.", "距离为直线估算。"));
    }
    status.textContent = note.join(zh ? "" : " ");
    wishes.forEach(button => button.setAttribute("aria-pressed", String(button === chosen)));
    near.setAttribute("aria-pressed", String(!!(origin || locating)));
    jump.open = false;
    kind.classList.toggle("pl-selected", !!kind.value);
    areas.hidden = active;
    results.hidden = !active;
    // Move the actual links. Reuse decoded pictures, and preserve open disclosures.
    if (active) {
      results.replaceChildren(...found.map(({node, distance}) => {
        const label = node.querySelector(".pl-local span");
        label.textContent = origin ? " · " + away(distance, zh) : "";
        return node;
      }));
    } else if (results.childElementCount || places.some(p => p.node.parentNode !== p.home)) {
      for (const {node, home} of places) home.appendChild(node);
    }
  }

  window.addEventListener("pageshow", () => { if (chosen) update(); });
  document.addEventListener("visibilitychange", () => { if (chosen && !document.hidden) update(); });
  kind.addEventListener("change", update);
  wishes.forEach(button => button.addEventListener("click", () => {
    chosen = chosen === button ? null : button;
    update();
  }));
  jump.addEventListener("click", e => {
    const link = e.target.closest("a");
    if (!link) return;
    e.preventDefault();
    chosen = origin = locating = null;
    kind.value = "";
    jump.open = false;
    update();
    const target = find(link.hash);
    target.focus({preventScroll:true});
    target.scrollIntoView();
  });
  jump.addEventListener("keydown", e => {
    if (e.key === "Escape" && jump.open) {
      jump.open = false;
      jump.querySelector("summary").focus();
    }
  });

  near.addEventListener("click", () => {
    if (origin || locating) {
      origin = null;
      locating = null;
      update();
      return;
    }
    const request = {};
    locating = request;
    const fail = () => {
      if (locating !== request) return;
      locating = null;
      update();
      status.textContent = say("Location unavailable. Choose a neighborhood or try again.",
        "暂时无法定位。可以直接选街区，或再试一次。");
    };
    update();
    try {
      navigator.geolocation.getCurrentPosition(({coords}) => {
        if (locating !== request) return;
        locating = null;
        origin = {lat:coords.latitude, lon:coords.longitude};
        update();
      }, fail, {timeout:10000, maximumAge:60000});
    } catch { fail(); }
  });
  near.hidden = kind.hidden = find(".pl-wishes").hidden = false;
  if (kind.value) update();
}

if (typeof document !== "undefined") document.querySelectorAll('[data-amb="places"]').forEach(init);
