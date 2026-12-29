import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ask, suggestions } from "../src/ask.js";
import { customers, stock, entries } from "../src/fixtures.js";

const cases = readFileSync(new URL("../../evals/edge_cases.jsonl", import.meta.url), "utf8")
    .trim()
    .split("\n")
    .map(JSON.parse)
    .filter((c) => c.suite === "ask");
for (const c of cases) {
    test(c.id, () => {
        const before = JSON.stringify({ customers, stock, entries });
        const result = ask(c.text);
        assert.equal(result.kind, c.view);
        if (c.label) assert.ok(JSON.stringify(result).includes(c.label));
        assert.equal(JSON.stringify({ customers, stock, entries }), before);
    });
}
test("only offer known spellings in the original question's context", () => {
    assert.deepEqual(suggestions("chaawal kitna hai?", ["चावल", "चावल", "चावाल", "मोहन"]), ["चावल"]);
    assert.deepEqual(suggestions("ramesh sharma ka udhar?", ["रमेश"]), []);
    assert.equal(ask("रमेश का उधार?").kind, "choose");
});
test("avoid guessing or accepting commands", () => {
    for (const q of [
        "",
        "ramesh",
        "₹20 ka tel",
        "mohan upi paid hai?",
        "UPI pending?",
        "रमेश का बेटा कितना बाकी है",
        "aata ka rate kitna hai",
        "milk ५०",
        "Ramesh ko udhar likho",
        "आज की बिक्री?",
    ])
        assert.equal(ask(q).kind, "unknown", q);
});

test("common variants return the same demo item", () => {
    for (const question of ["Atta kitna bacha hai?", "Aata kitna bacha hai?", "आटा कितना बचा है?"])
        assert.equal(ask(question).item[3], "4 kg");
    for (const question of ["Cheeni kitni bachi hai?", "Shakkar kitni bachi hai?", "चीनी कितनी है?"])
        assert.equal(ask(question).item[3], "2 kg");
    assert.equal(ask("दूध कितना है?").item[3], "18 L");
    assert.equal(ask("सरसों का तेल कितना है?").item[3], "3 L");
    assert.equal(ask("Mohan ki UPI pending hai?").row[2], "₹450");
    assert.equal(ask("नहीं रहने दो").kind, "cancel");
});

test("ambiguous answers reveal no balances or quantities", () => {
    for (const q of ["Ramesh ka udhar kitna hai?", "तेल कितना है?"]) {
        const reply = ask(q);
        assert.equal(reply.options.length, 2);
        assert.doesNotMatch(JSON.stringify(reply), /₹|\d/);
    }
});
