for (const page of document.querySelectorAll('[data-amb="walks_page"]')) {
  const zh = page.lang === "zh";
  const planner = page.querySelector(".vp");
  const inputs = planner.querySelector(".vp-input");
  const status = planner.querySelector(".vp-status");
  const actions = planner.querySelector(".vp-actions");
  const states = new Map(Array.from(planner.querySelectorAll(".vp-state"), el => [el.id, el]));
  const initial = planner.dataset.default;
  const day = planner.querySelector(".vp-day");
  const groups = [...inputs.children];
  let selected, current;
  function render(id) {
    const values = id.split("-").slice(1);
    const full = values[0] === "360" && values.length === 6 &&
      groups.every((group,i) => [...group.querySelectorAll("input")].some(el => el.value === values[i]));
    selected = states.get(id) || states.get(initial);
    if (full) values[3] = "day";
    current = full ? "plan-" + values.join("-") : selected.id;
    const choices = full ? values : selected.id.split("-").slice(1);
    planner.classList.toggle("full-day", full);
    groups[3].hidden = groups[3].disabled = full;
    groups[4].hidden = groups[5].hidden = !full;
    groups.forEach((group,i) => {
      const value = choices[i] || group.querySelector(":checked")?.value || group.querySelector("input").value;
      for (const input of group.querySelectorAll("input")) input.checked = input.value === value;
    });
    for (const el of states.values()) el.classList.toggle("chosen", !full && el === selected);
    if (full) {
      const [,weather,party,,theme,pace] = choices;
      for (const el of day.querySelectorAll("[data-day]")) el.hidden = el.dataset.day !== theme + "-" + pace;
      const conditions = {
        fair:["Allow time outside for the morning question.","上午在户外慢慢找答案。"],
        rain:["In rain, skip the morning loop. Use the story pictures inside the hall.","下雨就省去上午的往返，在厅内看故事图片。"],
        heat:["In heat, skip the morning loop. Stay indoors until lunch and bring water.","天热就省去上午的往返，午饭前留在室内，带好水。"],
        cold:["In cold, skip the morning loop. Warm up inside the hall until lunch.","天冷就省去上午的往返，在厅里暖和到午饭时间。"]
      };
      const kids = party === "kids" && weather === "fair" ? (zh ? "让孩子在厅外找金蚂蚱。" : " With kids, hunt for the gold grasshopper outside the hall.") : "";
      const daylight = zh ? "全天行程只安排在白天。" : "Full-day plans are daytime only. ";
      day.querySelector(".vp-conditions").textContent = daylight + conditions[weather][Number(zh)] + kids;
      day.classList.toggle("shelter",weather !== "fair");
    }
    for (const rank of ["first","second"]) {
      for (const article of planner.querySelectorAll(".vp-" + rank + " article"))
        article.classList.toggle("chosen", !full && article.classList.contains("vp-" + selected.dataset[rank]));
    }
    const lang = document.querySelector(".top .lang");
    if (lang) lang.hash = current;
  }
  function restore() {
    const id = location.hash.slice(1);
    if (selected && !id.startsWith("plan-")) return;
    render(id);
    if (id === current) planner.scrollIntoView();
  }
  inputs.addEventListener("change", () => {
    const values = groups.map(group => group.querySelector(":checked").value);
    if (values[0] !== "360") values.length = 4;
    render("plan-" + values.join("-"));
    try { history.replaceState(history.state, "", "#" + current); }
    catch { location.hash = current; }
    status.classList.remove("copied");
    status.textContent = values.length === 6 ?
      [day.querySelector("[data-day]:not([hidden]) h4"),day.querySelector(".vp-conditions")].map(el=>el.textContent).join(" · ") :
      [selected.querySelector("p"), ...planner.querySelectorAll("article.chosen h4")].map(el=>el.textContent).join(" · ");
  });
  actions.firstElementChild.addEventListener("click", async () => {
    const url = new URL(location.href);
    url.hash = current;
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
