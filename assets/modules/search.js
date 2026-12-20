// M9. Prepare each language once on first open. Queries stay in this page.
const han = /\p{Script=Han}/u;
const normalize = text => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function tokens(text) {
  return normalize(text).match(/\p{Script=Han}+|(?:(?!\p{Script=Han})[\p{L}\p{N}])+/gu) || [];
}

// Keep derivations explicit. Cutting arbitrary suffixes like -ist or -ion
// conflates words which have nothing to do with one another.
function forms(word) {
  if (/^abolition(?:ists?|ism)?$/.test(word)) return ["abolition"];
  if (!/^[a-z]{4,}$/.test(word)) return [];
  if (/ies$/.test(word)) return [word.slice(0, -3) + "y"];
  if (/(?:ches|shes|xes|sses|zes)$/.test(word)) return [word.slice(0, -2)];
  if (/[^sui]s$/.test(word)) return [word.slice(0, -1)];
  if (/ied$/.test(word)) return [word.slice(0, -3) + "y"];
  const stem = word.replace(/(?:ed|ing)$/, "");
  if (stem === word || stem.length < 3) return [];
  if (/([bdgmnprt])\1$/.test(stem)) return [stem.slice(0, -1)];
  return [stem, stem + "e"];
}

const joinName = name => name.replace(/·/g, "");

export function prepare(rows) {
  const today = new Date().toLocaleDateString("sv-SE", {timeZone: "America/New_York"});
  const vocabulary = new Set();
  const index = rows.map(row => {
    if (row.expires && today >= row.expires) row = {...row, teaser: ""};
    const meta = [row.tour, row.district, ...(row.places || []), ...(row.people || []), ...(row.years || [])];
    const aliases = [...(row.aliases || [])];
    if (row.kind === "person") {
      aliases.push(...(row.people || []));
      if (han.test(row.title) && row.teaser && !han.test(row.teaser)) aliases.push(row.teaser);
      for (const name of [row.title, ...aliases]) if (name.includes("·")) aliases.push(joinName(name));
    }
    const fields = [row.title, [...meta, ...aliases].join(" "), row.teaser, row.body || ""].map(tokens);
    const variants = fields.map(words => {
      const set = new Set();
      for (const word of words) {
        if (han.test(word)) continue;
        vocabulary.add(word);
        for (const base of forms(word)) {
          set.add(base);
          vocabulary.add(base);
        }
      }
      return set;
    });
    // Build the title prefilter locally instead of shipping every Han pair twice.
    const pairs = new Set();
    if (!row.body && row.kind === "story") {
      for (const word of fields.flat()) {
        if (!han.test(word)) continue;
        const chars = [...word];
        for (let i = 1; i < chars.length; i++) pairs.add(chars[i - 1] + chars[i]);
      }
    }
    return {row, title: normalize(row.title), aliases: aliases.map(normalize), fields, pairs, variants, vocabulary};
  });
  return index;
}

function matches(words, term, variants, prefix = true, bases = forms(term)) {
  if (han.test(term)) return words.some(word => word.includes(term));
  return words.includes(term) || variants.has(term) ||
    bases.some(base => words.includes(base) || variants.has(base)) ||
    (prefix && words.some(word => word.startsWith(term)));
}

export function rank(index, query) {
  const phrase = normalize(query);
  const terms = [...new Set(tokens(query))];
  if (!terms.length) return [];
  const searches = terms.map(term => {
    const bases = forms(term);
    const prefix = /^\d+$/.test(term) || !bases.length && !index[0]?.vocabulary.has(term);
    return {term, bases, prefix};
  });
  const pairs = terms.filter(term => han.test(term)).flatMap(term => {
    const chars = [...term];
    return chars.slice(1).map((c, i) => chars[i] + c);
  });
  const hits = [];
  for (const doc of index) {
    if (!doc.row.body && doc.row.kind === "story" && pairs.some(pair => !doc.pairs.has(pair))) continue;
    let score = 0;
    for (const {term, bases, prefix} of searches) {
      // Check the actual run too. Disconnected Chinese pairs don't make a phrase.
      const field = doc.fields.findIndex((words, i) => matches(words, term, doc.variants[i], prefix, bases));
      if (field < 0) {
        score = 0;
        break;
      }
      score += [6, 3, 1, 1][field];
      if (doc.fields[field].includes(term)) score++;
    }
    if (!score) continue;
    if (doc.title === phrase || doc.aliases.includes(phrase)) score += 20 * terms.length;
    else if (doc.title.startsWith(phrase)) score += 5 * terms.length;
    hits.push({score, row: doc.row});
  }
  const stories = hits.filter(hit => hit.row.kind === "story").map(hit => hit.row);
  const places = new Set(stories.map(row => row.place).filter(Boolean));
  const targets = new Set(stories.map(row => row.url));
  const seen = new Set();
  return hits.sort((a, b) => b.score - a.score).map(hit => hit.row).filter(row => {
    if (row.kind === "place" && places.has(row.place)) return false;
    if (!row.url) return true;
    if (seen.has(row.url) || (row.kind !== "story" && targets.has(row.url))) return false;
    seen.add(row.url);
    return true;
  });
}

