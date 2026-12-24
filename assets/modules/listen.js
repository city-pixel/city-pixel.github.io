// Boston on the radio. The manifest contains precomputed picture cuts in seconds.
const trail = "boston-freedom-trail";

export function forMood(tracks, mood) {
  return tracks.filter(track => mood === "all" || track.tags.includes(mood));
}

export function shuffle(tracks, random = Math.random, previous = null) {
  const groups = new Map();
  for (const track of tracks) {
    if (!groups.has(track.tour)) groups.set(track.tour, []);
    groups.get(track.tour).push(track);
  }
  const pick = items => items.splice(Math.floor(random() * items.length), 1)[0];
  const other = [...groups.keys()].filter(id => id !== trail);
  const count = id => groups.get(id).length;
  const total = other.reduce((sum, id) => sum + count(id), 0);
  const largest = Math.max(0, ...other.map(count));
  // Every Trail story needs three others, and a dominant tour needs separators.
  // With r stories outside the two, at most r Trail stories can fit both rules.
  const limit = Math.min(Math.floor(total / 3), total - largest);
  if (groups.has(trail)) {
    while (count(trail) > limit) pick(groups.get(trail));
  }
  let left = total + (groups.get(trail)?.length || 0);
  for (const id of other) {
    const max = left - count(id) + (id === previous ? 0 : 1);
    while (count(id) > max) {
      pick(groups.get(id));
      left--;
    }
  }

  const order = [];
  while (left) {
    const choices = [...groups.keys()].filter(id => count(id) && id !== previous);
    if (!choices.length) break;
    // An odd-length tail with a bare majority has only one legal first tour.
    const forced = choices.find(id => count(id) * 2 > left);
    const regular = choices.filter(id => id !== trail);
    const id = forced || pick(regular.length && order.length < 3 ? regular : choices);
    order.push(pick(groups.get(id)));
    previous = id;
    left--;
  }
  return order;
}

export function pictureAt(pictures, time) {
  let index = -1;
  for (const pic of pictures) {
    if (pic.t == null || pic.t > time) break;
    index++;
  }
  return index;
}

export function shortcut(event) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key === "ArrowRight") return "skip";
  if (event.key === " " && !event.target.matches("[data-mood], [data-skip]")) return "toggle";
}

function show(screen, pic, prefix) {
  if (!pic) {
    screen.replaceChildren();
    return;
  }
  const image = new Image();
  image.alt = pic.caption;
  image.dataset.fit = pic.fit;
  if (pic.head) image.style.setProperty("--head", pic.head);
  if (pic.whole) image.dataset.whole = pic.whole;
  const figure = document.createElement("figure");
  const caption = document.createElement("figcaption");
  caption.tabIndex = 0; // a long caption scrolls; keyboard readers can reach it
  const credit = document.createElement(pic.source ? "a" : "span");
  credit.className = "cr";
  if (pic.source) {
    credit.href = pic.source;
    credit.rel = "noopener";
  }
  credit.textContent = pic.credit;
  caption.append(pic.caption + " ", credit);
  figure.append(image, caption);
  const old = screen.querySelector("figure:not([hidden])");
  screen.replaceChildren(...(old ? [old] : []), figure);
  if (old) {
    old.inert = true;
    // Leave the previous picture in place until the replacement is ready.
    figure.hidden = true;
    image.onload = () => {
      if (screen.lastElementChild !== figure) return;
      figure.hidden = false;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) old.remove();
      else {
        figure.className = "radio-fade";
        figure.addEventListener("animationend", () => old.remove(), {once: true});
      }
    };
  }
  image.onerror = () => {
    if (screen.lastElementChild === figure) screen.replaceChildren();
  };
  image.src = prefix + pic.src;
}

function metadata(track, prefix, actions) {
  if (!navigator.mediaSession || !globalThis.MediaMetadata) return;
  const session = navigator.mediaSession;
  const artwork = track.pictures.slice(0, 1).map(pic => ({
    src: new URL(prefix + pic.src, document.baseURI).href,
  }));
  session.metadata = new MediaMetadata({title: track.title, artist: track.tourTitle, artwork});
  for (const [name, handler] of Object.entries(actions)) {
    try { session.setActionHandler(name, handler); } catch { /* Unsupported transport control. */ }
  }
}

