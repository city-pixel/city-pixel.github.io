// Sections stay in reading order. Only their figures move into the sticky column.
export function activeSection(rects, height, inset = 0) {
  const line = inset + (height - inset) * 0.45;
  const next = rects.findIndex(r => r.top + r.height / 2 > line);
  return next < 0 ? rects.length - 1 : Math.max(0, next - 1);
}

// The figure on screen is the latest one at or before the moment. -1 means none yet;
// init() puts a copy of the page's opening picture there, so the stage is never blank.
export function figureIndex(figures, index) {
  while (index >= 0 && !figures[index]) index--;
  return index;
}

export function activeCue(starts, seconds) {
  return starts.findLastIndex(t => t <= seconds);
}

export function motion(reduced) {
  return reduced ? { fade: false, scroll: "instant" } : { fade: true, scroll: "smooth" };
}

export function followDistance(rect, top, bottom, sinceScroll) {
  if (sinceScroll < 3000 || bottom <= top) return 0;
  if (rect.top >= top && rect.bottom <= bottom) return 0;
  // Align the start of a tall paragraph. Otherwise center it in the reading area.
  return rect.top - top - Math.max(0, (bottom - top - rect.height) / 2);
}

// The opening picture lives in the page's header and scrolls away. Its copy holds the
// stage until the story's first own picture (Dec 20, 2026: the stage went blank on play).
export function openingFigure(doc) {
  const hero = doc.querySelector(".stop-hero img.hero-bg");
  if (!hero) return null;
  const figure = doc.createElement("figure");
  figure.className = "ss-opening";
  figure.dataset.fit = getComputedStyle(hero).objectFit === "contain" ? "contain" : "cover";
  const img = hero.cloneNode(false);
  img.removeAttribute("class");
  img.removeAttribute("id");
  img.alt = "";                          // already described in the header
  figure.append(img);
  const credit = doc.querySelector(".hero-cr .cr");
  if (credit) {
    const caption = doc.createElement("figcaption"), by = credit.cloneNode(true);
    by.className = "cr credit";
    caption.append(by);
    figure.append(caption);
  }
  return figure;
}

const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)");

