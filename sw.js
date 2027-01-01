/* =========================================================================
   SELAH · Service worker: permite abrir la app sin internet.
   Estrategia: primero la red (siempre lo más nuevo) y, si no hay conexión,
   lo guardado. Las tipografías y el lector de PDF se guardan al usarse.
   ========================================================================= */
const CACHE = 'selah-galilea-v30';
const SHELL = [
  "./",
  "assets/icon-180.png",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "assets/aurora.webp",
  "assets/favicon.png",
  "assets/silk.webp",
  "assets/logo.png",
  "assets/logo-azul.png",
  "css/animations.css",
  "css/base.css",
  "css/chart.css",
  "css/components.css",
  "css/epic.css",
  "css/glass.css",
  "css/ios.css",
  "css/layout.css",
  "css/motion.css",
  "css/tokens.css",
  "css/views/assistant.css",
  "css/views/calendar.css",
  "css/views/chat.css",
  "css/views/event.css",
  "css/views/home.css",
  "css/views/intro.css",
  "css/views/listen.css",
  "css/views/login.css",
  "css/views/notify.css",
  "css/views/schedule.css",
  "css/views/settings.css",
  "css/views/songs.css",
  "css/views/stage.css",
  "css/views/studio.css",
  "css/views/projection.css",
  "css/views/mine.css",
  "css/views/streak.css",
  "css/views/team.css",
  "index.html",
  "js/ai/assistant.js",
  "js/ai/providers/claude.js",
  "js/ai/providers/gemini.js",
  "js/ai/providers/local.js",
  "js/ai/providers/openai.js",
  "js/app.js",
  "js/config.js",
  "js/core/actions.js",
  "js/core/align.js",
  "js/core/auth.js",
  "js/core/beat.js",
  "js/core/chords.js",
  "js/core/cloud.js",
  "js/core/follow.js",
  "js/core/importer.js",
  "js/core/media.js",
  "js/core/model.js",
  "js/core/namespace.js",
  "js/core/practice.js",
  "js/core/rotation.js",
  "js/core/store.js",
  "js/core/studio.js",
  "js/core/stemsai.js",
  "js/core/lyricsync.js",
  "js/core/mine.js",
  "js/core/privacy.js",
  "js/core/utils.js",
  "js/core/ytsync.js",
  "js/data/seed.js",
  "js/ui/components.js",
  "js/ui/icons.js",
  "js/ui/import.js",
  "js/ui/songsubmit.js",
  "js/ui/projection.js",
  "js/ui/intro.js",
  "js/ui/listado.js",
  "js/ui/login.js",
  "js/ui/markdown.js",
  "js/ui/motion.js",
  "js/ui/notify.js",
  "js/ui/player.js",
  "js/ui/pwa.js",
  "js/ui/stage.js",
  "js/ui/streak.js",
  "js/views/assistant.js",
  "js/views/calendar.js",
  "js/views/chat.js",
  "js/views/event.js",
  "js/views/home.js",
  "js/views/schedule.js",
  "js/views/listen.js",
  "js/views/settings.js",
  "js/views/mine.js",
  "js/views/privacy.js",
  "js/views/song.js",
  "js/views/studio.js",
  "js/views/songs.js",
  "js/views/team.js",
  "js/workers/stems.js",
  "js/workers/demucs.js",
  "js/workers/mp3.js",
  "js/vendor/demucs/constants.js",
  "js/vendor/demucs/fft.js",
  "js/vendor/demucs/processor.js",
  "js/vendor/lamejs/lame.min.js",
  "manifest.webmanifest"
];

self.addEventListener('install', (e) => {
  // cache: 'reload' = baja la versión nueva del servidor, no la copia guardada del navegador
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(askOrSkip));
});

/** Si una pantalla abierta sabe mostrar el aviso "Actualizar", espera a que
    la persona acepte; si no (versiones viejas o nada abierto), se activa sola. */
async function askOrSkip() {
  const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const answers = await Promise.all(list.map((c) => new Promise((res) => {
    const ch = new MessageChannel();
    const t = setTimeout(() => res(false), 1500);
    ch.port1.onmessage = (ev) => { clearTimeout(t); res(ev.data === 'yes'); };
    try { c.postMessage('galilea-can-ask', [ch.port2]); } catch (err) { clearTimeout(t); res(false); }
  })));
  if (!answers.some(Boolean)) self.skipWaiting();
}

// La app pide activar la versión nueva (botón "Actualizar" o app en segundo plano)
self.addEventListener('message', (e) => {
  if (e.data === 'skip') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // Solo se borran versiones viejas de la app (no el modelo de IA, que pesa ~170 MB)
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.startsWith('selah-galilea')).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const allowed = sameOrigin || /fonts\.(googleapis|gstatic)\.com$|cdnjs\.cloudflare\.com$|cdn\.jsdelivr\.net$/.test(url.hostname);
  if (!allowed) return; // APIs de IA y otros servicios: siempre por red

  // Archivos de la app: siempre preguntar al servidor si hay versión nueva
  // (GitHub Pages hace que el navegador guarde copias 10 minutos).
  const net = sameOrigin
    ? (req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req, { cache: 'no-cache' }))
    : fetch(req);
  e.respondWith(
    net
      .then((res) => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined)))
  );
});

// ---- Avisos: tocar una notificación abre la app en el culto ----
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const hash = (e.notification.data && e.notification.data.url) || '#inicio';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if ('focus' in c) { c.navigate ? c.navigate(new URL('./index.html' + hash, self.registration.scope).href).catch(() => {}) : null; return c.focus(); }
    }
    return self.clients.openWindow(new URL('./index.html' + hash, self.registration.scope).href);
  }));
});

// ---- Avisos enviados por el servidor (cuando la app está cerrada) ----
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: 'Alabanza Galilea', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Alabanza Galilea', {
    body: d.body || '', tag: d.tag, icon: 'assets/icon-192.png', badge: 'assets/icon-192.png', data: { url: d.url || '#inicio' }
  }));
});
