// R641: Listen at the top of a story plays the recording in the folded dialogue, and links to a line of it open the fold.
export function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

export function reveal(doc, hash) {
  let id = "";
  try { id = decodeURIComponent(hash.slice(1)); } catch { return false; }
  const target = id ? doc.getElementById(id) : null;
  const fold = target?.closest("details.rd-voices");
  if (!fold) return false;
  fold.open = true;
  target.scrollIntoView();
  return true;
}

export function listen(doc, button, audio) {
  const label = button.querySelector("span"), play = label.textContent, pause = button.dataset.pause;
  const time = button.parentElement.querySelector(".rd-time");
  const mini = button.cloneNode(true);
  mini.removeAttribute("data-listen");
  mini.classList.add("rd-mini");
  mini.hidden = true;
  doc.body.append(mini);
  const buttons = [button, mini];
  let seen = true;
  function show() {
    for (const b of buttons) {
      b.classList.toggle("playing", !audio.paused);
      b.querySelector("span").textContent = audio.paused ? play : pause;
    }
    mini.hidden = seen || audio.paused;
  }
  function tick() {
    if (time && audio.duration) time.textContent = clock(audio.currentTime) + " / " + clock(audio.duration);
  }
  for (const b of buttons) {
    b.setAttribute("role", "button");
    b.addEventListener("click", event => {
      event.preventDefault();
      if (audio.paused) audio.play(); else audio.pause();
    });
    b.addEventListener("keydown", event => {
      if (event.key === " ") { event.preventDefault(); b.click(); }
    });
  }
  for (const type of ["play", "pause", "ended"]) audio.addEventListener(type, show);
  for (const type of ["timeupdate", "loadedmetadata"]) audio.addEventListener(type, tick);
  // The dialogue's own player counts as in reach too.
  const inView = new Set();
  const watch = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) isIntersecting ? inView.add(target) : inView.delete(target);
    seen = inView.size > 0;
    show();
  });
  watch.observe(button);
  watch.observe(audio.closest(".ss-rail, .sp-stick") || audio);
}

if (typeof document !== "undefined") {
  const button = document.querySelector("[data-listen]"), audio = document.querySelector(".rd-voices audio");
  if (button && audio) listen(document, button, audio);
  const open = () => reveal(document, location.hash);
  if (open()) {
    // The dialogue's pictures move into their frame once it opens, so find the line again unless the reader has moved.
    let moved = false;
    for (const type of ["wheel", "touchmove", "keydown"]) window.addEventListener(type, () => { moved = true; }, { once: true, passive: true });
    for (const wait of [300, 1000]) setTimeout(() => { if (!moved) open(); }, wait);
  }
  window.addEventListener("hashchange", open);
}
