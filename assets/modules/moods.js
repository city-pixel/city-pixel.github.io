for (const picker of document.querySelectorAll('[data-amb="moods"]')) {
  const results = picker.querySelector(".mood-results");
  const sections = Array.from(results.children);
  // Reuse the matching lens cover already registered for the index.
  const covers = new Map(Array.from(picker.nextElementSibling.querySelectorAll(".lens-entry"),
    entry => [entry.href, entry.querySelector("img")]));
  function render() {
    results.querySelector(".mood-image")?.remove();
    results.querySelector(".mood-lead")?.classList.remove("mood-lead");
    const mood = picker.querySelector(":checked").value;
    const active = mood !== "all";
    picker.classList.toggle("active", active);
    let total = 0;
    const ranked = sections.map(section => {
      let count = 0;
      for (const item of section.querySelectorAll("[data-moods]")) {
        item.hidden = !item.dataset.moods.split(" ").includes(mood);
        if (!item.hidden) count++;
      }
      section.hidden = !count;
      total += count;
      return {section, count};
    });
    for (const {section} of ranked.sort((a,b) => b.count - a.count)) results.append(section);
    if (active && total) {
      const lead = ranked[0].section;
      const image = covers.get(lead.querySelector("h2 a")?.href);
      if (image) {
        const copy = image.cloneNode();
        copy.classList.add("mood-image");
        lead.classList.add("mood-lead");
        lead.prepend(copy);
      }
    }
    picker.querySelector("[role=status]").textContent = active ?
      (picker.lang === "zh" ? total + " 篇故事" : total + " stories") : "";
  }
  picker.addEventListener("change", render);
  window.addEventListener("pageshow", render);
  render();
}
