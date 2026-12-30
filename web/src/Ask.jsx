import { useEffect, useState, useRef } from "react";
import { ArrowRight, Download, Search } from "lucide-react";
import { ask, suggestions, replaceWord } from "./ask.js";
import { Talk } from "./Talk.jsx";
import { useShop } from "./Shared.jsx";

// Keep only a successfully loaded worker between questions. Drop it after idle time.
let warm, idle;
function release() {
    warm?.terminate();
    warm = null;
}
export function Ask() {
    const { t, show } = useShop();
    const [text, setText] = useState("");
    const [result, setResult] = useState(null);
    const pending = useRef();
    function stop() {
        pending.current?.();
        pending.current = null;
    }
    useEffect(() => stop, []);
    function run(question) {
        stop();
        const answer = ask(question);
        if (["unknown", "spelling"].includes(answer.kind)) setResult(answer);
        else show(answer);
    }
    function suggest() {
        const fail = () => {
            stop();
            setResult({ kind: "failed" });
        };
        try {
            clearTimeout(idle);
            const worker = warm || new Worker("./spelling/worker.js", { type: "module" });
            warm = null;
            const timer = setTimeout(fail, 90000);
            pending.current = () => {
                clearTimeout(timer);
                worker.onmessage = worker.onerror = null;
                worker.terminate();
            };
            worker.onerror = fail;
            worker.onmessage = ({ data }) => {
                if (!data) return fail();
                clearTimeout(timer);
                pending.current = null;
                worker.onmessage = worker.onerror = null;
                warm = worker;
                idle = setTimeout(release, 120000);
                const matches = suggestions(text, data);
                setResult(
                    matches.length
                        ? { kind: "matches", matches, token: result.token }
                        : { kind: "unknown" },
                );
            };
            setResult({ kind: "loading" });
            worker.postMessage(result.token);
        } catch {
            fail();
        }
    }
    return (
        <section className="ask">
            <Talk key={text} onBegin={() => { stop(); setResult(null); }} />
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    run(text);
                }}
                autoComplete="off"
            >
                <label htmlFor="question">
                    {t("Ask about stock or udhaar", "स्टॉक या उधार के बारे में पूछें")}
                </label>
                <div className="field">
                    <Search size={18} />
                    <input
                        id="question"
                        maxLength={120}
                        required
                        spellCheck={false}
                        placeholder={t("Aata kitna bacha hai?", "आटा कितना बचा है?")}
                        value={text}
                        onChange={(e) => {
                            stop();
                            setResult(null);
                            setText(e.target.value);
                        }}
                    />
                    <button className="primary" aria-label={t("Ask", "पूछें")} disabled={!text.trim()}>
                        <ArrowRight size={18} />
                    </button>
                </div>
            </form>
            <small>
                {t(
                    "Hindi or Hinglish · Sample data",
                    "हिंदी या हिंग्लिश · नमूना डेटा",
                )}
            </small>
            {result && (
                <div className="reply" role="status">
                    {result.kind === "unknown" &&
                        t(
                            "No match. Try one item or customer, like “Tel kitna hai?”",
                            "मेल नहीं मिला। एक चीज़ या ग्राहक के बारे में पूछें, जैसे “तेल कितना है?”",
                        )}
                    {result.kind === "failed" &&
                        t(
                            "Spelling help unavailable. Try Hindi or a sample below.",
                            "वर्तनी की मदद उपलब्ध नहीं है। हिंदी या नीचे का उदाहरण आज़माएँ।",
                        )}
                    {result.kind === "spelling" && (
                        <>
                            {t("No exact match for", "यह शब्द नहीं मिला")} “{result.token}”.
                            <button className="secondary full" onClick={suggest}>
                                <Download size={16} />{" "}
                                {t("Suggest Hindi spelling", "हिंदी वर्तनी सुझाएँ")}
                            </button>
                            <small>
                                {t(
                                    "First download ≈60 MB. The word stays on this device.",
                                    "पहली बार लगभग 60 MB डाउनलोड। शब्द इसी डिवाइस पर रहेगा।",
                                )}
                            </small>
                        </>
                    )}
                    {result.kind === "loading" && (
                        <>
                            {t(
                                "Checking spellings on this device…",
                                "इसी डिवाइस पर वर्तनी जाँच रहे हैं…",
                            )}
                            <button
                                className="link"
                                onClick={() => {
                                    stop();
                                    setResult(ask(text));
                                }}
                            >
                                {t("Stop", "रोकें")}
                            </button>
                        </>
                    )}
                    {result.kind === "matches" && (
                        <>
                            {t("Did you mean…", "क्या आपका मतलब है…")}
                            {result.matches.map((word) => (
                                <button
                                    className="secondary full"
                                    key={word}
                                    onClick={() => run(replaceWord(text, result.token, word))}
                                >
                                    {word}
                                </button>
                            ))}
                        </>
                    )}
                </div>
            )}
            <h3>{t("Try a sample", "उदाहरण चुनें")}</h3>
        </section>
    );
}
