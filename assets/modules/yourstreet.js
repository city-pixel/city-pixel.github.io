// Same metre grid as citymap. The address, point and distance calculations stay here.
const KX = 111320 * Math.cos(42.355 * Math.PI / 180);
export const xy = (lat, lon) => [(lon + 71.06) * KX, (42.355 - lat) * 110574];
const distance = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1]);
const aliases = {
  street:"st", avenue:"ave", road:"rd", boulevard:"blvd", parkway:"pkwy", drive:"dr",
  terrace:"ter", place:"pl", court:"ct", square:"sq", lane:"ln", highway:"hwy",
  circle:"cir", north:"n", south:"s", east:"e", west:"w", av:"ave", mt:"mount"
};
// Chinese names paired with English signs in the guides, walks and Your street.
// Keys on the right are exact entries in the local street directory.
const chineseStreets = {
  海港大道:"seaport blvd", 橡子街:"acorn st", 阿加西路:"agassiz rd", 阿灵顿街:"arlington st",
  阿什街:"ash st", 大西洋大道:"atlantic ave", 鲍德温巷:"baldwin pl",
  炮台街:"battery st", 比奇街:"beach st", 比肯街:"beacon st",
  贝德福德街:"bedford st", 伯克莱街:"berkeley st", 布莱克斯通街:"blackstone st",
  弓街:"bow st", 鲍登街:"bowdoin st", 博伊尔斯顿街:"boylston st",
  布拉特尔广场:"brattle sq", 布拉特尔街:"brattle st", 百老汇街:"broadway",
  布鲁克莱恩大道:"brookline ave", 剑桥街:"cambridge st", 科兹威街:"causeway st",
  森特街:"centre st", 查尔斯街:"charles st", 查特街:"charter st",
  切尔西街:"chelsea st", 栗树街:"chestnut st", 教堂街:"church st",
  市政厅大道:"city hall ave", 克拉伦登街:"clarendon st", 克拉克街:"clark st",
  哥伦比亚路:"columbia rd", 商业街:"commercial st", 联邦大道:"commonwealth ave",
  国会街:"congress st", 法院街:"court st", 十字街:"cross st",
  达特茅斯街:"dartmouth st", 戴街:"day st", 邓斯特街:"dunster st",
  东百老汇街:"e broadway", 榆树山大道:"elm hill ave", 埃文斯路:"evans way",
  埃弗里特街:"everett st", 埃克塞特街:"exeter st", 费尔菲尔德街:"fairfield st",
  法尔茅斯街:"falmouth st", 福赛斯街:"forsyth st", 福斯特街:"foster st",
  水果街:"fruit st", 盖恩斯伯勒街:"gainsborough st", 花园庭街:"garden ct st",
  花园街:"garden st", 格洛斯特街:"gloucester st", 格林街:"green st",
  盖斯特街:"guest st", 汉考克街:"hancock st", 汉诺威街:"hanover st",
  哈里斯街:"harris st", 阿加尼斯路:"harry agganis way", 哈佛广场:"harvard sq",
  哈佛街:"harvard st", 霍索恩街:"hawthorn st", 赫里福德街:"hereford st",
  希利亚德街:"hilliard st", 霍利奥克街:"holyoke st", 哈德逊街:"hudson st",
  赫尔街:"hull st", 洪堡大道:"humboldt ave", 亨廷顿大道:"huntington ave",
  伊普斯威奇街:"ipswich st", 欧文街:"irving st", 泽西街:"jersey st",
  耶路撒冷巷:"jerusalem pl", 吉米基金路:"jimmy fund way", 菲茨杰拉德地面道路:"john f fitzgerald surface rd",
  肯尼迪街:"john f kennedy st", 乔伊街:"joy st", 柯克兰街:"kirkland st",
  兰斯当街:"lansdowne st", 莱姆街:"lime st", 路易斯堡广场:"louisburg sq",
  主街:"main st", 马尔伯勒街:"marlborough st", 马歇尔街:"marshall st",
  梅森街:"mason st", 马萨诸塞大道:"massachusetts ave", 纪念大道:"memorial dr",
  磨坊街:"mill st", 纪念碑广场:"monument sq", 莫顿街:"morton st",
  奥本山街:"mount auburn st", 弗农山街:"mount vernon st", 博物馆路:"museum rd",
  北贝内特街:"n bennet st", 北格罗夫街:"n grove st", 北哈佛街:"n harvard st",
  北市场街:"n market st", 北广场:"n sq", 纽伯里街:"newbury st",
  北街:"north st", 牛津街:"oxford st", 宫殿路:"palace rd",
  帕尔默街:"palmer st", 帕克大道:"park dr", 公园街:"park st",
  帕门特街:"parmenter st", 菲利普斯街:"phillips st", 皮德蒙特街:"piedmont st",
  平克尼街:"pinckney st", 普林斯街:"prince st", 昆斯伯里街:"queensberry st",
  昆西街:"quincy st", 里维尔街:"revere st", 里士满街:"richmond st",
  河街:"river st", 南市场街:"s market st", 圣博托尔夫街:"saint botolph st",
  圣詹姆斯大道:"saint james ave", 塞勒姆街:"salem st", 学校街:"school st",
  西弗街:"seaver st", 南街:"south st", 州街:"state st",
  斯托罗路:"storrow dr", 斯图尔特街:"stuart st", 萨默街:"summer st",
  撒切尔街:"thacher st", 特雷蒙特街:"tremont st", 联合街:"union st",
  范内斯街:"van ness st", 西雪松街:"w cedar st", 沃克希尔街:"walk hill st",
  胡桃街:"walnut st", 华盛顿街:"washington st", 西大道:"western ave",
  柳树街:"willow st", 温特街:"winter st", 麻省大道:"massachusetts ave",
  布鲁克莱恩街:"brookline st", 普莱森特街:"pleasant st",
  // Chinatown and the streets around it.
  哈里森大道:"harrison ave", 泰勒街:"tyler st", 埃塞克斯街:"essex st", 尼兰街:"kneeland st",
  平安街:"ping on st", 橡树街:"oak st", 大同街:"tai tung st", 金斯顿街:"kingston st",
  林肯街:"lincoln st", 肖马特大道:"shawmut ave", 哥伦布大道:"columbus ave",
  牛奶街:"milk st", 富兰克林街:"franklin st", 弗利特街:"fleet st", 多切斯特大道:"dorchester ave",
};

