// Restrict recognition to demo questions. [unk] lets unrelated speech fail closed.
const grammar = JSON.stringify([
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

let runtime;
function loadRuntime() {
    if (!runtime)
        runtime = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "./voice/vosk.js";
            script.onload = () => resolve(window.Vosk);
            script.onerror = () => {
                runtime = null;
                script.remove();
                reject(Error("Runtime unavailable"));
            };
            document.head.append(script);
        });
    return runtime;
}

export async function loadHindi(signal) {
    const [Vosk, { detector }] = await Promise.all([
        loadRuntime(),
        import(new URL("./voice/detector.js", location.href).href),
    ]);
    const newTurn = await detector(signal);
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
        const model = new Vosk.Model(
            new URL("./voice/vosk-model-small-hi-0.22.tar.gz", location.href).href,
            -1,
        );
        const fail = () => {
            model.worker.terminate();
            reject(Error("Voice pack unavailable"));
        };
        signal.addEventListener("abort", fail, { once: true });
        model.worker.onerror = fail;
        model.on("error", fail);
        model.on("load", (m) => (m.result ? resolve({ model, newTurn }) : fail()));
    });
}

// One turn owns one stream. Cancel also covers a permission prompt resolved after closing.
export function listen({ model, newTurn }, { answer, error, started }) {
    const ctx = new AudioContext({ sampleRate: 16000 });
    let stream,
        node,
        source,
        recognizer,
        stopped = false,
        finishing = false;
    const vad = newTurn();
    let timer;
    function disconnect() {
        clearTimeout(timer);
        stream?.getTracks().forEach((track) => track.stop());
        source?.disconnect();
        if (node) {
            node.onaudioprocess = null;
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
        recognizer = new model.KaldiRecognizer(16000, grammar);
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
            node = ctx.createScriptProcessor(2048, 1, 1);
            node.onaudioprocess = (event) => {
                if (stopped || finishing) return;
                // Batch main-thread callbacks while retaining Silero's 32 ms frame size.
                const pcm = event.inputBuffer.getChannelData(0);
                for (let i = 0; i < pcm.length; i += 512)
                    vad.push(pcm.slice(i, i + 512), detected).catch(fail);
            };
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