// Put the best hit first even when it is a person or an idea.
export function groupResults(hits) {
  const groups = new Map();
  for (const hit of hits) {
    const key = {door: "doors", story: "stories", place: "places", idea: "ideas", guide: "ideas", person: "people"}[hit.kind];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(hit);
  }
  return groups;
}

const indexes = new Map();

// Prefer a door whose description overlaps the query, even when the
// complete query missed. For a typo use shared adjacent letters/characters.
export function nearestDoors(index, query) {
  const terms = tokens(query);
  const pairs = word => [...word].slice(1).map((c, i) => word[i] + c);
  const grams = new Set(terms.flatMap(pairs));
  const doors = index.filter(doc => doc.row.kind === "door");
  const score = doc => doc.fields.flat().reduce((sum, word) =>
    sum + (terms.includes(word) ? (word === doc.title ? 30 : 10) :
      pairs(word).filter(g => grams.has(g)).length / word.length), 0);
  return doors.map(doc => ({row:doc.row, score:score(doc)}))
    .sort((a,b) => b.score - a.score).slice(0,3).map(hit => hit.row);
}

function load(src) {
  if (!indexes.has(src)) {
    indexes.set(src, fetch(src, {mode: "same-origin", redirect: "error"})
      .then(response => {
        if (!response.ok) throw new Error("Search unavailable");
        return response.json();
      }).catch(error => {
        indexes.delete(src);
        throw error;
      }));
  }
  return indexes.get(src);
}

export async function loadIndex(src, titlesOnly = false) {
  const rows = await load(src);
  if (titlesOnly) return prepare(rows);
  const chunks = [...new Set(rows.map(row => row.chunk).filter(Number.isInteger))];
  const bodies = Object.assign({}, ...await Promise.all(chunks.map(i =>
    load(src.replace(/\.json$/, "." + i + ".json")))));
  return prepare(rows.map(row => ({...row, body: bodies[row.url]})));
}

export function sentence(text, query) {
  const terms = tokens(query);
  let best = "", score = 0;
  for (const line of text.split(/(?<=[.!?])\s+|(?<=[。！？])|\n+/u)) {
    const words = tokens(line);
    const variants = new Set(words.flatMap(forms));
    const count = terms.filter(term => matches(words, term, variants)).length;
    if (count > score) {
      best = line.trim();
      score = count;
      if (score === terms.length) break;
    }
  }
  return best;
}

function snippet(node, row, query, src) {
  const show = text => { node.textContent = sentence(text, query) || node.textContent; };
  const id = row.url.match(/(?:\/stops\/|^sport\/|^(?:\.\.\/)?places\/|^)([\w.-]+)\.html$/)?.[1];
  if (row.kind !== "story" || !id) return;
  if (!src.endsWith("search.en.json")) return show(row.body || "");
  // Each query owns its own nodes. Late responses cannot overwrite newer results.
  load(src.replace("search.en.json", "sentences/" + id + ".json")).then(show).catch(() => {});
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

function showGroup(root, ui, key, rows, query, src) {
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
      const line = element("span", row.teaser);
      if (row.body) snippet(line, row, query, src);
      link.append(element("b", row.title), line);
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
  let index, timer, pending;
  let titlesOnly = !src.endsWith("search.en.json");
  field.hidden = false;

  async function fullText() {
    if (pending || !titlesOnly) return;
    status.classList.remove("amb-search-sr");
    status.textContent = ui.loading;
    try {
      pending = loadIndex(src);
      index = await pending;
      titlesOnly = false;
      update(); // Always rank the current query, even after a slow download.
    } catch {
      update(false);
      status.classList.remove("amb-search-sr");
      status.textContent = ui.error;
    } finally {
      pending = null;
    }
  }

  function update(auto = true) {
    clearTimeout(timer);
    if (!index) return;
    const hits = rank(index, field.value);
    const empty = !hits.length && !!field.value.trim();
    const waiting = titlesOnly && empty && auto;
    const suggestions = empty && !waiting ? nearestDoors(index, field.value) : [];
    const groups = groupResults(empty ? suggestions : hits);
    results.replaceChildren(...Array.from(groups, ([key, rows]) => showGroup(root, ui, key, rows, field.value, src)));
    if (titlesOnly && field.value.trim()) {
      if (waiting) {
        timer = setTimeout(fullText, 180);
      } else {
        const expand = element("button", "搜全文");
        expand.type = "button";
        expand.addEventListener("click", fullText);
        results.append(expand);
      }
    }
    results.scrollTop = 0;
    if (browse) browse.hidden = hits.length > 0 || empty;
    status.classList.toggle("amb-search-sr", !!hits.length);
    status.textContent = hits[0]?.title || (waiting ? ui.loading : empty ? ui.empty : "");
  }

  async function open() {
    if (!box.open) {
      clearTimeout(timer);
      return;
    }
    field.focus();
    if (index) return update();
    status.textContent = ui.loading;
    try {
      index = await loadIndex(src, titlesOnly);
      update();
    } catch {
      status.textContent = ui.error;
    }
  }

  box.addEventListener("toggle", open);
  if (box.open) open();
  field.addEventListener("input", event => {
    clearTimeout(timer);
    if (!event?.isComposing) update();
  });
  field.addEventListener("compositionend", () => update());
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
      const list = !browse || browse.hidden ? results : browse;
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
