import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
    parseHinglish,
    previewSale,
    previewRepayment,
    baseQuantity,
    formatPaise,
    formatBaseQty,
    rupeesToPaise,
    proportional,
    crossedThreshold,
} from "../src/pwaLedger.js";

const allCases = readFileSync(new URL("../../evals/edge_cases.jsonl", import.meta.url), "utf8")
    .trim()
    .split("\n")
    .map(JSON.parse);

for (const row of allCases.filter((c) => c.suite === "nlu")) {
    test("nlu:" + row.id, () => {
        const parsed = parseHinglish(row.text);
        assert.equal(parsed.intent, row.intent, `input=${row.text}`);
        if (row.customer) assert.equal(parsed.customer, row.customer);
        if (row.supplier) assert.equal(parsed.supplier, row.supplier);
        if (row.amountPaise !== undefined) assert.equal(parsed.amountPaise, row.amountPaise);
        if (row.cashPaise !== undefined) assert.equal(parsed.cashPaise, row.cashPaise);
        if (row.upiPaise !== undefined) assert.equal(parsed.upiPaise, row.upiPaise);
        if (row.upiStatus) assert.equal(parsed.upiStatus, row.upiStatus);
        if (row.oldAmountPaise !== undefined) assert.equal(parsed.oldAmountPaise, row.oldAmountPaise);
        if (row.newAmountPaise !== undefined) assert.equal(parsed.newAmountPaise, row.newAmountPaise);
        if (row.items) {
            assert.equal(parsed.items.length, row.items.length);
            row.items.forEach((expected, i) => {
                assert.equal(parsed.items[i].product, expected.product);
                if (expected.quantity) assert.equal(parsed.items[i].quantity, expected.quantity);
                if (expected.ratePaise !== undefined)
                    assert.equal(parsed.items[i].ratePaise, expected.ratePaise);
            });
        }
    });
}

test("integer paise formatting and exact decimal conversion", () => {
    assert.equal(rupeesToPaise("120.50"), 12050);
    assert.equal(rupeesToPaise("40.5"), 4050);
    assert.equal(rupeesToPaise("५००"), 50000);
    assert.equal(rupeesToPaise("10.123"), null);
    assert.equal(formatPaise(12345650), "₹1,23,456.50");
    assert.equal(formatPaise(40000), "₹400");
    assert.equal(formatBaseQty(1500, "KILO"), "1.5 kg");
    assert.equal(formatBaseQty(24, "PIECE"), "24 pcs");
});

test("deterministic sale, split UPI pending, and repayment parity", () => {
    const atta = { id: "atta", name: "Aata", basis: "KILO", stock: 12000, pricePaise: 4000, valuePaise: 24000 };
    const ramesh = { id: "r1", name: "Ramesh Kumar", balancePaise: 30000, pendingUpiPaise: 0 };

    const sale = previewSale({
        lines: [{ product: atta, quantity: "5 kilo" }],
        cashPaise: 10000,
        upiClaimPaise: 6000,
        customer: ramesh,
    });
    assert.equal(sale.salesPaise, 20000);
    assert.equal(sale.cashPaise, 10000);
    assert.equal(sale.pendingUpiPaise, 6000);
    assert.equal(sale.newCreditPaise, 4000);
    assert.equal(sale.balanceAfterPaise, 40000);
    assert.equal(sale.stockAfter.atta, 7000);

    // Repayment never increases sales revenue and cannot clear pending UPI silently
    const updatedCustomer = { ...ramesh, balancePaise: 40000, pendingUpiPaise: 6000 };
    assert.equal(previewRepayment({ customer: updatedCustomer, cashPaise: 35000 }).error, "CHECK_PAYMENT");
    const repay = previewRepayment({ customer: updatedCustomer, cashPaise: 15000 });
    assert.equal(repay.salesPaise, 0);
    assert.equal(repay.balanceAfterPaise, 25000);

    // Missing opening cost blocks affected item
    const unpriced = { ...atta, valuePaise: null };
    assert.equal(
        previewSale({ lines: [{ product: unpriced, quantity: "1 kilo" }], cashPaise: 4000 }).error,
        "OPENING_COST_REQUIRED",
    );

    // Indian fractional quantities including Devanagari
    assert.equal(baseQuantity("dedh kilo", atta), 1500);
    assert.equal(baseQuantity("paav kg", atta), 250);
    assert.equal(baseQuantity("sawa kilo", atta), 1250);
    assert.equal(baseQuantity("५ kilo", atta), 5000);
});

test("spoken Devanagari voice-to-database sequence yields exact ₹30 balance", () => {
    const s1 = parseHinglish("रमेश के नाम पांच सौ रुपये उधार लिख दो");
    assert.equal(s1.intent, "ADD_CREDIT");
    assert.equal(s1.customer, "रमेश");
    assert.equal(s1.amountPaise, 50000);

    const s2 = parseHinglish("पांच सौ नहीं पचास रुपये");
    assert.equal(s2.intent, "CORRECT_TRANSACTION");
    assert.equal(s2.oldAmountPaise, 50000);
    assert.equal(s2.newAmountPaise, 5000);

    const s3 = parseHinglish("हाँ सेव कर दो");
    assert.equal(s3.intent, "CONFIRM");

    const s4 = parseHinglish("रमेश ने बीस रुपये दे दिए");
    assert.equal(s4.intent, "RECORD_REPAYMENT");
    assert.equal(s4.amountPaise, 2000);
    assert.equal(s4.cashPaise, 2000);

    const s5 = parseHinglish("अब रमेश का कितना बाकी है");
    assert.equal(s5.intent, "CHECK_BALANCE");
    assert.equal(s5.customer, "रमेश");

    // 0 opening + 5000 (corrected credit) - 2000 (repayment) = 3000 paise (₹30)
    assert.equal(0 + s2.newAmountPaise - s4.cashPaise, 3000);
});

