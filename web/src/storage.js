// Persistent IndexedDB store for MunimJi Web PWA.
// All financial commits happen atomically inside readwrite transactions with audit logs.
// No raw microphone audio is ever written here.
import { previewRepayment, proportional, crossedThreshold, UNIT_BASIS } from "./pwaLedger.js";

const DB_NAME = "munimji-shop-v1";
const DB_VERSION = 1;
const STORES = ["meta", "customers", "suppliers", "products", "transactions", "auditLogs"];

export function uid() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

function openDB() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            for (const name of STORES) {
                if (!db.objectStoreNames.contains(name)) {
                    db.createObjectStore(name, { keyPath: "id" });
                }
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

function reqPromise(req) {
    return new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

// Coalesce pending writes to one revision in the same transaction as the ledger.
function txDone(tx, mark = true) {
    if (mark) tx.objectStore("meta").put({id:"outbox", revision:uid()});
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error("Transaction aborted"));
    });
}

export async function requestPersistentStorage() {
    try {
        if (navigator.storage?.persist) return await navigator.storage.persist();
    } catch {
        // Ignore if unsupported
    }
    return false;
}

export async function loadShopState(withRevision = false) {
    const db = await openDB();
    try {
        const tx = db.transaction(STORES, "readonly");
        const [meta, customers, suppliers, products, transactions, auditLogs, outbox] = await Promise.all([
            reqPromise(tx.objectStore("meta").get("profile")),
            reqPromise(tx.objectStore("customers").getAll()),
            reqPromise(tx.objectStore("suppliers").getAll()),
            reqPromise(tx.objectStore("products").getAll()),
            reqPromise(tx.objectStore("transactions").getAll()),
            reqPromise(tx.objectStore("auditLogs").getAll()),
            reqPromise(tx.objectStore("meta").get("outbox")),
        ]);
        transactions.sort((a, b) => b.createdAtMillis - a.createdAtMillis);
        auditLogs.sort((a, b) => b.timestampMillis - a.timestampMillis);
        return {
            ...(withRevision ? {revision:outbox?.revision} : {}),
            profile: meta || null,
            customers,
            suppliers,
            products,
            transactions,
            auditLogs,
        };
    } finally {
        db.close();
    }
}

export async function saveProfile(profile) {
    const db = await openDB();
    try {
        const tx = db.transaction(["meta"], "readwrite");
        tx.objectStore("meta").put({ ...profile, id: "profile" });
        await txDone(tx);
    } finally {
        db.close();
    }
}

