import { useEffect, useRef, useState } from "react";
import { LockKeyhole, Store, Package, Users, Truck, Mic, History } from "lucide-react";
import { Context } from "./Shared.jsx";
import { Talk } from "./Talk.jsx";
import { shopAnswer } from "./shopAnswer.js";
import "./local.css";

let token;
async function call(action, data = {}) {
    if (!token) {
        token = location.hash.slice(1) || sessionStorage.getItem("launch");
        if (token) sessionStorage.setItem("launch", token);
        history.replaceState(null, "", location.pathname);
    }
    const r = await fetch("/api/" + action, {
        method: "POST",
        keepalive: action === "lock",
        headers: { "Content-Type": "application/json", "X-Munim": token },
        body: JSON.stringify(data),
    });
    if (!r.ok) throw Error("SESSION");
    return r.json();
}

export function LocalShop() {
    const [hi, lang] = useState(false),
        [exists, known] = useState(null),
        [shop, show] = useState(null);
    const [kind, choose] = useState("purchase"),
        [draft, review] = useState(null),
        [item, pick] = useState("");
    const [busy, wait] = useState(false),
        [notice, say] = useState(""),
        [question, ask] = useState(""),
        [answer, reply] = useState(null);
    const sequence = useRef(0);
    const t = (en, h) => (hi ? h : en);
    const labels = {
        purchase: t("Receive stock", "माल आया"),
        customer: t("Add customer", "ग्राहक जोड़ें"),
        sale: t("Sale", "बिक्री"),
        repay: t("Collect cash", "वसूली"),
        pay: t("Pay supplier", "सप्लायर भुगतान"),
    };
    const historyLabels = {
        PURCHASE: labels.purchase,
        SALE: labels.sale,
        PAYMENT: labels.repay,
        SUPPLIER_PAY: labels.pay,
    };
    const problems = {
        PASSWORD: t(
            "Use 12+ characters and repeat the same passphrase.",
            "कम से कम 12 अक्षर रखें और दोबारा वही लिखें।",
        ),
        CANNOT_OPEN: t(
            "Could not open this khata. Check the passphrase and file.",
            "खाता नहीं खुला। पासवर्ड और फ़ाइल जाँचें।",
        ),
        SESSION: t("Reopen the private link from the launcher.", "लॉन्चर की निजी लिंक फिर खोलें।"),
        DUPLICATE_NAME: t("Name already used. Include the area.", "नाम पहले से है। इलाका जोड़ें।"),
        CHECK_PAYMENT: t(
            "Check cash and any pending UPI before collecting.",
            "नकद और लंबित यूपीआई जाँचें।",
        ),
        EXPIRED: t("Review again. This preview expired.", "समय समाप्त हुआ। फिर जाँचें।"),
        INVALID_INPUT: t("Check names, units, quantity and prices.", "नाम, इकाई, मात्रा और दाम जाँचें।"),
    };
    function reset() {
        review(null);
        say("");
        reply(null);
        ask("");
        pick("");
    }
    async function run(action, data) {
        const request = ++sequence.current;
        wait(true);
        say("");
        if (action === "lock") {
            show(null);
            reset();
        }
        try {
            const result = await call(action, data);
            if (sequence.current !== request) return;
            if (result.error === "LOCKED") {
                show(null);
                reset();
                return;
            }
            if (result.error) {
                if (action === "confirm") review(null);
                say(
                    problems[result.error] ||
                        t("Check this entry · ", "प्रविष्टि जाँचें · ") +
                            result.error.replaceAll("_", " "),
                );
            } else if (action === "status" || action === "lock") {
                known(result.exists);
                if (result.open) await run("state");
            } else if (action === "unlock" || action === "state") {
                known(true);
                show(result);
            } else if (action === "preview") {
                review(result);
            } else if (action === "cancel") {
                review(null);
            } else if (result.saved) {
                reset();
                await run("state");
                if (sequence.current === request + 1)
                    say(t("Saved in your private khata.", "निजी खाते में सेव हुआ।"));
            }
        } catch {
            show(null);
            reset();
            say(problems.SESSION);
        } finally {
            if (sequence.current === request) wait(false);
        }
    }
    useEffect(() => {
        run("lock");
    }, []);
    useEffect(() => {
        document.documentElement.lang = hi ? "hi" : "en";
    }, [hi]);
    useEffect(() => {
        if (!shop) return;
        const timeout = setTimeout(() => run("lock"), 600000);
        const leave = () => {
            run("lock");
        };
        window.addEventListener("pagehide", leave);
        return () => {
            clearTimeout(timeout);
            window.removeEventListener("pagehide", leave);
        };
    }, [shop]);
    const vendor = kind === "purchase" || kind === "pay";
    const parties = shop && (vendor ? shop.suppliers : shop.customers);
    const existing = shop?.items.find((p) => p.name === item);
    const money = (name, label, required = false) => (
        <label>
            {label} (₹)
            <input
                name={name}
                required={required}
                inputMode="decimal"
                placeholder="0.00"
                pattern="[0-9]+([.][0-9]{1,2})?"
            />
        </label>
    );
    const options = (rows) =>
        rows.map((p) => (
            <option key={p.name} value={p.name}>
                {p.name}
            </option>
        ));
    const onlySelect = (name, rows) => (
        <select required name={name} defaultValue="">
            <option value="" disabled>
                {t("Choose…", "चुनें…")}
            </option>
            {options(rows)}
        </select>
    );
    const status = notice && (
        <p className="localNotice" role="status">
            {notice}
        </p>
    );
    const fields = {
        party: vendor ? t("Supplier", "सप्लायर") : t("Customer", "ग्राहक"),
        item: t("Item", "सामान"),
        quantity: t("Quantity", "मात्रा"),
        rate: t("Unit cost", "खरीद दाम"),
        sell: t("Selling price", "बिक्री दाम"),
        threshold: t("Low stock at", "चेतावनी सीमा"),
        bill: t("Bill", "बिल"),
        amount: t("Cash", "नकद"),
        upi: t("UPI pending", "यूपीआई लंबित"),
        due: t("New balance", "नया बकाया"),
    };
    function list(Icon, title, rows, render) {
        return (
            <section className="localCard">
                <h2>
                    <Icon size={19} />
                    {title}
                </h2>
                {!rows.length && <p>{t("No entries yet", "अभी कोई एंट्री नहीं")}</p>}
                {rows.map((r, i) => (
                    <div className="localRow" key={i}>
                        {render(r)}
                    </div>
                ))}
            </section>
        );
    }
    return (
        <Context.Provider value={{ t, hi }}>
            <div className="local">
                <div className="localHead">
                    <Store />
                    <b>MunimJi</b>
                    <small>{t("Private khata", "निजी खाता")}</small>
                    <button className="secondary" onClick={() => lang(!hi)}>
                        {hi ? "English" : "हिंदी"}
                    </button>
                    {shop && (
                        <button className="primary" onClick={() => run("lock")}>
                            <LockKeyhole size={16} />
                            {t("Lock", "लॉक")}
                        </button>
                    )}
                </div>
                {!shop ? (
                    <section className="localCard unlock">
                        <LockKeyhole size={30} />
                        <h1>
                            {exists
                                ? t("Unlock your khata", "खाता खोलें")
                                : t("Your private khata", "आपका निजी खाता")}
                        </h1>
                        <p>
                            {t(
                                "Encrypted on this laptop. No cloud account or password recovery.",
                                "इस लैपटॉप पर एन्क्रिप्टेड। क्लाउड खाता या पासवर्ड रिकवरी नहीं है।",
                            )}
                        </p>
                        {exists !== null && (
                            <form
                                autoComplete="off"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    const form = e.currentTarget;
                                    run("unlock", Object.fromEntries(new FormData(form)));
                                    form.reset();
                                }}
                            >
                                <label>
                                    {t("Passphrase · 12+ characters", "पासवर्ड · 12 या अधिक अक्षर")}
                                    <input name="key" type="password" minLength={12} required />
                                </label>
                                {!exists && (
                                    <label>
                                        {t("Repeat passphrase", "पासवर्ड फिर लिखें")}
                                        <input name="repeat" type="password" required />
                                    </label>
                                )}
                                <button className="primary" disabled={busy}>
                                    {exists ? t("Unlock", "खोलें") : t("Create khata", "खाता बनाएँ")}
                                </button>
                            </form>
                        )}
                        {status}
                    </section>
                ) : (
                    <>
                        <div className="localIntro">
                            <h1>{t("Shop counter", "दुकान का हिसाब")}</h1>
                            <span>
                                {t(
                                    "On this computer · Locks after 10 min without a ledger refresh",
                                    "इसी कंप्यूटर पर · 10 मिनट तक खाता रीफ़्रेश न होने पर लॉक",
                                )}
                            </span>
                        </div>
                        <div className="localGrid">
                            <section className="localCard">
                                {!draft ? (
                                    <>
                                        <div className="localTabs">
                                            {Object.entries(labels).map(([k, v]) => (
                                                <button
                                                    key={k}
                                                    aria-pressed={k === kind}
                                                    disabled={busy}
                                                    onClick={() => {
                                                        reset();
                                                        choose(k);
                                                    }}
                                                >
                                                    {v}
                                                </button>
                                            ))}
                                        </div>
                                        <form
                                            key={kind}
                                            autoComplete="off"
                                            onSubmit={(e) => {
                                                e.preventDefault();
                                                run("preview", {
                                                    kind,
                                                    ...Object.fromEntries(new FormData(e.currentTarget)),
                                                });
                                            }}
                                        >
                                            <label>
                                                {fields.party}
                                                {kind === "purchase" || kind === "customer" ? (
                                                    <>
                                                        <input
                                                            name="party"
                                                            required
                                                            maxLength={80}
                                                            list="parties"
                                                            placeholder={
                                                                vendor ? "Shyam Traders" : "Ramesh Kumar"
                                                            }
                                                        />
                                                        <datalist id="parties">
                                                            {options(parties)}
                                                        </datalist>
                                                    </>
                                                ) : (
                                                    onlySelect("party", parties)
                                                )}
                                            </label>
                                            {(kind === "purchase" || kind === "sale") && (
                                                <>
                                                    <label>
                                                        {fields.item}
                                                        {kind === "sale" ? (
                                                            onlySelect("item", shop.items)
                                                        ) : (
                                                            <>
                                                                <input
                                                                    name="item"
                                                                    list="items"
                                                                    required
                                                                    maxLength={80}
                                                                    placeholder="Aata"
                                                                    value={item}
                                                                    onChange={(e) =>
                                                                        pick(e.target.value)
                                                                    }
                                                                />
                                                                <datalist id="items">
                                                                    {options(shop.items)}
                                                                </datalist>
                                                            </>
                                                        )}
                                                    </label>
                                                    {kind === "purchase" && !existing && (
                                                        <label>
                                                            {t("Price per", "दाम प्रति")}
                                                            <select name="basis">
                                                                <option value="KILO">kg</option>
                                                                <option value="LITRE">litre</option>
                                                                <option value="PIECE">piece</option>
                                                            </select>
                                                        </label>
                                                    )}
                                                    <label>
                                                        {fields.quantity}
                                                        <input
                                                            required
                                                            name="quantity"
                                                            placeholder="10 kg, 500 g, 2 litre, 4 piece"
                                                        />
                                                    </label>
                                                </>
                                            )}
                                            {kind === "purchase" && (
                                                <>
                                                    {money("rate", fields.rate, true)}
                                                    {!existing && (
                                                        <>
                                                            {money("sell", fields.sell, true)}
                                                            <label>
                                                                {fields.threshold}
                                                                <input
                                                                    name="threshold"
                                                                    placeholder="5 kg"
                                                                />
                                                            </label>
                                                        </>
                                                    )}
                                                </>
                                            )}
                                            {kind !== "customer" &&
                                                money(
                                                    "amount",
                                                    fields.amount,
                                                    kind === "repay" || kind === "pay",
                                                )}
                                            {kind === "sale" && money("upi", fields.upi)}
                                            <p>
                                                {kind === "sale"
                                                    ? t(
                                                          "Add a customer and stock first. Pending UPI stays unpaid.",
                                                          "पहले ग्राहक और स्टॉक जोड़ें। लंबित यूपीआई बकाया रहेगा।",
                                                      )
                                                    : t(
                                                          "Check the details before saving.",
                                                          "सेव करने से पहले जाँचें।",
                                                      )}
                                            </p>
                                            <button disabled={busy} className="primary">
                                                {t("Review entry", "एंट्री जाँचें")}
                                            </button>
                                        </form>
                                    </>
                                ) : (
                                    <>
                                        <h2>{labels[draft.kind]}</h2>
                                        {Object.entries(fields).map(
                                            ([key, label]) =>
                                                draft[key] && (
                                                    <div key={key} className="localRow">
                                                        <span>{label}</span>
                                                        <b>
                                                            {[
                                                                "bill",
                                                                "amount",
                                                                "upi",
                                                                "due",
                                                                "sell",
                                                                "rate",
                                                            ].includes(key)
                                                                ? "₹"
                                                                : ""}
                                                            {draft[key]}
                                                        </b>
                                                    </div>
                                                ),
                                        )}
                                        <p>
                                            {t(
                                                "Confirm within 30 seconds or cancel.",
                                                "30 सेकंड में पुष्टि करें या रद्द करें।",
                                            )}
                                        </p>
                                        <div className="talkBar">
                                            <button
                                                className="secondary"
                                                disabled={busy}
                                                onClick={() => run("cancel")}
                                            >
                                                {t("Cancel", "रद्द करें")}
                                            </button>
                                            <button
                                                className="primary"
                                                disabled={busy}
                                                onClick={() =>
                                                    run("confirm", { id: draft.id, hash: draft.hash })
                                                }
                                            >
                                                {t("Confirm & save", "पुष्टि और सेव")}
                                            </button>
                                        </div>
                                    </>
                                )}
                                {status}
                            </section>
                            <section className="localCard">
                                <h2>
                                    <Mic size={19} />
                                    {t("Ask MunimJi", "मुनीमजी से पूछें")}
                                </h2>
                                <p>
                                    {t(
                                        "Stock and customer questions only. Voice cannot save entries.",
                                        "स्टॉक और ग्राहक की जानकारी। आवाज़ से एंट्री सेव नहीं होती।",
                                    )}
                                </p>
                                <Talk
                                    key={
                                        question +
                                        ":" +
                                        shop.history.length +
                                        ":" +
                                        shop.customers.length
                                    }
                                    resolve={(q, previous) => shopAnswer(shop, q, previous)}
                                    onBegin={() => reply(null)}
                                />
                                <form
                                    autoComplete="off"
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        reply(shopAnswer(shop, question));
                                    }}
                                >
                                    <input
                                        aria-label="Question"
                                        placeholder={t("Aata kitna bacha hai?", "आटा कितना बचा है?")}
                                        value={question}
                                        required
                                        maxLength={120}
                                        onChange={(e) => {
                                            ask(e.target.value);
                                            reply(null);
                                        }}
                                    />
                                    <button className="secondary">{t("Ask", "पूछें")}</button>
                                </form>
                                {answer && <p role="status">{hi ? answer.hi : answer.en}</p>}
                                {answer?.options?.map((o) => (
                                    <button
                                        className="secondary"
                                        key={o.label}
                                        onClick={() => reply(o.answer)}
                                    >
                                        {o.label}
                                    </button>
                                ))}
                            </section>
                        </div>
                        <div className="localGrid data">
                            {list(Package, t("Stock", "स्टॉक"), shop.items, (p) => (
                                <>
                                    <span>
                                        {p.name}
                                        <small>
                                            ₹{p.sell} / {p.basis.toLowerCase()}
                                        </small>
                                    </span>
                                    <b>
                                        {p.remaining}
                                        {p.low && (
                                            <small className="lowFlag">
                                                {t("Low stock", "कम स्टॉक")}
                                            </small>
                                        )}
                                    </b>
                                </>
                            ))}
                            {list(Users, t("Customer dues", "ग्राहक बकाया"), shop.customers, (p) => (
                                <>
                                    <span>
                                        {p.name}
                                        {p.pending !== "0.00" && (
                                            <small>
                                                {fields.upi} ₹{p.pending}
                                            </small>
                                        )}
                                    </span>
                                    <b>₹{p.due}</b>
                                </>
                            ))}
                            {list(Truck, t("Supplier dues", "सप्लायर बकाया"), shop.suppliers, (p) => (
                                <>
                                    <span>{p.name}</span>
                                    <b>₹{p.due}</b>
                                </>
                            ))}
                        </div>
                        {list(History, t("Recent entries", "हाल की एंट्री"), shop.history, (p) => (
                            <>
                                <span>
                                    {p.party} · {historyLabels[p.kind] || p.kind} {p.item}
                                    <small>{new Date(p.time).toLocaleString("en-IN")}</small>
                                </span>
                                <b>
                                    {p.bill !== "0.00" && fields.bill + " ₹" + p.bill}
                                    <small>
                                        {fields.amount} ₹{p.amount}
                                        {p.upi !== "0.00" && " · " + fields.upi + " ₹" + p.upi}
                                    </small>
                                </b>
                            </>
                        ))}
                    </>
                )}
            </div>
        </Context.Provider>
    );
}
