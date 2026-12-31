// Restrict recognition to demo questions when no dynamic grammar is provided.
// [unk] lets unrelated speech fail closed.
const demoGrammar = JSON.stringify([
    "हेलो मुनीम जी",
    "आटा कितना बचा है",
    "चीनी कितनी बची है",
    "दूध कितना है",
    "तेल कितना है",
    "सरसों का तेल कितना बचा है",
    "बोतल वाला तेल कितना है",
    "चावल कितना है",
    "दाल कितनी है",
    "चाय पत्ती कितनी है",
    "रमेश का कितना बाकी है",
    "रमेश का उधार कितना है",
    "रमेश कुमार",
    "रमेश यादव",
    "कुमार",
    "यादव",
    "सरसों",
    "बोतल वाला",
    "मोहन का कितना उधार है",
    "मोहन की यू पी आई पेंडिंग है",
    "सुनीता का खाता",
    "अनीता का खाता",
    "प्रिया का खाता",
    "नहीं रहने दो",
    "रद्द",
    "[unk]",
]);

export function buildShopGrammar(state = {}) {
    const phrases = new Set([
        "हेलो मुनीम जी",
        "हाँ",
        "मत लिखो",
        "नहीं दिए",
        "फोनपे",
        "गूगल पे",
        "नकद",
        "यूपीआई",
        "हाँ सेव कर दो",
        "सेव कर दो",
        "लिख दो",
        "ठीक है",
        "नहीं रहने दो",
        "रहने दो",
        "रद्द",
        "रद्द कर दो",
        "पांच सौ नहीं पचास रुपये",
        "पचास नहीं पांच रुपये",
        "दो सौ नहीं बीस रुपये",
        "आज कितनी बिक्री हुई",
        "आज का हिसाब",
        "आज कितना लाभ हुआ",
        "आज कितना मुनाफा हुआ",
        "कौन सा सामान कम है",
        "कम स्टॉक",
        "पांच सौ रुपये उधार लिख दो",
        "दो सौ रुपये उधार लिख दो",
        "सौ रुपये उधार लिख दो",
        "पचास रुपये उधार लिख दो",
        "बीस रुपये दे दिए",
        "दो सौ रुपये दे दिए",
        "सौ रुपये दे दिए",
        "पचास रुपये दे दिए",
        "पांच सौ रुपये दे दिए",
        "कितना बाकी है",
        "कितना उधार है",
        "कितना बचा है",
        "कितनी बची है",
        "आटा",
        "चीनी",
        "तेल",
        "चावल",
        "दूध",
        "दाल",
        "बिस्किट",
        "आटा कितना बचा है",
        "चीनी कितनी बची है",
        "तेल कितना बचा है",
        "चावल कितना बचा है",
        "दूध कितना बचा है",
        "डेढ़ किलो आटा",
        "दो किलो चीनी",
        "पचास किलो आटा",
        "बीस लीटर तेल",
        "दो पेटी बिस्किट",
        "एक सौ",
        "दो सौ",
        "तीन सौ",
        "चार सौ",
        "पांच सौ",
        "हज़ार",
        "बीस",
        "तीस",
        "चालीस",
        "पचास",
        "[unk]",
    ]);

    const addAliases = (raw) => {
        if (!raw) return;
        for (const token of String(raw).split(/[,|]/)) {
            const clean = token.trim();
            if (/^[\u0900-\u097f ]+$/u.test(clean)) phrases.add(clean);
        }
    };

    for (const c of state.customers || []) {
        addAliases(c.name);
        addAliases(c.aliases);
        const firstHindi = String(c.aliases || "")
            .split(/[,|]/)
            .map((s) => s.trim())
            .find((s) => /^[\u0900-\u097f]+$/u.test(s));
        if (firstHindi) {
            phrases.add(`${firstHindi} के नाम पांच सौ रुपये उधार लिख दो`);
            phrases.add(`${firstHindi} के नाम दो सौ रुपये उधार लिख दो`);
            phrases.add(`${firstHindi} के नाम सौ रुपये उधार लिख दो`);
            phrases.add(`${firstHindi} के नाम पचास रुपये उधार लिख दो`);
            phrases.add(`${firstHindi} ने बीस रुपये दे दिए`);
            phrases.add(`${firstHindi} ने पचास रुपये दे दिए`);
            phrases.add(`${firstHindi} ने सौ रुपये दे दिए`);
            phrases.add(`${firstHindi} ने दो सौ रुपये दे दिए`);
            phrases.add(`${firstHindi} का कितना बाकी है`);
            phrases.add(`${firstHindi} कितना बाकी है`);
            phrases.add(`अब ${firstHindi} का कितना बाकी है`);
            phrases.add(`${firstHindi} का उधार कितना है`);
        }
    }
    for (const s of state.suppliers || []) {
        addAliases(s.name);
        addAliases(s.aliases);
    }
    for (const p of state.products || []) {
        addAliases(p.name);
        addAliases(p.aliases);
        const firstHindi = String(p.aliases || "")
            .split(/[,|]/)
            .map((s) => s.trim())
            .find((s) => /^[\u0900-\u097f]+$/u.test(s));
        if (firstHindi) {
            phrases.add(`${firstHindi} कितना है`);
            phrases.add(`${firstHindi} कितना बचा है`);
            phrases.add(`${firstHindi} कितनी बची है`);
        }
    }
    return JSON.stringify([...phrases]);
}

