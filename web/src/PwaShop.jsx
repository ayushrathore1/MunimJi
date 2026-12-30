import { useEffect, useState } from "react";
import {
    LayoutDashboard,
    ArrowLeftRight,
    BookOpen,
    Truck,
    Package,
    ChartNoAxesCombined,
    Settings,
    Mic,
    Plus,
    Download,
    Wifi,
    WifiOff,
    IndianRupee,
    Store,
    Menu,
    X,
    RotateCcw,
    TriangleAlert,
    Wallet,
    ShoppingBag,
    NotebookText,
    Boxes,
    Languages,
    ShieldCheck,
} from "lucide-react";
import {
    loadShopState,
    saveProfile,
    seedSampleKirana,
    commitCustomer,
    updateCustomer,
    updateSupplier,
    commitProduct,
    commitTransaction,
    prepareDraft,
    reverseTransaction,
    computeMetrics,
    computePeriodMetrics,
    exportBackup,
    restoreBackup,
    clearShopData,
    requestPersistentStorage,
} from "./storage.js";
import { formatPaise, formatBaseQty, rupeesToPaise, baseQuantity, previewSale, previewRepayment, proportional, UNIT_BASIS } from "./pwaLedger.js";
import { VoiceAssistant } from "./VoiceAssistant.jsx";
import "./pwa.css";

const NAV = [
    ["home", "Dashboard", "डैशबोर्ड", LayoutDashboard],
    ["transactions", "Transactions", "लेन-देन", ArrowLeftRight],
    ["customers", "Customer khata", "ग्राहक खाता", BookOpen],
    ["suppliers", "Suppliers", "सप्लायर", Truck],
    ["inventory", "Inventory", "स्टॉक", Package],
    ["reports", "Reports", "रिपोर्ट", ChartNoAxesCombined],
    ["settings", "Settings", "सेटिंग्स", Settings],
];

