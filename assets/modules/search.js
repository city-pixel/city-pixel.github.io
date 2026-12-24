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

const asked = row => row.kind === "idea" && row.url?.includes("#");

const broad = row => ["idea", "guide"].includes(row.kind) && row.body && !asked(row);

export function prepare(rows, more = "", lines) {
  const today = new Date().toLocaleDateString("sv-SE", {timeZone: "America/New_York"});
  const same = new Map();
  for (const group of rows[0]?.words || []) for (const word of group) same.set(word.replace("~", ""), group);
  const vocabulary = new Set(), frequency = new Map(), titles = new Set();
  const names = new Map(), fold = new Map(((rows[0]?.han || "") + more).match(/../g)?.map(p => [...p]));
  for (const row of rows) if (row.kind === "person") {
    const en = han.test(row.title) ? row.people?.[0] || row.teaser : row.title;
    names.set(en, [row.title, ...(row.aliases || [])]);
  }
  const visit = {spots: [], async open() {
    if (lines && !visit.spots.length) visit.spots = (await lines().catch(() => [])).map(([names, title, url, area, lines]) =>
      ({names: [...new Set(names.map(normalize))], title, url, area, lines}));
  }};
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
    return {row, fold, titles, same, visit, gaps: rows[0].gaps, labels: [row.title, ...(asked(row) ? [] : aliases)].map(normalize), subjects: asked(row) ? aliases.map(normalize) : [], fields,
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
const cut = globalThis.Intl?.Segmenter && new Intl.Segmenter("zh", {granularity: "word"});
function parts(text) {
  const words = [];
  let run = "";                 // a foreign name comes back one character at a time
  for (const {segment} of cut ? cut.segment(text) : []) {
    if (segment.length < 2) { run += segment; continue; }
    words.push(run, segment);
    run = "";
  }
  const kept = [...words, run].filter(w => w.length > 1);
  return kept.length ? kept : [text];
}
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

function ideas(terms, same, neat = false) {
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
    for (const gram of term.split(fillerZH).flatMap(t => t.split(" ")).flatMap(t => neat ? parts(t) : t).flatMap(grams)) found.set(gram, [gram]);
  }
  return found;
}

const fillerZH = /哪一?年|多少|多[高深宽重远长大]|要不要|是不是|用不用|该不该|会不会|需要|波士顿|为什么|怎么玩|有没有|有什么|什么|怎么|哪里|哪儿|为何|时候|好玩|安排|适合|最好|的好?地方|在哪|去哪|多久|逛|喜欢|那[个条座]|这[个条座]|可以|能不能|参观|攻略|路线|一个|景点|想|有|的|从|和/g;
const filler = /^(a|an|the|is|are|did|do|does|was|were|in|at|to|on|by|of|and|for|can|i|you|get|what|whats|where|when|how|why|who|with|from|see|so|much|real|really|actually|ever|should|would|could|will|its|that|which|if|or|be|been|have|has|had|any|anyone|anything|anywhere|some|somewhere|we|us|out|they|like|come|came)$/;
const soft = /^(boston|tickets?|prices?|costs?|fees?|admission|entry|hours?|open|opening|clos(?:e|ed|ing)|times?|visit(?:ing|ors?)?|tours?|things?|places?|best|great|good|histor(?:y|ic)|facts?|near(?:by)?|take|go|use|find|show|there|this|my|me|about|today|cheap|downtown|city|people|locals|whole|happen(?:ed)?|eat|ate|food|lunch|dinner)$/;
const softZH = /门票|票价|多少钱|价格|价钱|收费|(?:开放|营业)?时间|几点[开关]?[门放]?|怎么[走去玩坐]|如何|可以|能不能|能|参观|进去|历史|故事|介绍|附近|地方|哪[里儿]|市中心|波士顿|[从到看吗的在有去坐]/g;
const answers = [
  [/^(?:toilets?|restrooms?|bathrooms?|washrooms?|wc)$/, /厕所|洗手间|卫生间|公厕/, "before-you-come.html#restrooms-seats", "guides/accessible-walks.html"],
  [/^(?:rents?|housing|apartments?)$/, /房[价租]|租房|买房/, "lenses/money.html#why-why-is-boston-rent-so-high-and-what-does-a-household-pay"],
];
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

const elsewhere = /塞勒姆|鳕鱼角|科德角|普利茅斯|纽约|机场|燕京/;

function addRelated(index, hits, terms, chinese, near, question, numbers, joined, neat) {
  const {frequency, same} = index[0];
  const often = words => Math.max(...words.map(w => frequency.get(w) || 0));
  const wanted = [...ideas(terms, same, neat).values()].filter(key => !neat || !loose.test(key[0]));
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
  const said = [phrase, phrase.replace(/\b([a-z]{3,})s\b/g, "$1")];
  const joined = phrase.replaceAll(" ", "");
  const raw = [...new Set(tokens(han.test(joined) && titles.has(joined) ? joined : phrase))];
  if (!raw.length) return [];
  const question = /^(who|what|whats|where|when|how|why|can|did) |[吗哪谁怎何的]|几点|多[久少高深宽重远长大]|什么/.test(phrase);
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
  near.lead = lead;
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
    if (lead && doc.row.url === lead || answer?.[3] && doc.row.url === answer[3]) score += 99;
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
  if (!hits.length && chinese && question) addRelated(index, hits, must, chinese, near, question, numbers, joined, true);
  if (!hits.length && must.length < 3) for (const {row, fields} of index) if (broad(row)) {
    const words = fields.flat().concat(tokens(row.body));
    if (must.every(t => matches(words, t, false))) hits.push({score: 1, worst: 3, row});
  }
  hits.sort((a,b) => b.score - a.score);
  hits.splice(hits.length > 2 && !(full && hits[0].worst < 3 && asked(hits[0].row)) ? 0 : 1, 0, ...extra);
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
    const key = hit.best === "near" ? "near" : hit.best ? "best" : {door: "doors", visit: "visit", story: "stories", place: "places", idea: "ideas", guide: "ideas", person: "people"}[hit.kind];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(hit);
  }
  return groups;
}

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
const alike = (index, row, query) => cover(index, tokens(row.title),
  new Map(tokens(query).flatMap(t => han.test(t) ? grams(t) : [t, ...forms(t)]).map(w => [w, 4]))).held >= .7;