let active;
export function connect(section, tracks) {
  const find = selector => section.querySelector(selector);
  const labels = section.dataset;
  const screen = find(".radio-screen");
  const buttons = find(".radio-buttons");
  const toggle = find("[data-toggle]");
  const next = find("[data-skip]");
  const moods = find(".radio-moods");
  const status = find("[role=status]");
  const chips = section.querySelectorAll("[data-mood]");
  let audio, current, frame, timer;
  let pool = tracks, queue = [], completed = 0, hiddenEnds = 0;

  function update() {
    toggle.textContent = timer || (audio && !audio.paused) ? labels.pause : labels.play;
    next.disabled = !audio || !queue.length;
  }

  function pause() {
    clearTimeout(timer);
    timer = null;
    audio?.pause();
    update();
  }

  function sync() {
    if (!current) return;
    const pictures = current.pictures;
    const index = pictureAt(pictures, audio.currentTime);
    if (index === frame) return;
    frame = index;
    show(screen, pictures[index], labels.aroot);
    const following = pictures[index + 1];
    if (following && following.t != null) {
      const upcoming = new Image();
      upcoming.src = labels.aroot + following.src;
    }
  }

  function failed() {
    pause();
    status.textContent = labels.error;
  }

  function describe(track) {
    find(".radio-now h3").textContent = track.title;
    find(".radio-now span").textContent = track.tourTitle;
    var hook = find(".radio-now .radio-hook");   // R337: the story's own hook, not just a place name
    if (hook) hook.textContent = track.teaser || "";
    find(".radio-now a").href = labels.root + track.url;
  }

  function play() {
    if (timer) pause();
    if (active && active !== pause) active();
    active = pause;
    status.textContent = "";
    if (!audio) {
      audio = new Audio();
      audio.addEventListener("timeupdate", sync);
      audio.addEventListener("seeked", sync);
      audio.addEventListener("play", update);
      audio.addEventListener("pause", update);
      audio.addEventListener("error", failed);
      audio.addEventListener("ended", ended);
    }
    if (!current) {
      if (!queue.length) queue = shuffle(pool);
      if (!queue.length) return;
      current = queue.shift();
      audio.src = labels.aroot + current.audio;
      describe(current);
      frame = undefined;
      sync();
    }
    if (audio.error) audio.load();
    metadata(current, labels.aroot, {play, pause, nexttrack: skip});
    audio.play().catch(error => {
      if (error.name !== "AbortError") failed();
    });
    update();
  }

  function skip() {
    if (!audio || !queue.length) return;
    pause();
    current = null;
    play();
  }

  function ended() {
    completed++;
    current = null;
    update();
    if (document.hidden) hiddenEnds++;
    if (!queue.length) {
      status.textContent = labels.finished;
      return;
    }
    if (hiddenEnds > 1) {
      pause();
      return;
    }
    if (completed === 3) {
      status.textContent = labels.arrival;
      timer = setTimeout(() => {
        timer = null;
        play();
      }, 3500);
      update();
    } else play();
  }

  function togglePlay() {
    if (timer || (audio && !audio.paused)) pause();
    else play();
  }

  for (const chip of chips) {
    const matches = forMood(tracks, chip.dataset.mood);
    chip.disabled = !matches.some(t => t.tour !== trail);
    chip.addEventListener("click", () => {
      if (chip.getAttribute("aria-pressed") === "true") return;
      for (const button of chips) button.setAttribute("aria-pressed", String(button === chip));
      pool = matches;
      if (current && pool.includes(current)) {
        queue = shuffle(pool.filter(t => t !== current), Math.random, current.tour);
        update();
        return;
      }
      const playing = timer || (audio && !audio.paused);
      pause();
      queue = shuffle(pool, Math.random, current?.tour);
      current = null;
      status.textContent = "";
      if (playing && queue.length) play();
      else {
        if (!queue.length) queue = shuffle(pool);
        describe(queue[0]);
        show(screen, queue[0].pictures[0], labels.aroot);
        update();
      }
    });
  }
  if (!tracks.some(t => t.tour !== trail)) return;
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) hiddenEnds = 0;
  });
  toggle.addEventListener("click", togglePlay);
  next.addEventListener("click", skip);
  section.addEventListener("keydown", event => {
    if (event.target.closest("details")) return;
    const action = shortcut(event);
    if (!action) return;
    event.preventDefault();
    if (!event.repeat) (action === "skip" ? skip : togglePlay)();
  });
  buttons.hidden = moods.hidden = false;
}

async function init(section) {
  try {
    const response = await fetch(section.dataset.list, {mode: "same-origin"});
    if (!response.ok) return;
    connect(section, await response.json());
  } catch { /* Story links and the credited opening picture remain usable. */ }
}

if (typeof document !== "undefined") {
  const observer = globalThis.IntersectionObserver && new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      init(entry.target);
    }
  }, {rootMargin: "600px"});
  document.querySelectorAll('[data-amb="listen"]').forEach(section => {
    if (observer) observer.observe(section);
    else init(section);
  });
}
