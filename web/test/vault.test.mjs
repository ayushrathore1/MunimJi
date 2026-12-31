import test from "node:test";
import assert from "node:assert/strict";
import { keyFor, newSecret, seal, unseal, cloudClient } from "../src/vault.js";
import { validateBackup } from "../src/storage.js";
import { parseHinglish } from "../src/pwaLedger.js";

const shop = {
    version: 1,
    profile: { name: "Test Kirana" },
    customers: [{ id: "c", name: "Sita", balancePaise: 300, pendingUpiPaise: 0 }],
    suppliers: [],
    products: [{ id: "p", name: "Milk", basis: "LITRE", stock: 0, pricePaise: 300, valuePaise: 0 }],
    auditLogs: [],
    transactions: [
        {
            id: "t",
            type: "SALE",
            customerId: "c",
            partyName: "Sita",
            cashPaise: 0,
            pendingUpiPaise: 0,
            salesPaise: 300,
            upiStatus: "NA",
            createdAtMillis: 1000,
            items: [
                {
                    productId: "p",
                    basis: "LITRE",
                    quantityBase: 1000,
                    unitPricePaise: 300,
                    totalPaise: 300,
                    costPaise: 200,
                },
            ],
            costPaise: 200,
        },
    ],
};
const data = JSON.stringify(shop);
test("compressed authenticated snapshot round trip and fresh IV", async () => {
    const key = await keyFor(newSecret());
    const a = await seal(data, key),
        b = await seal(data, key);
    assert.notDeepEqual(await a.arrayBuffer(), await b.arrayBuffer());
    assert.equal(await unseal(a, key), data);
    assert.equal(key.extractable, false);
});
test("wrong key, malformed key or changed bytes cannot restore", async () => {
    const key = await keyFor(newSecret()),
        file = await seal(data, key);
    await assert.rejects(keyFor("1234"));
    await assert.rejects(unseal(file, await keyFor(newSecret())));
    const bytes = new Uint8Array(await file.arrayBuffer());
    bytes[20] ^= 1;
    await assert.rejects(unseal(new Blob([bytes]), key));
});
for (const [name, edit] of Object.entries({
    "unbalanced bill": (tx) => (tx.salesPaise += 100000),
    "unknown customer": (tx) => (tx.customerId = "missing"),
    "orphan reversal": (tx) => (tx.reversedBy = "gone"),
    "fabricated profit": (tx) => (tx.costPaise = 1),
    "invalid stock line": (tx) => (tx.items[0].quantityBase = -1),
    "false UPI verification": (tx) => (tx.upiStatus = "VERIFIED"),
}))
    test("restore refuses " + name, () => {
        const sample = structuredClone(shop);
        edit(sample.transactions[0]);
        assert.throws(() => validateBackup(JSON.stringify(sample)));
    });
test("cloud disabled without trusted origin & publishable key", () => {
    assert.equal(cloudClient("http://test.supabase.co", "sb_publishable_test"), null);
    assert.equal(cloudClient("https://test.supabase.co", "sb_secret_fake"), null);
    assert.ok(cloudClient("https://test.supabase.co", "sb_publishable_test"));
});
test("a short acknowledgement cannot post", () => {
    for (const word of ["haan", "हाँ", "ok", "yes", "likh do"])
        assert.notEqual(parseHinglish(word).intent, "CONFIRM");
});

test("email/password login only keeps a short-lived access token and clears via local logout", async t => {
    const client = cloudClient("https://test.supabase.co", "sb_publishable_test");
    const email = "shop@example.invalid", password = "test-only-passphrase";
    const urls = [];
    t.mock.method(globalThis, "fetch", async (url, options) => {
        const path = new URL(url).pathname;
        urls.push(path);
        assert.equal(options.cache, "no-store");
        if (path.endsWith("logout")) {
            assert.equal(options.headers.Authorization, "Bearer sample");
            return new Response(null, {status:204});
        }
        assert.deepEqual(JSON.parse(options.body),{email,password});
        return Response.json({user:{id:"owner",email},access_token:"sample",refresh_token:"discard",expires_in:3600});
    });
    await client.signup(email,password);
    const session = await client.login(email,password);
    assert.equal(session.refresh_token, undefined);
    await client.logout(session);
    assert.deepEqual(urls,["/auth/v1/signup","/auth/v1/token","/auth/v1/logout"]);
});
test("unconfirmed email and rate limiting stop cloud sign-in", async t => {
    const client = cloudClient("https://test.supabase.co","sb_publishable_test");
    let status = 400;
    t.mock.method(globalThis,"fetch",async()=> Response.json({code:"email_not_confirmed"},{status}));
    await assert.rejects(client.login("x@example.invalid","test-only"),/CONFIRM_EMAIL/);
    status = 429;
    await assert.rejects(client.signup("x@example.invalid","test-only"),/RATE_LIMIT/);
});
