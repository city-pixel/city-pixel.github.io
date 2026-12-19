// Let the native range handle drags, taps and assistive input at 1% resolution.
export function keyPosition(value, key) {
  switch (key) {
    case "ArrowLeft":
    case "ArrowDown": return Math.max(0, value - 5);
    case "ArrowRight":
    case "ArrowUp": return Math.min(100, value + 5);
    case "Home": return 0;
    case "End": return 100;
    default: return null;
  }
}

export function valueText(value, then, today) {
  return `${then} ${value}%, ${today} ${100 - value}%`;
}

export function enhance(box) {
  const track = box.querySelector(".tnw-track");
  if (!track.hidden) return;
  const slider = track.querySelector("input");
  const line = track.querySelector("span");
  const old = box.querySelector(".tnw-image");

  // Cut directly to the requested position, including with reduced motion.
  function update() {
    const value = Number(slider.value);
    old.style.clipPath = `inset(0 ${100 - value}% 0 0)`;
    line.style.left = value + "%";
    slider.setAttribute("aria-valuenow", String(value));
    slider.setAttribute("aria-valuetext", valueText(value, slider.dataset.then, slider.dataset.today));
  }

  slider.addEventListener("input", update);
  slider.addEventListener("keydown", event => {
    const value = keyPosition(Number(slider.value), event.key);
    if (value === null) return;
    event.preventDefault();
    slider.value = value;
    update();
  });
  slider.value = 50;
  update();
  box.classList.add("tnw-ready");
  track.hidden = false;
  box.querySelector(".tnw-hint").hidden = false;
}

if (typeof document !== "undefined") {
  const boxes = document.querySelectorAll('[data-amb="thennow"]');
  if ("IntersectionObserver" in globalThis) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        enhance(entry.target);
      }
    }, { rootMargin: "600px" });
    boxes.forEach(box => observer.observe(box));
  } else {
    boxes.forEach(enhance);
  }
}
