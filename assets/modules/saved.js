import { meters, away } from "./places.js";
import { KEY, valid, unique, read, change } from "./saved_store.js";
export { read } from "./saved_store.js";

export function move(ids, from, to) {
  const copy = ids.slice();
  if (from >= 0 && from < ids.length && to >= 0 && to < ids.length)
    copy.splice(to, 0, ...copy.splice(from, 1));
  return copy;
}

export function distance(ids, places) {
  return ids.slice(1).reduce((m, id, i) => m + meters(places[ids[i]], places[id]), 0);
}

// Keep the chosen start. A nearest-neighbour pass can lengthen a good hand-made day.
export function walkingOrder(ids, places) {
  if (ids.length < 3) return ids.slice();
  const rest = ids.slice(1), order = [ids[0]];
  while (rest.length) {
    const here = places[order[order.length - 1]];
    let best = Infinity, next = 0;
    rest.forEach((id, i) => {
      const d = meters(here, places[id]);
      if (d < best) { best = d; next = i; }
    });
    order.push(...rest.splice(next, 1));
  }
  return distance(order, places) < distance(ids, places) ? order : ids.slice();
}

export function fragment(order, places, date = "") {
  return "#day=" + order.map(id => places[id]?.key || id).join(",") + (date ? "&date=" + date : "");
}

export function importDay(shared, local) {
  return unique([...shared, ...local]);
}

// Keep unavailable tokens in their slots. Only ids can reach the DOM as places.
export function resolve(tokens, {places, aliases, other = {}}) {
  const byKey = new Map(Object.entries(aliases));
  const elsewhere = new Map(Object.entries(other));
  for (const id of Object.values(other)) elsewhere.set(id, id);
  for (const [id, p] of Object.entries(places)) {
    byKey.set(id, id);
    byKey.set(p.key, id);
  }
  const ids = [], missing = [], order = [], stale = [];
  for (const token of unique(tokens)) {
    if (!valid(token)) { if (missing.length < 200) missing.push(token); continue; }
    const id = byKey.get(token);
    if (id) {
      ids.push(id);
      order.push(id);
    } else if (missing.length < 200) {
      missing.push(token);
      if (!elsewhere.has(token)) stale.push(token);
      order.push(elsewhere.get(token) || token);
    }
  }
  return {ids: unique(ids), order: unique(order), missing, stale};
}

export function parse(hash, data) {
  if (!hash.startsWith("#day=")) return null;
  if (hash.length > 16384) return resolve([""], data);
  return resolve(hash.split("&")[0].slice(5).split(",").map(part => {
    try { return decodeURIComponent(part); } catch { return ""; }
  }), data);
}

// Apply a move between the two places the reader saw, even after another tab
// added or removed earlier rows. Never reinsert a concurrently removed place.
export function relocate(order, id, target) {
  return move(order, order.indexOf(id), order.indexOf(target));
}

const islands = new Set(["look-georges-island-fort-warren", "look-spectacle-island"]);
const minutes = (m, pace) => Math.max(1, Math.round(m / pace));

export function leg(a, b) {
  return "https://maps.apple.com/?saddr=" + a.lat + "," + a.lon +
    "&daddr=" + b.lat + "," + b.lon + "&dirflg=w";
}

const walkingLeg = (m, island) => m <= 6000 && !island;

export function estimate(m, pace, zh, island = false) {
  if (!walkingLeg(m, island)) return zh ? "相距较远，不是步行路程" : "Far apart · not a walking leg";
  return duration(m, minutes(m, pace), zh);
}

function duration(m, time, zh) {
  const length = !zh ? away(m, false) : m < 950 ? Math.round(m) + "米" : (Math.round(m / 100) / 10).toFixed(1) + "公里";
  return zh ? `${length}，步行约${time}分钟`
    : `${length} · about ${time} min on foot`;
}