export function share(index, hits, words, query) {
  return Math.max(...[...groupResults(hits).values()].flat().slice(0, 3).map(row => {
    const {held, known} = cover(index, words, index.find(d => d.row === row).weights);
    return /^(?:idea|guide)$/.test(row.kind) && alike(index, row, query) ? 1 : held + (known && asked(row) ? .15 : 0);
  }));
}
const asking = /^(?:who|what|whats|where|when|how|why|can|could|did|is|are|do|does|which|was|were) |[吗哪谁怎何几多不]|什么/;

export function uncovered(index, query, hits, {sure, strong = 1}) {
  const q = normalize(query), gaps = index[0]?.gaps;
  return q && (gaps?.find(gap => new RegExp(gap.find, "u").test(q)) ||
    gaps?.find(gap => hits.length ? gap.weak && !sure && strong < (han.test(q) ? .62 : .71) : gap.empty));
}

const kinds = [
  ["c", /\b(?:wheelchairs?|strollers?|accessible|accessibility|elevators?|step free)\b/, /轮椅|推车|婴儿车|无障碍|电梯/, ["access", "无障碍"]],
  ["b", /\b(?:book|booking|reserve|reservations?|in advance)\b/, /预约|预订|预定|提前|订票/, ["booking", "预约"]],
  ["a", /\b(?:how much|costs?|prices?|fees?|tickets?|admission|entry|free|pay|expensive|cheap)\b/, /多少钱|票价?|收费|免费|要钱|花钱|价格|贵不贵/, ["prices", "票价"]],
  ["h", /\b(?:hours?|open|opens|opening|closes?|closed|closing|what time|when (?:do|does) .* run)\b/, /几点|[开关]门|开放|营业|[闭开]馆|关闭|开着|开吗|开不开|休息/, ["hours", "开放时间"]],
  ["w", /\b(?:(?:get|go|getting|walk) (?:to|from|there)|reach|directions?|nearest|closest|(?:which|what) (?:line|station|stop|train|t|bus))\b/, /怎么[去走到坐]|怎样去|如何[去到]|哪一?站|地铁站|坐(?:什么|几号|哪)/, ["getting there", "怎么去"]],
  ["i", /^where(?:s| is| are| exactly)\b|\b(?:address|located|location)\b/, /[在是]哪[里儿]?[呀啊呢]?$|地址|位置/, ["where it is", "在哪里"]],
  ["v", /^(?:can|could|is|are|do|may) .*\b(?:inside|enter|visit|visitors|climb|tours?|go (?:in|into|up|on))\b|^(?!.*\b(?:harvard|walking)\b).+ tours?$/, /进去|能进|参观|爬|登顶|上去/, ["visiting", "参观"]],
];
const notVisit = /^(?:why|who|when (?:did|was|were))\b|\bhow (?:long|far|old|tall|high|deep|big|many|come)\b|为什么|为何|谁|多[久长远高大]|怎么(?:有|会|来)|哪年/;
const beside = /^(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?|weekends?|weekdays?|holidays?|christmas|new|years?|eve|thanksgiving|winter|summer|spring|fall|january|february|march|april|may|june|july|august|september|october|november|december|early|late|mornings?|evenings?|nights?|now|all|day|kids?|child|children|students?|seniors?|adults?|famil(?:y|ies)|person|each|usually|still|need|needed|advance|ahead|just|buy|purchase|want|got|building|nearest|closest|station|stop|line|train|subway|bus|t|walk|reach|allowed|let|exactly|located|address|general|public|no|not|or|get|getting|way|look|inside|enter|climb|up|into|top|stairs|free|fenced|website|official|much|long)$/;
const besideZH = /周[一二三四五六日末天]|星期.|礼拜.|圣诞节?|新年|元旦|感恩节|冬日|夏天|一般|大概|需要|现在|早上|上午|下午|晚上|小孩|孩子|儿童|学生|老人|成人|大人|最近|地铁|公交|博物馆|酒店|直接|自己|随便|里面|顶|要不要|是不是|用不用|必须|进|买|坐|车|要|票|门|开|关|去|走|到|从|能|可|以|吗|呢|啊|呀|的|了|在|是|有|我|你|们|想|请|问|个|里|上|得|不|都|还|会|该|该怎/g;