export function PwaShop() {
    const [state, setState] = useState(null);
    const [page, setPage] = useState("home");
    const [menu, setMenu] = useState(false);
    const [voiceOpen, setVoiceOpen] = useState(false);
    const [online, setOnline] = useState(navigator.onLine);
    const [toast, setToast] = useState(null);
    const [installEvent, setInstallEvent] = useState(null);
    const [hi, setHi] = useState(false);
    const [formModal, setFormModal] = useState(null);
    const [search, setSearch] = useState("");
    const [txFilter, setTxFilter] = useState("ALL");
    const [reportDays, setReportDays] = useState(1);

    const t = (en, h) => (hi ? h : en);

    async function refresh() {
        const next = await loadShopState();
        setState(next);
        if (next.profile?.language) setHi(next.profile.language === "hi");
    }

    function notify(msg, isError = false) {
        setToast({ msg, isError });
        setTimeout(() => setToast(null), 3500);
    }

    useEffect(() => {
        refresh();
        requestPersistentStorage();
        const onOn = () => setOnline(true);
        const onOff = () => setOnline(false);
        const onInstall = (e) => {
            e.preventDefault();
            setInstallEvent(e);
        };
        window.addEventListener("online", onOn);
        window.addEventListener("offline", onOff);
        window.addEventListener("beforeinstallprompt", onInstall);
        return () => {
            window.removeEventListener("online", onOn);
            window.removeEventListener("offline", onOff);
            window.removeEventListener("beforeinstallprompt", onInstall);
        };
    }, []);

    useEffect(() => {
        document.documentElement.lang = hi ? "hi" : "en";
    }, [hi]);

    if (!state) {
        return <div className="pwa-onboard"><div className="pwa-onboard-card"><p>Loading MunimJi…</p></div></div>;
    }

    if (!state.profile) {
        return (
            <Onboarding
                hi={hi}
                setHi={setHi}
                onStart={async (profile, loadSample) => {
                    if (loadSample) {
                        await seedSampleKirana(profile);
                    } else {
                        await saveProfile({ ...profile, mode: "real" });
                    }
                    await refresh();
                }}
            />
        );
    }

    const metrics = computeMetrics(state);
    const lowStockCount = metrics.lowStock.length;

    async function toggleLanguage() {
        const nextHi = !hi;
        setHi(nextHi);
        await saveProfile({ ...state.profile, language: nextHi ? "hi" : "en" });
        await refresh();
    }

    async function requestReversal(row) {
        const prompt = [
            t("Owner approval • Reverse this entry?", "मालिक की पुष्टि • यह एंट्री रद्द करें?"),
            row.partyName + " · " + row.type + " · " + new Date(row.createdAtMillis).toLocaleString("en-IN"),
            t("Sale ", "बिक्री ") + formatPaise(row.salesPaise) + t(" · Cash ", " · नकद ") + formatPaise(row.cashPaise),
            t("Pending UPI ", "लंबित यूपीआई ") + formatPaise(row.pendingUpiPaise),
            ...(row.items || []).map(line => line.productName),
        ].join("\n");
        if (!window.confirm(prompt)) return;
        try {
            const reversed = await reverseTransaction(row.id, {confirmed:true, txId:row.id});
            await refresh();
            if (!reversed) throw new Error("STALE_PREVIEW");
            notify(t("Transaction reversed & audit logged.", "एंट्री रद्द की गई और ऑडिट लॉग सेव हुआ।"));
        } catch {
            notify(t("Could not reverse. Check later payments and refresh.", "रद्द नहीं हुआ। बाद के भुगतान जाँचें और रीफ़्रेश करें।"), true);
        }
    }

    async function handleExport() {
        const json = await exportBackup();
        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `munimji-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        notify(t("Backup downloaded.", "बैकअप डाउनलोड हो गया।"));
    }

    async function handleInstall() {
        if (!installEvent) return;
        installEvent.prompt();
        await installEvent.userChoice;
        setInstallEvent(null);
    }

    return (
        <div className={"shell " + (hi ? "hindi" : "")}>
            {menu && <button className="overlay" onClick={() => setMenu(false)} aria-label="Close menu" />}
            <aside className={menu ? "open" : ""}>
                <div className="brand">
                    <span className="brandIcon">
                        <IndianRupee size={22} strokeWidth={2.6} />
                    </span>
                    Munim<span>Ji</span>
                    {menu && (
                        <button className="mobile icon close" onClick={() => setMenu(false)} aria-label="Close">
                            <X />
                        </button>
                    )}
                </div>
                <div className="shopSelect">
                    <span className="tile pale">
                        <Store />
                    </span>
                    <span>
                        {state.profile.name}
                        <small>{state.profile.location || state.profile.ownerName}</small>
                    </span>
                </div>
                <div className="navLabel">{t("Menu", "मेन्यू")}</div>
                <nav>
                    {NAV.map(([id, en, h, Icon]) => (
                        <button
                            key={id}
                            className={"link " + (page === id ? "selected" : "")}
                            onClick={() => {
                                setPage(id);
                                setMenu(false);
                            }}
                        >
                            <Icon />
                            {t(en, h)}
                        </button>
                    ))}
                </nav>
                <div className="sideBottom">
                    <div className="demo">
                        <span>
                            {online ? <Wifi size={16} /> : <WifiOff size={16} />}
                            {online ? t("Online · Local DB", "ऑनलाइन · लोकल डेटा") : t("Offline Mode", "ऑफ़लाइन मोड")}
                        </span>
                        <small>
                            {state.profile.mode === "sample"
                                ? t("Sample kirana loaded. All edits persist locally.", "नमूना डेटा लोड है। बदलाव सेव होते हैं।")
                                : t("Saved locally in this browser. Zero server cost.", "इस डिवाइस पर सेव। शून्य सर्वर खर्च।")}
                        </small>
                    </div>
                </div>
            </aside>

            <div className="workspace">
                <header>
                    <button className="mobile icon" onClick={() => setMenu(true)} aria-label="Menu">
                        <Menu />
                    </button>
                    <b className="mobile mini">
                        Munim<span>Ji</span>
                    </b>
                    <span className={"pwa-badge " + (online ? "" : "offline")}>
                        {online ? <Wifi size={14} /> : <WifiOff size={14} />}
                        {online ? t("Saved on device", "डिवाइस पर सुरक्षित") : t("Offline · Works", "ऑफ़लाइन · चालू")}
                    </span>
                    <div style={{ flex: 1 }} />
                    {installEvent && (
                        <button className="pwa-pill-btn" onClick={handleInstall}>
                            <Download size={14} /> {t("Install App", "ऐप इंस्टॉल करें")}
                        </button>
                    )}
                    <button className="lang" onClick={toggleLanguage}>
                        <Languages size={18} />
                        {hi ? "हिंदी" : "English"}
                    </button>
                </header>

                <main data-page={page}>
                    {toast && <div className={"pwa-toast " + (toast.isError ? "err" : "")}>{toast.msg}</div>}

                    {page === "home" && (
                        <>
                            <section className="hero" style={{ gridTemplateColumns: "1fr", padding: 24 }}>
                                <div className="welcome">
                                    <div className="date">
                                        {new Date().toLocaleDateString(hi ? "hi-IN" : "en-IN", {
                                            weekday: "long",
                                            day: "numeric",
                                            month: "long",
                                            year: "numeric",
                                        })}
                                    </div>
                                    <h1>
                                        {t("Namaste", "नमस्ते")}, {state.profile.ownerName}!
                                    </h1>
                                    <div className="actions">
                                        <button className="primary" onClick={() => setVoiceOpen(true)}>
                                            <Mic /> {t("Ask MunimJi (Voice)", "बोलकर हिसाब लिखें")}
                                        </button>
                                        <button className="secondary" onClick={() => setFormModal({ kind: "sale" })}>
                                            <Plus /> {t("New sale", "नई बिक्री")}
                                        </button>
                                        <button className="secondary" onClick={() => setFormModal({ kind: "repay" })}>
                                            <Wallet /> {t("Collect udhaar", "वसूली")}
                                        </button>
                                    </div>
                                </div>
                            </section>

                            <section className="metrics">
                                <div className="metric panel green">
                                    <div><span className="tile"><ShoppingBag /></span>{t("Today's sales", "आज की बिक्री")}</div>
                                    <strong>{formatPaise(metrics.salesToday)}</strong>
                                    <small>{t("Calculated from real bills", "असली बिल से")}</small>
                                </div>
                                <div className="metric panel blue">
                                    <div><span className="tile"><Wallet /></span>{t("Cash received today", "आज नकद मिला")}</div>
                                    <strong>{formatPaise(metrics.cashToday)}</strong>
                                    <small>{t("Repayments", "वसूली")}: {formatPaise(metrics.repaymentsToday)}</small>
                                </div>
                                <div className="metric panel orange">
                                    <div><span className="tile"><NotebookText /></span>{t("Total customer udhaar", "कुल ग्राहक बकाया")}</div>
                                    <strong>{formatPaise(metrics.udhaarTotal)}</strong>
                                    <small>{metrics.pendingUpiTotal > 0 ? `${t("UPI pending", "यूपीआई लंबित")}: ${formatPaise(metrics.pendingUpiTotal)}` : t("0 pending UPI", "कोई यूपीआई लंबित नहीं")}</small>
                                </div>
                                <div className="metric panel purple">
                                    <div><span className="tile"><Boxes /></span>{t("Low stock", "कम स्टॉक")}</div>
                                    <strong>{lowStockCount} <em>{t("items", "वस्तुएँ")}</em></strong>
                                    <small>{t("Supplier due", "सप्लायर बकाया")}: {formatPaise(metrics.supplierDueTotal)}</small>
                                </div>
                            </section>

                            <div className="split">
                                <section className="panel">
                                    <div className="panelTitle">
                                        <h2>{t("Recent transactions", "हाल के लेन-देन")}</h2>
                                        <button className="textBtn" onClick={() => setPage("transactions")}>{t("View all", "सभी देखें")}</button>
                                    </div>
                                    <TxList rows={state.transactions.slice(0, 6)} hi={hi} onReverse={requestReversal} />
                                </section>
                                <section className="panel">
                                    <div className="panelTitle">
                                        <h2>{t("Low stock alerts", "कम स्टॉक चेतावनी")}</h2>
                                        <button className="textBtn" onClick={() => setPage("inventory")}>{t("Inventory", "स्टॉक")}</button>
                                    </div>
                                    {!metrics.lowStock.length ? (
                                        <p className="empty">{t("No low-stock items right now.", "अभी कोई कम स्टॉक सामान नहीं है।")}</p>
                                    ) : (
                                        metrics.lowStock.map((p) => (
                                            <div className="row" key={p.id}>
                                                <TriangleAlert size={18} color="#b54708" />
                                                <span className="desc">{p.name}<small>{t("Reorder at", "सीमा")}: {formatBaseQty(p.threshold, p.basis)}</small></span>
                                                <strong>{formatBaseQty(p.stock, p.basis)}</strong>
                                            </div>
                                        ))
                                    )}
                                </section>
                            </div>
                        </>
                    )}

                    {page === "customers" && (
                        <section className="panel">
                            <div className="titleLine">
                                <h1>{t("Customer khata", "ग्राहक खाता")}</h1>
                                <button className="primary" onClick={() => setFormModal({ kind: "customer" })}><Plus /> {t("Add customer", "नया ग्राहक")}</button>
                            </div>
                            <input
                                className="pwa-search"
                                placeholder={t("Search customers by name, area or phone…", "नाम, इलाका या फ़ोन खोजें…")}
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                style={{ width: "100%", padding: "10px 14px", borderRadius: 12, border: "1px solid #d7e0dc", marginBottom: 12, boxSizing: "border-box" }}
                            />
                            {!state.customers.length ? (
                                <p className="empty">{t("No customers yet. Add one or say 'Naya grahak jodo Ramesh'.", "अभी कोई ग्राहक नहीं है।")}</p>
                            ) : (
                                state.customers
                                    .filter((c) => `${c.name} ${c.locality || ""} ${c.phone || ""} ${c.aliases || ""}`.toLowerCase().includes(search.trim().toLowerCase()))
                                    .map((c) => (
                                        <div className="row" key={c.id}>
                                            <span className="avatar">{c.name.slice(0, 2).toUpperCase()}</span>
                                            <span className="desc">
                                                {c.name}
                                                <small>{c.locality || c.phone || t("Customer", "ग्राहक")}</small>
                                                {c.pendingUpiPaise > 0 && (
                                                    <small style={{ color: "#b54708" }}>{t("UPI pending", "यूपीआई लंबित")}: {formatPaise(c.pendingUpiPaise)}</small>
                                                )}
                                            </span>
                                            <div className="pwa-row-actions">
                                                <strong>{formatPaise(c.balancePaise)}</strong>
                                                <button className="pwa-pill-btn" onClick={() => setFormModal({ kind: "editCustomer", customer: c })}>
                                                    {t("Edit", "बदलें")}
                                                </button>
                                            </div>
                                        </div>
                                    ))
                            )}
                        </section>
                    )}

                    {page === "suppliers" && (
                        <section className="panel">
                            <div className="titleLine">
                                <h1>{t("Suppliers", "सप्लायर")}</h1>
                                <button className="primary" onClick={() => setFormModal({ kind: "purchase" })}><Plus /> {t("Receive stock", "माल आया")}</button>
                            </div>
                            <input
                                className="pwa-search"
                                placeholder={t("Search suppliers…", "सप्लायर खोजें…")}
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                style={{ width: "100%", padding: "10px 14px", borderRadius: 12, border: "1px solid #d7e0dc", marginBottom: 12, boxSizing: "border-box" }}
                            />
                            {!state.suppliers.length ? (
                                <p className="empty">{t("No suppliers yet. Record a stock purchase to add one.", "अभी कोई सप्लायर नहीं है।")}</p>
                            ) : (
                                state.suppliers
                                    .filter((s) => `${s.name} ${s.phone || ""} ${s.aliases || ""}`.toLowerCase().includes(search.trim().toLowerCase()))
                                    .map((s) => (
                                        <div className="row" key={s.id}>
                                            <span className="avatar">{s.name.slice(0, 2).toUpperCase()}</span>
                                            <span className="desc">{s.name}<small>{s.phone || t("Supplier", "सप्लायर")}</small></span>
                                            <div className="pwa-row-actions">
                                                <strong>{formatPaise(s.duePaise)}</strong>
                                                <button className="pwa-pill-btn" onClick={() => setFormModal({ kind: "editSupplier", supplier: s })}>
                                                    {t("Edit", "बदलें")}
                                                </button>
                                                {s.duePaise > 0 && (
                                                    <button className="pwa-pill-btn" onClick={() => setFormModal({ kind: "supplierPay", supplier: s })}>
                                                        {t("Pay", "भुगतान")}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))
                            )}
                        </section>
                    )}

                    {page === "inventory" && (
                        <section className="panel">
                            <div className="titleLine">
                                <h1>{t("Inventory", "स्टॉक")}</h1>
                                <div className="pwa-row-actions">
                                    <button className="secondary" onClick={() => setFormModal({ kind: "purchase" })}><Plus /> {t("Purchase", "खरीद")}</button>
                                    <button className="primary" onClick={() => setFormModal({ kind: "product" })}><Plus /> {t("Add item", "नया सामान")}</button>
                                </div>
                            </div>
                            <input
                                className="pwa-search"
                                placeholder={t("Search inventory…", "सामान खोजें…")}
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                style={{ width: "100%", padding: "10px 14px", borderRadius: 12, border: "1px solid #d7e0dc", marginBottom: 12, boxSizing: "border-box" }}
                            />
                            {!state.products.length ? (
                                <p className="empty">{t("No items yet. Add products to start billing.", "अभी कोई सामान नहीं है।")}</p>
                            ) : (
                                state.products
                                    .filter((p) => `${p.name} ${p.aliases || ""}`.toLowerCase().includes(search.trim().toLowerCase()))
                                    .map((p) => {
                                        const isLow = p.threshold != null && p.stock <= p.threshold;
                                        return (
                                            <div className="row" key={p.id}>
                                                <span className="desc">
                                                    {p.name}
                                                    <small>{formatPaise(p.pricePaise)} / {p.basis.toLowerCase()}{p.packSize ? ` · ${p.packSize}/peti` : ""}</small>
                                                </span>
                                                {isLow && <span className="chip Credit">{t("Low", "कम")}</span>}
                                                <strong>{formatBaseQty(p.stock, p.basis)}</strong>
                                            </div>
                                        );
                                    })
                            )}
                        </section>
                    )}

                    {page === "transactions" && (
                        <section className="panel">
                            <div className="titleLine">
                                <h1>{t("Transactions & Audit Trail", "लेन-देन और ऑडिट")}</h1>
                            </div>
                            <div className="pwa-row-actions" style={{ marginBottom: 12 }}>
                                {["ALL", "SALE", "PAYMENT", "PURCHASE", "SUPPLIER_PAY", "REVERSAL"].map((f) => (
                                    <button
                                        key={f}
                                        className={txFilter === f ? "primary" : "pwa-pill-btn"}
                                        style={txFilter === f ? { padding: "6px 12px", fontSize: 12 } : {}}
                                        onClick={() => setTxFilter(f)}
                                    >
                                        {f}
                                    </button>
                                ))}
                            </div>
                            <TxList
                                rows={state.transactions.filter((r) => txFilter === "ALL" || r.type === txFilter)}
                                hi={hi}
                                onReverse={requestReversal}
                            />
                        </section>
                    )}

                    {page === "reports" && (() => {
                        const period = computePeriodMetrics(state, reportDays);
                        return (
                            <section className="panel report">
                                <div className="titleLine">
                                    <h1>{t("Business Reports", "बिज़नेस रिपोर्ट")}</h1>
                                    <div className="pwa-row-actions">
                                        {[[1, t("Today", "आज")], [7, t("7 Days", "7 दिन")], [30, t("30 Days", "30 दिन")]].map(([d, label]) => (
                                            <button
                                                key={d}
                                                className={reportDays === d ? "primary" : "pwa-pill-btn"}
                                                style={reportDays === d ? { padding: "6px 12px", fontSize: 13 } : {}}
                                                onClick={() => setReportDays(d)}
                                            >
                                                {label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div className="totals">
                                    <div><small>{t("Sales", "बिक्री")}</small><strong>{formatPaise(period.sales)}</strong></div>
                                    <div><small>{t("Cash received", "नकद मिला")}</small><strong>{formatPaise(period.cash)}</strong></div>
                                    <div>
                                        <small>{t("Gross profit", "सकल लाभ")}</small>
                                        <strong>{period.grossProfit == null ? t("Missing cost", "दाम अधूरा") : formatPaise(period.grossProfit)}</strong>
                                    </div>
                                    <div><small>{t("Repayments", "वसूली")}</small><strong>{formatPaise(period.repayments)}</strong></div>
                                    <div><small>{t("Purchases", "खरीद")}</small><strong>{formatPaise(period.purchases)}</strong></div>
                                    <div><small>{t("UPI pending", "यूपीआई लंबित")}</small><strong>{formatPaise(period.pendingUpiInPeriod)}</strong></div>
                                </div>
                                <p className="pwa-muted">
                                    {t(
                                        "Repayments reduce customer udhaar and add cash — they are NEVER counted as sales revenue. Pending UPI stays excluded until provider verification.",
                                        "वसूली सिर्फ़ बकाया घटाती है और नकद बढ़ाती है — यह बिक्री में कभी नहीं जुड़ती। लंबित यूपीआई पुष्टि तक बकाया रहता है।",
                                    )}
                                </p>
                                <h2>{t("Audit Log", "ऑडिट लॉग")} ({state.auditLogs.length})</h2>
                                {state.auditLogs.slice(0, 20).map((log) => (
                                    <div className="row" key={log.id}>
                                        <ShieldCheck size={16} color="#08664f" />
                                        <span className="desc">
                                            {log.action}
                                            <small>{new Date(log.timestampMillis).toLocaleString("en-IN")}</small>
                                        </span>
                                        <span className="pwa-muted">{log.actorRole}</span>
                                    </div>
                                ))}
                            </section>
                        );
                    })()}

                    {page === "settings" && (
                        <section className="panel" style={{ display: "grid", gap: 14 }}>
                            <h1>{t("Settings & Backup", "सेटिंग्स और बैकअप")}</h1>
                            <div className="pwa-row-actions">
                                <button className="primary" onClick={handleExport}>
                                    <Download size={16} /> {t("Export JSON Backup", "बैकअप डाउनलोड करें")}
                                </button>
                                <label className="secondary" style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 14px", borderRadius: 12 }}>
                                    {t("Restore Backup", "बैकअप रिस्टोर करें")}
                                    <input
                                        type="file"
                                        accept="application/json"
                                        style={{ display: "none" }}
                                        onChange={async (e) => {
                                            const file = e.target.files?.[0];
                                            if (!file) return;
                                            try {
                                                const text = await file.text();
                                                if (!confirm(t("Replace all local shop data with this backup?", "इस बैकअप से दुकान का सारा स्थानीय डेटा बदलें?"))) return;
                                                await restoreBackup(text);
                                                await refresh();
                                                notify(t("Backup validated & restored.", "बैकअप सफलतापूर्वक रिस्टोर हुआ।"));
                                            } catch (err) {
                                                notify(t("Invalid backup file: ", "अमान्य बैकअप फ़ाइल: ") + err.message, true);
                                            }
                                            e.target.value = "";
                                        }}
                                    />
                                </label>
                                <button className="secondary" onClick={toggleLanguage}>
                                    <Languages size={16} /> {hi ? "Switch to English" : "हिंदी में बदलें"}
                                </button>
                                {state.profile.mode === "sample" && <button className="pwa-pill-btn" onClick={async () => {
                                    if (!confirm(t("Reset this sample shop?", "नमूना दुकान रीसेट करें?"))) return;
                                    await seedSampleKirana(state.profile);
                                    await refresh();
                                    notify(t("Sample kirana loaded.", "नमूना डेटा लोड हो गया।"));
                                }}>
                                    {t("Load Sample Kirana", "नमूना डेटा लोड करें")}
                                </button>}
                                <button className="pwa-pill-btn danger" onClick={async () => {
                                    if (!confirm(t("Clear all local shop data?", "सभी लोकल डेटा मिटा दें?"))) return;
                                    await clearShopData();
                                    await refresh();
                                }}>
                                    {t("Reset Shop", "दुकान रीसेट")}
                                </button>
                            </div>
                            <p className="pwa-muted">
                                {t(
                                    "All financial data stays persistently on this device via IndexedDB. Zero paid cloud APIs, zero raw audio saved, zero ZIP launchers.",
                                    "सारा डेटा इस डिवाइस में सुरक्षित रहता है। कोई पेड API नहीं, कोई आवाज़ रिकॉर्डिंग सेव नहीं।",
                                )}
                            </p>
                        </section>
                    )}
                </main>
            </div>

            <button className="pwa-fab" onClick={() => setVoiceOpen(true)}>
                <Mic size={20} /> {t("Ask MunimJi", "बोलकर लिखें")}
            </button>

            {voiceOpen && (
                <VoiceAssistant
                    state={state}
                    hi={hi}
                    onClose={() => setVoiceOpen(false)}
                    onSaved={refresh}
                />
            )}

            {formModal && (
                <QuickModal
                    modal={formModal}
                    state={state}
                    hi={hi}
                    onClose={() => setFormModal(null)}
                    onDone={async (msg) => {
                        setFormModal(null);
                        await refresh();
                        if (msg) notify(msg);
                    }}
                />
            )}
        </div>
    );
}

function Onboarding({ hi, setHi, onStart }) {
    const t = (en, h) => (hi ? h : en);
    const [name, setName] = useState("Sharma Kirana");
    const [ownerName, setOwnerName] = useState("Aman Sharma");
    const [location, setLocation] = useState("Jaipur");

    return (
        <div className="pwa-onboard">
            <div className="pwa-onboard-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div className="brand"><span className="brandIcon"><IndianRupee size={20} /></span>Munim<span>Ji</span></div>
                    <button className="pwa-pill-btn" onClick={() => setHi(!hi)}>{hi ? "English" : "हिंदी"}</button>
                </div>
                <h1>{t("Your AI Voice Munim", "आपका AI वॉइस मुनीम")}</h1>
                <p>
                    {t(
                        "Manage sales, customer udhaar, supplier purchases & stock by voice in Hindi or Hinglish — offline-first, directly in your browser. Zero downloads or ZIPs.",
                        "बिक्री, उधार, सप्लायर और स्टॉक अब हिंदी/हिंग्लिश में बोलकर सँभालें — सीधे ब्राउज़र में, बिना किसी ZIP डाउनलोड के।",
                    )}
                </p>
                <label>{t("Shop Name", "दुकान का नाम")}<input value={name} onChange={(e) => setName(e.target.value)} /></label>
                <label>{t("Owner Name", "मालिक का नाम")}<input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} /></label>
                <label>{t("City / Area", "शहर / इलाका")}<input value={location} onChange={(e) => setLocation(e.target.value)} /></label>
                <div className="pwa-onboard-actions">
                    <button
                        className="primary"
                        onClick={() => onStart({ name: name.trim() || "My Shop", ownerName: ownerName.trim() || "Owner", location: location.trim(), language: hi ? "hi" : "en" }, true)}
                    >
                        {t("Start with Sample Kirana (Demo)", "नमूना दुकान से शुरू करें")}
                    </button>
                    <button
                        className="secondary"
                        onClick={() => onStart({ name: name.trim() || "My Shop", ownerName: ownerName.trim() || "Owner", location: location.trim(), language: hi ? "hi" : "en" }, false)}
                    >
                        {t("Start Empty Real Shop", "खाली असली दुकान शुरू करें")}
                    </button>
                </div>
                <p className="pwa-muted" style={{ textAlign: "center" }}>
                    {t("Saved in this browser · Export a backup before clearing site data", "डेटा इसी ब्राउज़र में है। साइट डेटा मिटाने से पहले बैकअप लें।")}
                </p>
            </div>
        </div>
    );
}

function TxList({ rows, hi, onReverse }) {
    const t = (en, h) => (hi ? h : en);
    if (!rows.length) return <p className="empty">{t("No transactions yet.", "अभी कोई लेन-देन नहीं है।")}</p>;
    return (
        <div className="transactions">
            {rows.map((r) => (
                <div className="row" key={r.id}>
                    <span className="desc">
                        {r.partyName} · {r.type}
                        <small>{new Date(r.createdAtMillis).toLocaleString("en-IN")}{r.reversedBy ? " · " + t("Reversed", "रद्द") : ""}</small>
                    </span>
                    {r.upiStatus === "PENDING" && <span className="chip Credit">{t("UPI pending", "यूपीआई लंबित")}</span>}
                    <strong>{formatPaise(r.salesPaise || r.billPaise || r.cashPaise)}</strong>
                    {!r.reversedBy && ["SALE", "PAYMENT"].includes(r.type) && (
                        <button className="pwa-pill-btn" onClick={() => onReverse(r)} title={t("Reverse entry", "रद्द करें")}>
                            <RotateCcw size={14} />
                        </button>
                    )}
                </div>
            ))}
        </div>
    );
}

function QuickModal({ modal, state, hi, onClose, onDone }) {
    const t = (en, h) => (hi ? h : en);
    const [err, setErr] = useState("");
    const [draft, updateDraft] = useState(null);
    const [saving, setSaving] = useState(false);
    const setDraft = value => updateDraft(value ? prepareDraft(value) : null);
    const [saleLines, setSaleLines] = useState(() =>
        state.products.length ? [{ productId: state.products[0].id, quantity: "1 kg" }] : [],
    );
    const [purchaseLines, setPurchaseLines] = useState(() =>
        state.products.length ? [{ productId: state.products[0].id, quantity: "10 kg", rate: "" }] : [],
    );

    async function submit(e) {
        e.preventDefault();
        setErr("");
        const fd = Object.fromEntries(new FormData(e.currentTarget));
        try {
            if (modal.kind === "customer") {
                await commitCustomer({
                    name: fd.name,
                    locality: fd.locality,
                    phone: fd.phone,
                    aliases: fd.aliases,
                    openingPaise: rupeesToPaise(fd.opening || "0") ?? 0,
                });
                onDone(t("Customer added.", "ग्राहक जुड़ गया।"));
            } else if (modal.kind === "editCustomer") {
                await updateCustomer(modal.customer.id, {
                    name: fd.name,
                    locality: fd.locality,
                    phone: fd.phone,
                    aliases: fd.aliases,
                });
                onDone(t("Customer updated.", "ग्राहक अपडेट हुआ।"));
            } else if (modal.kind === "editSupplier") {
                await updateSupplier(modal.supplier.id, {
                    name: fd.name,
                    phone: fd.phone,
                    aliases: fd.aliases,
                });
                onDone(t("Supplier updated.", "सप्लायर अपडेट हुआ।"));
            } else if (modal.kind === "product") {
                const basis = fd.basis;
                const pricePaise = rupeesToPaise(fd.sell);
                const costRate = rupeesToPaise(fd.cost || "0");
                const stockBase = fd.stock ? baseQuantity(fd.stock, { basis, packSize: Number(fd.packSize) || null }) : 0;
                const threshold = fd.threshold ? baseQuantity(fd.threshold, { basis, packSize: Number(fd.packSize) || null }) : null;
                if (!pricePaise || stockBase == null) return setErr(t("Check price and quantity.", "दाम और मात्रा जाँचें।"));
                const valuePaise = stockBase > 0 && costRate > 0 ? proportional(costRate, stockBase, Number(UNIT_BASIS[basis])) : stockBase === 0 ? 0 : null;
                await commitProduct({
                    name: fd.name,
                    aliases: fd.aliases,
                    basis,
                    stock: stockBase,
                    pricePaise,
                    valuePaise,
                    threshold,
                    packSize: fd.packSize ? Number(fd.packSize) : null,
                });
                onDone(t("Item saved.", "सामान सेव हुआ।"));
            } else if (modal.kind === "sale") {
                if (!saleLines.length) return setErr(t("Add at least one item.", "कम से कम एक सामान जोड़ें।"));
                const lines = saleLines.map((l) => ({
                    product: state.products.find((p) => p.id === l.productId),
                    quantity: l.quantity,
                }));
                const customer = fd.customerId ? state.customers.find((c) => c.id === fd.customerId) : null;
                const p = previewSale({
                    lines,
                    cashPaise: rupeesToPaise(fd.cash || "0") ?? 0,
                    upiClaimPaise: rupeesToPaise(fd.upi || "0") ?? 0,
                    customer,
                });
                if (p.error) return setErr(p.error);
                setDraft(p);
            } else if (modal.kind === "repay") {
                const customer = state.customers.find((c) => c.id === fd.customerId);
                const p = previewRepayment({
                    customer,
                    cashPaise: rupeesToPaise(fd.cash || "0") ?? 0,
                    upiClaimPaise: rupeesToPaise(fd.upi || "0") ?? 0,
                });
                if (p.error) return setErr(p.error);
                setDraft(p);
            } else if (modal.kind === "purchase") {
                if (!purchaseLines.length) return setErr(t("Add at least one item.", "कम से कम एक सामान जोड़ें।"));
                let billPaise = 0;
                const items = [];
                for (const l of purchaseLines) {
                    const product = state.products.find((p) => p.id === l.productId);
                    if (!product) return setErr(t("Add the item in Inventory first.", "पहले सामान स्टॉक में जोड़ें।"));
                    const qtyBase = baseQuantity(l.quantity, product);
                    const ratePaise = rupeesToPaise(l.rate);
                    if (!qtyBase || !ratePaise) return setErr(t("Check quantity and cost rate.", "मात्रा और खरीद दाम जाँचें।"));
                    const lineTotal = proportional(ratePaise, qtyBase, Number(UNIT_BASIS[product.basis]));
                    billPaise += lineTotal;
                    items.push({ productId: product.id, productName: product.name, basis: product.basis, quantityBase: qtyBase, ratePaise, totalPaise: lineTotal });
                }
                const paidPaise = rupeesToPaise(fd.paid || "0") ?? 0;
                if (paidPaise > billPaise) return setErr("CHECK_PAYMENT");
                const sup = state.suppliers.find((s) => s.name.toLowerCase() === fd.supplier.trim().toLowerCase());
                setDraft({
                    type: "PURCHASE",
                    supplierId: sup?.id || null,
                    supplierName: sup?.name || fd.supplier.trim(),
                    items,
                    billPaise,
                    paidPaise,
                    dueAfterPaise: (sup?.duePaise || 0) + billPaise - paidPaise,
                });
            } else if (modal.kind === "supplierPay") {
                const paidPaise = rupeesToPaise(fd.paid);
                if (!paidPaise || paidPaise > modal.supplier.duePaise) return setErr("CHECK_PAYMENT");
                setDraft({
                    type: "SUPPLIER_PAY",
                    supplierId: modal.supplier.id,
                    supplierName: modal.supplier.name,
                    paidPaise,
                    dueAfterPaise: modal.supplier.duePaise - paidPaise,
                });
            }
        } catch (ex) {
            setErr(ex.message);
        }
    }

    return (
        <div className="va-backdrop" role="dialog" aria-modal="true">
            <div className="va-sheet" style={{ maxWidth: 460 }}>
                <div className="va-head">
                    <strong>{modal.kind.toUpperCase()}</strong>
                    <button className="icon" onClick={onClose}><X size={19} /></button>
                </div>
                <div style={{ padding: 18 }}>
                    {err && <div className="pwa-toast err">{err}</div>}
                    {draft ? (
                        <div className="va-draft">
                            <dl>
                                {draft.customerName && <div><dt>{t("Customer", "ग्राहक")}</dt><dd>{draft.customerName}</dd></div>}
                                {draft.supplierName && <div><dt>{t("Supplier", "सप्लायर")}</dt><dd>{draft.supplierName}</dd></div>}
                                {(draft.salesPaise > 0 || draft.billPaise > 0) && <div><dt>{t("Bill", "बिल")}</dt><dd>{formatPaise(draft.salesPaise || draft.billPaise)}</dd></div>}
                                {(draft.cashPaise > 0 || draft.paidPaise > 0) && <div><dt>{t("Cash", "नकद")}</dt><dd>{formatPaise(draft.cashPaise || draft.paidPaise)}</dd></div>}
                                {draft.pendingUpiPaise > 0 && <div className="warn-row"><dt>{t("UPI pending", "यूपीआई लंबित")}</dt><dd>{formatPaise(draft.pendingUpiPaise)}</dd></div>}
                                {draft.balanceAfterPaise != null && <div className="total-row"><dt>{t("Balance after", "नया बकाया")}</dt><dd>{formatPaise(draft.balanceAfterPaise)}</dd></div>}
                                {draft.dueAfterPaise != null && <div className="total-row"><dt>{t("Due after", "नया बकाया")}</dt><dd>{formatPaise(draft.dueAfterPaise)}</dd></div>}
                            </dl>
                            <div className="va-draft-actions">
                                <button className="primary" disabled={saving} onClick={async () => {
                                    if (saving) return;
                                    setSaving(true);
                                    try {
                                        await commitTransaction(draft);
                                        onDone(t("Saved securely.", "सुरक्षित सेव हुआ।"));
                                    } catch (error) {
                                        setDraft(null);
                                        setErr(t("Not saved. Refresh and review again. ", "सेव नहीं हुआ। रीफ़्रेश करके फिर जाँचें। ") + error.message);
                                    } finally {
                                        setSaving(false);
                                    }
                                }}>{t("Confirm & Save", "पुष्टि और सेव")}</button>
                                <button className="secondary" disabled={saving} onClick={() => setDraft(null)}>{t("Back", "वापस")}</button>
                            </div>
                        </div>
                    ) : (
                        <form className="pwa-form" onSubmit={submit}>
                            {modal.kind === "customer" && (
                                <>
                                    <label>{t("Name", "नाम")}<input name="name" required /></label>
                                    <label>{t("Aliases (Hindi / Roman)", "अन्य नाम")}<input name="aliases" placeholder="रमेश,ramesh" /></label>
                                    <label>{t("Locality", "इलाका")}<input name="locality" /></label>
                                    <label>{t("Phone", "फ़ोन")}<input name="phone" /></label>
                                    <label>{t("Opening udhaar (₹)", "पुराना बकाया (₹)")}<input name="opening" defaultValue="0" /></label>
                                </>
                            )}
                            {modal.kind === "editCustomer" && (
                                <>
                                    <label>{t("Name", "नाम")}<input name="name" required defaultValue={modal.customer.name} /></label>
                                    <label>{t("Aliases (Hindi / Roman)", "अन्य नाम")}<input name="aliases" defaultValue={modal.customer.aliases || ""} /></label>
                                    <label>{t("Locality", "इलाका")}<input name="locality" defaultValue={modal.customer.locality || ""} /></label>
                                    <label>{t("Phone", "फ़ोन")}<input name="phone" defaultValue={modal.customer.phone || ""} /></label>
                                </>
                            )}
                            {modal.kind === "editSupplier" && (
                                <>
                                    <label>{t("Name", "नाम")}<input name="name" required defaultValue={modal.supplier.name} /></label>
                                    <label>{t("Aliases", "अन्य नाम")}<input name="aliases" defaultValue={modal.supplier.aliases || ""} /></label>
                                    <label>{t("Phone", "फ़ोन")}<input name="phone" defaultValue={modal.supplier.phone || ""} /></label>
                                </>
                            )}
                            {modal.kind === "product" && (
                                <>
                                    <label>{t("Item name", "सामान का नाम")}<input name="name" required placeholder="Aata" /></label>
                                    <label>{t("Aliases (comma separated)", "अन्य नाम")}<input name="aliases" placeholder="aata,atta,आटा" /></label>
                                    <div className="pwa-form-grid">
                                        <label>{t("Unit", "इकाई")}<select name="basis"><option value="KILO">kg</option><option value="LITRE">litre</option><option value="PIECE">piece</option></select></label>
                                        <label>{t("Sell price (₹/unit)", "बिक्री दाम (₹)")}<input name="sell" required /></label>
                                    </div>
                                    <div className="pwa-form-grid">
                                        <label>{t("Opening stock", "शुरुआती स्टॉक")}<input name="stock" placeholder="10 kg" /></label>
                                        <label>{t("Purchase cost (₹/unit)", "खरीद दाम (₹)")}<input name="cost" placeholder="32" /></label>
                                    </div>
                                    <div className="pwa-form-grid">
                                        <label>{t("Low stock alert at", "चेतावनी सीमा")}<input name="threshold" placeholder="5 kg" /></label>
                                        <label>{t("Pack size (for peti)", "पेटी में नग")}<input name="packSize" placeholder="12" /></label>
                                    </div>
                                </>
                            )}
                            {modal.kind === "sale" && (
                                <>
                                    <label>{t("Customer (optional for cash)", "ग्राहक")}<select name="customerId" defaultValue=""><option value="">{t("Walk-in cash", "नकद ग्राहक")}</option>{state.customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.locality ? ` · ${c.locality}` : ""}</option>)}</select></label>
                                    {saleLines.map((line, idx) => (
                                        <div className="pwa-form-grid" key={idx}>
                                            <select
                                                value={line.productId}
                                                onChange={(e) => setSaleLines((prev) => prev.map((x, i) => (i === idx ? { ...x, productId: e.target.value } : x)))}
                                            >
                                                {state.products.map((p) => (
                                                    <option key={p.id} value={p.id}>{p.name} ({formatBaseQty(p.stock, p.basis)})</option>
                                                ))}
                                            </select>
                                            <div style={{ display: "flex", gap: 6 }}>
                                                <input
                                                    value={line.quantity}
                                                    onChange={(e) => setSaleLines((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))}
                                                    placeholder="dedh kilo / 2 kg"
                                                />
                                                {saleLines.length > 1 && (
                                                    <button type="button" className="pwa-pill-btn danger" onClick={() => setSaleLines((prev) => prev.filter((_, i) => i !== idx))}>×</button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                    <button
                                        type="button"
                                        className="pwa-pill-btn"
                                        onClick={() => state.products.length && setSaleLines((prev) => [...prev, { productId: state.products[0].id, quantity: "1 kg" }])}
                                    >
                                        + {t("Add another item", "एक और सामान जोड़ें")}
                                    </button>
                                    <div className="pwa-form-grid">
                                        <label>{t("Cash received (₹)", "नकद मिला (₹)")}<input name="cash" defaultValue="0" /></label>
                                        <label>{t("UPI claimed (pending, ₹)", "यूपीआई लंबित (₹)")}<input name="upi" defaultValue="0" /></label>
                                    </div>
                                </>
                            )}
                            {modal.kind === "repay" && (
                                <>
                                    <label>{t("Customer", "ग्राहक")}<select name="customerId" required>{state.customers.map((c) => <option key={c.id} value={c.id}>{c.name} ({formatPaise(c.balancePaise)})</option>)}</select></label>
                                    <div className="pwa-form-grid">
                                        <label>{t("Cash (₹)", "नकद (₹)")}<input name="cash" defaultValue="0" /></label>
                                        <label>{t("UPI pending (₹)", "यूपीआई लंबित (₹)")}<input name="upi" defaultValue="0" /></label>
                                    </div>
                                </>
                            )}
                            {modal.kind === "purchase" && (
                                <>
                                    <label>{t("Supplier name", "सप्लायर")}<input name="supplier" required placeholder="Shyam Traders" list="sup-list" /><datalist id="sup-list">{state.suppliers.map((s) => <option key={s.id} value={s.name} />)}</datalist></label>
                                    {purchaseLines.map((line, idx) => (
                                        <div className="pwa-form-grid" key={idx}>
                                            <select
                                                value={line.productId}
                                                onChange={(e) => setPurchaseLines((prev) => prev.map((x, i) => (i === idx ? { ...x, productId: e.target.value } : x)))}
                                            >
                                                {state.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                                            </select>
                                            <input
                                                value={line.quantity}
                                                onChange={(e) => setPurchaseLines((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))}
                                                placeholder="10 kg / do peti"
                                            />
                                            <div style={{ display: "flex", gap: 6 }}>
                                                <input
                                                    value={line.rate}
                                                    onChange={(e) => setPurchaseLines((prev) => prev.map((x, i) => (i === idx ? { ...x, rate: e.target.value } : x)))}
                                                    placeholder="₹ rate"
                                                />
                                                {purchaseLines.length > 1 && (
                                                    <button type="button" className="pwa-pill-btn danger" onClick={() => setPurchaseLines((prev) => prev.filter((_, i) => i !== idx))}>×</button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                    <button
                                        type="button"
                                        className="pwa-pill-btn"
                                        onClick={() => state.products.length && setPurchaseLines((prev) => [...prev, { productId: state.products[0].id, quantity: "10 kg", rate: "" }])}
                                    >
                                        + {t("Add another item", "एक और सामान जोड़ें")}
                                    </button>
                                    <label>{t("Cash paid now (₹)", "अभी नकद दिया (₹)")}<input name="paid" defaultValue="0" /></label>
                                </>
                            )}
                            {modal.kind === "supplierPay" && (
                                <label>{t("Cash paid to", "भुगतान")} {modal.supplier.name} (₹)<input name="paid" required /></label>
                            )}
                            <button className="primary">{t("Review Preview", "प्रीव्यू देखें")}</button>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}
