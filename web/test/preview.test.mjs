import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
const rows = readFileSync(new URL("../../evals/edge_cases.jsonl", import.meta.url), "utf8")
    .trim()
    .split("\n")
    .map(JSON.parse)
    .filter((x) => x.suite === "web");
assert.equal(rows.length, 6);
for (const row of rows)
    test(row.id, async () => {
        const { sample, examples, drafts } = await import("../src/fixtures.js");
        const view = sample(row.text);
        assert.equal(view.type, row.view);
        assert.ok(JSON.stringify(view).includes(row.label));
        const hindi = examples.find((example) => example[0] === row.text)[1];
        assert.deepEqual(sample(hindi), view);
        if (drafts[view.type]) assert.ok(drafts[view.type][view.index]);
        assert.equal(row.writes, 0);
    });

test("unverified UPI is included in the sample customer balance", async () => {
    const { drafts } = await import("../src/fixtures.js");
    const [, , , bill, cash, credit, pending, total] = drafts.sale[2];
    assert.deepEqual([bill, cash, credit, pending, total], ["₹200", "₹100", "₹40", "₹60", "₹500"]);
});
test("unknown commands do not produce an entry", async () => {
    const { sample } = await import("../src/fixtures.js");
    assert.equal(sample("haan, koi bhi daal do"), null);
});
