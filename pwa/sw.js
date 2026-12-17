const CACHE='pdf-reader-pwa-v30-validated-import';
const CACHE_PREFIX='pdf-reader-pwa-';
const ASSETS=['./','index.html','manifest.json','icon.svg','theme.css','pdf-shelf.js','inline-highlight.js','vendor/pdf/pdf.min.mjs','vendor/pdf/pdf.worker.min.mjs'];

async function clearOldCaches(){
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith(CACHE_PREFIX)&&k!==CACHE).map(k=>caches.delete(k)));
}

async function clearAllPwaCaches(){
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith(CACHE_PREFIX)).map(k=>caches.delete(k)));
}

self.addEventListener('install',e=>{
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)));
});

self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    await clearOldCaches();
    await self.clients.claim();
  })());
});

self.addEventListener('message',e=>{
  if(e.data?.type==='CLEAR_PWA_CACHE'){
    e.waitUntil((async()=>{
      await clearAllPwaCaches();
      await caches.open(CACHE).then(c=>c.addAll(ASSETS));
      const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
      for(const client of clients) client.postMessage({type:'PWA_CACHE_CLEARED'});
    })());
  }
});

self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url);
  const base=new URL(self.registration.scope);
  if(u.origin!==base.origin||!u.pathname.startsWith(base.pathname))return;
  const shell=ASSETS.map(asset=>new URL(asset,base).pathname);
  if(!shell.includes(u.pathname))return;
  e.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const cached=await cache.match(new URL(u.pathname,base).href);
    if(cached)return cached;
    return fetch(e.request);
  })());
});
