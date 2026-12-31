import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { voiceAnswer, localVoice } from "../src/voice.js";
const cases = readFileSync(new URL("../../evals/edge_cases.jsonl", import.meta.url), "utf8")
    .trim()
    .split("\n")
    .map(JSON.parse)
    .filter((c) => c.suite === "voice");
for (const c of cases)
    test(c.id, () => {
        const result = voiceAnswer(c.text);
        assert.equal(result.kind, c.view);
        assert.equal(result.auto, c.auto);
        assert.ok(result.hi.includes(c.label), result.hi);
        if (result.auto && result.kind !== "product")
            assert.doesNotMatch(result.hi + result.en, /[0-9₹]/);
        assert.equal(c.writes, 0);
    });
test("no cloud voices, prefer a local Hindi voice", () => {
    const remote = { lang: "hi-IN", localService: false };
    const hi = { lang: "hi_IN", localService: true };
    const en = { lang: "en-IN", localService: true };
    assert.equal(localVoice([remote]), undefined);
    assert.equal(localVoice([remote, en, hi]), hi);
    assert.equal(localVoice([remote, en]), undefined);
});

import { hindiVoice, spokenHindi } from "../src/hindiReply.js";

test("English UI uses only a local Hindi voice or local fallback", () => {
    const others = [{lang:"hi-IN",localService:false},{lang:"en-IN",localService:true}];
    assert.equal(hindiVoice(others), undefined);
    const hi = {lang:"hi_IN",localService:true};
    assert.equal(hindiVoice([...others,hi]),hi);
});

test("Hindi currency readback preserves paise and signs", () => {
    assert.equal(spokenHindi("₹40.05, ₹1,23,456.90, −₹1.01"), "40 रुपये 5 पैसे, 123456 रुपये 90 पैसे, माइनस 1 रुपया 1 पैसा");
    assert.equal(spokenHindi("₹0"), "0 रुपये");
});

test("Hindi stock speaks aliases, fractional and discrete quantities", () => {
    assert.equal(spokenHindi("1.05 kg Wheat flour (Aata) है।", [{name:"Wheat flour (Aata)",aliases:"atta,आटा"}]), "1 किलो 50 ग्राम आटा है।");
    assert.equal(spokenHindi("1.5 L, 20 pcs"), "1 लीटर 500 मिलीलीटर, 20 नग");
});