export async function seedSampleKirana(profile) {
    const db = await openDB();
    const now = Date.now();
    try {
        const tx = db.transaction(STORES, "readwrite");
        for (const s of ["customers", "suppliers", "products", "transactions", "auditLogs"]) {
            tx.objectStore(s).clear();
        }
        tx.objectStore("meta").put({ ...profile, id: "profile", mode: "sample" });

        const r1 = { id: uid(), name: "Ramesh Kumar", aliases: "रमेश,ramesh kumar,rk", locality: "Azad Nagar", phone: "", balancePaise: 40000, pendingUpiPaise: 0 };
        const r2 = { id: uid(), name: "Ramesh Yadav", aliases: "रमेश,ramesh yadav,ry", locality: "Gandhi Chowk", phone: "", balancePaise: 96000, pendingUpiPaise: 0 };
        const shyam = { id: uid(), name: "Shyam Verma", aliases: "श्याम,shyam", locality: "Station Road", phone: "", balancePaise: 124000, pendingUpiPaise: 0 };
        const mohan = { id: uid(), name: "Mohan Lal", aliases: "मोहन,mohan", locality: "Main Market", phone: "", balancePaise: 45000, pendingUpiPaise: 45000 };
        for (const c of [r1, r2, shyam, mohan]) tx.objectStore("customers").put(c);

        const s1 = { id: uid(), name: "Gupta Traders", aliases: "gupta,गुप्ता", phone: "", duePaise: 380000 };
        const s2 = { id: uid(), name: "Shyam Traders", aliases: "shyam traders,श्याम ट्रेडर्स", phone: "", duePaise: 120000 };
        for (const s of [s1, s2]) tx.objectStore("suppliers").put(s);

        const products = [
            { id: uid(), name: "Wheat flour (Aata)", aliases: "aata,atta,आटा,flour", basis: "KILO", stock: 12000, pricePaise: 4000, valuePaise: 38400, threshold: 5000, packSize: null },
            { id: uid(), name: "Sugar (Cheeni)", aliases: "cheeni,chini,shakkar,चीनी,शक्कर,sugar", basis: "KILO", stock: 10000, pricePaise: 4600, valuePaise: 40000, threshold: 5000, packSize: null },
            { id: uid(), name: "Mustard oil (Tel)", aliases: "tel,sarson tel,तेल,सरसों तेल,oil", basis: "LITRE", stock: 4000, pricePaise: 16000, valuePaise: 48000, threshold: 5000, packSize: null },
            { id: uid(), name: "Basmati rice (Chawal)", aliases: "chawal,chaawal,rice,चावल", basis: "KILO", stock: 15000, pricePaise: 9000, valuePaise: 105000, threshold: 8000, packSize: null },
            { id: uid(), name: "Full cream milk (Doodh)", aliases: "doodh,dudh,milk,दूध", basis: "LITRE", stock: 18000, pricePaise: 6400, valuePaise: 99000, threshold: 5000, packSize: null },
            { id: uid(), name: "Biscuit", aliases: "biscuit,बिस्किट,बिस्कुट", basis: "PIECE", stock: 24, pricePaise: 2000, valuePaise: 36000, threshold: 10, packSize: 12 },
        ];
        for (const p of products) tx.objectStore("products").put(p);

        const tx1 = {
            id: uid(),
            type: "SALE",
            customerId: r1.id,
            partyName: r1.name,
            salesPaise: 20000,
            cashPaise: 10000,
            pendingUpiPaise: 0,
            upiStatus: "NA",
            costPaise: 16000,
            items: [{ productId: products[0].id, productName: "Wheat flour (Aata)", quantityBase: 5000, basis: "KILO", unitPricePaise: 4000, totalPaise: 20000, costPaise: 16000 }],
            createdAtMillis: now - 3600_000,
            reversedBy: null,
        };
        const tx2 = {
            id: uid(),
            type: "SALE",
            customerId: mohan.id,
            partyName: mohan.name,
            salesPaise: 45000,
            cashPaise: 0,
            pendingUpiPaise: 45000,
            upiStatus: "PENDING",
            costPaise: 35000,
            items: [{ productId: products[3].id, productName: "Basmati rice (Chawal)", quantityBase: 5000, basis: "KILO", unitPricePaise: 9000, totalPaise: 45000, costPaise: 35000 }],
            createdAtMillis: now - 1800_000,
            reversedBy: null,
        };
        tx.objectStore("transactions").put(tx1);
        tx.objectStore("transactions").put(tx2);
        tx.objectStore("auditLogs").put({
            id: uid(),
            txId: "seed",
            actorRole: "OWNER",
            action: "SAMPLE_LOADED",
            oldJson: null,
            newJson: '{"sample":true}',
            approvedByOwner: true,
            timestampMillis: now,
        });
        await txDone(tx);
    } finally {
        db.close();
    }
}

export async function commitCustomer(customer) {
    const db = await openDB();
    try {
        const tx = db.transaction(["customers", "auditLogs", "meta"], "readwrite");
        const row = {
            id: uid(),
            name: customer.name.trim(),
            aliases: (customer.aliases || "").trim(),
            locality: (customer.locality || "").trim(),
            phone: (customer.phone || "").trim(),
            balancePaise: customer.openingPaise || 0,
            pendingUpiPaise: 0,
        };
        tx.objectStore("customers").put(row);
        tx.objectStore("auditLogs").put({
            id: uid(),
            txId: row.id,
            actorRole: "OWNER",
            action: "CREATE_CUSTOMER",
            oldJson: null,
            newJson: JSON.stringify({ name: row.name, openingPaise: row.balancePaise }),
            approvedByOwner: true,
            timestampMillis: Date.now(),
        });
        await txDone(tx);
        return row;
    } finally {
        db.close();
    }
}

export async function commitProduct(product) {
    const db = await openDB();
    try {
        const tx = db.transaction(["products", "auditLogs", "meta"], "readwrite");
        const row = {
            id: product.id || uid(),
            name: product.name.trim(),
            aliases: (product.aliases || "").trim(),
            basis: product.basis,
            stock: product.stock || 0,
            pricePaise: product.pricePaise,
            valuePaise: product.valuePaise ?? null,
            threshold: product.threshold ?? null,
            packSize: product.packSize ?? null,
        };
        tx.objectStore("products").put(row);
        tx.objectStore("auditLogs").put({
            id: uid(),
            txId: row.id,
            actorRole: "OWNER",
            action: product.id ? "UPDATE_PRODUCT" : "CREATE_PRODUCT",
            oldJson: null,
            newJson: JSON.stringify({ name: row.name, pricePaise: row.pricePaise, stock: row.stock }),
            approvedByOwner: true,
            timestampMillis: Date.now(),
        });
        await txDone(tx);
        return row;
    } finally {
        db.close();
    }
}

