/* Service worker: app shell cache for offline use.
   IMPORTANT for the GitHub publish: copy this file to the repository
   root as sw.js, next to index.html, so its scope covers the site.
   API and auth requests (Supabase) are never cached. */
var CACHE = "physics-dept-v12";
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
  /* Cache each shell file on its own: cache.addAll is atomic,
     so one slow or missing icon used to fail the whole install,
     leaving no active worker and making push subscription fail
     on the phone. Offline shell is best-effort; an active
     worker for notifications is not. */
  event.waitUntil(
    caches.open(CACHE).then(function(cache){
      return Promise.all(SHELL.map(function(url){
        return cache.add(url).catch(function(){});
      }));
    }).then(function(){ return self.skipWaiting(); })
  );
});
self.addEventListener("message", function(event){
  if(event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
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

/* ---------- Web Push: department news notifications ----------
   The send-news-notification server function pushes
   {title, body, post_id} to every saved subscription. Tapping
   the notification focuses the open site and opens the post,
   or opens the site straight on the post. */
function scopeRootIndex(){
  var scope = self.registration.scope;
  return scope.slice(-8) === "/assets/"
    ? new URL("../index.html", scope).href
    : new URL("./index.html", scope).href;
}
function scopeIcon(){
  var scope = self.registration.scope;
  return scope.slice(-8) === "/assets/"
    ? new URL("./icon-192.png", scope).href
    : new URL("./assets/icon-192.png", scope).href;
}
self.addEventListener("push", function(event){
  var payload = {};
  try{ payload = event.data ? event.data.json() : {}; }catch(e){
    try{ payload = {body: event.data ? event.data.text() : ""}; }catch(e2){}
  }
  var postId = payload.post_id || payload.postId || null;
  if(postId && !/^[A-Za-z0-9-]{1,64}$/.test(String(postId))) postId = null;
  var title = String(payload.title || "أخبار قسم الفيزياء").slice(0, 120);
  /* The tap target is always this site, never a URL carried in
     the payload: a forged push cannot send members elsewhere. */
  var target = scopeRootIndex()
    + (postId ? "#/news/" + encodeURIComponent(postId) : "#/news");
  /* Loud by default: never silent, vibrates, and stays on the
     phone until the member opens or dismisses it. The actual
     ringtone is chosen by Android notification settings. */
  event.waitUntil(self.registration.showNotification(title, {
    body: String(payload.body || "خبر جديد من قسم الفيزياء، اضغط للقراءة.").slice(0, 240),
    icon: scopeIcon(),
    badge: scopeIcon(),
    dir: "rtl",
    lang: "ar",
    silent: false,
    vibrate: [220, 110, 220, 110, 360],
    requireInteraction: true,
    timestamp: Date.now(),
    tag: postId ? "physics-news-" + postId : "physics-news",
    renotify: true,
    data: {postId: postId, url: target}
  }));
});
self.addEventListener("notificationclick", function(event){
  event.notification.close();
  var data = event.notification.data || {};
  var target = scopeRootIndex()
    + (data.postId && /^[A-Za-z0-9-]{1,64}$/.test(String(data.postId))
        ? "#/news/" + encodeURIComponent(data.postId) : "#/news");
  event.waitUntil(
    self.clients.matchAll({type: "window", includeUncontrolled: true})
      .then(function(clients){
        for(var i = 0; i < clients.length; i++){
          var client = clients[i];
          if(client.url.indexOf(self.location.origin) === 0 && "focus" in client){
            client.postMessage({type: "open-news-post", postId: data.postId});
            return client.focus();
          }
        }
        return self.clients.openWindow(target);
      })
  );
});
/* Browser rotated the subscription: re-subscribe with the same
   key and hand the new endpoint to the page to save. */
self.addEventListener("pushsubscriptionchange", function(event){
  var key = event.oldSubscription && event.oldSubscription.options
    ? event.oldSubscription.options.applicationServerKey : null;
  event.waitUntil(
    self.registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key
    }).then(function(sub){
      return self.clients.matchAll({type: "window", includeUncontrolled: true})
        .then(function(clients){
          clients.forEach(function(client){
            client.postMessage({
              type: "push-subscription-changed",
              subscription: sub.toJSON()
            });
          });
        });
    }).catch(function(){})
  );
});
