// M9. Prepare each language once on first open. Queries stay in this page.
const han = /\p{Script=Han}/u;
const normalize = text => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function tokens(text) {
  return normalize(text).match(/\p{Script=Han}+|(?:(?!\p{Script=Han})[\p{L}\p{N}])+/gu) || [];
}

export function prepare(rows) {
  return rows.map(row => {
    const meta = [row.tour, row.district, ...(row.places || []), ...(row.people || []), ...(row.years || [])];
    return {
      row, title: normalize(row.title),
      fields: [row.title, meta.join(" "), row.teaser].map(tokens),
      pairs: new Set((row.bigrams || "").split(" ")),
    };
  });
}

function matches(words, term) {
  if (han.test(term)) return words.some(word => word.includes(term));
  return words.some(word => word.startsWith(term));
}

export function rank(index, query) {
  const phrase = normalize(query);
  const terms = [...new Set(tokens(query))];
  if (!terms.length) return [];
  const pairs = terms.filter(term => han.test(term)).flatMap(term => {
    const chars = [...term];
    return chars.slice(1).map((c, i) => chars[i] + c);
  });
  const hits = [];
  for (const doc of index) {
    if (doc.row.bigrams !== undefined && pairs.some(pair => !doc.pairs.has(pair))) continue;
    let score = 0;
    for (const term of terms) {
      // Check the actual run too. Disconnected Chinese pairs don't make a phrase.
      const field = doc.fields.findIndex(words => matches(words, term));
      if (field < 0) {
        score = 0;
        break;
      }
      score += [6, 3, 1][field];
      if (doc.fields[field].includes(term)) score++;
    }
    if (!score) continue;
    if (doc.title === phrase) score += 20 * terms.length;
    else if (doc.title.startsWith(phrase)) score += 5 * terms.length;
    hits.push({score, row: doc.row});
  }
  return hits.sort((a, b) => b.score - a.score).map(hit => hit.row);
}

// Put the best hit first even when it is a person or an idea.
export function groupResults(hits) {
  const groups = new Map();
  for (const hit of hits) {
    const key = {story: "stories", place: "places", idea: "ideas", guide: "ideas", person: "people"}[hit.kind];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(hit);
  }
  return groups;
}

const indexes = new Map();
function load(src) {
  if (!indexes.has(src)) {
    indexes.set(src, fetch(src, {mode: "same-origin", redirect: "error"})
      .then(response => {
        if (!response.ok) throw new Error("Search unavailable");
        return response.json();
      }).then(prepare).catch(error => {
        indexes.delete(src);
        throw error;
      }));
  }
  return indexes.get(src);
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

function showGroup(root, ui, key, rows) {
  const section = element("section");
  section.append(element("h2", ui[key]));
  const more = element("button", ui.more);
  more.type = "button";
  let next = 0;
  function appendPage() {
    const page = rows.slice(next, next + 6);
    next += page.length;
    const links = page.map(row => {
      const link = element("a");
      link.href = root + row.url;
      link.append(element("b", row.title), element("span", row.teaser));
      return link;
    });
    section.append(...links);
    if (next < rows.length) section.append(more);
    return links[0];
  }
  more.addEventListener("click", () => {
    more.remove();
    appendPage().focus();
  });
  appendPage();
  return section;
}

function init(box) {
  const {src, root, ui: labels} = box.dataset;
  if (!/^(?:\.\.?\/)*assets\/data\/search\.(?:en|zh-Hans|zh)\.json$/.test(src)) return;
  const ui = JSON.parse(labels);
  const field = box.querySelector("input");
  const trigger = box.querySelector("summary");
  const status = box.querySelector('[role="status"]');
  const results = box.querySelector(".amb-search-results");
  const browse = box.querySelector(".amb-search-browse");
  let index;
  field.hidden = false;

  function update() {
    if (!index) return;
    const hits = rank(index, field.value);
    const groups = groupResults(hits);
    results.replaceChildren(...Array.from(groups, ([key, rows]) => showGroup(root, ui, key, rows)));
    results.scrollTop = 0;
    browse.hidden = hits.length > 0;
    status.classList.toggle("amb-search-sr", !!hits.length);
    status.textContent = hits[0]?.title || (field.value.trim() ? ui.empty : "");
  }

  async function open() {
    if (!box.open) return;
    field.focus();
    if (index) return;
    status.textContent = ui.loading;
    try {
      index = await load(src);
      update();
    } catch {
      status.textContent = ui.error;
    }
  }

  box.addEventListener("toggle", open);
  if (box.open) open();
  field.addEventListener("input", update);
  box.addEventListener("keydown", event => {
    if (!box.open || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const {key, target} = event;
    if (key === "Escape") {
      event.preventDefault();
      box.open = false;
      trigger.focus();
    } else if (key === "Enter" && target === field) {
      event.preventDefault();
      results.querySelector("a")?.click();
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      const list = browse.hidden ? results : browse;
      const items = [field, ...list.querySelectorAll("a, button")];
      const pos = Math.max(0, items.indexOf(target));
      items[(pos + (key === "ArrowUp" ? -1 : 1) + items.length) % items.length].focus();
    }
  });
  box.addEventListener("focusout", event => {
    if (event.relatedTarget && !box.contains(event.relatedTarget)) box.open = false;
  });
  document.addEventListener("pointerdown", event => {
    if (box.open && !box.contains(event.target)) box.open = false;
  });
}

if (typeof document !== "undefined") {
  const boxes = document.querySelectorAll('[data-amb="search"]');
  if (typeof IntersectionObserver === "undefined") boxes.forEach(init);
  else {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        init(entry.target);
      }
    }, {rootMargin: "600px"});
    boxes.forEach(box => observer.observe(box));
  }
}
