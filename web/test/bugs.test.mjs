import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (name) => readFileSync(new URL("../src/" + name, import.meta.url), "utf8");

test("Ask.jsx does not remount Talk on every keystroke", () => {
    const ask = src("Ask.jsx");
    assert.doesNotMatch(ask, /<Talk[^>]*\bkey\s*=/, "Talk must stay mounted while typing in Ask.jsx");
});

test("LocalShop.jsx does not remount Talk on keystrokes or ledger updates", () => {
    const local = src("LocalShop.jsx");
    assert.doesNotMatch(local, /<Talk[^>]*\bkey\s*=/, "Talk must stay mounted while typing or refreshing shop state");
});

test("Talk.jsx keeps latest resolve callback via ref and preserves privacy cleanup", () => {
    const talk = src("Talk.jsx");
    assert.match(talk, /resolveRef/, "Talk must read latest resolve callback via ref");
    assert.match(talk, /visibilitychange/, "Talk must release voice resources when tab hides");
    assert.match(talk, /release\(\)/, "Talk must release model on unmount/hide");
});

test("mic.js prefers AudioWorkletNode over deprecated ScriptProcessorNode", () => {
    const mic = src("mic.js");
    assert.match(mic, /audioWorklet/, "mic.js should use AudioWorkletNode");
    assert.match(mic, /capture-worklet\.js/, "mic.js should load dedicated same-origin worklet script");
});

test("Launcher.java synchronizes vault access and accepts JSON charset", () => {
    const launcher = readFileSync(
        new URL("../../desktop/src/main/java/com/munimji/desktop/Launcher.java", import.meta.url),
        "utf8",
    );
    assert.match(launcher, /synchronized\s+void\s+lock\s*\(/, "lock() must be synchronized against shutdown hook race");
    assert.match(launcher, /synchronized\s+JSONObject\s+command\s*\(/, "command() must be synchronized");
    assert.match(launcher, /synchronized\s+void\s+expire\s*\(/, "expire() must be synchronized");
    assert.match(launcher, /startsWith\("application\/json"\)/, "Content-Type check should accept charset=utf-8");
});

test("offline fallback ends a spoken turn once and drops silence and cancellations", async () => {
    const { energyTurn } = await import("../src/mic.js");
    const quiet = new Float32Array(512);
    const speech = new Float32Array(512).fill(.03);
    const events = [];
    for (const mode of ["silent", "cancelled", "spoken"]) {
        const turn = energyTurn();
        for (let i = 0; i < 6; ++i)
            await turn.push(mode === "silent" ? quiet : speech, e => events.push(e));
        if (mode === "cancelled") turn.cancel();
        for (let i = 0; i < 32; ++i)
            await turn.push(quiet, e => events.push(e));
        await turn.finish(e => events.push(e));
    }
    assert.equal(events.length, 1);
    assert.equal(events[0].audio.length, 32 * 512);
});
