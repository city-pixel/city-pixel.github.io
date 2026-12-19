// Use decimal ticks so the real answer is reachable, even with fractional bounds.
export function rangeFor(answer, min, max) {
  const magnitude = Math.abs(answer) || 1;
  const unit = 10 ** (Math.floor(Math.log10(magnitude)) - 1);
  const round = Number.isInteger(answer) ? Math.max(1, unit) : unit;
  const low = answer ? Math.min(answer * .2, answer * 2.5) : (max == null ? 0 : -10);
  const high = answer ? Math.max(answer * .2, answer * 2.5) : 10;
  const clean = x => Number(x.toPrecision(14));
  min = Math.min(answer, min ?? clean(Math.floor(low / round) * round));
  max = Math.max(answer, max ?? clean(Math.ceil(high / round) * round));
  if (min === max) max = clean(min + magnitude);

  const places = x => {
    const [base, exp = 0] = String(x).split("e");
    return (base.split(".")[1]?.length ?? 0) - Number(exp);
  };
  const scale = 10 ** Math.max(0, ...[min, max, answer].map(places));
  const count = Math.round((max - min) * scale);
  let tick = Math.round(count / 2);
  if (tick === Math.round((answer - min) * scale)) tick = tick === count ? tick - 1 : tick + 1;
  return { min, max, step: 1 / scale, value: clean(min + tick / scale) };
}

// The app's source often lists the answer first. Keep a stable order per question.
export function choiceOrder(id, count = 3) {
  let seed = 5381;
  for (const char of id) seed = (seed * 33 + char.codePointAt(0)) >>> 0;
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
    seed = Math.floor(seed / (i + 1));
  }
  return order;
}

export function isYear(answer, unit) {
  return Number.isInteger(answer) && (/^(year|年)$/i.test(unit) ||
    (!unit && answer >= 1600 && answer <= 2099));
}

// Invert the x coordinate of cubic-bezier(.2,.7,.2,1) to get the year at elapsed ms.
export function yearAt(from, to, elapsed, reduced = false) {
  if (reduced || elapsed >= 600) return to;
  if (elapsed <= 0) return from;
  const curve = (t, a, b) => 3 * t * (1 - t) * ((1 - t) * a + t * b) + t ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (curve(mid, .2, .2) < elapsed / 600) lo = mid;
    else hi = mid;
  }
  return Math.round(from + (to - from) * curve(hi, .7, 1));
}

function roll(node, from, to) {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.matches || from === to) return;
  const start = performance.now();
  function frame(now) {
    const year = yearAt(from, to, now - start, motion.matches);
    node.textContent = year;
    if (now - start < 600 && !motion.matches) requestAnimationFrame(frame);
  }
  frame(start);
}

export function enhance(form) {
  const controls = form.querySelector(".guess-controls");
  if (!controls || form.dataset.enhanced) return;
  const result = form.querySelector(".guess-reveal");
  const target = form.dataset.answerTarget && document.getElementById(form.dataset.answerTarget);
  const paragraph = target && target.matches("p") && !target.hidden ? target : null;
  if (!result && !paragraph) return;

  const slider = controls.querySelector("input");
  const buttons = [...controls.querySelectorAll(".guess-choice")];
  const number = result?.querySelector("[data-number]");
  const answer = Number(number?.dataset.number);
  let selected;
  if (slider) {
    const bounds = rangeFor(answer, slider.min ? +slider.min : null, slider.max ? +slider.max : null);
    Object.assign(slider, bounds);
    const current = controls.querySelector(".guess-value");
    const update = () => {
      const unit = slider.dataset.unit;
      // R328: years plain; dollars as $105,000; big numbers with separators
      const v = +slider.value, big = Math.abs(v) >= 10000 ? v.toLocaleString("en-US") : String(v);
      current.textContent = /^(year|年)$/i.test(unit) ? slider.value
        : /^dollars?$/i.test(unit) ? "$" + v.toLocaleString("en-US") : (big + " " + unit).trim();
      slider.setAttribute("aria-valuetext", current.textContent);
    };
    update();
    slider.addEventListener("input", update);
    slider.addEventListener("keydown", event => {
      // Native range inputs handle arrows, Home and End, but not reliably Enter.
      if (event.key === "Enter") {
        event.preventDefault();
        form.requestSubmit();
      }
    });
  } else if (buttons.length) {
    const order = choiceOrder(form.dataset.question, buttons.length);
    controls.prepend(...order.map(i => buttons[i]));
    for (const button of buttons) {
      button.addEventListener("click", () => {
        selected?.setAttribute("aria-pressed", "false");
        selected = button;
        button.setAttribute("aria-pressed", "true");
      });
    }
  }

  function reveal(skip) {
    if (controls.hidden) return;
    controls.hidden = true;
    if (paragraph) paragraph.hidden = false;
    if (result) {
      const text = slider ? controls.querySelector(".guess-value").textContent : selected?.textContent;
      if (!skip && text) {
        const guess = result.querySelector(".guess-pair b");
        guess.textContent = text;
        guess.parentElement.hidden = false;
      }
      result.hidden = false;
      result.focus({ preventScroll: true });
      if (!skip && slider && isYear(answer, slider.dataset.unit)) roll(number, +slider.value, answer);
    } else {
      paragraph.tabIndex = -1;
      paragraph.focus({ preventScroll: true });
    }
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    reveal(false);
  });
  if (paragraph) {
    const read = controls.querySelector(".guess-read");
    read.hidden = false;
    read.addEventListener("click", () => reveal(true));
    paragraph.hidden = true;
  }
  if (result) result.hidden = true;
  controls.hidden = false;
  form.dataset.enhanced = "true";
}

if (typeof document !== "undefined") {
  const forms = document.querySelectorAll('[data-amb="guess"]');
  if ("IntersectionObserver" in globalThis) {
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        enhance(target);
      }
    }, { rootMargin: "600px" });
    forms.forEach(form => observer.observe(form));
  } else {
    forms.forEach(enhance);
  }
}
