import { useState, useRef, useEffect } from "react";
import { ShieldCheck, Cloud, Download, FileUp, LockKeyhole } from "lucide-react";
import { backupStatus, restoreBackup, validateBackup, computeMetrics } from "./storage.js";
import { formatPaise } from "./pwaLedger.js";
import { cloud, newSecret, keyFor, makeSnapshot, seal, unseal, syncSnapshot } from "./vault.js";

export function Backup({ hi, active, state, refresh }) {
    const t = (a, b) => (hi ? b : a);
    const [key, setKey] = useState(null),
        [secret, setSecret] = useState(""),
        [entry, setEntry] = useState("");
    const [review, setReview] = useState(null),
        [message, setMessage] = useState(""),
        [busy, setBusy] = useState(false);
    const [email, setEmail] = useState(""),
        [password, setPassword] = useState(""),
        [creating, setCreating] = useState(false);
    const [session, setSession] = useState(null),
        [files, setFiles] = useState([]),
        [auto, setAuto] = useState(false);
    const [status, setStatus] = useState(null);
    const lock = useRef(false);
    function reset() {
        if (session) cloud.logout(session).catch(() => {});
        setEmail("");
        setSecret("");
        setEntry("");
        setKey(null);
        setAuto(false);
        setSession(null);
        setFiles([]);
        setCreating(false);
        setPassword("");
        setReview(null);
        setMessage("");
    }
    async function run(task) {
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        setMessage("");
        try {
            await task();
        } catch (e) {
            const authErrors = {
                LOGIN_FAILED: t("Check your email and password or confirm your email first.", "ईमेल और पासवर्ड जाँचें। पहले ईमेल की पुष्टि करें।"),
                SIGNUP_FAILED: t("Could not sign up. Use a project team email and a strong password.", "टीम का ईमेल और मज़बूत पासवर्ड इस्तेमाल करें।"),
                CONFIRM_EMAIL: t("Confirm the link in your email before signing in.", "पहले ईमेल में भेजे लिंक से पुष्टि करें।"),
                RATE_LIMIT: t("Too many attempts. Wait before trying again.", "थोड़ी देर बाद फिर कोशिश करें।"),
            };
            if (authErrors[e.message]) return setMessage(authErrors[e.message]);
            if (e.message === "CLOUD_401") {
                setAuto(false);
                setSession(null);
                setFiles([]);
            }
            setMessage(
                e.message === "SHOP_CHANGED"
                    ? t("Shop changed. Review again.", "खाता बदल गया। फिर जाँचें।")
                    : e.message === "CLOUD_401"
                      ? t("Session expired. Sign in again.", "दोबारा लॉग इन करें।")
                      : e.message === "BAD_KEY" || e.name === "OperationError"
                        ? t("Check your recovery key and file.", "रिकवरी कुंजी और फ़ाइल जाँचें।")
                        : t(
                              "Could not complete. Check the file, login or network. Your local entries are safe.",
                              "फ़ाइल, लॉग इन या नेटवर्क जाँचें। स्थानीय एंट्री सुरक्षित हैं।",
                          ),
            );
        } finally {
            setBusy(false);
            lock.current = false;
        }
    }
    async function authenticate(event) {
        event.preventDefault();
        if (!navigator.onLine) return setMessage(t("Connect to sign in.", "लॉग इन के लिए इंटरनेट जोड़ें।"));
        if (/^[A-Za-z0-9_-]{43}$/.test(password)) {
            setPassword("");
            return setMessage(t("Choose a password different from your recovery key.", "रिकवरी कुंजी से अलग पासवर्ड रखें।"));
        }
        await run(async () => {
            setPassword("");
            if (creating) {
                await cloud.signup(email.trim(),password);
                setCreating(false);
                setMessage(t("Check your inbox. Confirm the email link, then sign in here.", "ईमेल में आया लिंक खोलें। पुष्टि के बाद यहाँ लॉग इन करें।"));
                return;
            }
            const user = await cloud.login(email.trim(),password);
            setSession(user);
            setFiles(await cloud.list(user));
        });
    }
    useEffect(() => {
        if (!session) return;
        const timer = setTimeout(() => {
            setAuto(false);
            setSession(null);
            setFiles([]);
            setMessage(t("Session expired. Sign in again.", "दोबारा लॉग इन करें।"));
        }, (session.expires_in || 3600) * 1000);
        return () => clearTimeout(timer);
    }, [session]);
    async function sync() {
        if (!navigator.onLine) {
            setMessage(t("Offline · pending backup", "ऑफ़लाइन · बैकअप बाकी"));
            return;
        }
        await syncSnapshot(cloud, session, key);
        setStatus(await backupStatus());
        setFiles(await cloud.list(session));
    }
    useEffect(() => {
        backupStatus().then(setStatus);
    }, [state]);
    useEffect(() => {
        if (!auto || !session || !key || review) return;
        const check = () =>
            run(async () => {
                const s = await backupStatus();
                if (!s?.verified || s.owner !== session.user.id) await sync();
            });
        const timer = setInterval(check, 300000);
        window.addEventListener("online", check);
        return () => {
            clearInterval(timer);
            window.removeEventListener("online", check);
        };
    }, [auto, session, key, review]);
    useEffect(() => {
        if (!active) {
            setEntry("");
            setSecret("");
            setReview(null);
            setPassword("");
        }
    }, [active]);
    async function inspect(file, legacy = false) {
        setReview(null);
        if (file.size > 64 * 1024 * 1024) throw Error("TOO_LARGE");
        const json = legacy ? await file.text() : await unseal(file, key);
        const data = validateBackup(json);
        setReview({ json, data, legacy, revision: (await backupStatus())?.revision ?? null });
    }
    async function download() {
        const { json } = await makeSnapshot();
        const blob = await seal(json, key);
        if ((await unseal(blob, key)) !== json) throw Error("VERIFY_FAILED");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "MunimJi-" + new Date().toISOString().slice(0, 10) + ".mji";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        setMessage(
            t("Encrypted file verified. Keep the key separately.", "फ़ाइल जाँच ली गई। कुंजी अलग रखें।"),
        );
    }
    if (!active) return null;
    return (
        <section className="panel vault">
            <h2>
                <ShieldCheck /> {t("Encrypted backup", "सुरक्षित बैकअप")}
            </h2>
            <p>
                {t(
                    "Keep the recovery key separately. Without it, even an email reset cannot open your backup.",
                    "कुंजी अलग सुरक्षित रखें। इसके बिना ईमेल रीसेट से भी बैकअप नहीं खुलेगा।",
                )}
            </p>
            <fieldset disabled={busy}>
                {!key ? (
                    <>
                        <button
                            className="secondary"
                            onClick={() => {
                                setSecret(newSecret());
                                setEntry("");
                            }}
                        >
                            {t("Generate recovery key", "नई रिकवरी कुंजी बनाएँ")}
                        </button>
                        {secret && <code>{secret}</code>}
                        <label>
                            {secret
                                ? t("Save the key, then re-enter it", "कुंजी सुरक्षित करके फिर डालें")
                                : t("Already have a recovery key?", "पहले से कुंजी है?")}
                            <input
                                type="password"
                                autoComplete="off"
                                placeholder={t("Recovery key", "रिकवरी कुंजी")}
                                value={entry}
                                onChange={(e) => setEntry(e.target.value.trim())}
                            />
                        </label>
                        <button
                            className="primary"
                            disabled={!entry || (!!secret && secret !== entry)}
                            onClick={() =>
                                run(async () => {
                                    setKey(await keyFor(entry));
                                    setEntry("");
                                    setSecret("");
                                })
                            }
                        >
                            <LockKeyhole />
                            {t("Unlock backups", "बैकअप खोलें")}
                        </button>
                    </>
                ) : (
                    <>
                        <div className="pwa-row-actions">
                            {state && (
                                <button className="primary" onClick={() => run(download)}>
                                    <Download />
                                    {t("Save encrypted file", "सुरक्षित फ़ाइल लें")}
                                </button>
                            )}
                            <button className="secondary" onClick={reset}>
                                {t("Lock & sign out", "लॉक और साइन आउट")}
                            </button>
                        </div>
                        <small>
                            {t(
                                "Unlocked in this tab until locked or reloaded.",
                                "लॉक या रीफ़्रेश होने तक इस टैब में खुला रहेगा।",
                            )}
                        </small>
                    </>
                )}
                <label className="upload">
                    <span>
                        <FileUp size={17} /> {t("Review backup file", "बैकअप फ़ाइल जाँचें")}
                    </span>
                    <input
                        type="file"
                        accept={key ? ".mji,.json" : ".json"}
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (file) run(() => inspect(file, file.name.toLowerCase().endsWith(".json")));
                        }}
                    />
                </label>
                <strong>
                    <Cloud size={18} /> {t("Private cloud backup", "निजी क्लाउड बैकअप")}
                </strong>
                {!cloud ? (
                    <small>
                        {t(
                            "Cloud setup pending. Use encrypted files on this device.",
                            "क्लाउड सेटअप बाकी है। सुरक्षित फ़ाइल का इस्तेमाल करें।",
                        )}
                    </small>
                ) : !key ? (
                    <small>
                        {t("Unlock to connect your account.", "कनेक्ट करने के लिए पहले कुंजी डालें।")}
                    </small>
                ) : !session ? (
                    <form className="backup-login" onSubmit={authenticate}>
                        <small>{t("Pilot access · New accounts need a Supabase project team email. Keep your password separate from the recovery key.", "पायलट में नया खाता बनाने के लिए प्रोजेक्ट टीम का ईमेल चाहिए। पासवर्ड और रिकवरी कुंजी अलग रखें।")}</small>
                        <label>{t("Email","ईमेल")}
                            <input type="email" required autoComplete="username" value={email}
                                onChange={e => setEmail(e.target.value)} />
                        </label>
                        <label>{t("Password","पासवर्ड")}
                            <input type="password" required minLength={creating ? 12 : 1}
                                autoComplete={creating ? "new-password" : "current-password"}
                                placeholder={creating ? t("12 or more characters","कम से कम 12 अक्षर") : ""}
                                value={password} onChange={e => setPassword(e.target.value)} />
                        </label>
                        <button className="primary" type="submit">
                            {creating ? t("Send confirmation link","पुष्टि लिंक भेजें") : t("Sign in","लॉग इन करें")}
                        </button>
                        <button className="secondary" type="button" onClick={() => {
                            setPassword(""); setCreating(!creating); setMessage("");
                        }}>
                            {creating ? t("Back to sign in","लॉग इन पर वापस जाएँ") : t("Create backup account","बैकअप खाता बनाएँ")}
                        </button>
                    </form>
                ) : (
                    <>
                        <span>{session.user.email}</span>
                        {state && (
                            <>
                                <button className="primary" onClick={() => run(sync)}>
                                    {t("Back up & verify", "बैकअप लें और जाँचें")}
                                </button>
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={auto}
                                        onChange={(e) => setAuto(e.target.checked)}
                                    />{" "}
                                    {t(
                                        "Back up changes every 5 minutes while unlocked",
                                        "खुले टैब में हर 5 मिनट में बदलाव का बैकअप लें",
                                    )}
                                </label>
                                <small>
                                    {status?.verified && status.owner === session.user.id
                                        ? t("Verified ", "जाँचा गया ") +
                                          new Date(status.verified).toLocaleString()
                                        : t("Local changes pending", "स्थानीय बदलाव बाकी हैं")}
                                </small>
                            </>
                        )}
                        {files.map((f) => (
                            <button
                                key={f.name}
                                className="secondary"
                                onClick={() => run(async () => inspect(await cloud.get(session, f.name)))}
                            >
                                {t("Review", "जाँचें")} · {new Date(f.created_at).toLocaleString()}
                            </button>
                        ))}
                    </>
                )}
                {review && (
                    <div className="va-draft">
                        <h2>{review.data.profile.name}</h2>
                        <p>
                            {review.legacy &&
                                t("Unsigned JSON. Verify the source. ", "पुरानी JSON का स्रोत जाँचें। ")}
                            {review.data.transactions.length} {t("entries", "एंट्री")} ·{" "}
                            {t("Udhaar", "उधार")} {formatPaise(computeMetrics(review.data).udhaarTotal)}
                        </p>
                        <p>
                            {t(
                                "This replaces the entire local shop. Save your current backup first.",
                                "पूरा स्थानीय खाता बदल जाएगा। पहले मौजूदा बैकअप लें।",
                            )}
                        </p>
                        <div className="pwa-row-actions">
                            <button
                                className="pwa-pill-btn danger"
                                onClick={() =>
                                    run(async () => {
                                        if (
                                            !confirm(
                                                t(
                                                    "Replace all local data with ",
                                                    "सारा स्थानीय डेटा बदलें ",
                                                ) +
                                                    review.data.profile.name +
                                                    "?",
                                            )
                                        )
                                            return;
                                        await restoreBackup(review.json, review.revision);
                                        reset();
                                        await refresh();
                                        setMessage(t("Restored.", "रिस्टोर हुआ।"));
                                    })
                                }
                            >
                                {t("Replace shop", "खाता बदलें")}
                            </button>
                            <button className="secondary" onClick={() => setReview(null)}>
                                {t("Cancel", "रद्द")}
                            </button>
                        </div>
                    </div>
                )}
            </fieldset>
            <p role="status">{busy ? t("Checking…", "जाँच जारी…") : message}</p>
        </section>
    );
}
