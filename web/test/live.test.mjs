import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { voiceAnswer, followUp } from "../src/voice.js";
import { shopAnswer } from "../src/shopAnswer.js";
const cases = readFileSync(new URL("../../evals/edge_cases.jsonl", import.meta.url), "utf8")
    .trim()
    .split("\n")
    .map(JSON.parse)
    .filter((c) => c.suite === "live");
for (const row of cases)
    test(row.id, () => {
        const q = followUp(voiceAnswer(row.first).kind, row.next);
        assert.equal(q, row.expect);
        const a = voiceAnswer(q);
        if (a.kind === "person") assert.equal(a.auto, false);
    });
test("private questions use only saved inventory and accounts", () => {
    const shop = {
        items: [{ name: "Aata", remaining: "7 kg" }],
        customers: [{ name: "Ramesh Kumar", due: "₹111.50" }],
    };
    assert.match(shopAnswer(shop, "आटा कितना है").en, /7 kg/);
    assert.match(shopAnswer(shop, "रमेश कुमार का उधार").en, /111.50/);
    assert.equal(shopAnswer(shop, "रमेश कुमार का उधार").auto, false);
    assert.equal(shopAnswer(shop, "दूध कितना है").kind, "unknown");
    assert.equal(shopAnswer(shop, "Ramesh Sharma ka udhar?").kind, "unknown");
});

test("a private follow-up stays within the offered names and does not speak money", () => {
    const shop = {
        items: [],
        customers: [
            { name: "Ramesh Kumar", due: "23.25" },
            { name: "Ramesh Yadav", due: "6.00" },
        ],
    };
    const choice = shopAnswer(shop, "रमेश का उधार");
    assert.equal(choice.kind, "customerChoice");
    assert.doesNotMatch(choice.hi + choice.en, /\d/);
    const answer = shopAnswer(shop, "यादव", choice);
    assert.equal(answer.auto, false);
    assert.match(answer.en, /6\.00/);
    assert.equal(shopAnswer(shop, "यादव").kind, "unknown");
    assert.equal(shopAnswer(shop, "रद्द", choice).kind, "cancel");
});
