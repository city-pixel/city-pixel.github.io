/* Decrypts the studio's files on this device, with the key kept after unlocking. */
const base=new URL('./',self.location).pathname,home=base+'studio/',T={html:'text/html; charset=utf-8',webp:'image/webp',mp3:'audio/mpeg',json:'application/json'};let K;
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('message',e=>{if(e.data==='forget')K=null});
const keys=()=>K||(K=new Promise((ok,no)=>{const r=indexedDB.open('leap-lock',1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onerror=()=>no(r.error);r.onsuccess=()=>{const q=r.result.transaction('k').objectStore('k').get('keys');q.onsuccess=()=>{r.result.close();q.result?ok(q.result):(K=null,ok(null))};q.onerror=()=>no(q.error)}}));
async function open_(name,k){const t=new TextEncoder,h=new Uint8Array(await crypto.subtle.sign('HMAC',k.mac,t.encode('n\0'+name))),f=[...h.slice(0,16)].map(x=>x.toString(16).padStart(2,'0')).join('');
 const r=await fetch(base+'d/'+f,{cache:'no-cache'});if(!r.ok)return null;const b=await r.arrayBuffer();return crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},k.enc,b.slice(12))}
async function serve(q,u){const k=await keys();if(!k)return Response.redirect(base,302);const name=decodeURIComponent(u.pathname.slice(home.length))||'index.html';let b;try{b=await open_(name,k)}catch(e){return q.mode==='navigate'?Response.redirect(base+'?again',302):new Response('',{status:502})}
 if(!b)return new Response('',{status:404});const h={'Content-Type':T[name.split('.').pop()]||'application/octet-stream','Cache-Control':'no-store','Accept-Ranges':'bytes'},m=/^bytes=(\d*)-(\d*)$/.exec(q.headers.get('range')||'');
 if(m&&(m[1]||m[2])){const n=b.byteLength,s=m[1]?+m[1]:Math.max(0,n-m[2]),e=m[1]&&m[2]?Math.min(+m[2],n-1):n-1;if(s>=n||e<s)return new Response('',{status:416,headers:{'Content-Range':'bytes */'+n}});return new Response(b.slice(s,e+1),{status:206,headers:{...h,'Content-Range':`bytes ${s}-${e}/${n}`}})}
 return new Response(b,{headers:h})}
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method==='GET'&&u.origin===location.origin&&u.pathname.startsWith(home))e.respondWith(serve(e.request,u))});