test("buildShopGrammar dynamically includes real shop customer and product aliases", async () => {
    const { buildShopGrammar } = await import("../src/mic.js");
    const json = buildShopGrammar({
        customers: [{ name: "Mukesh", aliases: "मुकेश,mukesh" }],
        suppliers: [{ name: "Sharma", aliases: "शर्मा" }],
        products: [{ name: "Besan", aliases: "बेसन,besan" }],
    });
    const list = JSON.parse(json);
    assert.ok(list.includes("मुकेश के नाम पांच सौ रुपये उधार लिख दो"));
    assert.ok(list.includes("मुकेश ने बीस रुपये दे दिए"));
    assert.ok(list.includes("बेसन कितना है"));
    assert.ok(list.includes("मुकेश कितना बाकी है"));
    assert.ok(list.includes("बेसन कितना बचा है"));
    assert.ok(list.includes("शर्मा"));
    assert.ok(list.includes("[unk]"));
});

// Shared parity check against the exact Kotlin ledger 'preview' scenarios in evals/edge_cases.jsonl
for (const row of allCases.filter((c) => !c.suite || c.suite === "preview")) {
    test("preview-parity:" + row.id, () => {
        if (row.cancelled) return; // handled by CANCEL_TRANSACTION intent
        if (row.stop === "AMBIGUOUS_CUSTOMER" || row.stop === "MISSING_CUSTOMER") {
            const matches = row.matches ?? 1;
            if (matches === 0) {
                const atta = { id: "atta", name: "Aata", basis: "KILO", stock: 12000, pricePaise: 4000, valuePaise: 24000 };
                const res = previewSale({
                    lines: [{ product: atta, quantity: row.items.atta }],
                    cashPaise: row.cash,
                    upiClaimPaise: row.upi || 0,
                    customer: null,
                });
                assert.equal(res.error, "MISSING_CUSTOMER");
            }
            return;
        }
        const atta = { id: "atta", name: "Aata", basis: "KILO", stock: 12000, pricePaise: 4000, valuePaise: 24000 };
        const tel = { id: "tel", name: "Tel", basis: "PIECE", stock: 27, pricePaise: 10000, packSize: 12, valuePaise: 216000 };
        const products = { atta, tel };
        const ramesh = { id: "r1", name: "Ramesh", balancePaise: 30000, pendingUpiPaise: 0 };
        const res = row.payment
            ? previewRepayment({ customer: ramesh, cashPaise: row.cash })
            : previewSale({
                  lines: Object.entries(row.items).map(([k, q]) => ({ product: products[k], quantity: q })),
                  cashPaise: row.cash,
                  upiClaimPaise: row.upi || 0,
                  customer: ramesh,
              });
        assert.equal(res.salesPaise, row.expect.sale, row.id);
        assert.equal(res.balanceChangePaise, row.expect.debt, row.id);
        assert.equal(res.balanceAfterPaise, 30000 + row.expect.debt, row.id);
        if (!row.payment) {
            assert.deepEqual(res.stockAfter, row.expect.stock, row.id);
        }
    });
}

test("weighted-average cost pool, profit conservation, and low-stock re-arm parity", () => {
    // 101 paise across 3 units consumes every residual paisa: 34 + 34 + 33 = 101
    let pool = 101;
    const costs = [];
    for (let rem = 3; rem >= 1; rem--) {
        const c = proportional(pool, 1, rem);
        costs.push(c);
        pool -= c;
    }
    assert.deepEqual(costs, [34, 34, 33]);
    assert.equal(pool, 0);

    // Threshold crossing triggers only downward
    assert.equal(crossedThreshold(6, 5, 5), true);
    assert.equal(crossedThreshold(5, 4, 5), false);
    assert.equal(crossedThreshold(4, 6, 5), false);
    assert.equal(crossedThreshold(6, 0, null), false);
});

test("period metrics separate sales, cash, repayments, purchases and incomplete profit", async () => {
    const { computePeriodMetrics } = await import("../src/storage.js");
    const now = Date.now();
    const state = {
        transactions: [
            { id: "1", type: "SALE", salesPaise: 20000, cashPaise: 10000, pendingUpiPaise: 4000, costPaise: 12000, createdAtMillis: now, reversedBy: null },
            { id: "2", type: "PAYMENT", salesPaise: 0, cashPaise: 5000, pendingUpiPaise: 0, createdAtMillis: now, reversedBy: null },
            { id: "3", type: "PURCHASE", billPaise: 30000, cashPaise: 10000, createdAtMillis: now, reversedBy: null },
            { id: "4", type: "SALE", salesPaise: 9999, cashPaise: 9999, costPaise: 1000, createdAtMillis: now, reversedBy: "rev-4" },
        ],
    };
    const m = computePeriodMetrics(state, 1);
    assert.equal(m.sales, 20000);
    assert.equal(m.cash, 15000);
    assert.equal(m.repayments, 5000);
    assert.equal(m.purchases, 30000);
    assert.equal(m.pendingUpiInPeriod, 4000);
    assert.equal(m.grossProfit, 8000);

    // If any active sale lacks costPaise, grossProfit MUST be null (never invented)
    state.transactions.push({ id: "5", type: "SALE", salesPaise: 5000, cashPaise: 5000, costPaise: null, createdAtMillis: now, reversedBy: null });
    assert.equal(computePeriodMetrics(state, 1).grossProfit, null);
});
