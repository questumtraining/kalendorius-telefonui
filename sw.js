'use strict'
// Keeps the planner's files on the phone, so it opens without internet. Entries are never stored here.
const NAME='kalendorius-4cf920d54961',FILES=["./","books.css","icon-180.png","icon-192.png","icon-512.png","manifest.webmanifest","phone.css","phone.js","src/app.js","src/books.js","src/calendar.js","src/views.js","style.css"]
self.addEventListener('install',e=>{
  self.skipWaiting()
  e.waitUntil(caches.open(NAME).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))))
})
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(all=>Promise.all(all.filter(n=>n.startsWith('kalendorius-')&&n!==NAME).map(n=>caches.delete(n))))))
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return
  e.respondWith(caches.open(NAME).then(async c=>
    await c.match(e.request,{ignoreSearch:true})||(e.request.mode==='navigate'&&await c.match('./'))||fetch(e.request)))
})