export function prepareDraft(fields) {
    return { ...fields, issuedAt: Date.now(), draftId: uid() };
}

function nonnegative(n) {
    if (!Number.isSafeInteger(n) || n < 0) throw new Error("CHECK_AMOUNT");
    return n;
}

function verifyBalance(c, draft) {
    if (!c || c.name !== draft.customerName) throw new Error("MISSING_CUSTOMER");
    const after = nonnegative(c.balancePaise + (draft.salesPaise - draft.cashPaise));
    if (after !== draft.balanceAfterPaise) throw new Error("STALE_PREVIEW");
    if (after < (c.pendingUpiPaise || 0) + draft.pendingUpiPaise) throw new Error("CHECK_PAYMENT");
}

// Throwing from an async handler alone does not roll back queued IndexedDB writes.
function abort(tx) {
    try { tx?.abort(); } catch (error) {
        if (error.name !== "InvalidStateError") throw error;
    }
}

export async function commitTransaction(draft) {
    const db = await openDB();
    const now = Date.now();
    const txId = draft.draftId;
    let tx;
    try {
        tx = db.transaction(STORES, "readwrite");
        const txStore = tx.objectStore("transactions");
        const existing = await reqPromise(txStore.get(txId));
        if (existing) return { result: "ALREADY_SAVED", txId };
        if (!txId || !Number.isSafeInteger(draft.issuedAt) || now - draft.issuedAt > 60000 ||
            now < draft.issuedAt) throw new Error("EXPIRED");
        if (!["SALE","CREDIT","PAYMENT","PURCHASE","SUPPLIER_PAY"].includes(draft.type))
            throw new Error("INVALID_DRAFT");
        for (const [key, value] of Object.entries(draft)) {
            if (key.endsWith("Paise") && value !== null && key !== "balanceChangePaise") nonnegative(value);
        }

        const prodStore = tx.objectStore("products");
        const custStore = tx.objectStore("customers");
        const supStore = tx.objectStore("suppliers");
        const auditStore = tx.objectStore("auditLogs");
        const alerts = [];

        if (draft.type === "SALE") {
            const outstanding = nonnegative(draft.salesPaise - draft.cashPaise);
            if (!draft.items.length || draft.pendingUpiPaise > outstanding || (outstanding && !draft.customerId))
                throw new Error("CHECK_PAYMENT");
            let bill = 0;
            let totalCost = 0;
            let costKnown = true;
            const recordedItems = [];
            for (const line of draft.items) {
                const p = await reqPromise(prodStore.get(line.productId));
                if (!p || line.quantityBase > p.stock) throw new Error("CHECK_STOCK");
                if (!nonnegative(line.quantityBase) || p.valuePaise == null ||
                    p.pricePaise !== line.unitPricePaise || p.name !== line.productName || p.basis !== line.basis)
                    throw new Error("STALE_PREVIEW");
                const total = proportional(p.pricePaise, line.quantityBase, Number(UNIT_BASIS[p.basis]));
                if (total !== line.totalPaise || total <= 0) throw new Error("CHECK_PAYMENT");
                bill = nonnegative(bill + total);
                let lineCost = null;
                if (p.valuePaise != null && p.stock > 0) {
                    lineCost = proportional(p.valuePaise, line.quantityBase, p.stock);
                    totalCost = nonnegative(totalCost + lineCost);
                } else {
                    costKnown = false;
                }
                const nextStock = p.stock - line.quantityBase;
                const nextVal = p.valuePaise != null && lineCost != null ? p.valuePaise - lineCost : p.valuePaise;
                if (crossedThreshold(p.stock, nextStock, p.threshold)) {
                    alerts.push({ productName: p.name, remaining: nextStock, threshold: p.threshold, basis: p.basis });
                }
                prodStore.put({ ...p, stock: nextStock, valuePaise: nextVal });
                recordedItems.push({ ...line, costPaise: lineCost });
            }
            if (bill !== draft.salesPaise) throw new Error("CHECK_PAYMENT");
            if (draft.customerId) {
                const c = await reqPromise(custStore.get(draft.customerId));
                verifyBalance(c, draft);
                custStore.put({
                    ...c,
                    balancePaise: draft.balanceAfterPaise,
                    pendingUpiPaise: (c.pendingUpiPaise || 0) + draft.pendingUpiPaise,
                });
            }
            txStore.put({
                id: txId,
                type: "SALE",
                customerId: draft.customerId,
                partyName: draft.customerName || "Walk-in customer",
                salesPaise: draft.salesPaise,
                cashPaise: draft.cashPaise,
                pendingUpiPaise: draft.pendingUpiPaise,
                upiStatus: draft.pendingUpiPaise > 0 ? "PENDING" : "NA",
                costPaise: costKnown ? totalCost : null,
                items: recordedItems,
                createdAtMillis: now,
                reversedBy: null,
            });
        } else if (draft.type === "CREDIT") {
            const c = await reqPromise(custStore.get(draft.customerId));
            verifyBalance(c, draft);
            if (!draft.salesPaise || draft.cashPaise !== 0 || draft.pendingUpiPaise !== 0)
                throw new Error("CHECK_PAYMENT");
            custStore.put({ ...c, balancePaise: draft.balanceAfterPaise });
            txStore.put({
                id: txId,
                type: "SALE",
                customerId: c.id,
                partyName: c.name,
                salesPaise: draft.salesPaise,
                cashPaise: 0,
                pendingUpiPaise: 0,
                upiStatus: "NA",
                costPaise: null,
                items: [],
                note: "Direct udhaar",
                createdAtMillis: now,
                reversedBy: null,
            });
        } else if (draft.type === "PAYMENT") {
            const c = await reqPromise(custStore.get(draft.customerId));
            verifyBalance(c, draft);
            const check = previewRepayment({customer:c,cashPaise:draft.cashPaise,upiClaimPaise:draft.pendingUpiPaise});
            if (check.error || draft.salesPaise !== 0) throw new Error("CHECK_PAYMENT");
            custStore.put({
                ...c,
                balancePaise: check.balanceAfterPaise,
                pendingUpiPaise: (c.pendingUpiPaise || 0) + draft.pendingUpiPaise,
            });
            txStore.put({
                id: txId,
                type: "PAYMENT",
                customerId: c.id,
                partyName: c.name,
                salesPaise: 0,
                cashPaise: draft.cashPaise,
                pendingUpiPaise: draft.pendingUpiPaise,
                upiStatus: draft.pendingUpiPaise > 0 ? "PENDING" : "NA",
                costPaise: 0,
                items: [],
                createdAtMillis: now,
                reversedBy: null,
            });
        } else if (draft.type === "PURCHASE") {
            let sup = draft.supplierId ? await reqPromise(supStore.get(draft.supplierId)) : null;
            if (!draft.items.length || !draft.supplierName?.trim() || (draft.supplierId && !sup) ||
                (sup && sup.name !== draft.supplierName)) throw new Error("CHECK_SUPPLIER");
            if (!sup) {
                const vendors = await reqPromise(supStore.getAll());
                if (vendors.some(v=>v.name.toLowerCase()===draft.supplierName.toLowerCase()))
                    throw new Error("STALE_PREVIEW");
                sup = { id: uid(), name: draft.supplierName || "Supplier", aliases: "", phone: "", duePaise: 0 };
            }
            const unpaid = draft.billPaise - (draft.paidPaise || 0);
            if (nonnegative(sup.duePaise + nonnegative(unpaid)) !== draft.dueAfterPaise)
                throw new Error("STALE_PREVIEW");
            supStore.put({ ...sup, duePaise: draft.dueAfterPaise });
            let purchaseTotal = 0;
            const recorded = [];
            for (const line of draft.items) {
                const p = await reqPromise(prodStore.get(line.productId));
                if (!p || p.name !== line.productName || p.basis !== line.basis ||
                    !nonnegative(line.ratePaise) || !nonnegative(line.quantityBase))
                    throw new Error("CHECK_PRODUCT");
                if (p.stock && p.valuePaise == null) throw new Error("OPENING_COST_REQUIRED");
                const lineCost = proportional(line.ratePaise, line.quantityBase, Number(UNIT_BASIS[p.basis]));
                if (!lineCost || lineCost !== line.totalPaise) throw new Error("CHECK_PAYMENT");
                purchaseTotal = nonnegative(purchaseTotal + lineCost);
                const nextValue = nonnegative((p.valuePaise ?? 0) + lineCost);
                prodStore.put({ ...p, stock: nonnegative(p.stock + line.quantityBase), valuePaise: nextValue });
                recorded.push({ ...line, productId: p.id, totalPaise: lineCost });
            }
            if (purchaseTotal !== draft.billPaise) throw new Error("CHECK_PAYMENT");
            txStore.put({
                id: txId,
                type: "PURCHASE",
                supplierId: sup.id,
                partyName: sup.name,
                salesPaise: 0,
                billPaise: draft.billPaise,
                cashPaise: draft.paidPaise || 0,
                pendingUpiPaise: 0,
                upiStatus: "NA",
                items: recorded,
                createdAtMillis: now,
                reversedBy: null,
            });
        } else if (draft.type === "SUPPLIER_PAY") {
            const sup = await reqPromise(supStore.get(draft.supplierId));
            if (!sup) throw new Error("CHECK_SUPPLIER");
            if (draft.paidPaise <= 0 || draft.paidPaise > sup.duePaise) throw new Error("CHECK_PAYMENT");
            if (sup.name !== draft.supplierName || sup.duePaise - draft.paidPaise !== draft.dueAfterPaise)
                throw new Error("STALE_PREVIEW");
            supStore.put({ ...sup, duePaise: draft.dueAfterPaise });
            txStore.put({
                id: txId,
                type: "SUPPLIER_PAY",
                supplierId: sup.id,
                partyName: sup.name,
                salesPaise: 0,
                billPaise: 0,
                cashPaise: draft.paidPaise,
                pendingUpiPaise: 0,
                upiStatus: "NA",
                items: [],
                createdAtMillis: now,
                reversedBy: null,
            });
        }

        auditStore.put({
            id: uid(),
            txId,
            actorRole: "OWNER",
            action: draft.type,
            oldJson: null,
            newJson: JSON.stringify({
                party: draft.customerName || draft.supplierName || "Walk-in",
                salesPaise: draft.salesPaise || 0,
                cashPaise: draft.cashPaise || draft.paidPaise || 0,
                pendingUpiPaise: draft.pendingUpiPaise || 0,
            }),
            approvedByOwner: true,
            timestampMillis: now,
        });

        await txDone(tx);
        return { result: "SAVED", txId, alerts };
    } catch (error) {
        abort(tx);
        throw error;
    } finally {
        db.close();
    }
}