// Input variants only. Resolve to the same local key, never to a guessed parcel.
const streetVariants = {
  灯塔街:"比肯街", 烽火街:"比肯街", 宾肯街:"比肯街", 毕肯街:"比肯街",
  波伊尔斯顿街:"博伊尔斯顿街", 博伊斯顿街:"博伊尔斯顿街", 博伊尔斯顿大街:"博伊尔斯顿街",
  纽伯利街:"纽伯里街", 纽布里街:"纽伯里街", 纽百利街:"纽伯里街",
  麻州大道:"麻省大道", 麻省大街:"麻省大道", 麻萨诸塞大道:"麻省大道", 马萨诸塞大街:"麻省大道",
  英联邦大道:"联邦大道", 联邦大街:"联邦大道",
  华盛顿大街:"华盛顿街", 查理斯街:"查尔斯街", 查理街:"查尔斯街",
  亨廷顿大街:"亨廷顿大道", 汉诺弗街:"汉诺威街", 杭廷顿大道:"亨廷顿大道",
  哈弗广场:"哈佛广场", 百老汇:"百老汇街", 剑桥大街:"剑桥街",
  特里蒙特街:"特雷蒙特街", 特里蒙街:"特雷蒙特街", 大西洋大街:"大西洋大道",
  夏利臣街:"哈里森大道", 哈里逊大道:"哈里森大道", 哈里森街:"哈里森大道", 必珠街:"比奇街", 哈德森街:"哈德逊街",
  艾塞克斯街:"埃塞克斯街", 尼尔兰街:"尼兰街"
};
const forms = {
  頓:"顿", 劍:"剑", 橋:"桥", 號:"号", 單:"单", 樓:"楼", 層:"层", 薩:"萨", 諸:"诸",
  馬:"马", 燈:"灯", 賓:"宾", 畢:"毕", 爾:"尔", 紐:"纽", 聯:"联", 華:"华", 漢:"汉",
  廣:"广", 場:"场", 達:"达", 學:"学", 國:"国", 會:"会", 園:"园", 蘭:"兰", 鮑:"鲍",
  樹:"树", 廳:"厅", 館:"馆", 紀:"纪", 萊:"莱", 貝:"贝", 魯:"鲁", 羅:"罗", 賽:"赛",
  聖:"圣", 約:"约", 澤:"泽", 業:"业", 區:"区", 東:"东", 亞:"亚", 維:"维", 宮:"宫",
  裡:"里", 倫:"伦", 門:"门", 奧:"奥", 鄧:"邓", 喬:"乔", 匯:"汇", 靈:"灵", 裏:"里",
  臺:"台", 開:"开", 茲:"兹", 諾:"诺", 費:"费", 蓋:"盖", 遜:"逊", 當:"当",
  傑:"杰", 農:"农", 滿:"满", 圖:"图", 範:"范", 溫:"温", 歐:"欧",
  內:"内"
};

