// Only the app shell and public model assets are eligible for offline storage.
const SHELL_CACHE = "munimji-shell-__REV__";
const MODEL_CACHE = "munimji-models-v2";
const VOICE_HASHES = __VOICE_HASHES__;
const SHELL_ASSETS = __SHELL_ASSETS__;

self.addEventListener("install", event => {
    event.waitUntil(caches.open(SHELL_CACHE)
        .then(cache => cache.addAll(SHELL_ASSETS))
        .then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
    event.waitUntil(caches.keys().then(keys => Promise.all(keys
        .filter(k => (k.startsWith("munimji-shell-") && k !== SHELL_CACHE) || k === "munimji-models-v1")
        .map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function valid(response, hash) {
    if (!hash) return true;
    try {
        if (response.status !== 200) return false;
        const bytes = await response.clone().arrayBuffer();
        const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
        return Array.from(digest, n => n.toString(16).padStart(2, "0")).join("") === hash;
    } catch {
        return false;
    }
}

async function cached(req, name) {
    const cache = await caches.open(name).catch(() => null);
    const hash = VOICE_HASHES[new URL(req.url).pathname];
    const hit = await cache?.match(req).catch(() => null);
    if (hit && await valid(hit, hash)) return hit;
    let fresh = await fetch(req);
    if (!await valid(fresh, hash)) {
        fresh = await fetch(req, {cache:"reload"});
        if (!await valid(fresh, hash)) return Response.error();
    }
    if (cache && fresh.status === 200 && !fresh.headers.get("content-type")?.includes("text/html")) {
        // Keep this event alive until the write finishes, even on a slow disk.
        await cache.put(req, fresh.clone()).catch(() => {});
    }
    return fresh;
}

self.addEventListener("fetch", event => {
    const req = event.request;
    const url = new URL(req.url);
    if (req.method !== "GET" || url.origin !== self.location.origin) return;
    if (req.mode === "navigate") {
        event.respondWith(fetch(req).catch(() => caches.match("./index.html", {cacheName: SHELL_CACHE})));
    } else if (/^\/(voice|spelling)\//.test(url.pathname)) {
        // The recognizer worker verifies and stores its own parts.
        if (!url.pathname.endsWith(".bin")) event.respondWith(cached(req, MODEL_CACHE));
    } else if (SHELL_ASSETS.includes("." + url.pathname)) {
        event.respondWith(cached(req, SHELL_CACHE));
    }
});