export function route(ids, places, pace, zh) {
  let total = 0, time = 0;
  const legs = ids.slice(1).map((id, i) => {
    const a = places[ids[i]], b = places[id], m = meters(a, b);
    const island = islands.has(id) || islands.has(ids[i]);
    total += m;
    time += minutes(m, pace);
    return {text: estimate(m, pace, zh, island), url: walkingLeg(m, island) ? leg(a, b) : null};
  });
  const summary = !legs.length ? "" : legs.every(l => l.url) ? duration(total, time, zh)
    : zh ? "部分路段不宜步行" : "Includes non-walking legs";
  return {legs, summary};
}

function element(tag, text, cls) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}

function button(label, action, name) {
  const b = element("button", label);
  b.type = "button";
  if (name) b.setAttribute("aria-label", name);
  b.addEventListener("click", action);
  return b;
}

function link(label, href, name) {
  const a = element("a", label);
  a.href = href;
  if (name) a.setAttribute("aria-label", name);
  return a;
}

const zh = typeof document !== "undefined" && document.documentElement.lang.startsWith("zh");
const say = (en, cn) => zh ? cn : en;
const blocked = say("This browser can’t save changes. Copy a link to keep this plan.",
                    "当前浏览器无法保存更改，请复制链接保留行程。");

function setupSave(root) {
  const id = root.dataset.placeId, toggle = root.querySelector("button");
  const refresh = () => {
    const saved = read().ids.includes(id);
    toggle.hidden = false;
    toggle.dataset.saved = String(saved);
    toggle.textContent = saved ? say("Remove from saved", "取消收藏") : say("Save place", "收藏此地");
  };
  refresh();
  for (const event of ["storage", "pageshow"]) window.addEventListener(event, refresh);
  toggle.onclick = () => {
    const saved = toggle.dataset.saved === "true";
    const ok = change(ids => saved ? ids.filter(p => p !== id) : unique([...ids, id])).state === "ok";
    root.querySelector("[role=status]").textContent = ok
      ? saved ? say("Removed", "已取消收藏") : say("Saved", "已收藏")
      : say("This browser can’t save changes.", "当前浏览器无法保存更改。");
    refresh();
  };
}

const bostonToday = () => new Date().toLocaleDateString("sv-SE", {timeZone: "America/New_York"});

export function opening(rows, date, today, zh) {
  const fresh = rows.filter(row => row.text && today < row.end);
  const closure = date && fresh.find(row => row.closed?.includes(date));
  if (closure) {
    if (!closure.subject) return zh ? "当天不开放" : "Closed that day";
    return zh ? closure.subject : closure.subject + " · closed that day";
  }
  const line = fresh.find(row => row.line && (!date || date < row.end))?.line;
  return line || (zh ? "查看开放时间" : "Check hours");
}

function visiting(place, date, today) {
  if (!place.hours.length) return element("span", "", "sv-hours");
  const box = element("details", "", "sv-hours");
  const summary = element("summary", opening(place.hours, date, today, zh));
  if (date && place.hours.some(row => today < row.end && row.closed?.includes(date))) summary.className = "sv-closed";
  box.append(summary);
  for (const row of place.hours) {
    const p = element("p");
    const current = row.text && today < row.end;
    if (current) p.append(row.text, " ");
    const source = current ? say("Checked ", "核对日期 ") + row.checked : say("Check hours", "查开放时间");
    p.append(link(source, row.url, source + " · " + place.name));
    box.append(p);
  }
  return box;
}

export function swipe(head, remove) {
  head.addEventListener("pointerdown", start => {
    if (!start.isPrimary || start.pointerType === "mouse" || start.target.closest(".sv-grip")) return;
    let active = false;
    const finish = e => {
      if (e.pointerId !== start.pointerId || (e.type === "lostpointercapture" && e.target !== head)) return;
      head.onpointermove = head.onpointerup = head.onpointercancel = head.onlostpointercapture = null;
      head.style.transform = "";
      head.parentElement.classList.remove("sv-swiping");
      if (e.type === "pointerup" && active && start.clientX - e.clientX >= 80) {
        e.preventDefault();
        remove();
      }
    };
    head.onpointermove = e => {
      if (e.pointerId !== start.pointerId) return;
      const dx = start.clientX - e.clientX, dy = Math.abs(e.clientY - start.clientY);
      if (!active && dy > 12 && dy > dx) return finish(e);
      if (!active && dx > 12 && dx > dy * 2) {
        active = true;
        head.setPointerCapture(e.pointerId);
        head.parentElement.classList.add("sv-swiping");
      }
      if (active) head.style.transform = "translateX(" + -Math.min(100, Math.max(0, dx)) + "px)";
    };
    head.onpointercancel = head.onlostpointercapture = head.onpointerup = finish;
  });
}

