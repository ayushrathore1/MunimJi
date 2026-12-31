// Only local Hindi voices. The interface language does not select the spoken language.
export function hindiVoice(voices) {
    return voices.find(v => v.localService === true && /^hi([-_]|$)/i.test(v.lang));
}

export function spokenHindi(text, products = []) {
    let line = text;
    for (const p of products) {
        if (!p.name || !line.endsWith(" " + p.name + " है।")) continue;
        const alias = String(p.aliases || "").split(/[,|]/).map(s => s.trim())
            .find(s => /^[\u0900-\u097f ]+$/u.test(s));
        if (alias) line = line.slice(0, line.lastIndexOf(p.name)) + alias + " है।";
    }
    return line.replace(/(−|-)?₹([\d,]*\d)(?:\.(\d{1,2}))?/g, (_, minus, amount, frac) => {
        const rupees = amount.replaceAll(",", "");
        const paise = (frac || "").padEnd(2, "0").replace(/^0/, "");
        return (minus ? "माइनस " : "") + rupees + (rupees === "1" ? " रुपया" : " रुपये") +
            (paise !== "0" ? " " + paise + (paise === "1" ? " पैसा" : " पैसे") : "");
    }).replace(/(\d+)\.(\d{1,3}) (kg|L)\b/g, (_, whole, frac, unit) =>
        whole + (unit === "kg" ? " किलो " : " लीटर ") + frac.padEnd(3,"0").replace(/^0+(?=\d)/,"") +
        (unit === "kg" ? " ग्राम" : " मिलीलीटर"))
        .replace(/\bkg\b/g, "किलो").replace(/\bL\b/g, "लीटर").replace(/\bpcs\b/g, "नग")
        .replace(/\bUPI\b/gi, "यूपीआई").replace(/\bWalk-in\b/g, "नकद ग्राहक")
        .replace(/[\u0000-\u001f]/g, " ");
}

// Own one output at a time. A cancelled reply can never re-open the mic.
export function createSpeaker() {
    let context, stop;
    function prepare() {
        try {
            if (!context || context.state === "closed") context = new AudioContext();
            if (context.state === "suspended") context.resume().catch(() => {});
        } catch { /* Native synthesis may still work. */ }
    }
    function cancel() {
        stop?.();
        stop = null;
    }
    function say(text, status, done) {
        cancel();
        prepare();
        const synth = window.speechSynthesis;
        let active = true, worker, source, native, timer;
        function cleanup() {
            clearTimeout(timer);
            synth?.removeEventListener?.("voiceschanged", pick);
            if (native) {
                native.onend = native.onerror = native.onstart = null;
                native = null;
                synth.cancel();
            }
            worker?.terminate();
            if (source) {
                source.onended = null;
                try { source.stop(); } catch { /* Source never started. */ }
                source.disconnect();
            }
        }
        stop = () => { active = false; cleanup(); status(""); };
        function finish(ok) {
            if (!active) return;
            cancel();
            status(ok ? "" : "failed");
            done?.(ok);
        }
        function fallback() {
            if (!active || worker) return;
            cleanup();
            if (!context || context.state === "closed") return finish(false);
            status("loading");
            try {
                worker = new Worker("./voice/reply-v1.js", {type:"module"});
                timer = setTimeout(() => finish(false), 60000);
                worker.onerror = e => { e.preventDefault(); finish(false); };
                worker.onmessage = async ({data}) => {
                    worker.terminate();
                    if (!active || !data) return finish(false);
                    try {
                        const audio = await context.decodeAudioData(data);
                        if (!active) return;
                        if (context.state !== "running") return finish(false);
                        clearTimeout(timer);
                        source = context.createBufferSource();
                        source.buffer = audio;
                        source.connect(context.destination);
                        source.onended = () => finish(true);
                        status("speaking");
                        source.start();
                    } catch { finish(false); }
                };
                worker.postMessage(text);
            } catch { finish(false); }
        }
        function pick() {
            if (!active || native || worker) return;
            try {
                const voice = hindiVoice(synth?.getVoices() || []);
                if (!voice) return;
                clearTimeout(timer);
                synth.removeEventListener?.("voiceschanged",pick);
                native = new SpeechSynthesisUtterance(text);
                native.voice = voice;
                native.lang = "hi-IN";
                native.onstart = () => { clearTimeout(timer); status("speaking"); };
                native.onend = () => finish(true);
                native.onerror = fallback;
                timer = setTimeout(fallback, 2500);
                synth.speak(native);
            } catch { fallback(); }
        }
        status("loading");
        synth?.addEventListener?.("voiceschanged", pick);
        timer = setTimeout(fallback, 250);
        pick();
    }
    return { prepare, say, cancel, close() {
        cancel();
        context?.close().catch(() => {});
        context = null;
    }};
}
