// MunimJi Service Worker: offline app shell + persistent on-demand voice/spelling model cache.
const SHELL_CACHE = "munimji-shell-v1";
const MODEL_CACHE = "munimji-models-v1";
const SHELL_ASSETS = __SHELL_ASSETS__;

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches
            .open(SHELL_CACHE)
            .then((cache) => cache.addAll(SHELL_ASSETS))
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((k) => k !== SHELL_CACHE && k !== MODEL_CACHE)
                        .map((k) => caches.delete(k)),
                ),
            )
            .then(() => self.clients.claim()),
    );
});

function isModelAsset(pathname) {
    return pathname.startsWith("/voice/") || pathname.startsWith("/spelling/");
}

self.addEventListener("fetch", (event) => {
    const req = event.request;
    if (req.method !== "GET") return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith("/api/")) return;

    // On-demand voice & spelling assets: cache-first persistently so 60 MB packs download once.
    if (isModelAsset(url.pathname)) {
        event.respondWith(
            caches.open(MODEL_CACHE).then(async (cache) => {
                const hit = await cache.match(req);
                if (hit) return hit;
                const fresh = await fetch(req);
                if (fresh.ok && fresh.status === 200) cache.put(req, fresh.clone());
                return fresh;
            }),
        );
        return;
    }

    // Navigation fallback to cached shell for offline launch.
    if (req.mode === "navigate") {
        event.respondWith(
            fetch(req)
                .then((fresh) => {
                    if (fresh.ok) {
                        const copy = fresh.clone();
                        caches.open(SHELL_CACHE).then((c) => c.put("./index.html", copy));
                    }
                    return fresh;
                })
                .catch(() => caches.match("./index.html")),
        );
        return;
    }

    // Static hashed app shell assets: cache-first with network fallback.
    event.respondWith(
        caches.match(req).then(
            (hit) =>
                hit ||
                fetch(req).then((fresh) => {
                    if (fresh.ok && fresh.status === 200) {
                        const copy = fresh.clone();
                        caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
                    }
                    return fresh;
                }),
        ),
    );
});