let runtime;
function loadRuntime() {
    if (!runtime)
        runtime = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "./voice/vosk.js?rev=2";
            script.onload = () => window.Vosk?.Model ? resolve(window.Vosk) : script.onerror();
            script.onerror = () => {
                runtime = null;
                script.remove();
                reject(Error("Runtime unavailable"));
            };
            document.head.append(script);
        });
    return runtime;
}

// Local fallback when the optional ONNX detector cannot initialize. Keep at
// most one 12-second turn of PCM in memory. Nothing is saved or transmitted.
export function energyTurn() {
    let frames = [], active = 0, quiet = 0, closed = false;
    function finish(event) {
        if (closed) return;
        closed = true;
        if (active >= 5) {
            const audio = new Float32Array(frames.length * 512);
            frames.forEach((frame,i) => audio.set(frame, i * 512));
            event({audio});
        }
        frames = [];
    }
    return {
        async push(frame,event) {
            if (closed) return;
            frames.push(frame);
            let energy = 0;
            for (const x of frame) energy += x*x;
            if (energy > frame.length * 0.012**2) {
                active++;
                quiet = 0;
            } else quiet++;
            if ((active >= 5 && quiet >= 26) || frames.length >= 375) finish(event);
        },
        async finish(event) { finish(event); },
        cancel() { closed = true; frames = []; },
    };
}

async function loadDetector(signal) {
    const {detector} = await import(new URL("./voice/detector.js?rev=2", location.href).href);
    return detector(signal);
}

export async function loadHindi(signal, onProgress = () => {}) {
    if (!window.isSecureContext || !window.Worker || !window.WebAssembly || !window.crypto?.subtle ||
        !window.AudioContext || !navigator.mediaDevices?.getUserMedia) throw Error("UNSUPPORTED");
    signal.throwIfAborted();
    let timer, model, temporary = false;
    const vad = new AbortController();
    const release = () => {
        vad.abort();
        model?.worker.terminate();
    };
    signal.addEventListener("abort", release, {once:true});
    try {
        // Cache capture even when mic permission is deferred until a later offline visit.
        fetch("./voice/capture-worklet.js", {signal}).catch(() => {});
        const Vosk = await Promise.race([
            loadRuntime(),
            new Promise((_, reject) => {
                timer = setTimeout(() => { runtime = null; reject(Error("TIMEOUT")); }, 45000);
            }),
        ]);
        clearTimeout(timer);
        signal.throwIfAborted();
        // The model name is only a virtual filesystem key. The standalone
        // worker supplies the verified archive stream.
        model = new Vosk.Model(new URL("./voice/vosk-model-small-hi-0.22.tar.gz", location.href).href, -1);
        await new Promise((resolve, reject) => {
            const fail = () => reject(Error("ENGINE"));
            const watch = () => {
                clearTimeout(timer);
                timer = setTimeout(() => reject(Error("TIMEOUT")), 150000);
            };
            watch();
            signal.addEventListener("abort", fail, {once:true});
            model.worker.onerror = fail;
            model.on("error", fail);
            model.on("packfailure", m => reject(Error("PART " + m.part)));
            model.on("packvolatile", () => { temporary = true; });
            model.on("packprogress", ({loaded,total}) => {
                watch();
                onProgress(loaded,total);
            });
            model.on("load", m => m.result ? resolve() : fail());
        });
        clearTimeout(timer);
        signal.throwIfAborted();
        let newTurn;
        try {
            newTurn = await Promise.race([
                loadDetector(vad.signal),
                new Promise((_,reject) => {timer = setTimeout(() => reject(Error("VAD")), 25000);}),
            ]);
        } catch {
            vad.abort();
            newTurn = energyTurn;
        }
        signal.throwIfAborted();
        return { model, newTurn, temporary, basic: newTurn === energyTurn };
    } catch (error) {
        signal.removeEventListener("abort",release);
        release();
        throw error;
    } finally {
        clearTimeout(timer);
    }
}

