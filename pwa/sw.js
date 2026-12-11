const CACHE='pdf-reader-pwa-v26';
const CACHE_PREFIX='pdf-reader-pwa-';
const ASSETS=['./','index.html','manifest.json','icon.svg'];
const VENDOR=new Set([
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.8.69/pdf.min.mjs',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.8.69/pdf.worker.min.mjs'
]);

async function warm(){
  const cache=await caches.open(CACHE);
  await cache.addAll(ASSETS);
  await Promise.allSettled([...VENDOR].map(url=>cache.add(url)));
}

self.addEventListener('install',event=>event.waitUntil((async()=>{
  await warm();
  await self.skipWaiting();
})()));

self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith(CACHE_PREFIX)&&k!==CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));

self.addEventListener('message',event=>{
  if(event.data?.type!=='CLEAR_PWA_CACHE')return;
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>k.startsWith(CACHE_PREFIX)).map(k=>caches.delete(k)));
    await warm();
    for(const client of await self.clients.matchAll({type:'window'}))client.postMessage({type:'PWA_CACHE_CLEARED'});
  })());
});

self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET')return;
  const local=url.origin===self.location.origin&&url.href.startsWith(self.registration.scope);
  const vendor=VENDOR.has(url.href);
  if(!local&&!vendor)return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if(vendor){
      const cached=await cache.match(request);
      if(cached)return cached;
    }
    try{
      const response=await fetch(local?new Request(request,{cache:'no-store'}):request);
      if(response.ok)try{await cache.put(request,response.clone())}catch{}
      if(response.status>=500)return (await cache.match(request))||(local&&request.mode==='navigate'?(await cache.match('./index.html')):null)||response;
      return response;
    }catch{
      return (await cache.match(request))||
        (local&&request.mode==='navigate'?(await cache.match('./index.html')):null)||Response.error();
    }
  })());
});
