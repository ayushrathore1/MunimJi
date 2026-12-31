// The recovery secret is random, never derived from login details or sent to Supabase.
import { ensureOutbox, loadShopState, validateBackup, markVerified } from "./storage.js";
const utf = new TextEncoder();
const magic = utf.encode("MJI1");
const limit = 16 * 1024 * 1024;
const b64 = (bytes) =>
    btoa(String.fromCharCode(...bytes))
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replace(/=+$/, "");
export const newSecret = () => b64(crypto.getRandomValues(new Uint8Array(32)));

export async function keyFor(text) {
    if (!/^[a-zA-Z0-9_-]{43}$/.test(text)) throw Error("BAD_KEY");
    const bytes = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/") + "="), (c) =>
        c.charCodeAt(0),
    );
    if (b64(bytes) !== text) throw Error("BAD_KEY");
    return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function seal(json, key) {
    validateBackup(json);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const body = new Blob([json]);
    if (body.size > 64 * 1024 * 1024) throw Error("TOO_LARGE");
    const compressed = await new Response(
        body.stream().pipeThrough(new CompressionStream("gzip")),
    ).arrayBuffer();
    const cipher = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData: magic },
        key,
        compressed,
    );
    if (cipher.byteLength + 16 > limit) throw Error("TOO_LARGE");
    return new Blob([magic, iv, cipher], { type: "application/octet-stream" });
}

export async function unseal(file, key) {
    if (file.size > limit || file.size < 32) throw Error("INVALID_BACKUP");
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!magic.every((n, i) => bytes[i] === n)) throw Error("INVALID_BACKUP");
    const compressed = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: bytes.slice(4, 16), additionalData: magic },
        key,
        bytes.subarray(16),
    );
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
    const reader = stream.getReader(),
        parts = [];
    let size = 0;
    while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if ((size += value.length) > 64 * 1024 * 1024) {
            await reader.cancel();
            throw Error("TOO_LARGE");
        }
        parts.push(value);
    }
    const json = await new Blob(parts).text();
    validateBackup(json);
    return json;
}

// Only publishable keys may enter the browser build. Passwords and access tokens stay in memory.
export function cloudClient(url, apiKey) {
    if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) || !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(apiKey))
        return null;
    async function request(path, body, session) {
        const binary = body instanceof Blob;
        const headers = { apikey: apiKey };
        if (session) headers.Authorization = "Bearer " + session.access_token;
        if (body) headers["Content-Type"] = binary ? "application/octet-stream" : "application/json";
        const res = await fetch(url + path, {
            method: body ? "POST" : "GET",
            headers,
            cache: "no-store",
            redirect: "error",
            body: binary ? body : JSON.stringify(body),
            signal: AbortSignal.timeout(30000),
        });
        if (!res.ok) {
            if (path.startsWith("/auth/")) {
                const {code} = await res.json().catch(() => ({}));
                if (res.status === 429) throw Error("RATE_LIMIT");
                if (code === "email_not_confirmed") throw Error("CONFIRM_EMAIL");
                throw Error(path.startsWith("/auth/v1/signup") ? "SIGNUP_FAILED" : "LOGIN_FAILED");
            }
            throw Error("CLOUD_" + res.status);
        }
        if (res.status === 204) return;
        return body ? res.json() : res.blob();
    }
    const bucket = "/storage/v1/object/";
    const objectPath = (session, name) => {
        if (!/^[0-9a-f-]{36}\.mji$/.test(name)) throw Error("INVALID_NAME");
        return "munimji-v1/" + session.user.id + "/" + name;
    };
    return {
        signup: async (email, password) => {
            await request("/auth/v1/signup", { email, password });
        },
        login: async (email, password) => {
            const {access_token, user, expires_in} = await request("/auth/v1/token?grant_type=password", { email, password });
            if (!user?.id || !access_token) throw Error("LOGIN_FAILED");
            return { access_token, user: {id:user.id,email:user.email}, expires_in };
        },
        logout: session => request("/auth/v1/logout?scope=local", {}, session),
        list: (session) =>
            request(
                bucket + "list/munimji-v1",
                {
                    prefix: session.user.id + "/",
                    limit: 50,
                    sortBy: { column: "created_at", order: "desc" },
                },
                session,
            ),
        get: (session, name) =>
            request(bucket + "authenticated/" + objectPath(session, name), undefined, session),
        put: (session, name, file) => request(bucket + objectPath(session, name), file, session),
    };
}

export const cloud =
    typeof __SUPABASE_URL__ === "undefined" ? null : cloudClient(__SUPABASE_URL__, __SUPABASE_KEY__);

export async function makeSnapshot() {
    const { revision, ...state } = await loadShopState(true);
    const json = JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), ...state });
    validateBackup(json);
    return { revision, json };
}

export async function syncSnapshot(client, session, key) {
    await ensureOutbox();
    const { revision, json } = await makeSnapshot();
    const name = (revision || crypto.randomUUID()) + ".mji";
    const encrypted = await seal(json, key);
    try {
        await client.put(session, name, encrypted);
    } catch (e) {
        // Retry after a lost acknowledgement. Never overwrite an existing version.
        if (!["CLOUD_409", "CLOUD_400"].includes(e.message)) throw e;
    }
    const saved = await unseal(await client.get(session, name), key);
    const payload = (text) => {
        const { exportedAt, ...v } = JSON.parse(text);
        return JSON.stringify(v);
    };
    if (payload(saved) !== payload(json)) throw Error("VERIFY_FAILED");
    return revision ? markVerified(revision, session.user.id) : true;
}
