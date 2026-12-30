// Persistent IndexedDB store for MunimJi Web PWA.
// All financial commits happen atomically inside readwrite transactions with audit logs.
// No raw microphone audio is ever written here.
import { proportional, crossedThreshold, UNIT_BASIS } from "./pwaLedger.js";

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

function txDone(tx) {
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

export async function loadShopState() {
    const db = await openDB();
    try {
        const tx = db.transaction(STORES, "readonly");
        const [meta, customers, suppliers, products, transactions, auditLogs] = await Promise.all([
            reqPromise(tx.objectStore("meta").get("profile")),
            reqPromise(tx.objectStore("customers").getAll()),
            reqPromise(tx.objectStore("suppliers").getAll()),
            reqPromise(tx.objectStore("products").getAll()),
            reqPromise(tx.objectStore("transactions").getAll()),
            reqPromise(tx.objectStore("auditLogs").getAll()),
        ]);
        transactions.sort((a, b) => b.createdAtMillis - a.createdAtMillis);
        auditLogs.sort((a, b) => b.timestampMillis - a.timestampMillis);
        return {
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
        const tx = db.transaction(["customers", "auditLogs"], "readwrite");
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
        const tx = db.transaction(["products", "auditLogs"], "readwrite");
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

export async function commitTransaction(draft, { idempotencyKey } = {}) {
    const db = await openDB();
    const now = Date.now();
    const txId = idempotencyKey || uid();
    try {
        const tx = db.transaction(STORES, "readwrite");
        const txStore = tx.objectStore("transactions");
        const existing = await reqPromise(txStore.get(txId));
        if (existing) return { result: "ALREADY_SAVED", txId };

        const prodStore = tx.objectStore("products");
        const custStore = tx.objectStore("customers");
        const supStore = tx.objectStore("suppliers");
        const auditStore = tx.objectStore("auditLogs");
        const alerts = [];

        if (draft.type === "SALE") {
            let totalCost = 0;
            let costKnown = true;
            const recordedItems = [];
            for (const line of draft.items) {
                const p = await reqPromise(prodStore.get(line.productId));
                if (!p || line.quantityBase > p.stock) throw new Error("CHECK_STOCK");
                let lineCost = null;
                if (p.valuePaise != null && p.stock > 0) {
                    lineCost = proportional(p.valuePaise, line.quantityBase, p.stock);
                    totalCost += lineCost;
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
            if (draft.customerId) {
                const c = await reqPromise(custStore.get(draft.customerId));
                if (!c) throw new Error("MISSING_CUSTOMER");
                custStore.put({
                    ...c,
                    balancePaise: c.balancePaise + draft.salesPaise - draft.cashPaise,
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
            if (!c) throw new Error("MISSING_CUSTOMER");
            custStore.put({ ...c, balancePaise: c.balancePaise + draft.salesPaise });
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
            if (!c) throw new Error("MISSING_CUSTOMER");
            custStore.put({
                ...c,
                balancePaise: c.balancePaise - draft.cashPaise,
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
            if (!sup) {
                sup = { id: uid(), name: draft.supplierName || "Supplier", aliases: "", phone: "", duePaise: 0 };
            }
            const unpaid = draft.billPaise - (draft.paidPaise || 0);
            supStore.put({ ...sup, duePaise: sup.duePaise + unpaid });
            const recorded = [];
            for (const line of draft.items) {
                let p = line.productId ? await reqPromise(prodStore.get(line.productId)) : null;
                const basisUnits = Number(UNIT_BASIS[line.basis]);
                const lineCost = proportional(line.ratePaise, line.quantityBase, basisUnits);
                if (!p) {
                    p = {
                        id: uid(),
                        name: line.productName,
                        aliases: line.aliases || "",
                        basis: line.basis,
                        stock: 0,
                        pricePaise: line.sellPaise || line.ratePaise,
                        valuePaise: 0,
                        threshold: line.threshold ?? null,
                        packSize: line.packSize ?? null,
                    };
                }
                const nextValue = (p.valuePaise ?? 0) + lineCost;
                prodStore.put({ ...p, stock: p.stock + line.quantityBase, valuePaise: nextValue });
                recorded.push({ ...line, productId: p.id, totalPaise: lineCost });
            }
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
            supStore.put({ ...sup, duePaise: sup.duePaise - draft.paidPaise });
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
    } finally {
        db.close();
    }
}

export async function reverseTransaction(originalTxId, reason = "Owner correction") {
    const db = await openDB();
    const now = Date.now();
    try {
        const tx = db.transaction(STORES, "readwrite");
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
            if (p) {
                prodStore.put({
                    ...p,
                    stock: p.stock + line.quantityBase,
                    valuePaise:
                        p.valuePaise != null && line.costPaise != null
                            ? p.valuePaise + line.costPaise
                            : p.valuePaise,
                });
            }
        }
        if (orig.customerId) {
            const custStore = tx.objectStore("customers");
            const c = await reqPromise(custStore.get(orig.customerId));
            if (c) {
                let delta = 0;
                if (orig.salesPaise > 0) delta -= orig.salesPaise;
                if (orig.cashPaise > 0) delta += orig.cashPaise;
                custStore.put({
                    ...c,
                    balancePaise: c.balancePaise + delta,
                    pendingUpiPaise: (c.pendingUpiPaise || 0) - (orig.pendingUpiPaise || 0),
                });
            }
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
    } finally {
        db.close();
    }
}

export async function updateCustomer(id, patch) {
    const db = await openDB();
    try {
        const tx = db.transaction(["customers", "auditLogs"], "readwrite");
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
        const tx = db.transaction(["suppliers", "auditLogs"], "readwrite");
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

export async function restoreBackup(jsonText) {
    let data;
    try {
        data = JSON.parse(jsonText);
    } catch {
        throw new Error("INVALID_BACKUP_JSON");
    }
    if (
        !data ||
        typeof data !== "object" ||
        !Array.isArray(data.customers) ||
        !Array.isArray(data.suppliers) ||
        !Array.isArray(data.products) ||
        !Array.isArray(data.transactions)
    ) {
        throw new Error("INVALID_BACKUP_SCHEMA");
    }
    const db = await openDB();
    try {
        const tx = db.transaction(STORES, "readwrite");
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
        await txDone(tx);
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
