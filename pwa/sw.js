/* Copy to sw.js; customize these values and increment VERSION for every deploy.
   Serve only within this app's scope. Keep real versioned URLs for CSS/JS across releases. */
const APP_ID = 'pdf-reader-ios-preview';
const VERSION = 'v34-ios-reminders';
const SCOPE = new URL(self.registration.scope);
const PREFIX = 'explapp-web:' + SCOPE.href + ':' + APP_ID + ':';
const CACHE = PREFIX + VERSION;
// Keep the demo intact; replace this build-time list with your app's public offline shell.
const ENTRY = new URL('index.html', SCOPE).href;
const NAV_PATHS = new Set([SCOPE.pathname, new URL(ENTRY).pathname]);
const ASSETS = new Set(['explapp-reminders.js','explapp-reminders.css','index.html','manifest.json','icon.svg','theme.css',
 'pdf-shelf.js','reader-notebook.js','inline-highlight.js','vendor/pdf/pdf.min.mjs','vendor/pdf/pdf.worker.min.mjs',
 'explapp-base.v1.css','explapp-ui.v1.mjs','reader-ios.v1.css','apple-touch-icon.png'
].map(s=>new URL(s,SCOPE).href));
self.addEventListener('install', event => {
 event.waitUntil((async()=>{
  const cache = await caches.open(CACHE);
  await cache.addAll([...ASSETS].map(url=>new Request(url,{cache:'reload',credentials:'same-origin'})));
 })());
});
// First installation activates normally. Updates wait unless requested explicitly, or old clients close.
self.addEventListener('message', event => {
 if (!event.source?.id) return;
 if (event.data?.type !== 'EXPLAPP_VERSION' &&
    !(event.data?.type === 'EXPLAPP_ACTIVATE' && event.data.version === VERSION)) return;
 event.waitUntil((async()=>{
  const client = await self.clients.get(event.source.id);
  if (!client || !client.url.startsWith(SCOPE.href)) return;
  if (event.data.type === 'EXPLAPP_VERSION') event.ports[0]?.postMessage({version:VERSION});
  else await self.skipWaiting();
 })());
});
self.addEventListener('activate', event => {
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
 })());
});
self.addEventListener('fetch', event => {
 const req=event.request;
 if (req.method!=='GET') return;
 const url=new URL(req.url);
 if (url.origin!==SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
 if (req.mode==='navigate' && NAV_PATHS.has(url.pathname)) {
  event.respondWith((async()=> (await (await caches.open(CACHE)).match(ENTRY)) || fetch(req))());
 } else if (req.mode!=='navigate' && !req.headers?.has('range') && ASSETS.has(url.href)) {
  event.respondWith((async()=> (await (await caches.open(CACHE)).match(url.href)) || fetch(req))());
 }
});