function place(index, q) {
  const words = q.split(" "), zh = han.test(q), joined = q.replaceAll(" ", "");
  let best;
  for (const spot of index[0].visit.spots) for (const name of spot.names) {
    if (zh) {
      if (name.length > 1 && joined.includes(name) && !(best?.size >= name.length)) best = {spot, size: name.length, rest: joined.replace(name, " ")};
      continue;
    }
    const need = name.split(" ").filter(w => w !== "the"), size = need.join("").length;
    for (let i = 0; i + need.length <= words.length; i++) {
      let slips = 0;
      if (!need.every((w, j) => {
        const said = words[i + j];
        if (w === said || forms(said).includes(w) || forms(w).includes(said)) return true;
        return ++slips && w.length > 4 && said.length > 4 && oneEdit(w, said);
      }) || best?.size >= size - slips * 2) continue;
      best = {spot, size: size - slips * 2, rest: words.toSpliced ? words.toSpliced(i, need.length).join(" ") : [...words.slice(0, i), ...words.slice(i + need.length)].join(" ")};
    }
  }
  return best;
}

function placed(index, query) {
  const page = place(index, normalize(query))?.spot.url, id = page?.replace(/^.*\/|\.html$/g, "");
  return page && (index.find(({row}) => row.kind === "story" && (row.place === id || row.url.endsWith(`/${id}.html`)))?.row.url || page);
}

