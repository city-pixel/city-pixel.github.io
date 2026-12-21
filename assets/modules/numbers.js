// Hold volume fixed for Sabine's law and area fixed for the land sales.
export function compare(base, percent, sound) {
  const factor = percent / 100;
  return sound ? base / factor : base * factor;
}

export function enhance(root) {
  const slider = root.querySelector("input");
  const live = root.querySelector("output");
  const bar = root.querySelector("[data-current]");
  const sound = root.dataset.model === "sound";
  const format = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: sound ? 2 : 0, maximumFractionDigits: sound ? 2 : 0
  });
  function update() {
    const amount = compare(Number(root.dataset.start), Number(slider.value), sound);
    const difference = Math.round(amount - Number(root.dataset.cost));
    const note = sound ? "" : " · " + (difference < 0 ? root.dataset.short : root.dataset.over)
      + " " + root.dataset.prefix + format.format(Math.abs(difference)) + root.dataset.unit;
    live.textContent = slider.value + "% · " + root.dataset.prefix + format.format(amount) + root.dataset.unit + note;
    bar.style.width = (100 * amount / Number(root.dataset.max)) + "%";
  }
  slider.addEventListener("input", update);
  root.querySelector("button").addEventListener("click", () => {
    slider.value = "100";
    update();
    slider.focus();
  });
  update();
  root.querySelector("[data-controls]").hidden = false;
}

if (typeof document !== "undefined") {
  document.querySelectorAll('[data-amb="numbers"]').forEach(enhance);
}