// Only the numbered grip suppresses touch scrolling. Pointer capture also keeps
// the drag alive while scrolling past the ends of a phone screen.
export function drag(grip, list, index, drop) {
  grip.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    grip.setPointerCapture(e.pointerId);
    let y = e.clientY, target = index, frame;
    const rows = [...list.children];
    const start = rows[index].getBoundingClientRect().top;
    const mark = () => {
      if (!grip.isConnected) return;
      const top = document.querySelector(".top")?.getBoundingClientRect().bottom || 0;
      const scroll = Math.min(18, Math.max(0, y - innerHeight + 60)) -
                     Math.min(18, Math.max(0, top + 60 - y));
      if (scroll) window.scrollBy(0, scroll);
      const bounds = rows.map(r => r.getBoundingClientRect());
      // Snap to the nearest number, even when one place has a long visiting note.
      const dragged = start + y - e.clientY;
      const next = bounds.reduce((best, b, i) =>
        Math.abs(b.top - dragged) < Math.abs(bounds[best].top - dragged) ? i : best, 0);
      if (target !== next) {
        rows[target].classList.remove("sv-before", "sv-after");
        target = next;
        if (target !== index) rows[target].classList.add(target < index ? "sv-before" : "sv-after");
      }
      grip.style.transform = "translateY(" + (dragged - bounds[index].top) + "px)";
      if (scroll) frame = requestAnimationFrame(mark);
    };
    grip.onpointermove = event => {
      if (event.pointerId !== e.pointerId) return;
      y = event.clientY;
      cancelAnimationFrame(frame);
      mark();
    };
    grip.onpointercancel = grip.onlostpointercapture = grip.onpointerup = event => {
      if (event.pointerId !== e.pointerId) return;
      cancelAnimationFrame(frame);
      grip.onpointermove = grip.onpointercancel = grip.onlostpointercapture = grip.onpointerup = null;
      grip.style.transform = "";
      rows[target].classList.remove("sv-before", "sv-after");
      if (event.type === "pointerup" && target !== index) drop(target);
    };
  };
}

export function editStored(data, edit, storage) {
  return change(tokens => {
    const {order, stale} = resolve(tokens, data);
    // An edit retires obsolete IDs. An import may bring in new, unknown tokens.
    return resolve(edit(order.filter(id => !stale.includes(id))), data).order;
  }, storage);
}

