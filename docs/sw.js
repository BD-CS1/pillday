'use strict'
const VERSION='2.3.0'
const SCOPE=self.registration.scope
const PREFIX='pillday-web:'+SCOPE+':'
const CACHE=PREFIX+VERSION+'-2'
const ASSETS=['./','./index.html','./manifest.webmanifest','./brand.svg','./meadow.webp','./icon-192.png','./icon-512.png','./style.css','./rx.css','./long.css','./smart.css','./mobile.css','./icons.js','./core.js','./care.js','./rx.js','./rx-core.js','./long-core.js','./visit.js','./long.js','./app.js','./forms.js','./alarms.js','./smart-core.js','./smart.js','./scan.js','./family-core.js','./family.js','./mobile.js','./actions.js']
const OCR=['tesseract.min.js','worker.min.js','tesseract-core-lstm.wasm.js','chi_tra.traineddata','eng.traineddata'].map(f=>'./ocr/'+f)
const full=path=>new URL(path,SCOPE).href
const urls=new Set([...ASSETS,...OCR].map(full))
async function preload(cache,list){
 if(list.length)await cache.addAll(list.map(path=>new Request(full(path),{cache:'reload'})))
}
async function missing(cache,list){
 const found=await Promise.all(list.map(async path=>{
  const hit=await cache.match(full(path))
  return hit?.ok?null:path
 }))
 return found.filter(Boolean)
}
async function audit(repair){
 const cache=await caches.open(CACHE)
 if(repair){
  for(const group of [ASSETS,OCR]){
   const absent=await missing(cache,group)
   await preload(cache,absent).catch(()=>{})
  }
 }
 return {version:VERSION,app:(await missing(cache,ASSETS)).length,ocr:(await missing(cache,OCR)).length}
}
// Never force an in-progress form to reload. New builds wait for explicit activation.
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(CACHE)
 await preload(cache,ASSETS)
 await preload(cache,OCR).catch(()=>{})
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys()){
  if(k.startsWith(PREFIX)&&k!==CACHE)await caches.delete(k)
  if(k==='pillday-ui-v2.2.0'&&await (await caches.open(k)).match(full('./index.html')))await caches.delete(k)
 }
 await self.clients.claim()
})()))
self.addEventListener('message',e=>{
 const port=e.ports[0],type=e.data?.type
 if(type==='pillday-activate')e.waitUntil(self.skipWaiting())
 if(port&&['pillday-audit','pillday-repair'].includes(type))
  e.waitUntil(audit(type==='pillday-repair').then(r=>port.postMessage(r),()=>port.postMessage({error:true})))
})
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return
 const url=new URL(e.request.url)
 url.search=''
 if(!urls.has(url.href))return
 e.respondWith((async()=>{
  const cache=await caches.open(CACHE).catch(()=>null)
  const hit=await cache?.match(url.href).catch(()=>null)
  if(hit?.ok)return hit
  const res=await fetch(e.request)
  if(cache&&res.ok&&!res.redirected)await cache.put(url.href,res.clone()).catch(()=>{})
  return res
 })())
})
self.addEventListener('notificationclick',e=>{
 e.notification.close()
 e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(t=>{
  const w=t.find(c=>c.url.startsWith(SCOPE))
  return w?w.focus():self.clients.openWindow(SCOPE)
 }))
})