function init(article) {
  const rail = article.querySelector(".ss-rail");
  const audio = rail.querySelector("audio");
  const sections = [...article.querySelectorAll(".ss-moments > section[data-moment]")]
    .flatMap(section => section.firstElementChild?.classList.contains("ss-beat")
      ? [...section.children] : [section]);
  const figures = sections.map(s => s.querySelector(":scope > figure"));
  const opening = figures[0] ? null : openingFigure(document);
  if (opening) figures[0] = opening;
  const deck = document.createElement("div");
  deck.className = "ss-deck";
  article.classList.add("ss-ready");
  const captions = article.querySelectorAll(".ss-caption, .credit");
  function captionFocus() {
    for (const part of captions) {
      if (part.scrollHeight > part.clientHeight) part.tabIndex = 0;
      else part.removeAttribute("tabindex");
    }
  }
  window.addEventListener("resize", captionFocus);

  const timed = [...article.querySelectorAll("p[data-t]")];
  const starts = timed.map(p => Number(p.dataset.t));
  const owners = timed.map(p => sections.indexOf(p.closest(".ss-beat, section[data-moment]")));
  const phone = window.matchMedia("(width < 900px)");
  let current = null, spoken = null, frame = 0;
  let lastScroll = -Infinity, following = 0;

  // Chinese phone readers keep pictures inline. Move the same figures on
  // resize so playback, captions and keyboard focus have a single owner.
  function layout() {
    current = null;
    if (phone.matches && article.lang === "zh-Hans") {
      figures.forEach((figure, i) => {
        if (!figure) return;
        figure.inert = false;
        if (figure === opening) { figure.remove(); return; }  // inline, the header already shows it
        sections[i].prepend(figure);
      });
      deck.remove();
    } else {
      deck.append(...figures.filter(Boolean));
      if (deck.childElementCount) rail.prepend(deck);
    }
    read();
    if (audio && !audio.paused) sync();
    captionFocus();
  }

  function show(index) {
    if (!deck.isConnected) return;
    index = figureIndex(figures, index);
    if (index === current) return;
    current = index;
    sections.forEach((section, i) => {
      section.toggleAttribute("data-active", i === index);
      if (figures[i]) figures[i].inert = i !== index;
    });
  }

  function read() {
    frame = 0;
    if (!deck.isConnected || (audio && !audio.paused && timed.length)) return;
    const inset = phone.matches ? Math.max(0, rail.getBoundingClientRect().bottom) : 0;
    show(activeSection(sections.map(s => s.getBoundingClientRect()), innerHeight, inset));
  }

  function scheduleRead() {
    if (!frame) frame = requestAnimationFrame(read);
  }

  function sync() {
    if (audio.paused || !timed.length) return;
    const i = Math.max(0, activeCue(starts, audio.currentTime));
    show(owners[i]);
    const paragraph = timed[i];
    if (spoken !== paragraph) {
      spoken?.removeAttribute("aria-current");
      spoken = paragraph;
      paragraph.setAttribute("aria-current", "true");
    }
    if (following || !paragraph.getClientRects().length || !beingRead()) return;
    const top = phone.matches ? rail.getBoundingClientRect().bottom + 24 : 96;
    const delta = followDistance(paragraph.getBoundingClientRect(), top, innerHeight - 24,
                                 performance.now() - lastScroll);
    if (Math.abs(delta) > 1) {
      // A clamped scroll may send no scrollend. Expire the guard even then.
      following = setTimeout(stopFollowing, 1000);
      window.scrollBy({ top: delta, behavior: motion(reduce.matches).scroll });
    }
  }

  // Under an article (reading.py) the dialogue is folded, and Listen sits at the top of the page. The page
  // follows the voices only while the dialogue is open and on the screen, never away from the article.
  function beingRead() {
    if (!article.closest("details")) return true;
    if (article.closest("details:not([open])")) return false;
    const box = article.getBoundingClientRect();
    return box.top < innerHeight * .75 && box.bottom > innerHeight * .25;
  }

  function stopFollowing() {
    clearTimeout(following);
    following = 0;
  }

  function manualScroll() {
    stopFollowing();
    lastScroll = performance.now();
  }

  window.addEventListener("scroll", () => {
    if (!following) lastScroll = performance.now();
    scheduleRead();
  }, { passive: true });
  window.addEventListener("resize", scheduleRead);
  if (audio && timed.length) {
    // User input can interrupt a smooth scroll. Its subsequent momentum also
    // counts toward the three seconds of uninterrupted manual reading.
    window.addEventListener("wheel", manualScroll, { passive: true });
    window.addEventListener("touchmove", manualScroll, { passive: true });
    window.addEventListener("keydown", event => {
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)
          && event.target !== audio) manualScroll();
    });
    window.addEventListener("scrollend", stopFollowing);
    audio.addEventListener("play", sync);
    audio.addEventListener("timeupdate", sync);
    audio.addEventListener("seeked", sync);
    audio.addEventListener("pause", () => {
      spoken?.removeAttribute("aria-current");
      spoken = null;
      stopFollowing();
      scheduleRead();
    });
  }
  article.closest("details")?.addEventListener("toggle", () => { captionFocus(); scheduleRead(); if (audio) sync(); });
  phone.addEventListener("change", layout);
  layout();
  const applyMotion = () => article.classList.toggle("ss-fade", motion(reduce.matches).fade);
  reduce.addEventListener("change", applyMotion);
  applyMotion();
}

if (typeof document !== "undefined") {
  const stages = document.querySelectorAll('[data-amb="story_stage"]');
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        init(entry.target);
      }
    }, { rootMargin: "600px" });
    stages.forEach(stage => observer.observe(stage));
  } else {
    stages.forEach(init);
  }
}
