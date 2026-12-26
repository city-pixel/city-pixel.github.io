/* Decrypts the studio's files on this device, with the key kept after unlocking. Files are kept on the device as they
   come, still encrypted, so the studio also opens without internet. The page itself (src/offline.js) saves the rest. */
const base=new URL('./',self.location).pathname,home=base+'studio/',BOX='studio-files',T={html:'text/html; charset=utf-8',webp:'image/webp',mp3:'audio/mpeg',json:'application/json',js:'text/javascript; charset=utf-8'};let K,plan;
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('message',e=>{if(e.data==='forget')K=null});
const keys=()=>K||(K=new Promise((ok,no)=>{const r=indexedDB.open('leap-lock',1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onerror=()=>no(r.error);r.onsuccess=()=>{const q=r.result.transaction('k').objectStore('k').get('keys');q.onsuccess=()=>{r.result.close();q.result?ok(q.result):(K=null,ok(null))};q.onerror=()=>no(q.error)}}));
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join(''),soon=(ms,p)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(new Error('slow')),ms))]);
const read=async n=>{const r=await caches.match(base+n);return r?r.json():null},write=async(n,o)=>(await caches.open(BOX)).put(base+n,new Response(JSON.stringify(o)));
/* which version to show: the newest one when there is internet, else the last one that was saved whole */
async function choose(){const saved=await read('~saved');let l;try{l=await soon(saved?3000:15000,fetch(base+'list.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw 0;return r.json()}))}catch(e){l=saved||await read('~live')}if(l)await write('~live',l).catch(()=>{});return l}
async function bytes(o){const l=await(plan||(plan=read('~live'))),v=l&&l.d[o],at=v=>base+'d/'+o+'?'+v;if(v){const h=await caches.match(at(v));if(h)return h.arrayBuffer()}
 if(!l||v)try{const r=await fetch(at(v||''));if(r.status===404)return null;if(!r.ok)throw 0;const b=await r.arrayBuffer();if(v&&hex(b.slice(0,6))===v)caches.open(BOX).then(c=>c.put(at(v),new Response(b.slice(0)))).catch(()=>{});return b}catch(e){}
 for(const n of['~saved','~was']){const m=await read(n),w=m&&m.d[o],h=w&&await caches.match(at(w));if(h)return h.arrayBuffer()}
 if(l&&!v)return null;throw new Error('offline')}
async function open_(name,k){const t=new TextEncoder,f=hex(await crypto.subtle.sign('HMAC',k.mac,t.encode('n\0'+name))).slice(0,32),b=await bytes(f);return b&&crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},k.enc,b.slice(12))}
async function serve(q,u){const k=await keys();if(!k)return Response.redirect(base,302);const name=decodeURIComponent(u.pathname.slice(home.length))||'index.html';let b;if(q.mode==='navigate'){plan=choose();await plan}try{b=await open_(name,k)}catch(e){return q.mode==='navigate'?Response.redirect(base+'?again',302):new Response('',{status:502})}
 if(!b)return new Response('',{status:404});const h={'Content-Type':T[name.split('.').pop()]||'application/octet-stream','Cache-Control':'no-store','Accept-Ranges':'bytes'},m=/^bytes=(\d*)-(\d*)$/.exec(q.headers.get('range')||'');
 if(m&&(m[1]||m[2])){const n=b.byteLength,s=m[1]?+m[1]:Math.max(0,n-m[2]),e=m[1]&&m[2]?Math.min(+m[2],n-1):n-1;if(s>=n||e<s)return new Response('',{status:416,headers:{'Content-Range':'bytes */'+n}});return new Response(b.slice(s,e+1),{status:206,headers:{...h,'Content-Range':`bytes ${s}-${e}/${n}`}})}
 return new Response(b,{headers:h})}
/* the lock screen, the fonts and the icon: from the web when it answers, else as they were saved */
async function door(q){const path=new URL(q.url).pathname,nav=q.mode==='navigate',have=await caches.match(path);if(!nav&&have)return have;try{const r=await soon(have?3000:20000,fetch(q));if(r.ok){const c=r.clone();caches.open(BOX).then(b=>b.put(path,c)).catch(()=>{})}return r}catch(e){return have||Response.error()}}
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;if(u.pathname.startsWith(home))e.respondWith(serve(e.request,u));else if(u.pathname===base||u.pathname.startsWith(base+'lib/'))e.respondWith(door(e.request))});
