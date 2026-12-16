/* Service worker: app shell cache for offline use.
   IMPORTANT for the GitHub publish: copy this file to the repository
   root as sw.js, next to index.html, so its scope covers the site.
   API and auth requests (Supabase) are never cached. */
var CACHE = "physics-dept-v8";
var SHELL = [
  "./",
  "./index.html",
  "./assets/manifest.webmanifest",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/logo-university-t.webp",
  "./assets/logo-physics-t.webp",
  "./assets/logo-faculty-t.webp",
  "./assets/icon-72.png","./assets/icon-96.png","./assets/icon-128.png","./assets/icon-144.png","./assets/icon-152.png","./assets/icon-256.png","./assets/icon-384.png","./assets/icon-512.png","./assets/icon-maskable-192.png","./assets/icon-maskable-512.png"
];
self.addEventListener("install", function(event){
  event.waitUntil(
    caches.open(CACHE).then(function(cache){ return cache.addAll(SHELL); })
      .then(function(){ return self.skipWaiting(); })
  );
});
self.addEventListener("activate", function(event){
  event.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(k){ return k !== CACHE; })
        .map(function(k){ return caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});
self.addEventListener("fetch", function(event){
  var url = new URL(event.request.url);
  if(event.request.method !== "GET") return;
  if(url.hostname.indexOf("supabase.co") !== -1) return;
  if(event.request.mode === "navigate"){
    event.respondWith(
      fetch(event.request).then(function(res){
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put("./index.html", copy); });
        return res;
      }).catch(function(){ return caches.match("./index.html"); })
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then(function(cached){
      var network = fetch(event.request).then(function(res){
        if(res && res.status === 200 && url.origin === self.location.origin){
          var copy = res.clone();
          caches.open(CACHE).then(function(c){ c.put(event.request, copy); });
        }
        return res;
      }).catch(function(){ return cached; });
      return cached || network;
    })
  );
});
