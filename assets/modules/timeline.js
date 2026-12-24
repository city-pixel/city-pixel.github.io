const PAGE = 6;
const onTrail = picture => picture.tour === "boston-freedom-trail";

export function decade(year) {
  return Math.floor(year / 10) * 10;
}

export function decadeLabel(d, zh, template = "{year}s") {
  if (!zh) return template.replace("{year}", d);
  return d % 100 ? (Math.floor(d / 100) + 1) + "世纪" + d % 100 + "年代" : d + "年代";
}

export function forPlace({pictures, events}, place) {
  const seen = new Set();
  // Filter before deduplication so a shared photograph keeps the right story.
  const rows = pictures.filter(p => {
    if ((place && p.place !== place) || seen.has(p.thumb)) return false;
    seen.add(p.thumb);
    return true;
  });
  return {
    pictures: rows.sort((a, b) => a.year - b.year),
    events: events.filter(e => !place || e.place_id === place),
  };
}

export function stage(data, year, place, page = 0) {
  const sameDecade = item => decade(item.year) === decade(year);
  const rows = place ? data.pictures : data.pictures.filter(sameDecade);
  // When a decade overflows, give the less featured walks the first slots.
  // Each page stays chronological, and place views always keep strict order.
  if (!place && rows.length > PAGE) rows.sort((a, b) => onTrail(a) - onTrail(b));
  const start = page * PAGE;
  return {
    pictures: rows.slice(start, start + PAGE).sort((a, b) => a.year - b.year),
    events: data.events.filter(sameDecade),
    back: start > 0,
    more: start + PAGE < rows.length,
  };
}

export function scrub(year, key, min, max, vertical = false) {
  const years = {
    ArrowRight: year + 1, ArrowLeft: year - 1,
    ArrowDown: year + (vertical ? 1 : -1), ArrowUp: year + (vertical ? -1 : 1),
    PageUp: year + 10, PageDown: year - 10, Home: min, End: max,
  };
  return Object.hasOwn(years, key) ? Math.max(min, Math.min(max, years[key])) : null;
}

export function initialGuess(first, last, answer) {
  const middle = Math.floor((first + last) / 2);
  return middle === answer ? middle + 1 : middle;
}

export function pickQuestion(pictures, random) {
  const trail = pictures.filter(onTrail);
  if (trail.length === pictures.length || trail.length <= pictures.length / 4) {
    return pictures[Math.floor(random * pictures.length)];
  }
  // Keep all pictures available but cap the trail's share of random draws.
  if (random < .25) return trail[Math.floor(random * 4 * trail.length)];
  const other = pictures.filter(p => !onTrail(p));
  return other[Math.floor((random - .25) / .75 * other.length)];
}

// Only these fields go into the live DOM while guessing. Even the file name,
// caption, licence or stop slug can give away the date.
export function clue(picture, fallback) {
  const mask = text => text.replace(/\d{4}/g, "…");
  return {
    thumb: picture.thumb.replace(/\d/g, n => "%" + n.charCodeAt(0).toString(16)),
    caption: mask(picture.caption).replace(/^[\s….,-]+$/, "") || fallback,
    credit: mask(picture.credit),
    kind: mask(picture.kind),
  };
}

// Invert the time coordinate of cubic-bezier(.2,.7,.2,1).
export function rolledYear(start, end, progress) {
  if (progress >= 1) return end;
  const curve = (t, a, b) => 3 * (1 - t) * t * ((1 - t) * a + t * b) + t ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 12; ++i) {
    const t = (lo + hi) / 2;
    if (curve(t, .2, .2) < progress) lo = t;
    else hi = t;
  }
  return Math.round(start + (end - start) * curve(lo, .7, 1));
}

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

function button(text, action) {
  const control = element("button", text);
  control.type = "button";
  control.onclick = action;
  return control;
}

function link(text, href) {
  const a = element("a", text);
  a.href = href;
  return a;
}

function figure(picture, root, aroot, placeLink = "") {
  const figure = element("figure");
  const image = element("img");
  image.src = aroot + picture.thumb;
  image.alt = picture.caption;
  image.dataset.kind = picture.kind;
  if (picture.head) image.style.setProperty("--head", picture.head);
  if (picture.whole) image.dataset.whole = picture.whole;
  const caption = element("figcaption");
  if (picture.href) {
    const story = link("", root + picture.href);
    story.append(image);
    figure.append(story);
    caption.append(element("b", picture.stamp || picture.year), " ", picture.caption, " ");
  } else {
    figure.append(image);
  }
  caption.append(element("small", picture.credit, "credit"));
  if (placeLink) caption.append(link(placeLink, "?place=" + encodeURIComponent(picture.place)));
  figure.append(caption);
  return figure;
}