export async function reverseTransaction(originalTxId, approval) {
    if (approval?.confirmed !== true || approval.txId !== originalTxId) return false;
    const reason = "Confirmed local reversal";
    const db = await openDB();
    const now = Date.now();
    let tx;
    try {
        tx = db.transaction(STORES, "readwrite");
        const txStore = tx.objectStore("transactions");
        const orig = await reqPromise(txStore.get(originalTxId));
        if (!orig || orig.reversedBy || !["SALE", "PAYMENT"].includes(orig.type)) {
            return false;
        }
        const reversalId = uid();
        txStore.put({ ...orig, reversedBy: reversalId });

        const prodStore = tx.objectStore("products");
        for (const line of orig.items || []) {
            const p = await reqPromise(prodStore.get(line.productId));
            if (!p) throw new Error("CHECK_PRODUCT");
            prodStore.put({
                ...p,
                stock: p.stock + line.quantityBase,
                valuePaise:
                    p.valuePaise != null && line.costPaise != null
                        ? p.valuePaise + line.costPaise
                        : p.valuePaise,
            });
        }
        if (orig.customerId) {
            const custStore = tx.objectStore("customers");
            const c = await reqPromise(custStore.get(orig.customerId));
            if (!c) throw new Error("MISSING_CUSTOMER");
            let delta = 0;
            if (orig.salesPaise > 0) delta -= orig.salesPaise;
            if (orig.cashPaise > 0) delta += orig.cashPaise;
            const balancePaise = nonnegative(c.balancePaise + delta);
            const pendingUpiPaise = nonnegative((c.pendingUpiPaise || 0) - (orig.pendingUpiPaise || 0));
            if (pendingUpiPaise > balancePaise) throw new Error("CHECK_PAYMENT");
            custStore.put({ ...c, balancePaise, pendingUpiPaise });
        }
        txStore.put({
            id: reversalId,
            type: "REVERSAL",
            customerId: orig.customerId,
            partyName: orig.partyName,
            salesPaise: -orig.salesPaise,
            cashPaise: -orig.cashPaise,
            pendingUpiPaise: -orig.pendingUpiPaise,
            upiStatus: "NA",
            items: [],
            note: reason,
            createdAtMillis: now,
            reversedBy: null,
        });
        tx.objectStore("auditLogs").put({
            id: uid(),
            txId: originalTxId,
            actorRole: "OWNER",
            action: "REVERSAL",
            oldJson: JSON.stringify({ type: orig.type, salesPaise: orig.salesPaise, cashPaise: orig.cashPaise }),
            newJson: JSON.stringify({ reversalId, reason }),
            approvedByOwner: true,
            timestampMillis: now,
        });
        await txDone(tx);
        return true;
    } catch (error) {
        abort(tx);
        throw error;
    } finally {
        db.close();
    }
}

