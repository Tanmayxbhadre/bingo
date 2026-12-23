// Keep mutable HTML fresh on every navigation. Only versioned static assets
// use cache-first; a new release must not strand returning players on old JS.
const CACHE_NAME = 'bingo-io-v1.6';
const SHELL = '/index.html';
const ICONS = ['/manifest.json','/icon-192.svg','/icon-512.svg'];
const isHashedAsset = url => url.pathname.startsWith('/assets/');

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const response = await fetch(SHELL, {cache:'reload'});
    if (!response.ok) throw new Error('Could not load game shell');
    const html = await response.clone().text();
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m=>m[1]);
    await cache.addAll([...new Set([...ICONS,...assets])]);
    await cache.put(SHELL,response);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('bingo-io-') && key !== CACHE_NAME) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request=event.request, url=new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      url.pathname.startsWith('/socket.io') || url.pathname.startsWith('/health')) return;
  if (request.mode === 'navigate') {
    event.respondWith((async()=>{
      try {
        // Mutable HTML is never served from cache while online.
        return await fetch(request,{cache:'no-cache'});
      } catch {
        return (await caches.match(SHELL)) || new Response('Bingo needs an internet connection. Reconnect and reload.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
      }
    })());
    return;
  }
  if (!isHashedAsset(url) && !ICONS.includes(url.pathname)) return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE_NAME).catch(() => null);
    if(isHashedAsset(url)){
      const cached=await cache?.match(request).catch(() => null);
      if(cached)return cached;
    }
    try {
      const res=await fetch(request);
      if(cache && res.ok && res.type==='basic') {
        const write = cache.put(request,res.clone()).catch(() => {});
        // Respond immediately; a slow storage write must not delay game chunks.
        try { event.waitUntil?.(write); } catch {}
      }
      return res;
    } catch(e) {
      const cached=await cache?.match(request).catch(() => null);
      if(cached) return cached;
      throw e;
    }
  })());
});