function streetKey(s) {
  const words = s.normalize("NFKD").replace(/['’]/g,"").match(/[a-z0-9]+/g) || [];
  if (words.length === 2 && ["st","street"].includes(words[1])) return words[0] + " st";
  return words
    .map(w => Object.hasOwn(aliases, w) ? aliases[w] : w).join(" ")
    .replace(/^mass ave$/, "massachusetts ave").replace(/^st /, "saint ")
    .replace(/^comm ave$/, "commonwealth ave").replace(/^dot ave$/, "dorchester ave")
    .replace(/^saint botolph$/, "saint botolph st");
}

function imperial(metres) {
  if (metres < 400) return Math.round(metres/3.048)*10+" feet";
  const miles = Math.round(metres/160.9344)/10;
  return miles+(miles===1 ? " mile" : " miles");
}

export function parse(text) {
  let s = text.replace(/½/g," 1/2").normalize("NFKC").trim().toLowerCase().replace(/\./g,"")
    .replace(/\p{Script=Han}/gu, c=>forms[c] || c)
    .replace(/^(?:美国[ ,]*)?(?:(?:麻省|麻州|[马麻]萨诸塞州)[ ,]*)?(?=(?:波士顿|剑桥)(?!街|大街))/, "")
    .replace(/([一-鿿])\s+(?=[一-鿿])/gu,"$1")
    .replace(/#/g," #")
    .replace(/\s+/g," ").replace(/[\s,]+(?:usa|united states(?: of america)?)$/, "")
    .trimStart();
  // A unit can follow either the street or the complete postal address.
  const unit = /(?:(?:apt|unit|flat|suite|ste|apartment|room|rm)\s*#?|#)\s*(?:(?:[a-z]-?)?\d+[\da-z-]*|[a-z])/;
  const floor = /(?:fl(?:oor)?\s*#?\s*\d{1,3}|\d{1,3}(?:st|nd|rd|th)?\s*fl(?:oor)?)/;
  const part = "(?:" + unit.source + "|" + floor.source + ")";
  const suffix = new RegExp("[ ,]+" + part + "$");
  s = s.replace(new RegExp("^" + part + "[ ,]+"), "");
  function stripUnits(value) {
    return value.replace(/(?<=号)(?:[\s,]*[a-z]?[\d一二三四五六七八九十百零〇]+[a-z]?\s*(?:单元|室|楼|层))+$/u,"")
      .replace(suffix,"").replace(suffix,"");
  }
  const numberedName = /\b(?:public alley|pier) \d+$/;
  s = stripUnits(s);
  if (/^\d/.test(s) && !numberedName.test(s)) s = s.replace(/[\s,]+\d{1,4}[a-z]?$/, "");
  const zip = s.match(/\b(\d{5})(?:-\d{4})?$/)?.[1];
  if (zip && !/^02(?:1(?:0[89]|1\d|2\d|3[01245689]|4[012]|63|99)|2(?:01|03|10|15))$/.test(zip)) return null;
  s = s.replace(/\b\d{5}(?:-\d{4})?$/, "").replace(/[\s,]+(?:ma|massachusetts)?\s*$/, "").trim();
  // A neighborhood may precede a second comma and the city in postal labels.
  s = s.replace(/,\s*(?:allston|brighton|charlestown|dorchester|east boston|fenway|hyde park|jamaica plain|mattapan|roslindale|west roxbury|roxbury|mission hill|south end|north end|south boston|back bay|beacon hill),\s*boston$/, ", boston");
  const city = s.match(/[\s,]*(波士顿|剑桥)市?$/u) ||
    s.match(/[\s,]+((?:east |south |west )?boston|cambridge|allston|brighton|charlestown|dorchester|fenway|hyde park|jamaica plain|mattapan|roslindale|west roxbury|roxbury|mission hill|south end|north end|back bay|beacon hill)$/);
  if (city) s = s.slice(0, city.index);
  // Keep 剑桥街 (Cambridge Street) intact, including in 波士顿剑桥街.
  const prefix = s.match(/^(波士顿|剑桥)(?:市)?(?!街|大街)[\s,]*/u) ||
    s.match(/^(boston|cambridge)[\s,]+(?!(?:st|street)\b)(?=.*\p{Script=Han})/u);
  if (prefix) s = s.slice(prefix[0].length);
  const postal = zip ? Number(/^021(?:3[89]|4[012])$/.test(zip)) : null;
  const cityCode = match => Number(["cambridge","剑桥"].includes(match[1]));
  if (prefix && city && cityCode(prefix) !== cityCode(city)) return null;
  const town = city || prefix ? cityCode(city || prefix) : postal;
  if (postal !== null && town !== postal) return null;
  s = stripUnits(s).trim();
  // The parcel index has whole numbers. Keep halves distinct so a nearby
  // whole number is only offered as an alternative.
  const half = s.match(/^(\d+)\s+1[\/⁄]2\s+/);
  if (half) s = half[1] + " " + s.slice(half[0].length);
  // A bare trailing number is a unit only after a house number.
  if (/^\d/.test(s)) {
    if (!numberedName.test(s)) s = s.replace(/[\s,]+\d+[a-z]?$/, "");
  } else if (!numberedName.test(s)) {
    const last = s.match(/^([^,]+?)(?:[\s,]+|(?<=\p{Script=Han})|(?=\d+[a-z]?号$))(\d+[a-z]?(?:\s*-\s*\d+)?)\s*号?(?:[\s,]+\d+[a-z]?)?$/u);
    if (last) s = last[2]+" "+last[1].trim();
  }
  s = s.replace(/^(\d+[a-z]?(?:\s*-\s*\d+)?)\s*(?:号\s*|(?=\p{Script=Han}))/u,"$1 ");
  if (s.includes(",")) return null;
  const match = s.match(/^(?:(\d+[a-z]?(?:\s*-\s*\d+)?)\s+)?(.+)$/);
  if (!match) return null;
  const key = /[^\x00-\x7F]/.test(match[2]) ? chineseStreets[streetVariants[match[2]] || match[2]] : streetKey(match[2]);
  const num = (match[1] || "").replace(/\s/g, "").replace(/^0+(?=\d)/,"");
  return key ? {num:num + (half ? " 1/2" : ""), key, town} : null;
}

// Rough centers, only to order choices.
const hoods = {
  brighton:[42.35,-71.15], charlestown:[42.38,-71.06], dorchester:[42.3,-71.06], "east boston":[42.38,-71.04],
  "hyde park":[42.26,-71.12], "jamaica plain":[42.31,-71.11], roxbury:[42.33,-71.09], "south boston":[42.34,-71.04], "west roxbury":[42.28,-71.16]
};
export function neighborhood(text) {
  const name = Object.keys(hoods).find(k=>text.toLowerCase().includes(", "+k));
  return name ? xy(...hoods[name]) : null;
}

// Offer corrections, never run a different street without a tap.
function edits(a,b) {
  let row = Array.from({length:b.length+1},(_,j)=>j);
  for (let i=1;i<=a.length;i++) {
    const next = [i];
    for (let j=1;j<=b.length;j++)
      next.push(Math.min(next[j-1]+1,row[j]+1,row[j-1]+Number(a[i-1]!==b[j-1])));
    row = next;
  }
  return row[b.length];
}

export function suggestions(key, directory) {
  const hits = [];
  const numbers = String(key.match(/\d+/g));
  for (const k of directory.keys()) {
    if (String(k.match(/\d+/g)) !== numbers) continue;
    const candidate = key.includes(" ") ? k : k.replace(/ (st|ave|rd)$/, "");
    if (candidate === key) hits.push([0,k]);
    else if (key.length >= 4 && Math.abs(candidate.length-key.length) <= 2) {
      const score = edits(key,candidate);
      if (score <= (key.length >= 7 ? 2 : 1)) hits.push([score,k]);
    }
  }
  return hits.sort((a,b)=>a[0]-b[0] || a[1].localeCompare(b[1])).slice(0,3).map(h=>h[1]);
}

function inside([x,y], ring) {
  let hit = false;
  let [a,b] = ring[ring.length-1];
  for (const [u,v] of ring) {
    if ((b > y) !== (v > y) && x < a + (y-b)*(u-a)/(v-b)) hit = !hit;
    a = u; b = v;
  }
  return hit;
}

function gap([x,y], ring, open=false) {
  let best = Infinity;
  let [a,b] = ring[open ? 0 : ring.length-1];
  for (const [u,v] of ring) {
    const dx = u-a, dy = v-b;
    const t = Math.min(1,Math.max(0, ((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy || 1)));
    best = Math.min(best, Math.hypot(x-a-t*dx, y-b-t*dy));
    a = u; b = v;
  }
  return best;
}

// Conservative windows inside the areas described by the sources. These are editorial
// limits for district stories, never proposed historic boundaries or dated polygons.
const zones = Object.entries({
  // Interior windows around the sites in content/landfill.json.
  village: [[42.3505,-71.0701],[42.3504,-71.0677],[42.3493,-71.0674],[42.3492,-71.0696]],
  victory: [[42.3457,-71.095],[42.3456,-71.0934],[42.3445,-71.0937],[42.3444,-71.0955]],
  field: [[42.3421,-71.0973],[42.3419,-71.0958],[42.3406,-71.0962],[42.3408,-71.0977]],
  // Mill Dam to seawall, from Arlington to Massachusetts Avenue.
  // 200 feet beyond the north side of the road (Back Bay Houses, 1854 agreement).
  dam: [[42.3560,-71.0727],[42.3515,-71.0895],[42.3508,-71.0895],[42.35535,-71.0727]],
  garden: [[42.3557,-71.069],[42.355,-71.072],[42.3521,-71.0704],[42.3527,-71.0674]],
  // Inside the former rail yard south of Boylston, separate from the residential fill dates.
  yard: [[42.34795,-71.08375],[42.3487,-71.0803],[42.3481,-71.0802],[42.3463,-71.08255],[42.3465,-71.08375]],
  bay: [[42.356,-71.0718],[42.3516,-71.089],[42.3469,-71.0873],[42.3483,-71.077],[42.3515,-71.0709]],
  // Back Bay Houses: filled to Massachusetts Avenue by 1881, the last blocks west in the early
  // 1880s. Marlborough Street only. Gravelly Point, natural land, came up to Commonwealth Avenue.
  baywest: [[42.3517,-71.0870],[42.3507,-71.0914],[42.34915,-71.0914],[42.3498,-71.0868]],
  south: [[42.3466,-71.0703],[42.341,-71.0825],[42.3379,-71.0797],[42.3438,-71.0681]],
  flats: [[42.3538,-71.0483],[42.3538,-71.042],[42.349,-71.0385],[42.3477,-71.0415],[42.3495,-71.048]],
  hill: [[42.3812,-71.0376],[42.3812,-71.0335],[42.3794,-71.0335],[42.3794,-71.0368]],
  logan: [[42.371,-71.027],[42.372,-71.007],[42.36,-71.003],[42.356,-71.02],[42.359,-71.0288],[42.363,-71.027]],
  charles: [[42.3627,-71.101],[42.3625,-71.084],[42.361,-71.083],[42.3554,-71.095],[42.355,-71.099]],
  square: [[42.3764,-71.122],[42.3764,-71.115],[42.3716,-71.115],[42.371,-71.119],[42.373,-71.123]],
  port: [[42.3662,-71.1056],[42.3639,-71.1018],[42.3617,-71.1042],[42.3636,-71.1094],[42.365,-71.109]],
  hay: [[42.3665,-71.106],[42.3637,-71.101],[42.3565,-71.103],[42.357,-71.112],[42.362,-71.112]]
}).map(([name, pts]) => [name, pts.map(p=>xy(...p))]);

// The place pages' own reading of the 1775 map (timemap.on_made_land), as drawn there.
// It stops short of the edge of the sheet at the Neck, and of South Boston, which that outline leaves out.
function rings(info, name) {
  const [left,top,w,h] = info.cell;
  return (info.rings ||= {})[name] ||= info[name].map(flat=>{
    let x = 0, y = 0;
    const ring = [];
    for (let i=0;i<flat.length;i+=2) ring.push([left+w*(x+=flat[i]), top+h*(y+=flat[i+1])]);
    return ring;
  });
}

export function survey(info, point) {
  const [x,y] = point;
  if (!info.made || y > 980 || (x > 500 && y > 100)) return null;
  const within = name => rings(info,name).reduce((hit,ring)=>hit !== inside(point,ring), false);
  return within("made") ? "filled" : within("old") ? "land" : null;
}

export function classify(info, point, error=0) {
  const area = reading(info, point, error);
  if (area !== "unknown" || !(error <= 150)) return area;
  const side = survey(info, point);
  return side && Math.min(...rings(info,"old").map(r=>gap(point,r))) <= 60 + error ? "edge" : side || area;
}

function reading(info, point, error) {
  if (!Number.isFinite(error) || error > 150) return "unknown";
  for (const [name,ring] of zones) {
    if (inside(point, ring) && gap(point, ring) > error) return name === "baywest" ? "bay" : name;
  }
  const [x,y] = point;
  if (y > 830 || y < -1550 || x < -1190 || x > 920) return "unknown";
  const margin = 60 + error;
  if (Math.min(gap(point, info.shore), gap(point, info.pond)) <= margin) return "edge";
  if (inside(point, info.pond)) return "pond";
  if (inside(point, info.shore)) return "land";
  // Wharves and causeways omitted by the trace, the open harbor and the
  // South Boston side of Fort Point Channel are not evidence of landmaking.
  if (x > 400 || y < -1110 || (y < -380 && x > -820) || (y > -600 && x < -1020)) return "unknown";
  return "water";
}

const position = row=>row.slice(2,4);
const separation = (a,b)=>distance(position(a),position(b));

// Connect consecutive lots on the same street, separately in each city.
// A second check below catches conflicting numbers even on a continuous road.
function stretches(rows) {
  const groups = [];
  for (const row of rows) {
    const group = [row];
    for (let i=groups.length-1;i>=0;i--) {
      const other = groups[i];
      if (other[0][1] === row[1] && other.some(p=>separation(p,row)<=350)) {
        group.push(...other);
        groups.splice(i,1);
      }
    }
    groups.push(group);
  }
  return groups;
}

function covers(number, typed) {
  if (number === typed) return true;
  const ends = number.split("-");
  if (ends.includes(typed)) return true;
  if (ends.length !== 2 || !ends.every(n=>/^\d+$/.test(n))) return false;
  const [a,b] = ends.map(Number);
  return typed.split("-").every(n=>/^\d+$/.test(n) && n>=Math.min(a,b) && n<=Math.max(a,b)
    && a%2===b%2 && Number(n)%2===a%2);
}

function locator(row, crossings, used) {
  if (row[6] && !used.has(row[6])) return row[6];
  const point = position(row);
  let near = "", best = 300;
  for (const [name,x,y] of crossings) {
    const d = distance([x,y],point);
    if (name && !used.has(name) && d < best) { best=d; near=name; }
  }
  return near;
}

export function matchAddress(query, [name,crossings,rows]) {
  const {num,town,home} = query;
  const far = o=>home && distance(o.point,home)>3000;
  const options = [];
  const wanted = parseInt(num) || 1;
  const delta = r=>Math.min(...r[0].split("-").map(n=>Math.abs(parseInt(n)-wanted)));
  const allowed = city=>town === null || town === city;
  // For a number beyond the four-digit parcel index, offer actual crossings
  // where available instead of pointing at a distant outlier.
  const crossingsOnly = wanted>9999 && crossings.some(([c,,,city])=>c && city!=null && allowed(city));
  for (const group of stretches(crossingsOnly ? [] : rows.filter(r=>allowed(r[1])))) {
    let hits = group.filter(r=>covers(r[0],num));
    const alternative = !hits.length;
    const ends = group.flatMap(r=>r[0].split("-").map(n=>parseInt(n)));
    // Numbering on this stretch never reaches the number typed, even allowing
    // for lots the state's list leaves out.
    const beyond = alternative && (wanted < Math.min(...ends)-40 || wanted > Math.max(...ends)+40);
    if (alternative) {
      // Nearest in street numbering, never interpolate a position between lots.
      const best = group.reduce((a,b)=>delta(b)<delta(a) ||
        (delta(b)===delta(a) && (b[0].length<a[0].length ||
          (b[0].length===a[0].length && b[5]==="p" && a[5]!=="p"))) ? b : a);
      hits = group.filter(r=>r[0]===best[0]);
    }
    const rank = r=>(r[5].startsWith("s") ? 0 : 4) + (r[0]===num ? 0 : 2) + Number(r[5]==="p");
    const picked = [];
    for (const row of hits.sort((a,b)=>rank(a)-rank(b))) {
      if (picked.some(p=>separation(p,row)<=Math.min(150,Math.max(90,p[4]+row[4])))) continue;
      picked.push(row);
      const [number,city,x,y,error,source] = row;
      const range = number.includes("-") ? number.split("-").sort((a,b)=>parseInt(a)-parseInt(b)).join("-") : "";
      const address = (alternative ? range || number : num).toUpperCase()+" "+name+(city ? ", Cambridge" : ", Boston");
      const used = new Set(options.filter(o=>o.address===address).map(o=>o.near));
      options.push({point:[x,y], error, town:city, source, address, alternative, beyond, offset:delta(row),
                    range, near:locator(row,crossings,used)});
    }
  }
  const towns = new Set(rows.map(r=>r[1]));
  for (const [cross,x,y,city] of crossings) {
    if (!cross || !allowed(city)) continue;
    if (rows.length && (city == null || (num && !crossingsOnly && towns.has(city)))) continue;
    if (options.some(o=>o.town===city && distance(o.point,[x,y])<(num ? 350 : 80))) continue;
    const address = name+" × "+cross+(city == null ? "" : city ? ", Cambridge" : ", Boston");
    options.push({point:[x,y], error:25, town:city, address, alternative:true, source:"cross", offset:Infinity});
  }
  if (!options.length) return null;
  options.sort((a,b)=>far(a)-far(b) || Number(a.alternative)-Number(b.alternative) || a.offset-b.offset || Math.hypot(...a.point)-Math.hypot(...b.point) || a.town-b.town);
  // Keep both cities in the first few buttons even on long streets.
  const other = options.findIndex(o=>o.town!==options[0].town);
  if (other>=2) options.splice(1,0,...options.splice(other,1));
  // Answer at once when only one stretch can hold this number. The rest stay one tap away.
  const possible = options.filter(o=>!o.beyond && o.source!=="cross" && !far(o));
  const named = town !== null || new Set(rows.map(r=>r[1])).size < 2; // both cities have the street
  if (num && named && possible.length===1 && !possible[0].alternative)
    return {...possible[0], others:options.filter(o=>o!==possible[0])};
  return {choices:options};
}

export function nearest(stories, point) {
  return stories.map(r=>[distance(r,point),...r.slice(2)]).sort((a,b)=>a[0]-b[0]).slice(0,3);
}

export function shareLink(href, area, address, consent=false) {
  const url = new URL(href);
  url.search = "";
  url.hash = consent && address ? "address=" + encodeURIComponent(address) :
    ["unknown","edge"].includes(area) ? "" : "area=" + area;
  return url.href;
}

function el(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function showMap(section, point, error, description) {
  const svg = section.querySelector("svg");
  const [x,y] = point;
  const left = Math.min(x-410,-1430), right = Math.max(x+410,980);
  const top = Math.min(y-360,-1840), bottom = Math.max(y+360,1130);
  const w = Math.max(right-left, (bottom-top)*1.54);
  const h = w/1.54;
  svg.setAttribute("viewBox", [(left+right-w)/2,(top+bottom-h)/2,w,h].join(" "));
  const pin = svg.querySelector(".ys-pin");
  pin.setAttribute("transform", "translate("+x+" "+y+")");
  pin.querySelector(".ys-radius").setAttribute("r", Math.max(error, w*.024));
  pin.lastElementChild.setAttribute("r", w*.012);
  section.querySelector("figcaption").textContent = description;
}

export function mount(section) {
  const $ = s=>section.querySelector(s);
  const {src, root, lang} = section.dataset;
  const base = src.slice(0,src.lastIndexOf("/")+1);
  const zh = lang === "zh";
  const t = (en,cn)=>zh ? cn : en;
  const query = $("#ys-query"), status = $(".ys-status"), choices = $(".ys-choices");
  const result = $(".ys-result"), share = $(".ys-share"), consent = $("input[type=checkbox]");
  const copied = $(".ys-share small"), manual = $(".ys-share input[readonly]");
  let ticket = 0, info, directory, current;
  const toggle = $(".ys-compare");
  function outline(enabled) {
    toggle.setAttribute("aria-pressed",String(enabled));
    $(".ys-old").setAttribute("visibility",enabled ? "visible" : "hidden");
    $(".ys-key span").hidden = !enabled;
  }
  toggle.hidden = false;
  toggle.addEventListener("click",()=>outline(toggle.getAttribute("aria-pressed") !== "true"));
  async function get(file) {
    const res = await fetch(base+file+".json", {mode:"same-origin",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
    if (!res.ok) throw new Error("missing street data");
    return res.json();
  }
  function reset() {
    ticket++;
    current = null;
    choices.replaceChildren();
    status.textContent = copied.textContent = manual.value = "";
    manual.hidden = result.hidden = true;
    consent.checked = false;
    if (location.hash.startsWith("#address=") || location.hash.startsWith("#area="))
      history.replaceState(null,"",location.pathname);
    return ticket;
  }
  function proof(href, label) {
    const a = el("a", label);
    a.href = href;
    a.rel = "noreferrer";
    $(".ys-proof").append(a);
  }
  function present(area, title, point, error, record=null, overview=false) {
    outline(true);
    status.textContent = "";
    choices.replaceChildren();
    const reading = info.readings[area];
    current = {area, address:record?.alternative ? null : record?.address};
    const lines = [reading[3]];
    const notes = [];
    $(".ys-proof").replaceChildren();
    if (reading[4] !== info.page) proof(reading[4], t("District history","地区史料"));
    if (area === "pond") proof(info.cityPond,t("City archaeology report","市考古报告"));
    proof(info.page,t("1775 plan","1775年地图"));
    const special = record?.source.startsWith("s") ? info.sites[Number(record.source.slice(1))] : null;
    if (record) {
      if (special) {
        if (special[1] === reading[4]) {
          lines[0] = special[0];
        } else {
          lines.push(special[0]);
        }
        proof(special[1],t("Site history or record","地点资料"));
      }
      if (record.alternative && record.requested) {
        notes.push(t("This answer describes the alternative spot you chose.",
                     "此处显示的是你选的地点，和输入的门牌号不同。"));
      }
      if (record.range)
        notes.push(t("This lot is listed as "+record.range+".", "这块地登记的门牌范围是 "+record.range+" 号。"));
      notes.push(record.source === "cross" ? t("Approximate crossing.","路口位置为近似值。") :
        special && error > 100 ? t("The record gives the address. The pin shows the block only.","资料列有门牌，圆点只标出大致街区。") :
        special ? t("Approximate landmark position.","地标位置为近似值。") :
        record.source === "o" ? t("Approximate OpenStreetMap position.","位置来自开放街图，为近似值。") :
        t("The pin marks the parcel approximately. Several buildings may share it.","圆点只标出地块的大致位置。一个地块上可能有多栋建筑。"));
    } else if (!overview) {
      notes.push(t("We can’t identify a particular building from this point.","单凭这个点无法认定是哪栋楼。"));
    }
    if (["field","victory","village","garden","hay","bay","yard","dam","south","flats","hill","logan","charles","pond","square","port"].includes(area))
      notes.push(t("The history covers the area. Your lot may differ.","这段沿革说的是整个片区，单块地的情况可能不同。"));
    const side = area === "edge" && !overview && survey(info,point);
    if (side) lines.push(side === "filled" ?
      t("As drawn, the 1775 map puts it on land filled since.","照1775年的地图看，这里是后来填出来的地。") :
      t("As drawn, the 1775 map puts it on land.","照1775年的地图看，这里当年就是陆地。"));
    if (["unknown","edge"].includes(area) && !overview) {
      const d = Math.min(gap(point,info.shore,true),gap(point,info.pond));
      const km = Math.max(.1,Math.round(d/100)/10);
      lines.push(d < 100 ? t("The nearest shore we can trace on the 1775 town plan is within 330 feet.",
                            "在1775年的老城地图上，离这里最近的一段已知岸线不到100米。") :
        t("The nearest shore we can trace on the 1775 town plan is about "+imperial(d)+" away.",
          "在1775年的老城地图上，离这里最近的一段已知岸线约有"+km+"公里远。"));
    }
    $(".ys-kicker").textContent = special?.[2] || reading[2];
    $("#ys-heading").textContent = title;
    $(".ys-answer").textContent = lines.join(zh ? "" : " ");
    $(".ys-confidence").textContent = notes.join(zh ? "" : " ");
    const desc = overview ? t("Dot marks an area example.","圆点为片区示例。") :
      t("Dot marks the approximate spot.","圆点标出大致位置。");
    showMap(section, point, error, desc+" "+t("Only the old town is outlined.","轮廓仅限当时的老城。"));
    const links = $(".ys-near ol");
    links.replaceChildren();
    for (const [d,tour,sid,name] of nearest(info.stories, point)) {
      const a = el("a",name);
      a.href = root+"tours/"+tour+"/stops/"+sid+".html";
      const item = el("li","");
      const km = Math.max(.1,Math.round(d/100)/10);
      item.append(a,el("span",d < 100 ? t("under 330 feet","不足100米") : t("~"+imperial(d),"约"+km+"公里")));
      links.append(item);
    }
    $(".ys-near").hidden = !links.children.length;
    $(".ys-near small").hidden = false;
    share.hidden = false;
    consent.parentElement.hidden = !current.address;
    updateShare();
    result.hidden = false;
    $("#ys-heading").focus({preventScroll:true});
    $(".ys-kicker").scrollIntoView?.({block:"start"});
  }

  function updateShare() {
    manual.hidden = true;
    manual.value = "";
    copied.textContent = consent.checked ? t("Anyone with the link will see the address.","收到链接的人能看到门牌和街名。") :
      ["edge","unknown"].includes(current.area) ? t("Shares the search page only.","仅分享查询页。") :
      t("Shares the area story only.","仅分享片区故事。");
  }
  consent.addEventListener("change",updateShare);
  $(".ys-share button").addEventListener("click",async ()=>{
    const url = shareLink(location.href,current.area,current.address,consent.checked);
    const id = ticket, choice = consent.checked;
    try {
      await navigator.clipboard.writeText(url);
      if (id === ticket && choice === consent.checked) copied.textContent = t("Link copied.","链接已复制。");
    } catch {
      if (id !== ticket || choice !== consent.checked) return;
      manual.hidden = false;
      manual.value = url;
      manual.select();
      copied.textContent = t("Copy the selected link.","请复制所选的链接。");
    }
  });

  function fail(id) {
    if (id === ticket) status.textContent = t("Couldn’t load our map data. Please try again.","未能载入地图资料，请重试。");
  }
  const missing = t("We couldn’t find that. Try 700 Boylston St, Boston.",
                    "没查到这个地址。试试波士顿博伊尔斯顿街700号。");
  function offer(message, items, label, select) {
    status.textContent = message;
    choices.replaceChildren();
    const visible = items.findIndex((r,i)=>i>=2 && r.alternative && r.offset>150 && r.town===items[0].town);
    const count = visible<0 ? 4 : Math.min(4,visible);
    const extra = el("details","");
    extra.append(el("summary",t("More places","更多地点")));
    for (const [i,item] of items.entries()) {
      const button = el("button",label(item));
      button.type = "button";
      button.addEventListener("click",()=>select(item));
      (i<count ? choices : extra).append(button);
    }
    if (items.length>count) choices.append(extra);
    choices.children[0].focus();
  }
  async function lookup(value, correction=null) {
    const id = reset();
    const q = parse(value);
    if (!q) {
      status.textContent = /\p{Script=Han}/u.test(value) ?
        t("Please enter the street name in English, for example 137 Beacon St.",
          "没认出这个地址。请只输入街名和门牌号，例如比肯街100号。") : missing;
      return;
    }
    if (correction) q.key = correction;
    q.home = neighborhood(value);
    status.textContent = t("Checking the map…","正在查地图…");
    try {
      if (!directory) {
        const list = await get("streets");
        directory = new Map();
        list.forEach((keys,i)=>keys.split("|").forEach(k=>directory.set(k,i)));
      }
      if (id !== ticket) return;
      const index = directory.get(q.key);
      if (index === undefined) {
        const keys = suggestions(q.key,directory);
        if (!keys.length) { status.textContent = missing; return; }
        offer(t("Did you mean one of these streets?","你要找的是下面的街道吗？"),keys,
          k=>zh ? "（"+k+"）" : k.replace(/\b[a-z]/g,c=>c.toUpperCase()),k=>lookup(value,k));
        return;
      }
      const [block,common] = await Promise.all([get("area"+index), info || get(lang)]);
      if (id !== ticket) return;
      info = common;
      const result = matchAddress(q,block[q.key]);
      if (!result) { status.textContent = missing; return; }
      function label(r) {
        const closest = nearest(info.stories,r.point)[0];
        const near = r.near || (r.source!=="cross" && closest && closest[0]<800 ? closest[3] : "");
        if (!zh) return r.address+(near ? " near "+near : "");
        const town = r.town == null ? "" : r.town ? "剑桥" : "波士顿";
        const street = Object.keys(chineseStreets).find(k=>chineseStreets[k] === q.key);
        const house = r.address.match(/^([0-9A-Z-]+) /)?.[1];
        const prefix = street && house && r.source !== "cross" ? town+street+house+"号" : "";
        const hint = /[a-z]/i.test(near) ? "（"+near+"）" : near;
        return prefix+"（"+r.address+"）"+(near ? "，靠近"+hint : "");
      }
      function show(r) {
        present(classify(info,r.point,r.error),label(r),r.point,r.error,{...r,requested:!!q.num});
      }
      const optionLabel = r=>(q.num && r.alternative ? t("Other spot · ","其他地点 · ") : "")+label(r);
      if (!result.choices) {
        show(result);
        if (result.others.length) {
          const change = el("button",t("Not this spot? See others","不是这里？看其他地点"));
          change.type = "button";
          change.addEventListener("click",()=>offer(t("Which spot do you mean?","你要找的是哪一处？"),result.others,optionLabel,show));
          choices.replaceChildren(change);
        }
        return;
      }
      const allMissing = q.num && result.choices.every(r=>r.alternative);
      const message = allMissing ?
        t("We can’t confirm that house number. Try the closest number we have on each stretch or a crossing.",
          "没查到这个门牌号。可以看看各段路上号码最接近的地址，或选一个路口。") :
        t("Which spot do you mean?","你要找的是哪一处？");
      offer(message,result.choices,optionLabel,show);
    } catch { fail(id); }
  }
  $(".ys-locate").addEventListener("click",()=>{
    const id = reset();
    const unavailable = ()=>{ if (id === ticket) status.textContent =
      t("Location unavailable. You can still type a street.","无法定位，仍可输入街名。"); };
    if (!navigator.geolocation) return unavailable();
    status.textContent = t("Finding your position…","正在定位…");
    navigator.geolocation.getCurrentPosition(async ({coords})=>{
      if (id !== ticket) return;
      const {latitude:lat,longitude:lon,accuracy} = coords;
      if (!(lat >= 42.27 && lat <= 42.40 && lon >= -71.16 && lon <= -70.99)) {
        status.textContent = t("Outside our Boston-area map.","位置超出波士顿地区地图范围。"); return;
      }
      if (!(accuracy <= 150)) {
        status.textContent = t("That fix is too wide to tell. Try a street instead.","定位范围太大，请输入街道。"); return;
      }
      try {
        // Same citywide payload for every fix. Never reverse-geocode a device position.
        info = info || await get(lang);
        if (id !== ticket) return;
        const point = xy(lat,lon);
        present(classify(info,point,accuracy),t("Near you","你所在的地方"),point,accuracy);
      } catch { fail(id); }
    },unavailable,{timeout:10000,maximumAge:0});
  });
  $("form").addEventListener("submit",event=>{ event.preventDefault(); lookup(query.value); });
  query.addEventListener("input",reset);
  section.querySelectorAll("[data-example]").forEach(button=>button.addEventListener("click",()=>{
    query.value = button.dataset.example;
    lookup(query.value);
  }));
  $(".ys-tools").hidden = false;
  function followLink() {
    const args = new URLSearchParams(location.hash.slice(1));
    if (args.has("address")) {
      query.value = args.get("address").slice(0,140);
      lookup(query.value);
    } else if (args.has("area")) {
      const id = reset(), area = args.get("area");
      query.value = "";
      get(lang).then(common=>{
        if (id !== ticket) return;
        info = common;
        if (!Object.hasOwn(info.readings,area)) { status.textContent = missing; return; }
        present(area,t("An area story","片区故事"),info.readings[area].slice(0,2),0,null,true);
      }).catch(()=>fail(id));
    }
  }
  followLink();
  section.ownerDocument?.defaultView?.addEventListener("hashchange", followLink);
}

if (typeof document !== "undefined")
  document.querySelectorAll('[data-amb="yourstreet"]').forEach(mount);