export async function updateCustomer(id, patch) {
    const db = await openDB();
    try {
        const tx = db.transaction(["customers", "auditLogs", "meta"], "readwrite");
        const store = tx.objectStore("customers");
        const existing = await reqPromise(store.get(id));
        if (!existing) throw new Error("MISSING_CUSTOMER");
        const updated = {
            ...existing,
            name: (patch.name ?? existing.name).trim(),
            locality: (patch.locality ?? existing.locality ?? "").trim(),
            phone: (patch.phone ?? existing.phone ?? "").trim(),
            aliases: (patch.aliases ?? existing.aliases ?? "").trim(),
        };
        store.put(updated);
        tx.objectStore("auditLogs").put({
            id: uid(),
            txId: id,
            actorRole: "OWNER",
            action: "EDIT_CUSTOMER",
            oldJson: JSON.stringify({ name: existing.name, phone: existing.phone, locality: existing.locality }),
            newJson: JSON.stringify({ name: updated.name, phone: updated.phone, locality: updated.locality }),
            approvedByOwner: true,
            timestampMillis: Date.now(),
        });
        await txDone(tx);
        return updated;
    } finally {
        db.close();
    }
}

export async function updateSupplier(id, patch) {
    const db = await openDB();
    try {
        const tx = db.transaction(["suppliers", "auditLogs", "meta"], "readwrite");
        const store = tx.objectStore("suppliers");
        const existing = await reqPromise(store.get(id));
        if (!existing) throw new Error("CHECK_SUPPLIER");
        const updated = {
            ...existing,
            name: (patch.name ?? existing.name).trim(),
            phone: (patch.phone ?? existing.phone ?? "").trim(),
            aliases: (patch.aliases ?? existing.aliases ?? "").trim(),
        };
        store.put(updated);
        tx.objectStore("auditLogs").put({
            id: uid(),
            txId: id,
            actorRole: "OWNER",
            action: "EDIT_SUPPLIER",
            oldJson: JSON.stringify({ name: existing.name, phone: existing.phone }),
            newJson: JSON.stringify({ name: updated.name, phone: updated.phone }),
            approvedByOwner: true,
            timestampMillis: Date.now(),
        });
        await txDone(tx);
        return updated;
    } finally {
        db.close();
    }
}

