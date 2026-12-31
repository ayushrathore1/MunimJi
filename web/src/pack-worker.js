// Prepended to the pinned recognizer worker by build.mjs. Only verified model
// bytes enter Cache Storage. Microphone data never goes through this loader.
async function munimArchive() {
    const parts = __PARTS__;
    const cache = await self.caches?.open("munimji-hindi-v2").catch(() => null);
    let index = 0;
    async function readPart({file, size, hash}) {
        const url = new URL(file, self.location.href).href;
        const valid = async (response) => {
            if (response?.status !== 200) return null;
            const bytes = new Uint8Array(await response.arrayBuffer());
            if (bytes.length !== size) return null;
            const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
            return Array.from(digest, n => n.toString(16).padStart(2, "0")).join("") === hash ? bytes : null;
        };
        try {
            const saved = await valid(await cache?.match(url));
            if (saved) return saved;
        } catch { /* Private browsing can disable Cache Storage. */ }
        for (let attempt = 0; attempt < 3; attempt++) {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 45000);
            try {
                const bytes = await valid(await fetch(url, {
                    cache: attempt ? "reload" : "default", signal: ctrl.signal,
                }));
                if (!bytes) throw Error("Invalid Hindi model part");
                try {
                    if (!cache) throw Error("Cache unavailable");
                    await cache.put(url, new Response(bytes));
                } catch {
                    self.postMessage({event: "packvolatile"});
                }
                return bytes;
            } catch (err) {
                if (attempt === 2 || !navigator.onLine) throw err;
                await new Promise(resolve => setTimeout(resolve, 400 * (attempt + 1)));
            } finally {
                clearTimeout(timer);
            }
        }
    }
    return new Response(new ReadableStream({
        async pull(controller) {
            if (index === parts.length) return controller.close();
            try {
                controller.enqueue(await readPart(parts[index]));
                self.postMessage({event: "packprogress", loaded: ++index, total: parts.length});
            } catch (error) {
                self.postMessage({event: "packfailure", part: index + 1});
                controller.error(error);
            }
        },
    }), {headers: {"Content-Length": String(parts.reduce((sum,p) => sum + p.size, 0))}});
}
