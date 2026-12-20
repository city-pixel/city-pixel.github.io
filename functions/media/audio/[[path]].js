// R404: answers Range requests for the recordings. Cloudflare Pages serves static files whole (200) whatever Range says;
// Safari will not play audio without 206 and Content-Range. Only /media/audio/* reaches this function (_routes.json);
// every other request stays a plain static one.
import { parseRange, ifRangeHolds } from "../../_lib/range.js";

export async function onRequest({ request, env }) {
  const method = request.method;
  if (method !== "GET" && method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const asset = await env.ASSETS.fetch(new Request(request.url, { method: "GET" }));
  if (!asset.ok) return asset;
  const body = await asset.arrayBuffer();
  const size = body.byteLength;
  const etag = asset.headers.get("ETag");
  const modified = asset.headers.get("Last-Modified");
  const headers = new Headers();
  for (const k of ["Content-Type", "Cache-Control", "Last-Modified", "ETag"]) {
    const v = asset.headers.get(k);
    if (v) headers.set(k, v);
  }
  if (!headers.has("Content-Type")) headers.set("Content-Type", "audio/mp4");
  headers.set("Accept-Ranges", "bytes");
  const want = ifRangeHolds(request.headers.get("If-Range"), etag, modified)
    ? parseRange(request.headers.get("Range"), size) : { kind: "none" };
  if (want.kind === "unsatisfiable") {
    headers.set("Content-Range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  if (want.kind === "range") {
    const part = body.slice(want.start, want.end + 1);
    headers.set("Content-Range", `bytes ${want.start}-${want.end}/${size}`);
    headers.set("Content-Length", String(part.byteLength));
    return new Response(method === "HEAD" ? null : part, { status: 206, headers });
  }
  headers.set("Content-Length", String(size));
  return new Response(method === "HEAD" ? null : body, { status: 200, headers });
}
