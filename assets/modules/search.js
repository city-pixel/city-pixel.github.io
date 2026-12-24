const han = /\p{Script=Han}/u;
const normalize = text => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/['’]|(?<=\p{Script=Han})\s*[·•・]\s*(?=\p{Script=Han})/gu, "")
  .replace(/冬[天季]/g, "冬日")
  .replace(/(?<![0-9])([1-9半一二三四五六七八九两])\s*[天日](?:行程|游)?/g,
    (_, n) => ("一两三四五六七八九"[n-1] || (n === "二" ? "两" : n)) + "日")
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function tokens(text) {
  return normalize(text).match(/\p{Script=Han}+|(?:(?!\p{Script=Han})[\p{L}\p{N}])+/gu) || [];
}

function forms(word) {
  if (/^abolition(?:ists?|ism)?$/.test(word)) return ["abolition"];
  if (!/^[a-z]{4,}$/.test(word) || word === "parking") return [];
  if (/ie[sd]$/.test(word)) return [word.slice(0, -3) + "y"];
  if (/(?:ches|shes|xes|sses|zes)$/.test(word)) return [word.slice(0, -2)];
  if (/[^sui]s$/.test(word)) return [word.slice(0, -1)];
  const stem = word.replace(/(?:ed|ing)$/, "");
  if (stem === word || stem.length < 3) return [];
  if (/([bdgmnprt])\1$/.test(stem)) return [stem.slice(0, -1)];
  return [stem, stem + "e"];
}

// A question that opens at its own answer. Its search words are subjects, not names for it.
const asked = row => row.kind === "idea" && row.url?.includes("#");

// A theme page or a guide touches on nearly everything, so its text answers only when no story does.
const broad = row => ["idea", "guide"].includes(row.kind) && row.body && !asked(row);

export function prepare(rows, more = "") {
  const today = new Date().toLocaleDateString("sv-SE", {timeZone: "America/New_York"});
  const same = new Map();
  for (const group of rows[0]?.words || []) for (const word of group) same.set(word.replace("~", ""), group);
  const vocabulary = new Set(), frequency = new Map(), titles = new Set();
  const names = new Map(), fold = new Map(((rows[0]?.han || "") + more).match(/../g)?.map(p => [...p]));
  for (const row of rows) if (row.kind === "person") {
    const en = han.test(row.title) ? row.people?.[0] || row.teaser : row.title;
    names.set(en, [row.title, ...(row.aliases || [])]);
  }
  return rows.map(row => {
    if (row.expires && today >= row.expires) row = {...row, teaser: ""};
    const people = row.people || [];
    const [place, ...streets] = row.places || [];
    const meta = [row.tour, row.district, ...streets, ...people, ...(row.years || [])];
    if (row.kind === "story") for (const name of people) meta.push(...(names.get(name) || []));
    const aliases = [place, ...(row.aliases || [])].filter(Boolean);
    if (row.kind === "person") {
      aliases.push(...people);
      if (han.test(row.title) && row.teaser && !han.test(row.teaser)) aliases.push(row.teaser);
    }
    const fields = [row.title, [...meta, ...aliases].join(" "), (row.teaser || "") + " " + (row.line || ""), !broad(row) && row.body || ""].map(tokens);
    const weights = new Map();
    fields.forEach((words, i) => {
      for (const word of words) {
        if (i < 2) titles.add(word);
        if (!han.test(word)) vocabulary.add(word);
        for (const key of han.test(word) ? grams(word) : [word, ...forms(word)]) {
          if (!weights.has(key)) {
            weights.set(key, [4, 3, 2, 1][i]);
            frequency.set(key, (frequency.get(key) || 0) + 1);
          }
        }
      }
      for (const base of words.flatMap(forms)) {
        words.push(base);
        vocabulary.add(base);
      }
    });
    return {row, fold, titles, same, gaps: rows[0].gaps, labels: [row.title, ...(asked(row) ? [] : aliases)].map(normalize), subjects: asked(row) ? aliases.map(normalize) : [], fields,
      vocabulary, frequency, weights};
  });
}

function matches(words, term, prefix = true, bases = forms(term)) {
  if (han.test(term)) return words.some(word => word.includes(term));
  return words.includes(term) || bases.some(base => words.includes(base)) ||
    (prefix && words.some(word => word.startsWith(term)));
}

function grams(word) {
  const chars = [...word];
  return chars.slice(1).map((c, i) => chars[i] + c);
}
// A visitor's word and the words this site uses for the same thing. One Chinese
// character is enough to recognize a question, but not a page.
function meanings(term, same) {
  const base = [term, ...forms(term)];
  const group = base.map(word => same.get(word)).find(Boolean) || [];
  return [...new Set([...base, ...group.filter(word => !/[ ~]/.test(word) && (!han.test(word) || word.length > 1))])];
}

function weigh(weights, words) {
  return Math.max(0, ...words.map((word, i) => {
    const found = weights.get(word) || (han.test(word) && word.length > 2 ? Math.min(...grams(word).map(g => weights.get(g) || 0)) : 0);
    return i && found ? Math.max(.5, found - 1) : found;
  }));
}

// The ideas in a query: Latin words, and in Chinese known words first, then character pairs.
function ideas(terms, same) {
  const found = new Map();
  for (let term of terms) {
    if (!han.test(term)) {
      if (!filler.test(term)) found.set(term, meanings(term, same));
      continue;
    }
    for (const word of [...same.keys()].filter(w => han.test(w)).sort((a,b) => b.length - a.length)) {
      if (!term.includes(word)) continue;
      found.set(same.get(word)[0], meanings(word, same));
      term = term.replace(word, " ");
    }
    for (const gram of term.split(fillerZH).flatMap(t => t.split(" ")).flatMap(grams)) found.set(gram, [gram]);
  }
  return found;
}

const fillerZH = /波士顿|为什么|怎么玩|有没有|有什么|什么|怎么|哪里|哪儿|为何|时候|好玩|安排|适合|最好|的好?地方|在哪|去哪|多久|逛|喜欢|那[个条座]|这[个条座]|可以|能不能|参观|攻略|路线|一个|景点|想|有|的|从|和/g;
const filler = /^(a|an|the|is|are|did|do|does|was|were|in|at|to|on|by|of|and|for|can|i|you|get|what|whats|where|when|how|why|who|with|from|see|so|much|real|really|actually|ever|should|would|could|will|its|that|which|if|or|be|been|have|has|had|any|anyone|anything|anywhere|some|somewhere|we|us|out|they|like|come|came)$/;
// Words about a visit or a kind of answer. They help to rank, but a page
// that never says "tickets" can still be the answer to "tickets Gardner".
const soft = /^(boston|tickets?|prices?|costs?|fees?|admission|entry|hours?|open|opening|clos(?:e|ed|ing)|times?|visit(?:ing|ors?)?|tours?|things?|places?|best|great|good|histor(?:y|ic)|facts?|near(?:by)?|take|go|use|find|show|there|this|my|me|about|today|cheap|downtown|city|people|locals|whole|happen(?:ed)?|eat|ate|food|lunch|dinner)$/;
const softZH = /门票|票价|多少钱|价格|价钱|收费|(?:开放|营业)?时间|几点[开关]?[门放]?|怎么[走去玩坐]|如何|可以|能不能|能|参观|进去|历史|故事|介绍|附近|地方|哪[里儿]|市中心|波士顿|[从到看吗的在有去坐]/g;
// One page answers these wherever the reader is standing.
const answers = [
  [/^(?:toilets?|restrooms?|bathrooms?|washrooms?|wc)$/, /厕所|洗手间|卫生间|公厕/, "guides/accessible-walks.html"],
  [/^(?:rents?|housing|apartments?)$/, /房[价租]|租房|买房/, "lenses/money.html#why-why-is-boston-rent-so-high-and-what-does-a-household-pay"],
];
// What people ask before a trip, in whatever words, has one page that answers it.
const plans = [
  [/\b(?:subway|metro|train|bus|t|mbta)\b.*\b(?:costs?|prices?|fares?|pay|tickets?)\b|\b(?:costs?|prices?|fares?|pay|tickets?)\b.*\b(?:subway|metro|train|bus|mbta)\b|(?:地铁|公交).*(?:票|多少钱|付)/, "getting-around.html#paying"],
  [/\b(?:rain|rains|rainy|raining)\b(?!.*\bgraduation)|^(?!.*毕业).*(?:下雨|雨天)/, "guides/rainy-day.html#answer"],
  [/\b(?:do|things|go)\b.*\b(?:night|evening|dark)\b|晚上.*(?:玩|去哪|做什么|好去处)/, "guides/night-walk.html"],
  [/\b(?:sit|sitting)\b|长椅|歇脚|坐一坐|坐坐/, "before-you-come.html#restrooms-seats"],
  [/\bharvard\b.*\bdowntown\b|\bdowntown\b.*\bharvard\b|哈佛.*市中心|市中心.*哈佛/, "getting-around.html#harvard-square"],
  [/老人|老年人|长辈|爸妈|走不动|婴儿车|\b(?:strollers?|elderly|seniors?|grandparents|parents)\b/, "guides/accessible-walks.html"],
  [/\b(?:foliage|fall colou?rs|fall leaves|leaves (?:turn|change))\b|枫叶|红叶|赏枫/, "before-you-come.html#leaves"],
  [/\b(?:best|good) (?:time|month|season|weather)\b|几月|什么季节/, "before-you-come.html#seasons"],
  [/\b(?:fenway|red sox)\b.*\btickets?\b|(?:芬威|红袜).*票/, "before-you-come.html#book-ahead"],
  [/\bapp\b.*\b(?:offline|internet|wi ?fi|data|signal)\b|\b(?:offline|internet|wi ?fi|data|signal)\b.*\bapp\b|没网|断网|流量/, "app.html"],
  [/^(?:salem|塞勒姆)$/, "before-you-come.html#salem-or-plymouth"],
  [/^(?:ferry|ferries|渡轮|轮渡)$/, "places/look-rowes-wharf.html#ask-logan-boat"],
];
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

// Famous places this site doesn't cover. Sharing a word with them isn't a match.
const elsewhere = /塞勒姆|鳕鱼角|科德角|普利茅斯|纽约|机场|燕京/;

function addRelated(index, hits, terms, chinese, near, question, numbers, joined) {
  // One word the site never uses must not empty the whole search. Judge a
  // question by the words we do know, as long as they are a fair share of it.
  const {frequency, same} = index[0];
  const often = words => Math.max(...words.map(w => frequency.get(w) || 0));
  const wanted = [...ideas(terms, same).values()];
  const known = wanted.filter(often);
  const away = terms.join(" ").match(elsewhere)?.[0];
  const keys = chinese && !away && known.length * 3 >= wanted.length ? known : wanted;

  for (const {row, weights, labels, subjects} of index) {
    if (away && !weigh(weights, [away])) continue;
    if (row.kind === "person" && !row.line || numbers.some(n => !weights.has(n))) continue;
    let score = 0, count = 0, best = 0;
    for (const key of keys) {
      const weight = weigh(weights, key);
      if (weight) {
        count++;
        best = Math.max(best, weight);
        score += weight * Math.log(1 + index.length / often(key));
      }
    }
    // The question spells out this page's whole name.
    const whole = names => names.some(l => l.length > 2 && joined.includes(l));
    const called = chinese && score && whole(labels);
    if (chinese && score) score += called ? 20 : whole(subjects) ? 12 : 0;
    const enough = count >= 2 && count * (question ? 3 : 2) >= keys.length;
    const rare = question && keys.length < (chinese ? 5 : 3) && score > 12;
    if ((best > 1 || numbers.length) && (enough || rare || called || chinese && keys.length === 1 && count)) {
      hits.push({score: chinese ? score : score / 3, row});
    } else if (score > (near[0]?.score || 0)) near[0] = {score, row};
  }
}

export function rank(index, query, near = []) {
  if (!index.length) return [];
  const {vocabulary, titles, fold, frequency, same} = index[0];
  let phrase = normalize(query.replace(/./g, c => fold.get(c) || c));
  if (!titles.has(phrase)) phrase = phrase.replace(/的(房子|家)$/, "故居")
    .replace(/(?:安葬|埋葬|埋|葬)在?哪[里儿]?$/, " 墓地")
    .replace(/在哪[里儿]?$/, "")
    .replace(/(\p{Script=Han})的?(墓地?|坟墓|教堂|故居)$/u, "$1 $2");
  if (/^[a-z]+ [a-z ]+$/.test(phrase)) {
    const close = new Set(index.flatMap(d => d.labels).filter(t => oneEdit(t, phrase)));
    if (close.size === 1) phrase = [...close][0];
  }
  for (const [word, group] of same) if (/^[a-z]+ /.test(word) && ` ${phrase} `.includes(` ${word} `))
    phrase = ` ${phrase} `.replace(` ${word} `, ` ${group[0]} `).trim();
  // "Paul Revere's house" is the Paul Revere House.
  const said = [phrase, phrase.replace(/\b([a-z]{3,})s\b/g, "$1")];
  const joined = phrase.replaceAll(" ", "");
  const raw = [...new Set(tokens(han.test(joined) && titles.has(joined) ? joined : phrase))];
  if (!raw.length) return [];
  const question = /^(who|what|whats|where|when|how|why|can|did) |[吗哪谁怎何的]|几点|多久|什么/.test(phrase);
  const main = raw.flatMap(t => {
    if (/^[a-z]{6,}$/.test(t) && !vocabulary.has(t)) {
      for (let i = 3; i <= t.length - 3; i++) {
        const parts = [t.slice(0,i), t.slice(i)];
        if (parts.every(w => titles.has(w))) return parts;
      }
    }
    return t;
  }).filter(t => !filler.test(t) && !(question && t === "it"));
  const terms = (main.length ? main : raw).map((t,i) => {
    if (i && Object.hasOwn(expand, t)) return expand[t];
    if (/^(?:[a-z]{4,}|\p{Script=Han}{3,})$/u.test(t) && !vocabulary.has(t) && !titles.has(t)) {
      if (han.test(t) && [...titles].some(word => word.includes(t))) return t;
      const close = [...titles].filter(word => oneEdit(t, word));
      if (close.length === 1 && !filler.test(close[0])) return close[0];
    }
    return t;
  });
  const chinese = han.test(phrase);
  const answer = answers.find(([en, zh]) => zh.test(phrase) || terms.some(t => en.test(t) && !(t === "rent" && / rent (?:a|bikes?|cars?) /.test(phrase + " "))));
  const plan = plans.find(([re]) => (chinese || question || terms.length > 1 || re.source[0] === "^") && re.test(phrase))?.[1];
  const lead = answer ? answer[2] : plan;
  near.sure = !!lead && index.some(d => d.row.url === lead);
  const needed = terms.filter(t => !soft.test(t) && !answer?.[0].test(t));
  const must = needed.length ? needed : terms;
  near.words = must;
  const numbers = terms.filter(t => /^\d+$/.test(t));
  const named = name => name.length >= 2 && said.some(q => ` ${q} `.includes(` ${name.replace(/^the /, "")} `));
  const weak = chinese ? !grams(phrase).some(g => frequency.get(g) === 1) : must.length > 1;
  const hits = [], extra = [];
  for (const doc of index) {
    const name = doc.labels.slice(0, doc.row.places ? 2 : 1).some(named);
    let score = 0, strong = false, worst = 0;
    for (const term of terms) {
      const bases = forms(term);
      const prefix = /^\d+$/.test(term) || !bases.length && !vocabulary.has(term);
      let field = doc.fields.findIndex(words => matches(words, term, prefix, bases));
      let other = 0;
      if (field < 0 && !han.test(term)) {
        const alike = meanings(term, same).filter(word => word !== term);
        field = doc.fields.findIndex(words => alike.some(word => words.includes(word)));
        other = 1;
      }
      if (field < 0) {
        if (!must.includes(term)) continue;
        score = 0;
        break;
      }
      if (field < 3 && must.includes(term)) strong = true;
      if (!must.includes(term)) {
        score += .5;
        continue;
      }
      worst = Math.max(worst, field);
      score += [6, 3, 1, 1][field] - other / 2;
      if (field === 1 && ["guide","door"].includes(doc.row.kind)) score += 2;
      if (doc.fields[field].includes(term)) score++;
    }
    if (lead && doc.row.url === lead) score += 99;
    if (!score) {
      if (name && numbers.every(n => doc.weights.has(n)) &&
          (doc.labels[0].length > 2 || terms.every(t => t.length > 1))) extra.push(doc);
      continue;
    }
    if (!strong && score < 99 && !numbers.length && weak &&
        !index.some(d => d.row.url === doc.row.url && d.labels.includes(phrase))) continue;
    if (asked(doc.row) && (question ? must.length > 1 : must.length > 2)) score += 3;
    if (must.length > 1 && [phrase, must.join(" ")].some(s => doc.subjects.includes(s))) score += 5;
    if (name) score += 18;
    if (terms.length > 2 && doc.labels.some(l => l.includes(phrase))) score += 9;
    if ([phrase, terms.join(" "), must.join(" ")].some(s => doc.labels.includes(s))) score += 20 * terms.length;
    else if (doc.labels[0].startsWith(phrase)) score += 5 * terms.length;
    hits.push({score, worst, row: doc.row});
  }
  // A page whose whole name is in the query is judged by that name first.
  const called = index.some(d => d.row.kind === "story" && d.labels.some(l => l.length > 3 && joined.includes(l)));
  if (!hits.length && chinese && !called) {
    const rest = phrase.replace(softZH, " ").match(/\S{2,}/g)?.join(" ");
    const found = rest && phrase.match(softZH)?.some(w => w === "吗" || w.length > 1) ? rank(index, rest, near) : [];
    if (found.length) return found;
  }
  if (!hits.length && index.some(d => d.row.chunk != null && d.row.body === undefined)) return [];
  const full = hits.length;
  if (!chinese && must.length >= 3 || !hits.length)
    addRelated(index, hits, must, chinese, near, question, numbers, joined);
  if (!hits.length && must.length < 3) for (const {row, fields} of index) if (broad(row)) {
    const words = fields.flat().concat(tokens(row.body));
    if (must.every(t => matches(words, t, false))) hits.push({score: 1, worst: 3, row});
  }
  hits.sort((a,b) => b.score - a.score);
  // A page whose name is in the query leads, unless a question matches every word of it.
  hits.splice(hits.length > 2 && !(full && hits[0].worst < 3 && asked(hits[0].row)) ? 0 : 1, 0, ...extra);
  // A row marked `own` answers its own question and no other.
  const rows = hits.map(hit => hit.row).filter(row => !row.own || alike(index, row, phrase));
  const stories = rows.filter(row => row.kind === "story");
  const seen = new Set();
  return rows.filter(row => {
    if (row.kind === "place" && row.place && stories.some(r => r.place === row.place)) return false;
    if (!row.url) return true;
    if (seen.has(row.url) || (row.kind !== "story" && stories.some(r => r.url === row.url))) return false;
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

// How much of these words a page or a question holds, 0 to 1. Rare words count for more.
const loose = /[是的了出来吗怎多少几在去看好不要会能到从谁哪什么呢吧给这那有没把被上下里个和为想做玩]/;
function cover(index, words, weights) {
  const {frequency, same} = index[0];
  let all = 0, held = 0, known = true;
  for (const key of ideas(words, same).values()) {
    if (/为什么|意思/.test(key[0]) || han.test(key[0]) && key[0].length === 2 && loose.test(key[0])) continue;
    const often = Math.max(...key.map(w => frequency.get(w) || 0)), rare = Math.log(1 + index.length / (often || 1));
    all += rare;
    known &&= often > 0;
    held += rare * [0, .35, 1][Math.ceil(Math.min(2, weigh(weights, key)))];
  }
  return {held: all ? held / all : 1, known};
}
// Does this title ask what the reader asks, in other words?
const alike = (index, row, query) => cover(index, tokens(row.title),
  new Map(tokens(query).flatMap(t => han.test(t) ? grams(t) : [t, ...forms(t)]).map(w => [w, 4]))).held >= .7;
// The best of the first three results.
export function share(index, hits, words, query) {
  return Math.max(...[...groupResults(hits).values()].flat().slice(0, 3).map(row => {
    const {held, known} = cover(index, words, index.find(d => d.row === row).weights);
    return /^(?:idea|guide)$/.test(row.kind) && alike(index, row, query) ? 1 : held + (known && asked(row) ? .15 : 0);
  }));
}
const asking = /^(?:who|what|whats|where|when|how|why|can|could|did|is|are|do|does|which|was|were) |[吗哪谁怎何几多不]|什么/;

// An honest line for what we leave out, an empty search or a weak match.
export function uncovered(index, query, hits, {words, sure}) {
  const q = normalize(query), gaps = index[0]?.gaps;
  return q && (gaps?.find(gap => new RegExp(gap.find, "u").test(q)) ||
    gaps?.find(gap => hits.length ? gap.weak && !sure && asking.test(q) && share(index, hits, words, q) < (han.test(q) ? .5 : .66) : gap.empty));
}

const indexes = new Map();

export function nearestDoors(index, query) {
  const keys = grams(normalize(query));
  const score = d => keys.filter(g => d.labels[0].includes(g)).length;
  return index.filter(d => d.row.kind === "door").sort((a,b) => score(b)-score(a)).slice(0,3).map(d => d.row);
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
  return prepare(rows.map(row => ({...row, body: bodies[row.url]})).concat(bodies.links || []), bodies.han);
}

// The line that answers, and an address that opens at it. A sentence deep in a
// story gets a text fragment, which browsers that lack it ignore.
export function passage(row, query, text, index) {
  const {fold, frequency, same} = index[0];
  const phrase = normalize(query.replace(/./g, c => fold.get(c) || c));
  const own = tokens(row.title + " " + (row.places || []).slice(0, 1));
  const keys = [...ideas(tokens(phrase), same).values()];
  const count = line => {
    const words = tokens(line);
    words.push(...words.flatMap(forms));
    let score = 0, fresh = 0;
    for (const key of keys) {
      const at = key.findIndex(word => words.some(w => han.test(word) ? w.includes(word) : w === word));
      if (at < 0) continue;
      const rare = Math.log(1 + index.length / (Math.max(...key.map(w => frequency.get(w) || 0)) || 1)) * (at ? .8 : 1);
      const named = own.some(w => key.some(k => han.test(k) ? w.includes(k) : w === k));
      score += named || soft.test(key[0]) ? rare / 5 : rare;
      if (!named) fresh += rare;
    }
    return {score, fresh};
  };
  // A guide's mistake, put right in the next breath, is never shown without the correction.
  const parts = (text || "").split(/(?<=[.!?][”"’]?)\s+|(?<=[。！？][”’]?)(?![”’])|\n+/u).filter(Boolean);
  const label = /^(?:Nora|Dan|诺拉|丹)[:：]\s*/;
  const answered = /^(?:Nora|Dan|诺拉|丹)[:：]\s*(?:No\b|Not\b|Nope|Actually|Except|Wrong|Never|(?:He|She|It|They|That)(?: probably| almost certainly)? (?:didn|wasn|isn|weren|never|did not|was not)|不|没|其实|错|才不|并不|他没|她没)/;
  let line = row.line || row.teaser, best = count(line || ""), deep = false;
  if (row.kind === "person" && !row.line && han.test(row.title) && !han.test(line)) line = "";
  let next = "";
  if (!asked(row)) for (const [i, said] of parts.entries()) {
    const now = count(said);
    if (now.score > best.score + .01) {
      best = now;
      line = said.trim();
      const right = label.test(parts[i + 1]) && (answered.test(parts[i + 1]) ? 1 : /^(?:By (?:later|most) accounts|后来的说法)/.test(parts[i + 2]) ? 2 : 0);
      next = right ? parts[i + right].trim() : "";
      deep = true;
    }
  }
  const plain = text => text?.replace(label, "");
  const words = plain(line);
  const url = deep && best.fresh && !row.url.includes("#")
    ? row.url + "#:~:text=" + encodeURIComponent(words).replace(/-/g, "%2D") : row.url;
  return {line: words && words + (next && " " + plain(next)), url};
}

export function sentence(text, query) {
  const terms = tokens(query);
  let best = "", score = 0;
  for (const line of text.split(/(?<=[.!?])\s+|(?<=[。！？])|\n+/u)) {
    const words = tokens(line);
    words.push(...words.flatMap(forms));
    const count = terms.filter(term => matches(words, term)).length;
    if (count > score) {
      best = line.trim();
      score = count;
      if (score === terms.length) break;
    }
  }
  return best;
}

function snippet(link, node, root, row, query, src, index) {
  const show = text => {
    const {line, url} = passage(row, query, text, index);
    node.textContent = line || node.textContent;
    link.href = root + url;
  };
  const id = row.url.match(/([\w.-]+)\.html(?:#([\w-]+))?$/)?.slice(1).filter(Boolean).join("--");
  if (!id || !row.body) return show("");
  if (!src.endsWith("search.en.json")) return show(row.body || "");
  load(src.replace("search.en.json", "sentences/" + id + ".json")).then(show).catch(() => {});
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

function showGroup(root, ui, key, rows, query, src, index) {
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
      if (query.trim()) snippet(link, line, root, row, query, src, index);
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

function showGap(root, gap) {
  const section = element("section");
  section.className = "amb-search-gap";
  const link = element("a", gap.see);
  link.href = root + gap.page;
  section.append(element("p", gap.line), link);
  if (gap.official) {
    const other = element("a", gap.name + " ↗");
    other.href = gap.official;
    other.rel = "noopener";
    section.append(other);
  }
  return section;
}

function init(box) {
  const {src, root, ui: labels} = box.dataset;
  if (!/^(?:\.\.?\/)*assets\/data\/search\.(?:en|zh-Hans|zh)\.json$/.test(src)) return;
  const ui = JSON.parse(labels);
  const find = s => box.querySelector(s);
  const field = find("input");
  const trigger = find("summary");
  const status = find('[role="status"]');
  const results = find(".amb-search-results");
  const browse = find(".amb-search-browse");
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
      update();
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
    const near = [], hits = rank(index, field.value, near);
    const empty = !hits.length && !!field.value.trim();
    const waiting = titlesOnly && empty && auto;
    const suggestion = empty && !waiting && (near[0]?.row || nearestDoors(index, field.value)[0]);
    const groups = suggestion ? new Map([["near", [suggestion]]]) : groupResults(hits);
    const gap = !waiting && uncovered(index, field.value, hits, near);
    if (gap && empty && !gap.empty) groups.clear();
    results.replaceChildren(...(gap ? [showGap(root, gap)] : []),
      ...Array.from(groups, ([key, rows]) => showGroup(root, ui, key, rows, field.value, src, index)));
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
    const said = gap && !gap.empty;
    status.classList.toggle("amb-search-sr", !!hits.length || said);
    status.textContent = said ? gap.line : hits[0]?.title || (waiting ? ui.loading : empty ? ui.empty : "");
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
  if (!globalThis.IntersectionObserver) boxes.forEach(init);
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
