// M9. Prepare each language once on first open. Queries stay in this page.
const han = /\p{Script=Han}/u;
const normalize = text => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/['’]|(?<=\p{Script=Han})\s*[·•・]\s*(?=\p{Script=Han})/gu, "")
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function tokens(text) {
  return normalize(text).match(/\p{Script=Han}+|(?:(?!\p{Script=Han})[\p{L}\p{N}])+/gu) || [];
}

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

export function prepare(rows) {
  const today = new Date().toLocaleDateString("sv-SE", {timeZone: "America/New_York"});
  const vocabulary = new Set(), frequency = new Map(), titles = new Set();
  // Join stories to the directory here to send each translated name only once.
  const names = new Map();
  for (const row of rows) if (row.kind === "person") {
    const en = han.test(row.title) ? row.people?.[0] || row.teaser : row.title;
    names.set(en, [row.title, ...(row.aliases || [])]);
  }
  return rows.map(row => {
    if (row.expires && today >= row.expires) row = {...row, teaser: ""};
    const people = row.people || [];
    const meta = [row.tour, row.district, ...(row.places || []), ...people, ...(row.years || [])];
    if (row.kind === "story") for (const name of people) meta.push(...(names.get(name) || []));
    const aliases = [...(row.aliases || [])];
    if (row.kind === "person") {
      aliases.push(...people);
      if (han.test(row.title) && row.teaser && !han.test(row.teaser)) aliases.push(row.teaser);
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
    // Store the strongest field per word or Han pair.
    const weights = new Map(), pairs = new Set();
    fields.forEach((words, i) => {
      for (const word of words) {
        if (i < 2) titles.add(word);
        for (const key of han.test(word) ? grams(word) : [word]) {
          if (!row.body && row.kind === "story" && han.test(key)) pairs.add(key);
          if (!weights.has(key)) {
            weights.set(key, [4, 3, 2, 1][i]);
            frequency.set(key, (frequency.get(key) || 0) + 1);
          }
        }
      }
    });
    return {row, title: normalize(row.title), aliases: aliases.map(normalize), fields, pairs, variants,
      vocabulary, frequency, weights, titles};
  });
}

function matches(words, term, variants, prefix = true, bases = forms(term)) {
  if (han.test(term)) return words.some(word => word.includes(term));
  return words.includes(term) || variants.has(term) ||
    bases.some(base => words.includes(base) || variants.has(base)) ||
    (prefix && words.some(word => word.startsWith(term)));
}

function grams(word) {
  const chars = [...word];
  return chars.slice(1).map((c, i) => chars[i] + c);
}
const filler = /^(a|an|the|is|are|did|do|does|was|were|in|at|to|on|by|of|and|for|can|i|you|get|what|whats|where|when|how|why|who|with|from|see|so|much|real)$/;
const expand = {st:"street", ave:"avenue", rd:"road", sq:"square"};

function oneEdit(a, b) {
  if (a.length < b.length) return oneEdit(b, a);
  if (a.length > b.length + 1) return false;
  let i = 0;
  while (i < b.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.slice(i + 1) === b.slice(i);
  return !han.test(a) && a.slice(i + 1) === b.slice(i + 1) ||
    a[i] === b[i+1] && a[i+1] === b[i] && a.slice(i+2) === b.slice(i+2);
}

function addRelated(index, hits, terms, chinese) {
  const fillerZH = /波士顿|为什么|怎么玩|有没有|有什么|什么|怎么|哪里|哪儿|为何|时候|好玩|安排|适合|最好|的好?地方/g;
  const keys = new Set(terms.flatMap(t => han.test(t) ? t.split(fillerZH).flatMap(grams) : [t]));
  const numbers = [...keys].filter(k => /^\d+$/.test(k));
  const {frequency} = index[0];
  const rarity = [...keys].filter(k => frequency.has(k)).map(k =>
    [k, Math.log(1 + index.length / frequency.get(k))]);
  for (const {row, weights} of index) {
    if (numbers.some(n => !weights.has(n))) continue;
    let score = 0, count = 0;
    for (const [key, value] of rarity) {
      if (weights.has(key)) {
        count++;
        score += weights.get(key) * value;
      }
    }
    // Require two clues or one distinctive match.
    const strong = numbers.length || (chinese && keys.size === 1) ||
      score > (chinese && keys.size <= 2 ? 10 : 16);
    if (count >= 2 || count === 1 && strong) {
      hits.push({score: chinese ? score : score / 3, row});
    }
  }
}

export function rank(index, query) {
  if (!index.length) return [];
  const {vocabulary, titles} = index[0];
  let phrase = normalize(query).replace(/的(房子|家)$/, "故居")
    .replace(/(?:安葬|埋葬|埋|葬)在?哪[里儿]?$/, " 墓地")
    .replace(/(\p{Script=Han})的?(墓地?|坟墓|教堂|故居)$/u, "$1 $2");
  // The rest of a name can disambiguate two similar spellings.
  if (/^[a-z]+ [a-z ]+$/.test(phrase)) {
    const close = new Set(index.flatMap(d => [d.title, ...d.aliases]).filter(t => oneEdit(t, phrase)));
    if (close.size === 1) phrase = [...close][0];
  }
  const joined = phrase.replaceAll(" ", "");
  const raw = [...new Set(tokens(han.test(joined) && titles.has(joined) ? joined : phrase))];
  if (!raw.length) return [];
  const question = /^(who|what|whats|where|when|how|why|can|did) /.test(phrase);
  const main = raw.filter(t => !filler.test(t) && !(question && t === "it"));
  const terms = (main.length ? main : raw).map((t,i) => {
    if (i && Object.hasOwn(expand, t)) return expand[t];
    if (/^(?:[a-z]{4,}|\p{Script=Han}{3,})$/u.test(t) && !vocabulary.has(t) && !titles.has(t)) {
      if (han.test(t) && [...titles].some(word => word.includes(t))) return t;
      const close = [...titles].filter(word => oneEdit(t, word));
      if (close.length === 1) return close[0];
    }
    return t;
  });
  const corrected = terms.join(" ");
  const searches = terms.map(term => {
    const bases = forms(term);
    const prefix = /^\d+$/.test(term) || !bases.length && !vocabulary.has(term);
    return {term, bases, prefix};
  });
  const pairs = terms.filter(term => han.test(term)).flatMap(grams);
  const hits = [];
  for (const doc of index) {
    if (!doc.row.body && doc.row.kind === "story" && pairs.some(pair => !doc.pairs.has(pair))) continue;
    let score = 0;
    for (const {term, bases, prefix} of searches) {
      const field = doc.fields.findIndex((words, i) => matches(words, term, doc.variants[i], prefix, bases));
      if (field < 0) {
        score = 0;
        break;
      }
      score += [6, 3, 1, 1][field];
      if (field === 1 && ["guide","door"].includes(doc.row.kind)) score += 4;
      if (doc.fields[field].includes(term)) score++;
    }
    if (!score) continue;
    if ([phrase, corrected].some(s => doc.title === s || doc.aliases.includes(s))) score += 20 * terms.length;
    else if (doc.title.startsWith(phrase)) score += 5 * terms.length;
    hits.push({score, row: doc.row});
  }
  // Retry against the bodies before offering partial Chinese matches.
  if (!hits.length && index.some(d => d.row.chunk != null && d.row.body === undefined)) return [];
  if ((!pairs.length && terms.length >= 3) || (!hits.length && (pairs.length > 1 || question))) {
    addRelated(index, hits, terms, pairs.length > 0);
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

// Rank doors by words and adjacent letters.
export function nearestDoors(index, query) {
  const terms = tokens(query);
  const overlap = new Set(terms.flatMap(grams));
  const doors = index.filter(doc => doc.row.kind === "door");
  const score = doc => doc.fields.flat().reduce((sum, word) =>
    sum + (terms.includes(word) ? (word === doc.title ? 30 : 10) :
      grams(word).filter(g => overlap.has(g)).length / word.length), 0);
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
      const line = element("span", row.kind === "person" && han.test(row.title) && !han.test(row.teaser)
        ? "" : row.teaser);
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