export function visit(index, query) {
  const q = normalize(query.replace(/./g, c => index[0].fold.get(c) || c)), zh = han.test(q);
  if (notVisit.test(q)) return;
  const found = place(index, q);
  if (!found) return;
  const kind = kinds.find(k => k[zh ? 2 : 1].test(zh ? found.rest + (/^\s*$/.test(found.rest) ? "" : "") : q));
  if (!kind) return;
  const rest = zh ? found.rest.replace(new RegExp(kind[2], "g"), "").replace(besideZH, "").replace(softZH, "").trim()
    : found.rest.split(" ").filter(w => w && !filler.test(w) && !soft.test(w) && !beside.test(w) && !kind[1].test(w)).join(" ");
  const {spot} = found, day = new Date().toLocaleDateString("sv-SE", {timeZone: "America/New_York"});
  const extra = rest ? zh ? rest.match(/\S{2,}/g) || [] : rest.split(" ") : [];
  const says = l => extra.filter(w => zh ? l[0].includes(w) : matches(tokens(l[0]), w, false)).length;
  const all = Object.values(spot.lines).flat();
  if (extra.some(w => /[wi]/.test(kind[0]) || !all.some(l => zh ? l[0].includes(w) : matches(tokens(l[0]), w, false)))) return;
  const take = (key, n) => (spot.lines[key] || []).filter(l => day < l[2]).sort((a, b) => says(b) - says(a)).slice(0, n);
  const lines = {a: () => take("a", 2), b: () => take("b", 2), c: () => take("c", 2), h: () => take("h", 3), w: () => take("w", 2),
    i: () => take("w", 1), v: () => [...take("h", 2), ...take("a", 1), ...take("b", 1)]}[kind[0]]();
  const end = zh ? "。" : ". ", stop = s => /[.!?。！？]$/.test(s) ? s + (zh ? "" : " ") : s + end;
  let line = lines.map(l => stop(l[0])).join("");
  if (kind[0] === "i" && spot.area) line = stop(spot.area) + line;
  if (lines.length) line += (zh ? "核对于 " : "Checked ") + lines.map(l => l[1]).sort()[0];
  return {line, row: {kind: "visit", title: spot.title + (zh ? "：" : ": ") + kind[3][+zh], teaser: line, line, url: spot.url + "#visiting"}, page: spot.url, asks: kind[zh ? 2 : 1],
    named: title => spot.names.some(name => normalize(title).includes(name.replace(/^the /, "")))};
}

const year = /\b(?:1[5-9]|20)\d\d\b|[一二][〇零一二三四五六七八九]{3}年|\d{4} ?年/;
const sized = "(?:\\d|\\b(?:two|three|four|five|six|seven|eight|nine|ten|dozen|hundred|thousand|million)\\b)";
const evidence = [
  [/^when (?:was|were|did)\b|\bhow old\b|\bwhat year\b|哪一?年|多少年|多老|什么时候(?:建|成立|开始|修|盖)/, year, /\b(?:open|built|found|began|begun|start|date|finish|complet|since|establish)|建|成立|创办|开张|落成|启用|开始/],
  [/\bhow (?:tall|high)\b|多高/, /\b(?:feet|foot|stor(?:y|ies)|miles?|inch(?:es)?|floors?)\b|米|层/],
  [/\bhow (?:deep|wide|heavy)\b|多[深宽重]/, /\b(?:deep|depth|wide|width|tons?|pounds?|weigh\w*)\b|[深宽重吨]/],
  [/\bhow (?:long|far)\b|多[远长久]/, /\d.*\b(?:miles?|minutes?|hours?|days?|years?|feet|blocks?)\b|\b(?:an?|half|two|three|four|five|ten) (?:miles?|minutes?|hours?|days?|years?|blocks?)\b|公里|分钟|小时|[天年米]/],
  [/\bhow many\b|多少(?!钱)|几[个层座人]/, /\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|dozen|hundred|thousand|million)\b|[一二两三四五六七八九十百千万]/],
  [/\bhow much (?:is|are|does|do|did|for|to)\b|\bcosts?\b|多少钱|票价/, /\$|\bfree\b|\bcents?\b|\bpounds\b|美元|美分|免费/],
  [/^when (?:is|are|do|does|can|should)\b/, /\b(?:january|february|march|april|may|june|july|august|september|october|november|december|spring|summer|fall|winter|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|daily|\d+ ?[ap]m|night|dawn|dusk|noon)\b/i, , year],
  [/^how (?:do|can|to|would|should) .*\b(?:get|go)\b|怎么[去到走从]|怎么坐|如何去|从.+(?:去|到).+/, /\b(?:line|trains?|bus(?:es)?|stations?|stop|walk|ferry|boat|drive)\b|[站线路车船]|步行/i],
  [/^who is the\b|[长统]是谁$/, /$^/],
];
const counted = q => q.match(/\bhow many (\w+)/)?.[1] || q.match(/(?:多少|几)[级个座层条位名家张块]?(?!钱|年)(\p{Script=Han}{1,2})/u)?.[1];
const price = evidence.find(([asks]) => asks.test("how much is it"));
const proof = query => evidence.find(([asks]) => asks.test(normalize(query)));
const measure = /^(?:old|tall|high|deep|wide|big|many|heavy|far|long|fast|year|much|cost|costs)$/;
const today = /^(?:(?:where|how|when|what) )?(?:can|could|may|do|should|is there|are there) (?:i|you|we|my|there|a|any)\b|^(?:where|how) to |哪[里儿]?(?:可以|能|有)|(?:可以|能).*吗|有.*吗|怎么[去打坐买]/;

