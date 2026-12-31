import { useEffect, useRef, useState } from "react";
import { Mic, Download, Volume2, Square, X } from "lucide-react";
import { useShop } from "./Shared.jsx";
import { localVoice, voiceAnswer, followUp } from "./voice.js";
import { listen, loadHindi } from "./mic.js";

export function Talk({ onBegin, resolve = voiceAnswer }) {
    const { t, hi } = useShop();
    const local = resolve !== voiceAnswer;
    const [state, setState] = useState("idle");
    const [progress, setProgress] = useState("");
    const [heard, setHeard] = useState("");
    const [reply, setReply] = useState(null);
    const [sound, setSound] = useState("");
    const model = useRef(),
        pack = useRef(),
        turn = useRef(),
        speech = useRef(),
        resolveRef = useRef(resolve);
    resolveRef.current = resolve;

    const session = useRef(null);
    const [live, setLive] = useState(false);
    function endLive() {
        clearTimeout(session.current?.timeout);
        clearTimeout(session.current?.resume);
        session.current = null;
        setLive(false);
    }
    function silence() {
        if (speech.current) {
            speech.current.onend = speech.current.onerror = null;
            speech.current = null;
            window.speechSynthesis?.cancel();
        }
        setSound("");
    }
    function stop() {
        endLive();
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

    function speak(answer, next = false) {
        silence();
        const synth = window.speechSynthesis;
        const voice = localVoice(synth?.getVoices() || []);
        if (!voice) {
            endLive();
            return setSound("unavailable");
        }
        const line = new SpeechSynthesisUtterance(/^hi/i.test(voice.lang) ? answer.hi : answer.en);
        line.voice = voice;
        line.lang = voice.lang;
        speech.current = line;
        line.onend = () => {
            setSound("");
            speech.current = null;
            if (next && session.current) session.current.resume = setTimeout(() => record(answer), 350);
        };
        line.onerror = () => {
            endLive();
            setSound("unavailable");
        };
        setSound("speaking");
        synth.speak(line);
    }
    function respond(text, previous, selected) {
        setHeard(text.replaceAll("[unk]", "…"));
        turn.current = null;
        setState("ready");
        const answer = selected || resolveRef.current(followUp(previous?.kind, text), previous);
        setReply(answer);
        silence();
        if (!text || !answer.auto || answer.kind === "cancel") endLive();
        if (answer.auto) speak(answer, true);
    }
    async function start(continuous = false) {
        onBegin();
        stop();
        setReply(null);
        setHeard("");
        if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext || !window.WebAssembly)
            return setState("unsupported");
        window.speechSynthesis?.getVoices();
        if (!model.current) {
            setProgress("");
            setState("loading");
            const control = new AbortController();
            pack.current = control;
            const timeout = setTimeout(() => {
                control.abort();
                setState("loadError");
            }, 150000);
            control.signal.addEventListener("abort", () => clearTimeout(timeout), { once: true });
            try {
                const ready = await loadHindi(control.signal, (done, total) => setProgress(done + "/" + total));
                if (!control.signal.aborted) {
                    model.current = ready;
                    setState("ready");
                }
            } catch {
                if (!control.signal.aborted) {
                    control.abort();
                    setState("loadError");
                }
            } finally {
                clearTimeout(timeout);
            }
            return;
        }
        if (continuous) {
            session.current = { timeout: setTimeout(stop, 90000) };
            setLive(true);
        }
        record();
    }
    function record(previous) {
        if (previous && !session.current) return;
        setReply(null);
        setHeard("");
        setState("request");
        try {
            turn.current = listen(model.current, {
                answer: (text) => respond(text, previous),
                error: (reason) => {
                    endLive();
                    setState(reason);
                },
                started: () => setState("listening"),
            });
        } catch {
            endLive();
            setState("failed");
        }
    }
    const busy = ["loading", "request", "listening"].includes(state);
    const notes = {
        idle: local
            ? t(
                  "Included on this laptop · Enable voice, then choose a mic mode.",
                  "आवाज़ पैक लैपटॉप पर है। चालू करके माइक मोड चुनें।",
              )
            : t(
                  "First download ≈65 MB · Mic stays off until you tap Speak.",
                  "पहली बार लगभग 65 MB · बोलें दबाने तक माइक बंद रहेगा।",
              ),
        loading: t(
            "Preparing Hindi recognition on this device…",
            "इस डिवाइस पर हिंदी की तैयारी हो रही है…",
        ) + " " + progress,
        ready: local
            ? t("Ask about an item saved in your shop.", "अपनी दुकान के किसी सामान के बारे में पूछें।")
            : t(
                  "Try “Tel kitna hai?” · Audio stays on this device.",
                  "पूछें “तेल कितना है?” · आवाज़ इसी डिवाइस पर रहती है।",
              ),
        request: t("Allow microphone access to speak.", "बोलने के लिए माइक की अनुमति दें।"),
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
        loadError: local
            ? t("Check the extracted voice files or type below.", "वॉइस फ़ाइल जाँचें या नीचे लिखें।")
            : t(
                  "Reconnect and tap Enable Hindi voice to resume.",
                  "इंटरनेट जोड़ें और हिंदी आवाज़ फिर चालू करें।",
              ),
    };
    return (
        <div className="talk">
            <div className="talkBar">
                {!busy && !live && (
                    <button className="primary" onClick={() => start()}>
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
                {!busy && !live && model.current && (
                    <button className="secondary" onClick={() => start(true)}>
                        {t("Live conversation", "लगातार बात करें")}
                    </button>
                )}
                {live && (
                    <button className="secondary" onClick={stop}>
                        <Square size={13} />
                        {t("End live", "बात रोकें")}
                    </button>
                )}
                {state === "listening" && (
                    <button className="primary" onClick={() => turn.current.finish()}>
                        <Square size={14} />
                        {t("Done", "पूरा हुआ")}
                    </button>
                )}
                {busy && !live && (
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
            {model.current && (
                <small>
                    {live
                        ? t(
                              "Live · Mic resumes after each reply. Stops after 90 seconds.",
                              "लाइव · जवाब के बाद फिर सुनूँगा। सीमा 90 सेकंड।",
                          )
                        : t(
                              "Live listens again after each reply for up to 90 seconds.",
                              "लाइव में 90 सेकंड तक हर जवाब के बाद फिर सुनूँगा।",
                          )}
                </small>
            )}
            <small role="status">{notes[state]}</small>
            {heard && <p lang="hi">“{heard}”</p>}
            {reply && (
                <div className="voiceResult" aria-live="polite">
                    <strong>{hi ? reply.hi : reply.en}</strong>
                    {reply.kind === "choose" && (
                        <>
                            <button
                                onClick={() => {
                                    stop();
                                    respond("रमेश कुमार का उधार");
                                }}
                            >
                                Ramesh Kumar · Azad Nagar
                            </button>
                            <button
                                onClick={() => {
                                    stop();
                                    respond("रमेश यादव का उधार");
                                }}
                            >
                                Ramesh Yadav · Gandhi Chowk
                            </button>
                        </>
                    )}
                    {reply.kind === "oils" && (
                        <>
                            <button
                                onClick={() => {
                                    stop();
                                    respond("सरसों का तेल कितना है");
                                }}
                            >
                                {t("Mustard oil", "सरसों का तेल")}
                            </button>
                            <button
                                onClick={() => {
                                    stop();
                                    respond("बोतल वाला तेल कितना है");
                                }}
                            >
                                {t("Cooking oil", "खाना पकाने का तेल")}
                            </button>
                        </>
                    )}
                    {reply.options?.map((o) => (
                        <button
                            key={o.label}
                            onClick={() => {
                                stop();
                                respond(o.label, null, o.answer);
                            }}
                        >
                            {o.label}
                        </button>
                    ))}
                    {sound === "speaking" ? (
                        <button onClick={stop}>
                            <Square size={13} />
                            {t("Stop reply", "जवाब रोकें")}
                        </button>
                    ) : (
                        <button
                            onClick={() => {
                                stop();
                                speak(reply);
                            }}
                        >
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
