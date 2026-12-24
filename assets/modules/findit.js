// CSS object-fit, with object-position expressed as fractions of leftover space.
// In cover mode the offsets can be negative.
export function imageRect(width, height, naturalWidth, naturalHeight, fit, x = 0.5, y = 0.5) {
  if (![width, height, naturalWidth, naturalHeight].every(n => Number.isFinite(n) && n > 0)) return null;
  const scale = (fit === "cover" ? Math.max : Math.min)(width / naturalWidth, height / naturalHeight);
  const w = naturalWidth * scale, h = naturalHeight * scale;
  return { left: (width - w) * x, top: (height - h) * y, width: w, height: h };
}

export function project(rect, [x, y]) {
  return [rect.left + x * rect.width, rect.top + y * rect.height];
}

export function tapPoint(rect, x, y) {
  const u = (x - rect.left) / rect.width, v = (y - rect.top) / rect.height;
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? [u, v] : null;
}

let disclosureId = 0;

export function enhance(root) {
  if (root.hasAttribute?.("data-pair")) {
    const choices = root.querySelectorAll("details");
    for (const choice of choices) {
      choice.addEventListener("toggle", () => {
        if (!choice.open) return;
        for (const other of choices) if (other !== choice) other.open = false;
      });
    }
    return;
  }
  const button = root.querySelector("button");
  if (!button || !button.hidden) return;
  const frame = root.querySelector(".findit-frame");
  const img = frame.querySelector("img");
  const details = root.querySelector("details");
  if (details) {
    details.id = "findit-answer-" + ++disclosureId;
    button.setAttribute("aria-controls", details.id);
  }
  const focus = frame.dataset.focus?.split(",").map(Number);
  const fit = frame.dataset.fit;
  // Keep the subject in the crop, including on narrow phones.
  const head = fit === "cover" && img.style.getPropertyValue?.("--head");      // a person in it: heads.py placed the crop
  const [anchor, level] = head ? head.split(" ").map(v => parseFloat(v) / 100) : [fit === "cover" && focus ? focus[0] : 0.5, 0.5];
  if (!head) img.style.objectPosition = (100 * anchor) + "% 50%";

  function marker(name) {
    const el = document.createElement("span");
    el.className = "findit-" + name;
    el.setAttribute("aria-hidden", "true");
    el.hidden = true;
    frame.append(el);
    return el;
  }
  const ring = marker("ring"), dot = marker("dot");
  let tap = null, shown = false;

  function paint(event) {
    shown = details ? details.open : true;
    button.setAttribute("aria-expanded", String(shown));
    const box = img.getBoundingClientRect();
    const rect = imageRect(box.width, box.height, img.naturalWidth, img.naturalHeight, fit, anchor, level);
    if (!shown) tap = null;
    if (event?.type === "click") {
      const x = event.clientX - box.left, y = event.clientY - box.top;
      const onImage = x >= 0 && x <= box.width && y >= 0 && y <= box.height;
      tap = rect && event.detail && onImage ? tapPoint(rect, x, y) : null;
    }
    for (const [el, point] of [[ring, focus], [dot, tap]]) {
      el.hidden = !(shown && point && rect);
      if (el.hidden) continue;
      const [x, y] = project(rect, point);
      el.style.left = x + "px";
      el.style.top = y + "px";
    }
  }

  button.addEventListener("click", event => {
    if (details) details.open = true;
    paint(event);
  });
  details?.addEventListener("toggle", paint);
  const refresh = () => { if (shown || details?.open) paint(); };
  img.addEventListener("load", refresh);
  if ("ResizeObserver" in globalThis) new ResizeObserver(refresh).observe(img);
  else window.addEventListener("resize", refresh);
  button.setAttribute("aria-expanded", "false");
  button.hidden = false;
  refresh();
}

if (typeof document !== "undefined") {
  const roots = document.querySelectorAll('[data-amb="findit"]');
  if ("IntersectionObserver" in globalThis) {
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        enhance(target);
      }
    }, { rootMargin: "600px" });
    roots.forEach(root => observer.observe(root));
  } else roots.forEach(enhance);
}