function strength(index, row, query, line, near, spot) {
  const q = normalize(query), {frequency, same} = index[0], doc = index.find(d => d.row.url === row.url && d.row.title === row.title);
  const name = tokens([row.title, ...(row.places || []).slice(0, 1), ...(row.aliases || [])].join(" ")), text = tokens(line || "");
  const has = (words, key) => key.some(w => words.some(s => han.test(w) ? s.includes(w) : s === w || forms(s).includes(w)));
  const whole = doc.labels.some(l => l.length > 2 && ` ${q} `.includes(han.test(l) ? l : ` ${l.replace(/^the /, "")} `));
  const must = proof(query);
  let all = 0, held = 0, known = true, named = true, absent = false;
  for (const key of ideas(near.words, same, true).values()) {
    if (measure.test(key[0]) || key[0] === "founded" && /\bhow old\b/.test(q) || /为什么|意思/.test(key[0]) || han.test(key[0]) && key[0].length === 2 && loose.test(key[0])) continue;
    const rare = Math.log(1 + index.length / (Math.max(...key.map(w => frequency.get(w) || 0)) || 1));
    const inName = has(name, key), inText = has(text, key), deep = weigh(doc.weights, key);
    all += rare;
    held += rare * (inText || inName && (whole || must !== evidence[0] && must !== price) ? 1 : deep ? .35 : 0);
    known &&= inName || inText || deep > 0;
    absent ||= !inName && !inText;
    named &&= inName;
  }
  const own = /^(?:idea|guide)$/.test(row.kind);
  if (own && alike(index, row, query) && (!must || proof(row.title) === must)) return known ? 1.1 : 1;
  let mark = all ? held / all : 1;
  if (!own && /\bwhat time\b|\b(?:is|are) .*\bopen\b|几点|[开关]门|开放吗|开吗/.test(q) && !/\d ?[ap]m\b|\bdaily\b|\d ?点|每天|闭馆/i.test(line || "")) mark *= .45;
  if (must && !(must[1].test(line || "") && !must[3]?.test(line))) mark *= .45;
  else if (!own && today.test(q) && !named) mark *= .6;
  if (absent && /^(?:who|where|does|is there)\b/.test(q)) mark *= .8;
  const noun = counted(q);
  if (noun && !matches(text, noun)) mark *= .45;
  if (spot && row.url !== spot && !own && !whole && evidence.indexOf(must) in [0, 1, 2]) mark *= .6;
  return mark;
}