export function validateBackup(jsonText) {
    let data;
    try {
        data = JSON.parse(jsonText);
    } catch {
        throw new Error("INVALID_BACKUP_JSON");
    }
    if (
        !data ||
        typeof data !== "object" || data.version !== 1 || !data.profile?.name ||
        !Array.isArray(data.auditLogs) ||
        !Array.isArray(data.customers) ||
        !Array.isArray(data.suppliers) ||
        !Array.isArray(data.products) ||
        !Array.isArray(data.transactions)
    ) {
        throw new Error("INVALID_BACKUP_SCHEMA");
    }
    for (const rows of [data.customers, data.suppliers, data.products, data.transactions, data.auditLogs]) {
        const ids = new Set();
        for (const row of rows) {
            if (!row?.id || typeof row.id !== "string" || ids.has(row.id)) throw new Error("INVALID_BACKUP_SCHEMA");
            ids.add(row.id);
        }
    }
    for (const c of data.customers) {
        if (!c.name || nonnegative(c.balancePaise) < nonnegative(c.pendingUpiPaise)) throw new Error("INVALID_BACKUP_SCHEMA");
    }
    for (const p of data.products) {
        nonnegative(p.stock);
        if (!p.name || !UNIT_BASIS[p.basis] || !nonnegative(p.pricePaise)) throw new Error("INVALID_BACKUP_SCHEMA");
        if (p.valuePaise != null) nonnegative(p.valuePaise);
    }
    for (const vendor of data.suppliers) nonnegative(vendor.duePaise);
    const check = ok => { if (!ok) throw new Error("INCONSISTENT_BACKUP"); };
    const ids = rows => new Map(rows.map(r => [r.id, r]));
    const customers = ids(data.customers), suppliers = ids(data.suppliers);
    const products = ids(data.products), entries = ids(data.transactions);
    const reversed = new Set();
    check(typeof data.profile.name === "string" && data.profile.name.trim());
    for (const row of [...customers.values(), ...suppliers.values(), ...products.values()]) {
        check(typeof row.name === "string" && row.name.trim());
        for (const key of ["aliases","phone","locality"]) check(row[key] == null || typeof row[key] === "string");
    }
    for (const r of entries.values()) {
        check(Array.isArray(r.items) && typeof r.partyName === "string" && Number.isSafeInteger(r.createdAtMillis));
        if (r.type === "REVERSAL") continue;
        check(["SALE","PURCHASE","PAYMENT","SUPPLIER_PAY"].includes(r.type));
        const cash = nonnegative(r.cashPaise), pending = nonnegative(r.pendingUpiPaise);
        const sales = nonnegative(r.salesPaise);
        check(r.upiStatus === (pending ? "PENDING" : "NA"));
        if (r.customerId != null) check(customers.has(r.customerId));
        if (r.type === "PURCHASE" || r.type === "SUPPLIER_PAY") check(suppliers.has(r.supplierId) && !pending);
        if (r.type !== "SALE") check(sales === 0);
        if (r.type === "SALE") {
            check(sales > 0 && cash + pending <= sales && (r.customerId || cash === sales));
            if (!r.items.length) check(r.note === "Direct udhaar" && !cash && !pending);
        }
        if (r.type === "PURCHASE") check(nonnegative(r.billPaise) >= cash && r.items.length);
        if (r.type === "PAYMENT") check(r.customerId && cash + pending > 0 && !r.items.length);
        if (r.type === "SUPPLIER_PAY") check(cash > 0 && !r.items.length);
        let sum = 0, cost = 0;
        for (const line of r.items) {
            const product = products.get(line.productId);
            check(product && product.basis === line.basis && nonnegative(line.quantityBase));
            const rate = nonnegative(r.type === "SALE" ? line.unitPricePaise : line.ratePaise);
            check(rate && proportional(rate, line.quantityBase, Number(UNIT_BASIS[line.basis])) === line.totalPaise);
            sum = nonnegative(sum + line.totalPaise);
            if (r.type === "SALE" && line.costPaise != null) cost = nonnegative(cost + line.costPaise);
        }
        if (r.items.length) check(sum === (r.type === "SALE" ? sales : r.billPaise));
        if (r.costPaise != null) check(r.costPaise === cost);
        if (r.reversedBy) {
            const x = entries.get(r.reversedBy);
            check(!reversed.has(r.reversedBy) && x?.type === "REVERSAL" && !x.reversedBy &&
                ["SALE","PAYMENT"].includes(r.type) && x.customerId === r.customerId && !x.items.length &&
                x.cashPaise === -cash && x.salesPaise === -sales && x.pendingUpiPaise === -pending);
            reversed.add(x.id);
        }
    }
    for (const r of entries.values()) if (r.type === "REVERSAL") check(reversed.has(r.id));
    for (const a of data.auditLogs) check(typeof a.action === "string" && Number.isSafeInteger(a.timestampMillis));
    return data;
}