function markAxis(axis, rows, first, last) {
  const counts = new Map();
  for (const row of rows) {
    const mark = element("span", "", row.line ? "tl-event" : "tl-point");
    mark.style.insetInlineStart = (row.year - first) / (last - first) * 100 + "%";
    if (!row.line) {
      const depth = counts.get(row.year) || 0;
      mark.style.insetBlockStart = -Math.min(depth, 4) * 4 + "px";
      counts.set(row.year, depth + 1);
    }
    axis.append(mark);
  }
  axis.append(element("span", first, "tl-start"), element("span", last, "tl-end"));
}

function roll(output, from, to, done) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    output.textContent = to;
    return done();
  }
  const start = performance.now();
  function frame(now) {
    if (!output.isConnected) return;
    const progress = Math.max(0, now - start) / 600;
    output.textContent = rolledYear(from, to, progress);
    if (progress < 1) requestAnimationFrame(frame);
    else done();
  }
  frame(start);
}

function mount(container, payload, root, aroot) {
  const {strings: s, today} = payload;
  const place = new URLSearchParams(location.search).get("place");
  const data = forPlace(payload, place);
  const eligible = data.pictures.filter(p => p.exact);
  const rows = [...data.pictures, ...data.events];
  if (!rows.length) {
    container.replaceChildren(element("p", s.empty));
    if (place) container.append(link(s.all, location.pathname));
    return;
  }
  const first = Math.min(...rows.map(item => item.year), today - 1);
  const vertical = matchMedia("(max-width: 0px)");   // R328: horizontal on phones too (a sticky scrubber under the bar)
  const periods = [...new Set(rows.map(item => decade(item.year)))].sort((a, b) => a - b);
  const repeated = new Set();
  const places = new Set();
  for (const picture of data.pictures) {
    if (places.has(picture.place)) repeated.add(picture.place);
    places.add(picture.place);
  }

  const tools = element("div", "", "tl-tools");
  const layout = element("div", "", "tl-layout");
  const rail = element("div", "", "tl-rail");
  const axis = element("div", "", "tl-axis");
  axis.setAttribute("aria-hidden", "true");
  const slider = element("input");
  slider.type = "range";
  slider.step = 1;
  const value = element("b", "", "tl-year");
  value.setAttribute("aria-hidden", "true");
  const orient = () => slider.setAttribute("aria-orientation", vertical.matches ? "vertical" : "horizontal");
  orient();
  vertical.addEventListener("change", orient);
  rail.append(axis, slider);
  const panel = element("div", "", "tl-panel");
  layout.append(rail, panel);
  // R328: open on a Boston decade the page names (data-start, or ?year=), not on the oldest picture
  const asked = +(new URLSearchParams(location.search).get("year") || container.dataset.start || 0);
  let year = asked >= first && asked <= today && !place ? asked : (data.pictures[0]?.year ?? first);
  const openingYear = year;
  let page = 0;
  let question = null;

  function setYear(next) {
    year = next;
    slider.value = question ? year - first : year;
    slider.setAttribute("aria-valuetext", year);
    value.textContent = year;
  }

  function move(next) {
    const previous = decade(year);
    setYear(next);
    if (question) return;
    if (place) {
      const index = data.pictures.findIndex(p => p.year >= year);
      page = Math.floor(Math.max(0, index < 0 ? data.pictures.length - 1 : index) / PAGE);
    } else if (previous === decade(year)) {
      return;
    } else {
      page = 0;
    }
    renderStage();
  }
  slider.oninput = () => move(slider.valueAsNumber + (question ? first : 0));
  slider.onkeydown = event => {
    if (event.key === "Enter" && question) {
      event.preventDefault();
      reveal();
      return;
    }
    const next = scrub(year, event.key, first, today, vertical.matches);
    if (next == null) return;
    event.preventDefault();
    move(next);
  };

  function renderStage() {
    const view = stage(data, year, place, page);
    const zh = document.documentElement?.lang?.startsWith("zh");
    const heading = element("h2", place ? s.place : decadeLabel(decade(year), zh, s.decade));
    heading.setAttribute("aria-live", "polite");
    const nav = element("div", "", "tl-nav");
    const earlier = periods.filter(d => d < decade(year)).at(-1);
    const later = periods.find(d => d > decade(year));
    function jump(label, target) {
      if (target == null) return;
      nav.append(button(label, () => {
        move(Math.max(first, target));
        slider.focus();
      }));
    }
    jump(s.earlier, earlier);
    nav.append(heading);
    jump(s.later, later);
    panel.replaceChildren(nav);
    const grid = element("div", "", "tl-grid");
    for (const p of view.pictures) {
      grid.append(figure(p, root, aroot, !place && repeated.has(p.place) ? s.place : ""));
    }
    panel.append(grid);
    for (const event of view.events) {
      const text = [event.year, event.place, event.line].filter(Boolean).join(" · ");
      panel.append(link(text, root + event.href));
    }
    if (!view.pictures.length && !view.events.length) panel.append(element("p", s.empty));
    function changePage(delta) {
      page += delta;
      if (place) setYear(data.pictures[page * PAGE].year);
      renderStage();
      panel.querySelector(".tl-grid a").focus();
    }
    if (view.back) panel.append(button(s.back, () => changePage(-1)));
    if (view.more) panel.append(button(s.more, () => changePage(1)));
  }

  function browse() {
    question = null;
    slider.disabled = false;
    slider.min = first;
    slider.max = today;
    slider.setAttribute("aria-label", s.year);
    axis.replaceChildren();
    markAxis(axis, rows, first, today);
    tools.replaceChildren(value, element("span", s.hint));
    if (place) tools.append(link(s.all, location.pathname));
    if (eligible.length) tools.append(button(s.guess, () => guess(true)));
    setYear(year);
    renderStage();
  }

  function guess(focus) {
    const choices = eligible.filter(p => p !== question);
    question = pickQuestion(choices, Math.random());
    axis.replaceChildren();
    tools.replaceChildren(value, element("span", s.guess), button(s.timeline, () => {
      page = 0;
      year = openingYear;
      browse();
      slider.focus();
    }));
    // Relative bounds keep a picture at either end from disclosing its year.
    slider.disabled = false;
    slider.min = 0;
    slider.max = today - first;
    slider.setAttribute("aria-label", s.guess);
    setYear(initialGuess(first, today, question.year));
    panel.replaceChildren(figure(clue(question, s.picture), root, aroot), button(s.submit, reveal));
    if (focus) slider.focus();
  }

  function reveal() {
    slider.disabled = true;
    const answer = element("div", "", "tl-answer");
    const counter = element("b", year, "tl-year");
    counter.setAttribute("aria-hidden", "true");
    const story = link(s.story, root + question.href);
    story.setAttribute("aria-label", question.year + " · " + s.story);
    answer.append(element("span", s.yourGuess + " " + year), counter, story);
    const image = panel.querySelector("figure");
    panel.replaceChildren(image, answer);
    if (eligible.length > 1) panel.append(button(s.again, () => guess(true)));
    story.focus();
    roll(counter, year, question.year, () => image.replaceWith(figure(question, root, aroot)));
  }

  if (container.dataset.mode === "guess-year" && eligible.length) guess(false);
  else browse();
  container.replaceChildren(tools, layout);
}

async function enhance(container) {
  const {src, root} = container.dataset;
  if (!/^(?:\.\.\/)*$/.test(root)) return;
  if (!/^(?:\.\.\/)*assets\/data\/timeline\.(?:en|zh-Hans)\.json$/.test(src)) return;
  try {
    const response = await fetch(src, {mode: "same-origin", redirect: "error"});
    if (!response.ok) throw new Error("Timeline data unavailable");
    mount(container, await response.json(), root, src.split("assets/")[0]);
  } catch {
    // A direct guess-year embed keeps the same server-rendered list in noscript.
    const fallback = container.querySelector("noscript");
    if (fallback) fallback.replaceWith(document.createRange().createContextualFragment(fallback.textContent));
  }
}

if (typeof document !== "undefined") {
  const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      enhance(entry.target);
    }
  }, {rootMargin: "600px"});
  document.querySelectorAll('[data-amb="timeline"]').forEach(node => {
    if (node.dataset.start || !observer) enhance(node);
    else observer.observe(node);
  });
}
