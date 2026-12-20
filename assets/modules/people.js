// Draw the segment to the next place as its heading comes into view.
export function progress(tops, start, finish, whole = false) {
  const lengths = tops.slice(1).map(y => Math.max(0, Math.min(1, (start - y) / (start - finish))));
  const active = lengths.filter(n => n >= 0.5).length;
  return { lengths: whole ? lengths.fill(1) : lengths, active };
}

function follow(page) {
  const map = page.querySelector(".pp-map");
  if (!map) return;
  const sections = [...page.querySelectorAll(".pp-stop")];
  const links = map.querySelectorAll(".pp-years a");
  const lines = map.querySelectorAll(".pp-route path");
  const pins = map.querySelectorAll(".pp-pin");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const desktop = matchMedia("(min-width: 56.25rem)");
  let queued = false, sticky = false;
  function measure() {
    const height = map.offsetHeight;
    // Let a tall map scroll away at large text sizes. Leave its full route visible.
    const fits = height < innerHeight * (desktop.matches ? .8 : .33);
    map.classList.toggle("pp-sticky", fits);
    sticky = getComputedStyle(map).position === "sticky";
    page.style.setProperty("--pp-map-height", sticky && !desktop.matches ? height + "px" : "0px");
    schedule();
  }
  function draw() {
    queued = false;
    const { lengths, active } = progress(sections.map(s => s.getBoundingClientRect().top),
      innerHeight * .82, innerHeight * .38, reduced.matches || !sticky);
    lines.forEach((line, i) => {
      line.style.strokeDashoffset = String(1 - lengths[i]);
    });
    links.forEach((link, i) => {
      if (i === active) link.setAttribute("aria-current", "step");
      else link.removeAttribute("aria-current");
      pins[i].classList.toggle("pp-current", i === active);
    });
  }
  function schedule() {
    if (!queued) requestAnimationFrame(draw);
    queued = true;
  }
  measure();
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", measure);
  reduced.addEventListener("change", schedule);
  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(measure);
    observer.observe(page);
    observer.observe(map);
  }
}

if (typeof document !== "undefined") {
  const pages = document.querySelectorAll('article[data-amb="people"]');
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          observer.unobserve(entry.target);
          follow(entry.target);
        }
      }
    }, { rootMargin: "600px" });
    pages.forEach(page => observer.observe(page));
  } else pages.forEach(follow);
}

// All text and links live in the document. Index once, including nicknames and secondary locations.
export function normalize(value) {
  return value.normalize("NFD").toLowerCase().replace(/[\u0300-\u036f.'’]/g, "");
}

export function filterDirectory(form) {
  const page = form.parentElement;
  const groups = [...page.querySelectorAll("[data-group]")].map(section => ({
    section,
    jump: section.id && page.querySelector('a[href="#' + section.id + '"]'),
    rows: [...section.querySelectorAll("[data-walk]")].map(node => ({
      node, areas: node.dataset.area.split("|"),
      text: normalize([node.textContent, ...Object.values(node.dataset)].join(" "))
    }))
  }));
  const { q, walk, area, era } = form.elements;
  const output = form.querySelector("output");
  const browse = page.querySelector("#browse");
  const skip = page.querySelector('a[href="#browse"]');
  const hits = form.querySelector(".pp-hits");
  const prizes = [...page.querySelectorAll("[data-prize]")].map(link => ({
    link, text: normalize(["Nobel", link.parentElement.textContent,
      link.closest("ul, p").previousElementSibling.textContent].join(" "))
  }));
  function update() {
    const words = normalize(q.value.trim()).split(/\s+/);
    let total = 0, other = 0;
    for (const { section, jump, rows } of groups) {
      let count = 0;
      for (const { node, areas, text } of rows) {
        const show = (!walk.value || walk.value === node.dataset.walk || walk.value === node.dataset.also)
          && (!era.value || era.value === node.dataset.era)
          && (!area.value || areas.includes(area.value))
          && words.every(word => text.includes(word));
        if (node.hidden === show) node.hidden = !show;
        if (show) count++;
      }
      section.hidden = count === 0;
      if (section.tagName === "DETAILS" && count && (q.value || walk.value || area.value || era.value)) {
        section.open = true;
      }
      if (jump) {
        jump.hidden = !count;
        other += count;
      }
      total += count;
    }
    if (browse) browse.hidden = skip.hidden = !other;
    const matches = q.value.trim() ? prizes.filter(({ text }) => words.every(word => text.includes(word))) : [];
    hits.hidden = !matches.length;
    hits.replaceChildren();
    for (const { link } of matches) {
      const jump = form.ownerDocument.createElement("a");
      jump.href = "#" + link.id;
      jump.textContent = link.textContent;
      hits.append(jump);
    }
    output.textContent = total ? total + (total === 1 ? " entry" : " entries") + " in the stories"
      : matches.length ? "In Nobel laureates" : "No matches in the stories. Clear the filters to see everyone.";
  }
  form.addEventListener("input", update);
  form.addEventListener("submit", event => event.preventDefault());
  form.addEventListener("reset", () => queueMicrotask(update));
  prizes.forEach(({ link }, i) => { link.id = "laureate-" + i; });
  function reveal() {
    const target = page.querySelector(":target");
    const group = target?.closest("details[data-group]");
    if (group) group.open = true;
  }
  if (typeof window !== "undefined") {
    window.addEventListener("hashchange", reveal);
    window.addEventListener("pageshow", update);   // Back restores what was typed after this script has run
    reveal();
  }
  update();
  form.hidden = false;
}

if (typeof document !== "undefined") {
  document.querySelectorAll(".pp-filter").forEach(filterDirectory);
}
