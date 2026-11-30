// PWA: caché versionada del código y recursos visuales, NUNCA de respuestas
// de Firebase/Netlify ni de información financiera.
const BUILD_VERSION=__SII_BUILD_VERSION__;
const CACHE_NAME='sii-shell-'+BUILD_VERSION;
const PRECACHE=__SII_PRECACHE__;
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE_NAME);
    await cache.addAll(PRECACHE);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const names=await caches.keys();
    await Promise.all(names.filter(n=>n.startsWith('sii-shell-')&&n!==CACHE_NAME)
      .map(n=>caches.delete(n)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  // Consultas y funciones nunca se cachean como si fueran respuestas actuales.
  if(url.pathname.startsWith('/.netlify/')||
    url.pathname==='/version.json'||url.pathname==='/sw.js')return;
  if(request.mode==='navigate'){
    event.respondWith((async()=>{
      try{
        const response=await fetch(request);
        // Una navegación al iframe /pagos.html NO debe reemplazar el HTML
        // principal de la PWA: son documentos distintos.
        if(response.ok&&(url.pathname==='/'||url.pathname==='/index.html')){
          const cache=await caches.open(CACHE_NAME);
          await cache.put('/index.html',response.clone());
        }
        return response;
      }catch{
        const destino=(url.pathname==='/'||url.pathname==='/index.html')
          ?'/index.html':(PRECACHE.includes(url.pathname)?url.pathname:'/index.html');
        return (await caches.match(destino))||
          new Response('Abrí la app con conexión al menos una vez para preparar el modo sin internet.',
            {status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
      }
    })());
    return;
  }
  if(url.pathname.startsWith('/assets/')||PRECACHE.includes(url.pathname)){
    event.respondWith((async()=>{
      const cached=await caches.match(request);
      if(cached)return cached;
      return fetch(request);
    })());
  }
});
