/* Service worker: offline shell + push reminders */
const CACHE = 'ysg-shell-v4';
const SHELL = ['/', '/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'ysg-app').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

function timeout(ms) { return new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)); }

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin && url.pathname.startsWith('/api/')) return; // never cache data
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([fetch(req, { cache: 'no-cache' }), timeout(4000)]);
        if (res && res.ok) {
          cache.put('/', res.clone());
          /* keep this page's own stylesheet and script so it also opens offline */
          try { const t = await res.clone().text(); const m = t.match(/\/app\.(?:js|css)\?v=\w+/g) || []; await Promise.all(m.map(u => cache.match(u).then(h => h || cache.add(u)))); } catch (e) {}
        }
        return res;
      } catch (err) {
        return (await cache.match('/')) || (await cache.match(req)) || Response.error();
      }
    })());
    return;
  }
  const sameOrFont = url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrFont) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    const net = fetch(req).then(async res => {
      if (res && (res.ok || res.type === 'opaque')) {
        await cache.put(req, res.clone());
        /* drop older versions of app.js / app.css */
        if (url.origin === location.origin && /^\/app\.(js|css)$/.test(url.pathname)) { for (const k of await cache.keys()) { const u = new URL(k.url); if (u.pathname === url.pathname && u.search !== url.search) await cache.delete(k); } }
      }
      return res;
    }).catch(() => null);
    return hit || (await net) || Response.error();
  })());
});

async function subId(endpoint) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

async function setBadge() {
  try {
    const n = (await self.registration.getNotifications()).length;
    if (self.navigator && self.navigator.setAppBadge) { if (n > 0) await self.navigator.setAppBadge(n); else await self.navigator.clearAppBadge(); }
  } catch (err) {}
}

self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let msgs = [];
    try {
      const sub = await self.registration.pushManager.getSubscription();
      if (sub) {
        const r = await fetch('/api/data?inbox=' + await subId(sub.endpoint), { cache: 'no-store' });
        if (r.ok) msgs = (await r.json()).msgs || [];
      }
    } catch (err) {}
    const ICON = { 'g-low': '🔻', 'g-high': '🔺', fast: '🌅', bed: '🌙', cgmfast: '🌅', cgmbed: '🌙', cgmr1: '🩸', cgmr2: '🩸', tres: '💉', trY: '💉', med: '💊', visit: '🩺', visitp: '🩺', visitdone: '🩺', ket: '🧪', ketd: '🧪', nodose: '💉', apd: '⏱️', hypo15: '⏱️', hypo30: '⏱️', low2h: '⏱️', strips: '📦', needles: '📦', stock: '📦', test: '✅' };
    const iconFor = tag => { const b = String(tag || '').split(':')[0]; if (ICON[b]) return ICON[b]; if (b.indexOf('sp_') === 0) return '💊'; if (b.indexOf('stock') === 0) return '📦'; return '🔔'; };
    if (!msgs.length) {
      /* several pushes can arrive for one batch: the first one already showed everything. Never show an empty "open the app" notice. */
      const shown = await self.registration.getNotifications();
      if (shown.length) return;
      const n = await self.registration.showNotification('🔔 تذكير', { tag: 'generic', silent: true, icon: '/apple-touch-icon.png', lang: 'ar', dir: 'rtl' });
      setTimeout(async () => { (await self.registration.getNotifications({ tag: 'generic' })).forEach(x => x.close()); }, 800);
      return;
    }
    for (const m of msgs) {
      let body = m.b; const old = m.at && Date.now() - m.at > 45 * 60e3;
      if (old) { const t = new Date(m.at).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }); body = m.b + ' (موعده ' + t + ')'; }
      const title = iconFor(m.tag) + ' ' + m.t;
      await self.registration.showNotification(title, { body, tag: (m.tag || 'ysg') + (m.at ? ':' + m.at : ''), timestamp: m.at || Date.now(), icon: '/apple-touch-icon.png', lang: 'ar', dir: 'rtl' });
    }
    await setBadge();
  })());
});

self.addEventListener('message', e => {
  const d = e.data;
  if (d && typeof d.appN === 'number') e.waitUntil((async () => { try { const c = await caches.open('ysg-app'); await c.put('/__appn', new Response(String(Math.max(0, d.appN | 0)))); } catch (err) {} })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    await setBadge();
    const tag = e.notification.tag || '', nt = e.notification.title || '', nb = e.notification.body || '', na = e.notification.timestamp || Date.now();
    const all = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if ('focus' in c) { try { c.postMessage({ ntf: tag, t: nt, b: nb, at: na }); } catch (err) {} return c.focus(); } }
    return clients.openWindow('/?n=' + encodeURIComponent(tag) + '&nt=' + encodeURIComponent(nt) + '&nb=' + encodeURIComponent(nb) + '&na=' + na);
  })());
});