export async function restoreBackup(jsonText, expectedRevision) {
    const data = validateBackup(jsonText);
    const db = await openDB();
    let tx;
    try {
        tx = db.transaction(STORES, "readwrite");
        if (expectedRevision !== undefined) {
            const current = await reqPromise(tx.objectStore("meta").get("outbox"));
            if ((current?.revision ?? null) !== expectedRevision) throw new Error("SHOP_CHANGED");
        }
        for (const name of STORES) tx.objectStore(name).clear();
        if (data.profile) tx.objectStore("meta").put({ ...data.profile, id: "profile" });
        for (const c of data.customers) if (c.id) tx.objectStore("customers").put(c);
        for (const s of data.suppliers) if (s.id) tx.objectStore("suppliers").put(s);
        for (const p of data.products) if (p.id) tx.objectStore("products").put(p);
        for (const t of data.transactions) if (t.id) tx.objectStore("transactions").put(t);
        for (const a of data.auditLogs || []) if (a.id) tx.objectStore("auditLogs").put(a);
        tx.objectStore("auditLogs").put({
            id: uid(),
            txId: "restore",
            actorRole: "OWNER",
            action: "RESTORE_BACKUP",
            oldJson: null,
            newJson: JSON.stringify({
                customers: data.customers.length,
                products: data.products.length,
                transactions: data.transactions.length,
            }),
            approvedByOwner: true,
            timestampMillis: Date.now(),
        });
        await txDone(tx);
    } catch (error) {
        abort(tx);
        throw error;
    } finally {
        db.close();
    }
}

export async function exportBackup() {
    const state = await loadShopState();
    return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), ...state }, null, 2);
}

