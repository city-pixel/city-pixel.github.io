for (const page of document.querySelectorAll('[data-amb="walks_page"]')) {
  const zh = page.lang === "zh";
  const planner = page.querySelector(".vp");
  const inputs = planner.querySelector(".vp-input");
  const status = planner.querySelector(".vp-status");
  const actions = planner.querySelector(".vp-actions");
  const states = new Map(Array.from(planner.querySelectorAll(".vp-state"), el => [el.id, el]));
  const initial = planner.dataset.default;
  let selected;
  function render(id) {
    selected = states.get(id) || states.get(initial);
    for (const el of states.values()) el.classList.toggle("chosen", el === selected);
    const values = selected.id.split("-").slice(1);
    [...inputs.children].forEach((group, i) => {
      for (const input of group.querySelectorAll("input")) input.checked = input.value === values[i];
    });
    for (const rank of ["first", "second"]) {
      for (const article of planner.querySelectorAll(".vp-" + rank + " article")) {
        article.classList.toggle("chosen", article.classList.contains("vp-" + selected.dataset[rank]));
      }
    }
    const lang = document.querySelector(".top .lang");
    if (lang && (states.has(location.hash.slice(1)) || selected.id !== initial)) lang.hash = selected.id;
  }
  function restore() {
    if (selected && !states.has(location.hash.slice(1))) return;   // the skip link and walk links keep the chosen plan
    render(location.hash.slice(1));
    if (states.has(location.hash.slice(1))) planner.scrollIntoView();
  }
  inputs.addEventListener("change", () => {
    const code = Array.from(inputs.querySelectorAll(":checked"), el => el.value).join("-");
    try { history.replaceState(history.state, "", "#plan-" + code); }
    catch { location.hash = "plan-" + code; }
    render("plan-" + code);
    status.classList.remove("copied");
    status.textContent = [selected.querySelector("p"), ...planner.querySelectorAll("article.chosen h4")]
      .map(el => el.textContent).join(" · ");
  });
  actions.firstElementChild.addEventListener("click", async () => {
    const url = new URL(location.href);
    url.hash = selected.id;
    try {
      await navigator.clipboard.writeText(url.href);
      status.classList.add("copied");
      status.textContent = zh ? "行程链接已复制" : "Plan link copied";
    } catch {
      const field = document.createElement("input");
      field.readOnly = true;
      field.value = url.href;
      field.setAttribute("aria-label", zh ? "行程链接" : "Plan link");
      status.replaceChildren(field);
      field.select();
    }
  });
  actions.lastElementChild.addEventListener("click", () => window.print());
  planner.classList.remove("vp-static");
  planner.querySelector("details").hidden = true;
  actions.hidden = inputs.hidden = false;
  window.addEventListener("hashchange", restore);
  restore();
}
