// Same ranking as the live search box. Only explicit form submissions reach Pages.
import {answer, prepare, sentences} from "../assets/modules/search.js";

const escape = text => String(text).replaceAll("&","&amp;").replaceAll("<","&lt;")
  .replaceAll(">","&gt;").replaceAll('"',"&quot;");

export async function searchPage(params, read) {
  const zh = params.get("lang") === "zh-Hans";
  const lang = zh ? "zh-Hans" : "en";
  const query = (params.get("q") || "").trim().slice(0,128);
  const file = "search." + lang;
  const rows = await read(file);
  const chunks = new Set(rows.map(r => r.chunk).filter(Number.isInteger));
  const bodies = Object.assign({}, ...await Promise.all([...chunks].map(i => read(file + "." + i))));
  const index = prepare(rows.map(row => ({...row, body:bodies[row.url]})), bodies.han, rows[0]?.visit && (async () => read("visit." + lang)));
  const {hits, gap} = await answer(index, query, row => zh ? row.body : read("sentences/" + sentences(row)));
  const home = zh ? "zh/" : "./";
  const label = zh ? "搜索" : "Search";
  const links = hits.map(r => `<li><a href="${home}${escape(r.url)}">${escape(r.title)}</a>${r.kind === "visit" ? "<p>" + escape(r.line) + "</p>" : ""}</li>`).join("");
  const honest = gap ? `<p>${escape(gap.line)} <a href="${home}${escape(gap.page)}">${escape(gap.see)}</a>${gap.official ?
    ` · <a href="${escape(gap.official)}">${escape(gap.name)}</a>` : ""}</p>` : "";
  const empty = zh ? "没有找到，请换个词。" : "No results. Try another name or keyword.";
  return `<!doctype html><html lang="${lang}"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${label} · ${escape(query)}</title><link rel="stylesheet" href="assets/site.css">
    <main class="wrap prose"><a href="${home}">${zh ? "首页" : "Home"}</a><h1>${label}</h1>
    <form method="post"><input type="hidden" name="lang" value="${lang}">
    <input aria-label="${label}" type="search" name="q" required maxlength="128" value="${escape(query)}">
    <button>${label}</button></form>${honest}${links ? "<ol>"+links+"</ol>" : gap && !gap.empty ? "" : "<p>"+empty+"</p>"}</main></html>`;
}

export async function onRequestPost({request, env}) {
  if (Number(request.headers.get("content-length")) > 4096) return new Response("", {status:413});
  const params = new URLSearchParams(await request.text());
  const html = await searchPage(params, async name =>
    (await env.ASSETS.fetch(new Request(new URL("assets/data/"+name+".json",request.url)))).json());
  return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store",
    "Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex"}});
}
