import { useEffect, useRef, useState } from "react";
import { Mic, Download, Volume2, Square, X } from "lucide-react";
import { useShop } from "./Shared.jsx";
import { localVoice, voiceAnswer } from "./voice.js";
import { listen, loadHindi } from "./mic.js";

export function Talk({ onBegin }) {
    const { t, hi } = useShop();
    const [state, setState] = useState("idle");
    const [heard, setHeard] = useState("");
    const [reply, setReply] = useState(null);
    const [sound, setSound] = useState("");
    const model = useRef(),
        pack = useRef(),
        turn = useRef(),
        speech = useRef();

    function silence() {
        if (speech.current) {
            speech.current.onend = speech.current.onerror = null;
            speech.current = null;
            window.speechSynthesis?.cancel();
        }
        setSound("");
    }
    function stop() {
        turn.current?.cancel();
        turn.current = null;
        silence();
        if (!model.current) pack.current?.abort();
        setState(model.current ? "ready" : "idle");
    }
    function release() {
        stop();
        model.current = null;
        pack.current?.abort();
        setState("idle");
    }
    useEffect(() => {
        const hide = () => {
            if (document.hidden) release();
        };
        document.addEventListener("visibilitychange", hide);
        return () => {
            document.removeEventListener("visibilitychange", hide);
            release();
        };
    }, []);

    function speak(answer) {
        silence();
        const synth = window.speechSynthesis;
        const voice = localVoice(synth?.getVoices() || []);
        if (!voice) return setSound("unavailable");
        const line = new SpeechSynthesisUtterance(/^hi/i.test(voice.lang) ? answer.hi : answer.en);
        line.voice = voice;
        line.lang = voice.lang;
        speech.current = line;
        line.onend = () => setSound("");
        line.onerror = () => setSound("unavailable");
        setSound("speaking");
        synth.speak(line);
    }
    function respond(text) {
        setHeard(text.replaceAll("[unk]", "…"));
        turn.current = null;
        setState("ready");
        const answer = voiceAnswer(text);
        setReply(answer);
        silence();
        if (answer.auto) speak(answer);
    }
    async function start() {
        onBegin();
        stop();
        setReply(null);
        setHeard("");
        if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext || !window.WebAssembly)
            return setState("unsupported");
        window.speechSynthesis?.getVoices();
        if (!model.current) {
            setState("loading");
            const control = new AbortController();
            pack.current = control;
            const timeout = setTimeout(() => {
                control.abort();
                setState("loadError");
            }, 150000);
            control.signal.addEventListener("abort", () => clearTimeout(timeout), { once: true });
            try {
                const ready = await loadHindi(control.signal);
                if (!control.signal.aborted) {
                    model.current = ready;
                    setState("ready");
                }
            } catch {
                if (!control.signal.aborted) setState("loadError");
            } finally {
                clearTimeout(timeout);
            }
            return;
        }
        setState("request");
        try {
            turn.current = listen(model.current, {
                partial: (part) => setHeard(part.replaceAll("[unk]", "…")),
                answer: respond,
                error: setState,
                started: () => setState("listening"),
            });
        } catch {
            setState("failed");
        }
    }
    const busy = ["loading", "request", "listening"].includes(state);
    const notes = {
        idle: t(
            "First download ≈51 MB · Mic stays off until you tap Speak.",
            "पहली बार लगभग 51 MB · बोलें दबाने तक माइक बंद रहेगा।",
        ),
        loading: t(
            "Preparing Hindi recognition on this device…",
            "इस डिवाइस पर हिंदी की तैयारी हो रही है…",
        ),
        ready: t(
            "Try “Tel kitna hai?” · Audio stays on this device.",
            "पूछें “तेल कितना है?” · आवाज़ इसी डिवाइस पर रहती है।",
        ),
        request: t("Allow microphone access to ask one question.", "एक सवाल के लिए माइक की अनुमति दें।"),
        listening: t(
            "Listening… Pause for a reply, or tap Done.",
            "सुन रहा हूँ… जवाब के लिए रुकें या पूरा हुआ दबाएँ।",
        ),
        denied: t(
            "Mic permission denied. Allow it in site settings or type below.",
            "माइक की अनुमति नहीं मिली। नीचे टाइप कर सकते हैं।",
        ),
        failed: t(
            "Mic unavailable. Try again or type below.",
            "माइक उपलब्ध नहीं है। फिर कोशिश करें या नीचे लिखें।",
        ),
        unsupported: t(
            "Voice input unavailable in this browser. Type below.",
            "इस ब्राउज़र में माइक उपलब्ध नहीं है। नीचे लिखें।",
        ),
        loadError: t(
            "Voice pack unavailable. Reconnect or type below.",
            "वॉइस पैक नहीं मिला। इंटरनेट जाँचें या नीचे लिखें।",
        ),
    };
    return (
        <div className="talk">
            <div className="talkBar">
                {!busy && (
                    <button className="primary" onClick={start}>
                        {model.current ? (
                            <>
                                <Mic size={18} />
                                {t("Speak in Hindi", "हिंदी में बोलें")}
                            </>
                        ) : (
                            <>
                                <Download size={17} />
                                {t("Enable Hindi voice", "हिंदी आवाज़ चालू करें")}
                            </>
                        )}
                    </button>
                )}
                {state === "listening" && (
                    <button className="primary" onClick={() => turn.current.finish()}>
                        <Square size={14} />
                        {t("Done", "पूरा हुआ")}
                    </button>
                )}
                {busy && (
                    <button
                        className="secondary"
                        onClick={() => {
                            stop();
                            setHeard("");
                        }}
                    >
                        <X size={15} />
                        {t("Cancel", "रद्द करें")}
                    </button>
                )}
            </div>
            <small role="status">{notes[state]}</small>
            {heard && <p lang="hi">“{heard}”</p>}
            {reply && (
                <div className="voiceResult" aria-live="polite">
                    <strong>{hi ? reply.hi : reply.en}</strong>
                    {reply.kind === "choose" && (
                        <>
                            <button onClick={() => respond("रमेश कुमार का उधार")}>
                                Ramesh Kumar · Azad Nagar
                            </button>
                            <button onClick={() => respond("रमेश यादव का उधार")}>
                                Ramesh Yadav · Gandhi Chowk
                            </button>
                        </>
                    )}
                    {reply.kind === "oils" && (
                        <>
                            <button onClick={() => respond("सरसों का तेल कितना है")}>
                                {t("Mustard oil", "सरसों का तेल")}
                            </button>
                            <button onClick={() => respond("बोतल वाला तेल कितना है")}>
                                {t("Cooking oil", "खाना पकाने का तेल")}
                            </button>
                        </>
                    )}
                    {sound === "speaking" ? (
                        <button onClick={silence}>
                            <Square size={13} />
                            {t("Stop reply", "जवाब रोकें")}
                        </button>
                    ) : (
                        <button onClick={() => speak(reply)}>
                            <Volume2 size={16} />
                            {t("Read aloud", "सुनें")}
                        </button>
                    )}
                    {sound === "unavailable" && (
                        <small>
                            {t(
                                "A local Hindi or English voice is needed for audio.",
                                "सुनने के लिए डिवाइस पर हिंदी या अंग्रेज़ी आवाज़ चाहिए।",
                            )}
                        </small>
                    )}
                </div>
            )}
        </div>
    );
}
