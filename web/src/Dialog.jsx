import { useEffect, useState, useRef } from "react";
import {
    Users,
    Package,
    Search,
    Languages,
    CalendarDays,
    ArrowRight,
    Wallet,
    TriangleAlert,
    X,
    Eye,
    AudioLines,
} from "lucide-react";
import { customers, suppliers, stock, entries, examples, sample, drafts, periods } from "./fixtures.js";
import { Ask } from "./Ask.jsx";
import { ProductArt } from "./Art.jsx";
import { useShop, types, modes, Transactions, Empty, Person, Option } from "./Shared.jsx";
export function Dialog({ data }) {
    const { hi, t, show, go, language } = useShop();
    const { kind, person, vendor, row, item, type } = data;
    const [idx, setIdx] = useState(data.index || 0),
        [q, setQ] = useState(""),
        [review, setReview] = useState(false);
    const ref = useRef();
    useEffect(() => {
        const el = ref.current;
        el.showModal();
        el.querySelector("input")?.focus();
        return () => el.close();
    }, []);
    const close = () => show(null);
    const fields = (arr) => (
        <dl>
            {arr.map(([key, val]) => (
                <div key={key}>
                    <dt>{key}</dt>
                    <dd>{val}</dd>
                </div>
            ))}
        </dl>
    );
    const next = (name, act) => (
        <button className="primary full" onClick={act}>
            {name}
            <ArrowRight size={17} />
        </button>
    );
    const end = () => next(t("Finish preview", "डेमो समाप्त करें"), close);
    let title, body;
    if (kind === "language") {
        title = t("Language", "भाषा");
        body = ["English", "हिंदी"].map((s, i) => (
            <Option
                key={s}
                icon={Languages}
                active={!!i === hi}
                title={s}
                act={() => {
                    language(!!i);
                    close();
                }}
            />
        ));
    } else if (kind === "shop") {
        title = t("Shop profile", "दुकान प्रोफ़ाइल");
        body = (
            <>
                {fields([
                    [t("Shop", "दुकान"), "Sharma Kirana"],
                    [t("Owner", "मालिक"), "Aman Sharma"],
                    [t("Location", "पता"), "Jaipur, Rajasthan"],
                    [t("Plan", "प्लान"), t("Pro preview", "प्रो डेमो")],
                ])}
                {next(t("Open settings", "सेटिंग्स देखें"), () => go("settings"))}
            </>
        );
    } else if (kind === "alerts") {
        title = t("Notifications", "सूचनाएँ");
        body = (
            <>
                <Option
                    icon={TriangleAlert}
                    title={t("4 items need restocking", "4 चीज़ों का स्टॉक कम है")}
                    act={() => go("inventory", "low")}
                />
                <Option
                    icon={Wallet}
                    title={t("₹450 UPI pending", "₹450 यूपीआई लंबित")}
                    note="Mohan Lal"
                    act={() => show({ kind: "receipt", row: entries[4] })}
                />
            </>
        );
    } else if (kind === "period") {
        title = t("View sales report", "बिक्री रिपोर्ट देखें");
        body = periods.map((p, i) => (
            <Option
                icon={CalendarDays}
                key={i}
                title={p[hi ? 1 : 0]}
                note={p[2]}
                act={() => go("reports", String(i))}
            />
        ));
    } else if (kind === "search") {
        title = t("Search shop", "दुकान में खोजें");
        const list = [...customers, ...suppliers, ...stock, ...entries].filter((a) =>
            a.join(" ").toLowerCase().includes(q.toLowerCase().trim()),
        );
        body = (
            <>
                <label className="field">
                    <Search size={18} />
                    <input
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        autoComplete="off"
                        aria-label={t("Search", "खोजें")}
                        placeholder={t("Search by name, item or amount", "नाम, सामान या रकम खोजें")}
                    />
                </label>
                {!list.length ? (
                    <Empty />
                ) : (
                    list.map((a, i) =>
                        entries.includes(a) ? (
                            <Transactions key={i} rows={[a]} />
                        ) : stock.includes(a) ? (
                            <Option
                                key={i}
                                icon={Package}
                                title={a[hi ? 1 : 0]}
                                note={a[3]}
                                act={() => show({ kind: "product", item: a })}
                            />
                        ) : (
                            <Person key={i} person={a} vendor={suppliers.includes(a)} />
                        ),
                    )
                )}
            </>
        );
    } else if (kind === "new") {
        title = t("New entry", "नई एंट्री");
        body = Object.entries(types).map(([id, a], i) => (
            <Option
                key={id}
                icon={a[2]}
                title={a[hi ? 1 : 0]}
                note={t(
                    ["Bill a customer", "Collect udhaar", "Receive stock", "Pay a supplier"][i],
                    ["बिल बनाएँ", "उधार वसूलें", "माल आया", "सप्लायर को दें"][i],
                )}
                act={() => show({ kind: "draft", type: id })}
            />
        ));
    } else if (kind === "draft") {
        const list = drafts[type],
            d = list[idx],
            money = type === "repayment" || type === "paid";
        title = review ? t("Review entry", "एंट्री जाँचें") : types[type][hi ? 1 : 0];
        const display = d[hi ? 2 : 1];
        const party = d[0] === "Walk-in customer" ? t(d[0], "नकद ग्राहक") : d[0];
        body = (
            <>
                {!review && (
                    <label className="select">
                        {t("Choose a sample", "उदाहरण चुनें")}
                        <select value={idx} onChange={(e) => setIdx(+e.target.value)}>
                            {list.map((r, i) => (
                                <option key={i} value={i}>
                                    {money ? r[0] : r[hi ? 2 : 1]} · {r[3]}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <div className="bill">
                    <strong>{d[3]}</strong>
                    <span>
                        {party} · {display}
                    </span>
                </div>
                {fields(
                    money
                        ? [
                              [t("Previous balance", "पहले बकाया"), d[4]],
                              [t("Balance after", "बाद में बकाया"), d[5]],
                          ]
                        : [
                              [
                                  type === "sale"
                                      ? t("Cash received", "नकद मिला")
                                      : t("Cash paid", "नकद दिया"),
                                  d[4],
                              ],
                              [t("New credit", "नया उधार"), d[5]],
                              ...(d[6] !== "₹0" ? [[t("UPI pending", "यूपीआई लंबित"), d[6]]] : []),
                              [t("Total due after", "कुल बकाया"), d[7]],
                              [t("Stock after", "बचा स्टॉक"), d[8]],
                          ],
                )}
                {review ? (
                    <>
                        <p className="notice">
                            {t(
                                "Preview complete. No entry has been saved.",
                                "डेमो पूरा हुआ। कोई एंट्री सेव नहीं हुई।",
                            )}
                        </p>
                        {end()}
                    </>
                ) : (
                    next(t("Review entry", "एंट्री जाँचें"), () => setReview(true))
                )}
                <button className="back" onClick={review ? () => setReview(false) : close}>
                    {review ? t("Go back", "वापस") : t("Cancel", "रद्द करें")}
                </button>
            </>
        );
    } else if (kind === "voice") {
        title = t("Ask MunimJi", "मुनीमजी से पूछें");
        function run(r) {
            const answer = sample(r[0]);
            if (answer.type === "choose" || answer.type === "cancel") show({ kind: answer.type });
            else if (answer.chooseParty) show({ kind: "choose", sale: true });
            else if (answer.type === "stock") show({ kind: "product", item: stock[1] });
            else show({ kind: "draft", type: answer.type, index: answer.index });
        }
        body = (
            <>
                <Ask />
                {examples.map((r, i) => (
                    <Option key={i} icon={AudioLines} title={r[hi ? 1 : 0]} act={() => run(r)} />
                ))}
            </>
        );
    } else if (kind === "cancel") {
        title = t("Cancelled", "रद्द किया");
        body = (
            <p>
                {t(
                    "Nothing changed. You can start again.",
                    "कोई बदलाव नहीं हुआ। फिर से शुरू कर सकते हैं।",
                )}
            </p>
        );
    } else if (kind === "oils") {
        title = t("Which oil?", "कौन सा तेल?");
        body = stock
            .filter((item) => data.options.includes(item[0]))
            .map((item) => (
                <Option
                    key={item[0]}
                    icon={Package}
                    title={item[hi ? 1 : 0]}
                    note={item[3].endsWith(" L") ? t("Litres", "लीटर") : t("Bottles", "बोतलें")}
                    act={() => show({ kind: "product", item })}
                />
            ));
    } else if (kind === "choose") {
        title = t("Which Ramesh?", "कौन से रमेश?");
        body = customers
            .filter((p) => p[0].startsWith("Ramesh"))
            .map((p, i) =>
                data.sale ? (
                    <Option
                        key={p[0]}
                        icon={Users}
                        title={p[0]}
                        note={p[2]}
                        act={() => show({ kind: "draft", type: "sale", index: i === 0 ? 1 : 4 })}
                    />
                ) : (
                    <Option
                        key={p[0]}
                        icon={Users}
                        title={p[0]}
                        note={p[2]}
                        act={() => show({ kind: "person", person: p })}
                    />
                ),
            );
    } else if (kind === "person") {
        title = person[0];
        const history = entries.filter((r) => r[0] === person[0]);
        body = (
            <>
                <div className="bill">
                    <strong>{person[3]}</strong>
                    <span>
                        {vendor ? t("To pay", "देना है") : t("To collect", "लेना है")} · {person[2]}
                    </span>
                </div>
                <Transactions rows={history} />
                {next(
                    vendor
                        ? t("Preview payment out", "भुगतान देखें")
                        : t("Preview collection", "वसूली देखें"),
                    () =>
                        show({
                            kind: "draft",
                            type: vendor ? "paid" : "repayment",
                            index: (vendor ? suppliers : customers).indexOf(person),
                        }),
                )}
            </>
        );
    } else if (kind === "receipt") {
        title = types[row[1]][hi ? 1 : 0];
        body = (
            <>
                <div className="bill">
                    <strong>{row[2]}</strong>
                    <span>{row[0] === "Walk-in customer" ? t(row[0], "नकद ग्राहक") : row[0]}</span>
                </div>
                {fields([
                    [t("Time", "समय"), row[3]],
                    [t("Payment", "भुगतान"), t(row[4], modes[row[4]])],
                    [t("Details", "विवरण"), row[hi ? 6 : 5]],
                ])}
                {row[4] === "UPI pending" && (
                    <p className="notice">
                        {t("Unverified UPI is still outstanding.", "पुष्टि तक यूपीआई का पैसा बकाया है।")}
                    </p>
                )}
                {end()}
            </>
        );
    } else if (kind === "product") {
        title = item[hi ? 1 : 0];
        body = (
            <>
                <div className="bill">
                    <ProductArt kind={item[2]} />
                    <strong>{item[3]}</strong>
                    <span>{item[6] ? t("Low stock", "कम स्टॉक") : t("In stock", "उपलब्ध")}</span>
                </div>
                {fields([
                    [t("Reorder level", "स्टॉक सीमा"), item[4]],
                    [t("Selling price", "बिक्री मूल्य"), item[5] + " / " + item[3].split(" ")[1]],
                ])}
                {item[6] || item === stock[7]
                    ? next(t("Preview purchase", "खरीद देखें"), () =>
                          show({
                              kind: "draft",
                              type: "purchase",
                              index: item[6] ? stock.indexOf(item) + 1 : 0,
                          }),
                      )
                    : end()}
            </>
        );
    }
    return (
        <dialog
            ref={ref}
            onCancel={close}
            onClick={(e) => {
                if (e.target === ref.current) close();
            }}
            aria-labelledby="dialogTitle"
        >
            <div className="dialogBody">
                <div className="dialogHead">
                    <h2 id="dialogTitle">{title}</h2>
                    <button className="icon" aria-label={t("Close", "बंद करें")} onClick={close}>
                        <X size={21} />
                    </button>
                </div>
                <div className="content">{body}</div>
                <div className="hint">
                    <Eye size={16} />
                    {t("UI preview · No changes will be saved", "डेमो · बदलाव सेव नहीं होंगे")}
                </div>
            </div>
        </dialog>
    );
}
