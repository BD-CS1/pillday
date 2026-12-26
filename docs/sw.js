const CACHE='pillday-ui-v2.2.0'
const ASSETS=['./smart-core.js','./smart.js','./smart.css','./scan.js','./family-core.js','./family.js','./','./index.html','./style.css','./icons.js','./core.js','./care.js','./rx.js','./rx-core.js','./rx.css','./long.css','./visit.js','./long.js','./long-core.js','./app.js','./forms.js','./alarms.js','./actions.js','./brand.svg','./meadow.webp','./manifest.webmanifest','./icon-192.png','./icon-512.png']
const OCR=['tesseract.min.js','worker.min.js','tesseract-core-lstm.wasm.js','chi_tra.traineddata','eng.traineddata'].map(f=>'./ocr/'+f)
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(ASSETS);await c.addAll(OCR).catch(()=>{});await self.skipWaiting()})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('pillday-ui-')&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return
 const url=new URL(e.request.url);url.search=''
 if(OCR.some(path=>new URL(path,self.registration.scope).href===url.href)){
  e.respondWith((async()=>{
   const c=await caches.open(CACHE),hit=await c.match(url.href)
   if(hit)return hit
   const res=await fetch(e.request)
   if(res.ok)await c.put(url.href,res.clone()).catch(()=>{})
   return res
  })())
  return
 }
 if(!ASSETS.some(path=>new URL(path,self.registration.scope).href===url.href))return
 e.respondWith((async()=>{try{const response=await fetch(e.request);return response}catch{return await caches.match(url.href)||Response.error()}})())
})
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(t=>t.length?t[0].focus():clients.openWindow('./')))})