// One turn owns one stream. Cancel also covers a permission prompt resolved after closing.
export function listen({ model, newTurn }, { answer, error, started, level, customGrammar = demoGrammar, openVocab = false }) {
    const ctx = new AudioContext({ sampleRate: 16000 });
    let stream,
        node,
        source,
        recognizer,
        stopped = false,
        finishing = false;
    const vad = newTurn();
    let timer;
    let count = 0;
    function feed(frame) {
        if(level && ++count % 3 === 0) {
            let peak = 0;
            for(const v of frame) peak = Math.max(peak,Math.abs(v));
            level(Math.min(1,peak * 6));
        }
        vad.push(frame,detected).catch(fail);
    }
    function disconnect() {
        clearTimeout(timer);
        stream?.getTracks().forEach((track) => track.stop());
        source?.disconnect();
        if (node) {
            node.onaudioprocess = null;
            if (node.port) node.port.onmessage = null;
            node.disconnect();
        }
        if (ctx.state !== "closed") ctx.close().catch(() => {});
    }
    function cancel() {
        if (stopped) return;
        stopped = true;
        vad.cancel();
        disconnect();
        recognizer?.remove();
    }
    function fail(reason) {
        if (stopped) return;
        cancel();
        error(reason?.name === "NotAllowedError" ? "denied" : "failed");
    }
    function detected({ audio }) {
        if (!audio || stopped || finishing) return;
        finishing = true;
        disconnect();
        vad.cancel();
        timer = setTimeout(fail, 8000);
        recognizer = openVocab
            ? new model.KaldiRecognizer(16000)
            : new model.KaldiRecognizer(16000, customGrammar || demoGrammar);
        recognizer.on("result", ({ result }) => {
            if (stopped) return;
            cancel();
            answer(result.text);
        });
        recognizer.on("error", fail);
        recognizer.acceptWaveformFloat(audio, 16000);
        recognizer.retrieveFinalResult();
    }
    function finish() {
        if (stopped || finishing) return;
        disconnect();
        vad.finish(detected)
            .then(() => {
                if (stopped || finishing) return;
                cancel();
                answer("");
            })
            .catch(fail);
    }
    async function open() {
        try {
            await ctx.resume();
            if (stopped) return;
            stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    channelCount: 1,
                    echoCancellation: true,
                    noiseSuppression: true,
                },
            });
            if (stopped) return disconnect();
            source = ctx.createMediaStreamSource(stream);
            // Feed mono PCM straight to the worker. Leave the output silent.
            const worklet = ctx.audioWorklet && await ctx.audioWorklet
                .addModule(new URL("./voice/capture-worklet.js", location.href).href)
                .then(() => true, () => false);
            if (stopped) return disconnect();
            if (worklet) {
                node = new AudioWorkletNode(ctx, "munim-capture", {
                    numberOfInputs: 1,
                    numberOfOutputs: 1,
                    outputChannelCount: [1],
                });
                node.port.onmessage = ({ data }) => {
                    if (stopped || finishing) return;
                    feed(data);
                };
            } else {
                node = ctx.createScriptProcessor(2048, 1, 1);
                node.onaudioprocess = (event) => {
                    if (stopped || finishing) return;
                    // Batch main-thread callbacks while retaining Silero's 32 ms frame size.
                    const pcm = event.inputBuffer.getChannelData(0);
                    for (let i = 0; i < pcm.length; i += 512)
                        feed(pcm.slice(i,i+512));
                };
            }
            source.connect(node);
            node.connect(ctx.destination);
            timer = setTimeout(finish, 12000);
            started();
        } catch (err) {
            fail(err);
        }
    }
    open();
    return { cancel, finish };
}