export async function answer(index, query, read = async row => row.body) {
  const near = [];
  let hits = rank(index, query, near);
  if (!normalize(query)) return {hits, near};
  const plain = normalize(query);
  if (asking.test(plain) || kinds.some(k => k[1].test(plain) || k[2].test(plain))) await index[0].visit.open();
  const place = visit(index, query);
  const lead = hits.find(row => normalize(row.title) === normalize(query)) || near.sure && hits.find(row => row.url === near.lead);
  const first = row => { hits = [{...row, best: true}, ...hits.filter(r => r !== row)]; };
  if (lead) {
    first(lead);
    near.sure = true;
  }
  if (place) {
    const own = !place.line && index.find(({row}) => asked(row) && row.url.startsWith(place.page + "#") && place.asks.test(normalize(row.title)))?.row;
    if (own) first(own);
    const told = own || hits[0] && asked(hits[0]) && (near.sure || alike(index, hits[0], query) && place.named(hits[0].title));
    const page = index.find(d => d.row.url === place.page || d.row.place && place.page === "places/" + d.row.place + ".html")?.row;
    if (place.line) {
      const story = !hits.length && index.find(d => d.row.url === placed(index, query))?.row;
      if (story) hits = [story];
      hits.splice(told ? 1 : 0, 0, place.row);
    }
    else if (page && !told) hits = [page, ...hits.filter(r => r !== page)];
    if (place.line || told) near.sure = true;
    else near.strong = 0;
  } else if (hits.length && !near.sure && asking.test(normalize(query))) {
    const top = [...groupResults(hits).values()].flat().slice(0, 8);
    const texts = await Promise.all(top.map(row => row.body || row.chunk != null ? Promise.resolve(read(row)).catch(() => "") : ""));
    const spot = placed(index, query);
    const marks = top.map((row, i) => strength(index, row, query, passage(row, query, texts[i], index).line, near, spot));
    const who = /^who (?:is|was) |是谁$/.test(plain);
    const order = marks.map((m, i) => m + (normalize(top[i].title) === normalize(query) ? 1 : top[i].url === spot || who && top[i].kind === "person" && plain.includes(normalize(top[i].title)) && top[i].teaser?.length > 20 ? .2 : 0)), best = order.indexOf(Math.max(...order));
    near.strong = Math.max(marks[best], ...marks.slice(0, 2));
    if (order[best] > order[0] + .1) {
      if (uncovered(index, query, hits, near)) hits = [top[best], ...hits.filter(r => r !== top[best])];
      else hits = [{...top[best], best: "near"}, ...hits.filter(r => r !== top[best])];
    }
  }
  return {hits, near, gap: uncovered(index, query, hits, near)};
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
  const lines = rows[0]?.visit && (() => load(src.replace("/search.", "/visit.")));
  if (titlesOnly) return prepare(rows, "", lines);
  const chunks = [...new Set(rows.map(row => row.chunk).filter(Number.isInteger))];
  const bodies = Object.assign({}, ...await Promise.all(chunks.map(i =>
    load(src.replace(/\.json$/, "." + i + ".json")))));
  return prepare(rows.map(row => ({...row, body: bodies[row.url]})).concat(bodies.links || []), bodies.han, lines);
}

export function passage(row, query, text, index) {
  if (row.kind === "visit") return {line: row.line, url: row.url};
  const {fold, frequency, same} = index[0];
  const phrase = normalize(query.replace(/./g, c => fold.get(c) || c));
  const own = tokens(row.title + " " + (row.places || []).slice(0, 1));
  const keys = [...ideas(tokens(phrase), same).values()], must = proof(query), noun = counted(phrase);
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
    if (must && score && must[1].test(line) && (!noun || matches(words, noun))) score += must[2]?.test(line) ? 4 : 1.5;
    if (/[?？]$/.test(line.trim())) score *= .6;
    return {score, fresh};
  };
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

export const sentences = row => row.url.match(/([\w.-]+)\.html(?:#([\w-]+))?$/)?.slice(1).filter(Boolean).join("--");

function snippet(link, node, root, row, query, src, index) {
  const show = text => {
    const {line, url} = passage(row, query, text, index);
    node.textContent = line || node.textContent;
    link.href = root + url;
  };
  if (!row.body || !sentences(row)) return show("");
  if (!src.endsWith("search.en.json")) return show(row.body || "");
  load(src.replace("search.en.json", "sentences/" + sentences(row) + ".json")).then(show).catch(() => {});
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
      await update();
    } catch {
      await update(false);
      status.classList.remove("amb-search-sr");
      status.textContent = ui.error;
    } finally {
      pending = null;
    }
  }

  const read = row => src.endsWith("search.en.json") ? Promise.race([
    load(src.replace("search.en.json", "sentences/" + sentences(row) + ".json")),
    new Promise(done => setTimeout(done, 700, ""))]) : row.body;
  let turn = 0;

  async function update(auto = true) {
    clearTimeout(timer);
    if (!index) return;
    const now = ++turn, {hits, near, gap: found} = await answer(index, field.value, read);
    if (now !== turn) return;
    const empty = !hits.length && !!field.value.trim();
    const waiting = titlesOnly && auto && (empty || !!found?.weak);
    const suggestion = empty && !waiting && (near[0]?.row || nearestDoors(index, field.value)[0]);
    const groups = suggestion ? new Map([["near", [suggestion]]]) : groupResults(hits);
    const gap = !waiting && found;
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
      await update();
    } catch {
      status.textContent = ui.error;
    }
  }

  box.addEventListener("toggle", open);
  if (box.open) open();
  field.addEventListener("input", event => {
    clearTimeout(timer);
    if (event?.isComposing) return;
    if (asking.test(normalize(field.value))) timer = setTimeout(update, 150);
    else update();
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