function planner(root, data) {
  const find = selector => root.querySelector(selector);
  const list = find("ol"), status = find(".sv-status"), warning = find(".sv-warning");
  const { places, pace } = data;
  const share = find(".sv-share"), lang = document.querySelector(".top a.lang");
  const undo = find(".sv-undo"), date = find("input[type=date]"), sort = find(".sv-sort");
  const path = location.pathname + location.search;
  let plan, preview, map, today, rawHash, draft;
  const report = text => { status.textContent = text; };
  const dated = () => date.value ? "#date=" + date.value : "";

  function open() {
    const incoming = parse(location.hash, data);
    const stored = read();
    preview = !!incoming?.order.length;
    plan = preview ? incoming : resolve(draft ?? stored.ids, data);
    rawHash = preview ? location.hash : "";
    date.value = location.hash.match(/[#&]date=(\d{4}-\d\d-\d\d)$/)?.[1] || "";
    warning.textContent = stored.state === "blocked" || draft ? blocked : "";
    undo.hidden = true;
    report(incoming && !preview ? say("This link has no usable places.", "链接中没有可用的地点。") : "");
    render();
  }

  function update(edit, focus, message, savePreview = false) {
    undo.hidden = true;
    if (preview && !savePreview) {
      plan = resolve(edit(plan.order), data);
      rawHash = fragment(plan.order, places, date.value);
      history.replaceState(null, "", path + rawHash);
    } else {
      const result = draft && !savePreview ? {state: "blocked"} : editStored(data, edit);
      const failed = result.state === "blocked";
      warning.textContent = failed ? blocked : "";
      if (failed && savePreview) { report(""); return; }
      // A blocked browser still gets an editable, shareable in-memory day.
      draft = failed ? edit(draft ?? plan.order) : null;
      plan = resolve(draft ?? result.ids, data);
      if (savePreview) {
        preview = false;
        history.replaceState(null, "", path + dated());
      }
    }
    render();
    if (focus !== undefined) {
      const index = typeof focus === "string" ? plan.ids.indexOf(focus) : focus;
      const row = list.children[Math.min(Math.max(index, 0), plan.ids.length - 1)];
      (row?.querySelector(".sv-grip") || (!preview && find("[data-start]")) || find("header a")).focus();
    }
    report(typeof message === "function" ? message() : message);
  }

  function closePreview() {
    history.replaceState(null, "", path);
    open();
    find("header a").focus();
  }

  function reorder(id, target) {
    if (!target) return;
    update(order => relocate(order, id, target), id, () => {
      const n = plan.ids.indexOf(id) + 1, name = places[id].name;
      return n ? say(`${name}, place ${n} of ${plan.ids.length}`, `${name}，第${n}站，共${plan.ids.length}站`) : "";
    });
  }

  function remove(id) {
    const index = plan.order.indexOf(id), name = places[id].name;
    update(order => order.filter(p => p !== id), undefined, say("Removed " + name, "已移除" + name));
    undo.hidden = false;
    undo.setAttribute("aria-label", say("Undo removal of " + name, "撤销移除，" + name));
    undo.focus({preventScroll: true});
    undo.onclick = () => update(order => {
      if (order.includes(id)) return order;
      return [...order.slice(0, index), id, ...order.slice(index)];
    }, id, say("Restored " + name, "已恢复" + name));
  }

  function item(id, i, legs) {
    const place = places[id], name = place.name, li = element("li");
    const grip = element("span", String(i + 1), "sv-grip");
    grip.title = say("Drag to reorder", "拖动调整顺序");
    grip.tabIndex = 0;
    grip.setAttribute("role", "group");
    grip.setAttribute("aria-label", say(`Place ${i + 1}, ${name}. Use up or down arrow to move.`,
                                       `第${i + 1}站，${name}。按上下方向键移动。`));
    grip.onkeydown = e => {
      if (["ArrowUp", "ArrowDown"].includes(e.key)) {
        e.preventDefault();
        reorder(id, plan.ids[i + (e.key === "ArrowUp" ? -1 : 1)]);
      }
    };
    drag(grip, list, i, to => reorder(id, plan.ids[to]));
    const head = element("div", "", "sv-head");
    const photo = link("", place.source, say("Photo credit", "图片出处") + " · " + name);
    photo.className = "sv-photo cr";
    photo.title = zh ? "图片出处" : place.credit;
    const image = element("img");
    image.alt = name;
    image.loading = "lazy";
    image.draggable = false;
    if (place.head) image.style.setProperty("--head", place.head);
    if (place.whole) image.dataset.whole = place.whole;
    image.dataset.credit = place.credit;
    image.src = root.dataset.assets + "media/thumb/" + place.file;
    photo.append(image);
    const info = element("div");
    info.append(link(name, root.dataset.root + "places/" + id + ".html"), visiting(place, date.value, today));
    const edit = element("div", "", "sv-edit");
    edit.hidden = true;
    edit.id = "sv-edit-" + i;
    const more = button("•••", () => {
      edit.hidden = !edit.hidden;
      more.setAttribute("aria-expanded", String(!edit.hidden));
    }, say("Options for ", "调整地点，") + name);
    more.className = "sv-more";
    more.setAttribute("aria-controls", edit.id);
    more.setAttribute("aria-expanded", "false");
    li.onkeydown = e => {
      if (e.key === "Escape" && !edit.hidden) { more.click(); more.focus(); }
    };
    head.append(grip, photo, info, more);
    for (const [d, label] of [[-1, say("Move up", "上移")], [1, say("Move down", "下移")]]) {
      const b = button(label, () => reorder(id, plan.ids[i + d]), label + " · " + name);
      b.disabled = !plan.ids[i + d];
      edit.append(b);
    }
    const label = say("Remove", "移除");
    edit.append(button(label, () => remove(id), label + " · " + name));
    swipe(head, () => remove(id));
    li.dataset.remove = label;
    li.append(head, edit);
    if (legs[i]) {
      const {text, url} = legs[i], next = places[plan.ids[i + 1]];
      const legInfo = element("div", "", "sv-leg");
      legInfo.append(element("span", text));
      if (url) {
        const walk = say("Walk in Apple Maps", "用苹果地图步行导航");
        legInfo.append(link(walk, url, walk + say(` from ${name} to ${next.name}`, `，从${name}到${next.name}`)));
      }
      li.append(legInfo);
    }
    return li;
  }

  async function copy() {
    undo.hidden = true;
    const url = new URL(location.href);
    url.search = "";
    url.hash = fragment(plan.order, places, date.value);
    const field = element("input");
    field.readOnly = true;
    field.value = url.href;
    field.setAttribute("aria-label", say("Link to this day", "行程链接"));
    field.onclick = () => field.select();
    share.replaceChildren(field);
    share.hidden = false;
    try {
      await navigator.clipboard.writeText(url.href);
      report(say("Link copied. Anyone with it can see this order.", "链接已复制。收到链接的人可以查看这份行程。"));
    } catch {
      field.focus();
      field.select();
      report(say("Copy the selected link to share this day.", "复制选中的链接，即可分享行程。"));
    }
  }

  function render() {
    today = bostonToday();
    const {ids, missing, stale} = plan;
    find(".sv-empty").hidden = !!ids.length || preview;
    find(".sv-plan").hidden = !ids.length && !preview;
    find(".sv-route").hidden = !ids.length;
    if (lang) lang.hash = preview ? rawHash : dated();
    share.hidden = true;
    const notice = find(".sv-missing");
    notice.hidden = !stale.length && !(missing.length && (preview || !ids.length));
    notice.replaceChildren();
    if (!notice.hidden) {
      notice.append(say("Some places aren’t available in this edition.", "本版暂时没有部分地点。"));
      if (!preview && stale.length) notice.append(button(say("Clear unavailable places", "清除已下线的地点"),
        () => update(order => order, 0, say("List updated", "已更新收藏"))));
    }
    const actions = find(".sv-actions");
    actions.replaceChildren();
    if (preview) {
      actions.append(element("strong", say("Shared day", "分享的行程")),
        button(say("Save this order", "按此顺序收藏"), () => {
          const shared = plan.order;
          update(order => importDay(shared, order), 0, say("Order saved", "已保存顺序"), true);
        }), button(say("My saved places", "我的收藏"), closePreview));
      if (read().ids.some(id => !plan.order.includes(id))) actions.append(element("small",
        say("Your other saved places will follow these.", "原来收藏的其他地点会排在后面。")));
    }
    sort.disabled = ids.length < 3;
    if (ids.length) actions.append(button(say("Copy link", "复制链接"), copy),
      button(say("Print", "打印"), () => window.print()));
    const {legs, summary} = route(ids, places, pace, zh);
    list.replaceChildren(...ids.map((id, i) => item(id, i, legs)));
    find("time").textContent = date.value;
    find(".sv-total").textContent = say(ids.length + (ids.length === 1 ? " place" : " places"), ids.length + "个地点")
      + (summary ? " · " + summary : "");
    find(".sv-map").hidden = find(".sv-credit").hidden = !ids.length;
    if (ids.length) {
      map ??= dayMap(find(".sv-map"), root.dataset.assets);
      map.then(draw => draw(ids.map(id => places[id])));
    }
  }

  sort.onclick = () => {
    let shorter;
    update(order => {
      const ids = resolve(order, data).ids;
      const sorted = walkingOrder(ids, places);
      shorter = sorted.some((id, i) => id !== ids[i]);
      let i = 0;
      return order.map(id => ids.includes(id) ? sorted[i++] : id);
    }, 0, () => shorter ? say("Reordered from your first place.", "已保留第一站，重新排好顺序。")
      : say("Kept your order. No shorter option found.", "没找到更短的走法，保留原顺序。"));
  };
  date.onchange = () => {
    rawHash = preview ? rawHash.split("&")[0] + (date.value ? "&date=" + date.value : "") : dated();
    history.replaceState(null, "", path + rawHash);
    render();
  };
  root.querySelectorAll("[data-start]").forEach(card => {
    const title = card.textContent.trim();
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", title + say(" · Use these places", "，选用这组地点"));
    card.onkeydown = event => {
      if (event.key === " ") { event.preventDefault(); card.click(); }
    };
    card.onclick = event => {
      event.preventDefault();
      update(order => importDay(card.dataset.start.split(" "), order), 0, title);
    };
  });
  window.addEventListener("hashchange", open);
  window.addEventListener("storage", e => { if (!preview && !draft && (e.key === KEY || !e.key)) open(); });
  window.addEventListener("pageshow", e => { if (e.persisted) open(); });
  const expire = () => { if (today !== bostonToday()) render(); };
  document.addEventListener("visibilitychange", expire);
  setInterval(expire, 60000);
  open();
}

async function init(root) {
  if (root.dataset.placeId) return setupSave(root);
  try {
    const response = await fetch(root.dataset.src);
    if (!response.ok) throw Error();
    planner(root, await response.json());
  } catch {
    root.querySelector(".sv-status").textContent = say("Couldn’t load places. Please reload.", "地点加载失败，请刷新页面。");
  }
}

if (typeof document !== "undefined") document.querySelectorAll('[data-amb="saved"]').forEach(init);

// Use the city map's fixed, private downloads even for a day covering one block.
async function dayMap(box, assets) {
  try {
    const data = assets + "assets/citymap/";
    const [{ Drawing, INK }, base] = await Promise.all([
      import("./citymap_draw.js"), fetch(data + "base.json").then(r => r.json())
    ]);
    const map = new Drawing(box, { data, interactive: false, streetNames: !zh });
    map.privateView = true;
    map.setBase(base);
    map.privateStreets();
    let points = [];
    map.over.push(ctx => {
      ctx.save();
      ctx.setTransform(map.d, 0, 0, map.d, 0, 0);
      const pins = points.map(p => [map.sx(p.x), map.sy(p.y)]);
      ctx.strokeStyle = INK.route;
      ctx.lineWidth = 3;
      ctx.setLineDash([2, 6]);
      ctx.beginPath();
      for (const [x, y] of pins) ctx.lineTo(x, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = "bold 14px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const used = [];
      pins.forEach(([x, y], i) => {
        // Offset close numbers with a leader to the original coordinate.
        let a = x, b = y;
        for (let k = 1; k < 66 && used.some(([u, v]) => Math.hypot(u - a, v - b) < 32); k++) {
          const r = 32 * Math.ceil(k / 12);
          a = Math.max(16, Math.min(map.w - 16, x + r * Math.cos(k * Math.PI / 6)));
          b = Math.max(16, Math.min(map.h - 16, y + r * Math.sin(k * Math.PI / 6)));
        }
        used.push([a, b]);
        ctx.strokeStyle = INK.route;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(a, b); ctx.stroke();
        ctx.beginPath(); ctx.arc(a, b, 15, 0, Math.PI * 2);
        ctx.fillStyle = INK.route; ctx.fill();
        ctx.strokeStyle = INK.land; ctx.stroke();
        ctx.fillStyle = INK.land; ctx.fillText(i + 1, a, b, 26);
      });
      ctx.restore();
    });
    function fit() {
      if (!points.length || !box.clientWidth) return;
      map.resize();
      const x = points.map(p => p.x), y = points.map(p => p.y);
      const view = map.fitted([Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)], 38);
      map.cam = { ...view, k: Math.min(1.2, view.k) };
      map.draw(true);
      map.load();
    }
    new ResizeObserver(fit).observe(box);
    return places => { points = places; fit(); };
  } catch {
    box.textContent = say("Map unavailable. See the places below.", "地图暂时无法加载，请查看下方的地点。");
    return () => {};
  }
}
