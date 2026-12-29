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
    assert.equal(localVoice([remote, en]), en);
});