export async function clearShopData() {
    const db = await openDB();
    try {
        const tx = db.transaction(STORES, "readwrite");
        for (const name of STORES) tx.objectStore(name).clear();
        await txDone(tx, false);
    } finally {
        db.close();
    }
}

export function computePeriodMetrics(state, days = 1) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    if (days > 1) start.setDate(start.getDate() - (days - 1));
    const cutoff = start.getTime();
    let sales = 0;
    let cash = 0;
    let repayments = 0;
    let purchases = 0;
    let supplierPaid = 0;
    let pendingUpiInPeriod = 0;
    let grossProfit = 0;
    let profitComplete = true;

    for (const tx of state.transactions || []) {
        if (tx.reversedBy || tx.type === "REVERSAL") continue;
        if (tx.createdAtMillis < cutoff) continue;
        if (tx.type === "SALE") {
            sales += tx.salesPaise || 0;
            cash += tx.cashPaise || 0;
            pendingUpiInPeriod += tx.pendingUpiPaise || 0;
            if (tx.costPaise != null) grossProfit += (tx.salesPaise || 0) - tx.costPaise;
            else profitComplete = false;
        } else if (tx.type === "PAYMENT") {
            cash += tx.cashPaise || 0;
            repayments += tx.cashPaise || 0;
            pendingUpiInPeriod += tx.pendingUpiPaise || 0;
        } else if (tx.type === "PURCHASE") {
            purchases += tx.billPaise || 0;
            supplierPaid += tx.cashPaise || 0;
        } else if (tx.type === "SUPPLIER_PAY") {
            supplierPaid += tx.cashPaise || 0;
        }
    }

    return {
        sales,
        cash,
        repayments,
        purchases,
        supplierPaid,
        pendingUpiInPeriod,
        grossProfit: profitComplete ? grossProfit : null,
    };
}

export function computeMetrics(state) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const dayStart = startOfDay.getTime();
    let salesToday = 0;
    let cashToday = 0;
    let repaymentsToday = 0;
    let pendingUpiTotal = 0;
    let grossProfitToday = 0;
    let profitComplete = true;

    for (const tx of state.transactions || []) {
        if (tx.reversedBy || tx.type === "REVERSAL") continue;
        if (tx.createdAtMillis >= dayStart) {
            if (tx.type === "SALE") {
                salesToday += tx.salesPaise || 0;
                cashToday += tx.cashPaise || 0;
                if (tx.costPaise != null) grossProfitToday += (tx.salesPaise || 0) - tx.costPaise;
                else profitComplete = false;
            } else if (tx.type === "PAYMENT") {
                cashToday += tx.cashPaise || 0;
                repaymentsToday += tx.cashPaise || 0;
            }
        }
    }

    let udhaarTotal = 0;
    for (const c of state.customers || []) {
        udhaarTotal += c.balancePaise || 0;
        pendingUpiTotal += c.pendingUpiPaise || 0;
    }
    let supplierDueTotal = 0;
    for (const s of state.suppliers || []) {
        supplierDueTotal += s.duePaise || 0;
    }
    const lowStock = (state.products || []).filter(
        (p) => p.threshold != null && p.stock <= p.threshold,
    );

    return {
        salesToday,
        cashToday,
        repaymentsToday,
        udhaarTotal,
        pendingUpiTotal,
        supplierDueTotal,
        grossProfitToday: profitComplete ? grossProfitToday : null,
        lowStock,
    };
}

// Existing shops may predate the outbox. Initialize once without rewriting their ledger.
export async function ensureOutbox() {
    const db = await openDB();
    try {
        const tx=db.transaction("meta","readwrite");
        const store=tx.objectStore("meta");
        const [profile,pending]=await Promise.all([reqPromise(store.get("profile")),reqPromise(store.get("outbox"))]);
        if (!profile) throw Error("MISSING_SHOP");
        await txDone(tx,!pending);
    } finally {db.close();}
}

export async function backupStatus() {
    const db = await openDB();
    try {
        return (await reqPromise(db.transaction("meta").objectStore("meta").get("outbox"))) ?? null;
    } finally { db.close(); }
}

export async function markVerified(revision, owner) {
    const db = await openDB();
    try {
        const tx = db.transaction("meta","readwrite");
        const store = tx.objectStore("meta");
        const pending = await reqPromise(store.get("outbox"));
        if (!pending || pending.revision !== revision) return false;
        store.put({...pending, verified: Date.now(), owner});
        await txDone(tx,false);
        return true;
    } finally { db.close(); }
}
