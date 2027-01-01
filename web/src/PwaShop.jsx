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

    clearShopData,
    requestPersistentStorage,
} from "./storage.js";
import { formatPaise, formatBaseQty, rupeesToPaise, baseQuantity, previewSale, previewRepayment, proportional, UNIT_BASIS } from "./pwaLedger.js";
import { VoiceAssistant } from "./VoiceAssistant.jsx";
import { Shop } from "./Art.jsx";
import { Backup } from "./Backup.jsx";
import { AudioLines, ArrowRight, ArrowLeft, CheckCheck, ShoppingCart, ChevronRight } from "lucide-react";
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
    const [shown,setShown]=useState(40);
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

    useEffect(() => {
        setSearch("");
        setShown(40);
        if (page !== "transactions") setTxFilter("ALL");
        window.scrollTo(0,0);
    },[page]);

    useEffect(() => {
        function close(e) {
            if(e.key !== "Escape") return;
            if(voiceOpen) setVoiceOpen(false);
            else if(formModal) setFormModal(null);
            else setMenu(false);
        }
        window.addEventListener("keydown",close);
        return ()=>window.removeEventListener("keydown",close);
    },[voiceOpen,formModal,menu]);

    if (!state) {
        return <div className="pwa-onboard"><div className="pwa-onboard-card"><p>Loading MunimJi…</p></div></div>;
    }

    if (!state.profile) {
        return (
            <Onboarding
                hi={hi}
                setHi={setHi}
                refresh={refresh}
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
    const pendingOnly = txFilter === "PENDING_UPI";
    const matchingRows = page !== "transactions" ? [] : state.transactions.filter(
        pendingOnly ? isPendingUpi : row => txFilter === "ALL" || row.type === txFilter
    );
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

    async function handleInstall() {
        if (!installEvent) return;
        installEvent.prompt();
        await installEvent.userChoice;
        setInstallEvent(null);
    }

    return (
        <div className={"shell kirana " + (hi ? "hindi" : "")}>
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
                            aria-current={page===id ? "page":undefined} className={"link " + (page === id ? "selected" : "")}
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
                    <strong className="pageName">{NAV.find(n=>n[0]===page)[hi?2:1]}</strong>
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
                    <button title={t("Switch to Hindi","Switch to English")} className="lang" onClick={toggleLanguage}>
                        <Languages size={18} />
                        {hi ? "English" : "हिंदी"}
                    </button>
                    <button className="owner" aria-label={t("Open settings","सेटिंग्स खोलें")} onClick={()=>setPage("settings")}>{state.profile.ownerName?.slice(0,1) || "M"}</button>
                </header>

                <main data-page={page}>
                    {toast && <div className={"pwa-toast " + (toast.isError ? "err" : "")}>{toast.msg}</div>}

                    {page === "home" && (
                        <>
                            <div className="greeting">
                                <h1>{t("Namaste","नमस्ते")}, {state.profile.ownerName?.split(" ")[0] || state.profile.name}!</h1>
                                <span>{new Date().toLocaleDateString(hi?"hi-IN":"en-IN",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</span>
                            </div>
                            <button className="voiceBanner" onClick={()=>setVoiceOpen(true)}>
                                <span className="heroText">
                                    <span className="eyebrow"><AudioLines size={17}/> {t("VOICE ASSISTANT","वॉइस असिस्टेंट")}</span>
                                    <strong>{t("Ask MunimJi","मुनीमजी से पूछें")}</strong>
                                    <span>{t("“Ramesh ke naam ₹500 udhaar likh do”","“रमेश के नाम ₹500 उधार लिख दो”")}</span>
                                </span>
                                <span className="soundscape" aria-hidden="true"><Wave/><span className="orb"><Mic size={34}/></span><Wave/></span>
                            </button>
                            <section className="shortcuts" aria-label={t("Quick actions","जल्दी करें")}>
                                {[[ShoppingCart,"New sale","नई बिक्री","sale"],[Wallet,"Collect udhaar","वसूली","repay"],[Truck,"Buy stock","खरीद","purchase"],[Package,"Add item","सामान जोड़ें","product"]].map(([Icon,en,h,kind])=>
                                    <button key={kind} onClick={()=>{
                                        if((kind==="sale"||kind==="purchase")&&!state.products.length) {
                                            notify(t("Add your first item to start billing.","पहले सामान जोड़ें।"));setFormModal({kind:"product"});return;
                                        }
                                        if(kind==="repay"&&!state.customers.length){setFormModal({kind:"customer"});return}
                                        setFormModal({kind});
                                    }}><Icon size={19}/>{t(en,h)}<ChevronRight size={15}/></button>)}
                            </section>
                            <section className="metrics">
                                <div className="metric panel green">
                                    <div><span className="tile"><ShoppingBag /></span>{t("Today's sales", "आज की बिक्री")}</div>
                                    <strong>{formatPaise(metrics.salesToday)}</strong>
                                    <small>{t("From sales only", "केवल बिक्री से")}</small>
                                </div>
                                <div className="metric panel blue">
                                    <div><span className="tile"><Wallet /></span>{t("Cash received", "आज नकद मिला")}</div>
                                    <strong>{formatPaise(metrics.cashToday)}</strong>
                                    <small>{t("Repayments", "वसूली")}: {formatPaise(metrics.repaymentsToday)}</small>
                                </div>
                                <div className="metric panel orange">
                                    <div><span className="tile"><NotebookText /></span>{t("Total udhaar", "कुल ग्राहक बकाया")}</div>
                                    <strong>{formatPaise(metrics.udhaarTotal)}</strong>
                                    {metrics.pendingUpiTotal > 0 ? (
                                        <button type="button" className="textBtn" style={{ textAlign: "left", overflowWrap: "anywhere" }}
                                            onClick={() => { setTxFilter("PENDING_UPI"); setPage("transactions"); }}>
                                            <span>{t("UPI pending", "यूपीआई लंबित")}: {formatPaise(metrics.pendingUpiTotal)}</span>
                                            <ChevronRight size={15} aria-hidden="true" />
                                        </button>
                                    ) : <small>{t("0 pending UPI", "कोई यूपीआई लंबित नहीं")}</small>}
                                </div>
                                <div className="metric panel purple">
                                    <div><span className="tile"><Boxes /></span>{t("Low stock", "कम स्टॉक")}</div>
                                    <strong>{lowStockCount} <em>{t(lowStockCount===1?"item":"items", lowStockCount===1?"वस्तु":"वस्तुएँ")}</em></strong>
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
                                {["ALL", "PENDING_UPI", "SALE", "PAYMENT", "PURCHASE", "SUPPLIER_PAY", "REVERSAL"].map((f) => (
                                    <button
                                        key={f}
                                        aria-pressed={txFilter === f}
                                        className={txFilter === f ? "primary" : "pwa-pill-btn"}
                                        style={txFilter === f ? { padding: "6px 12px", fontSize: 12 } : {}}
                                        onClick={() => {setShown(40);setTxFilter(f)}}
                                    >
                                        {({ALL:t("All","सभी"),PENDING_UPI:t("UPI pending","यूपीआई लंबित"),SALE:t("Sales","बिक्री"),PAYMENT:t("Repayments","वसूली"),PURCHASE:t("Purchases","खरीद"),SUPPLIER_PAY:t("Supplier payments","भुगतान"),REVERSAL:t("Reversals","रद्द")})[f]}
                                    </button>
                                ))}
                            </div>
                            {pendingOnly && matchingRows.length > 0 && (
                                <p role="status">
                                    <strong>{formatPaise(metrics.pendingUpiTotal)}</strong>
                                    {" · "}{t("Payments awaiting verification", "भुगतान की पुष्टि बाकी")}: {matchingRows.length}
                                </p>
                            )}
                            <TxList
                                pendingOnly={pendingOnly}
                                rows={matchingRows.slice(0,shown)}
                                hi={hi}
                                onReverse={requestReversal}
                            />
                            {shown<matchingRows.length && <button className="secondary" onClick={()=>setShown(shown+40)}>{t("Load more","और देखें")}</button>}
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

                    <Backup hi={hi} active={page==="settings"} state={state} refresh={refresh}/>
                    {page === "settings" && (
                        <section className="panel" style={{ display: "grid", gap: 14 }}>
                            <h1>{t("Device settings", "सेटिंग्स और बैकअप")}</h1>
                            <div className="pwa-row-actions">
                                <button className="secondary" onClick={toggleLanguage}>
                                    <Languages size={16} /> {hi ? "Switch to English" : "हिंदी में बदलें"}
                                </button>
                                {installEvent && <button className="secondary" onClick={handleInstall}><Download size={16}/>{t("Install app","ऐप इंस्टॉल करें")}</button>}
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
                                    "Entries are stored in this browser. Back up before clearing site data.",
                                    "साइट डेटा मिटाने से पहले बैकअप लें।",
                                )}
                            </p>
                        </section>
                    )}
                </main>
            </div>

            <div className="phoneDock">
                {[[LayoutDashboard,"Home","होम","home"],[BookOpen,"Khata","खाता","customers"],[Mic,"Speak","बोलें","voice"],[Package,"Stock","स्टॉक","inventory"],[Menu,"More","और","menu"]].map(([Icon,en,h,id])=>
                   <button key={id} aria-label={id==="voice"?t("Ask MunimJi","बोलें"):undefined} aria-current={id===page?"page":undefined} className={id==="voice"?"pwa-fab":""}
                    onClick={()=>id==="voice"?setVoiceOpen(true):id==="menu"?setMenu(true):setPage(id)}>
                       <Icon size={21}/><span>{id==="voice"?t("Ask MunimJi","बोलें"):t(en,h)}</span>
                   </button>)}
            </div>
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

function Wave() {
    return <span className="waveArt">{[4,9,16,10,5,19,32,24,8,17,48,64,29,15,33,75,95,54,22,41,68,40,15,28,51,31,14,8,19,12,6].map((h,i)=><i key={i} style={{height:h+"%"}}/>)}</span>
}

function Onboarding({ hi, setHi, onStart, refresh }) {
    const [recover,setRecover]=useState(false);
    const t = (en,h)=>hi?h:en;
    const [form,setForm]=useState(false);
    const [busy,setBusy]=useState(false);
    const [error,setError]=useState("");
    async function start(info,sample) {
        if(busy)return;
        setBusy(true);
        try { await onStart({...info,language:hi?"hi":"en"},sample); }
        catch {setError(t("Allow browser storage and try again.","ब्राउज़र स्टोरेज की अनुमति दें और फिर कोशिश करें।"));setBusy(false)}
    }
    return <div className="intro">
        <div className="introNav">
            <div className="brand"><span className="brandIcon"><IndianRupee size={21}/></span>Munim<span>Ji</span></div>
            <button className="secondary" onClick={()=>setHi(!hi)}><Languages size={18}/>{hi?"English":"हिंदी"}</button>
        </div>
        {recover?<div className="kirana recovery"><button className="secondary" onClick={()=>setRecover(false)}><ArrowLeft size={18}/>{t("Back","वापस")}</button>
            <Backup hi={hi} active refresh={refresh}/></div>:<div className="introWrap">
            <div className="story">
                <span className="eyebrow"><AudioLines size={18}/>{t("HINDI + HINGLISH","हिंदी + हिंग्लिश")}</span>
                <h1 aria-label={t("Your AI Voice Munim","आपका वॉइस मुनीम")}>{t("Your shop,","आपकी दुकान,")}<br/><em>{t("your voice.","आपकी आवाज़।")}</em></h1>
                <div className="scene"><span className="sun"/><Shop/>
                    <div className="example"><span><Mic size={18}/></span>{t("“Kitna aata bacha hai?”","“कितना आटा बचा है?”")}</div>
                    <div className="reply"><CheckCheck size={18}/>{t("12 kg in stock","12 किलो बाकी है")}</div>
                </div>
            </div>
            <div className="startPanel">
                {form ? <form className="pwa-form" onSubmit={e=>{
                    e.preventDefault();
                    const fd=Object.fromEntries(new FormData(e.currentTarget));
                    for(const k in fd) fd[k]=fd[k].trim();
                    if(!fd.name||!fd.ownerName)return setError(t("Enter both names.","दोनों नाम लिखें।"));
                    start(fd,false);
                }}>
                    <button type="button" className="textBtn" onClick={()=>{setForm(false);setError("")}}><ArrowLeft size={16}/> {t("Back","वापस")}</button>
                    <h2>{t("Set up your shop","दुकान शुरू करें")}</h2>
                    <label>{t("Shop name","दुकान का नाम")}<input name="name" required maxLength="60" placeholder="Sharma Kirana"/></label>
                    <label>{t("Owner name","मालिक का नाम")}<input name="ownerName" required maxLength="60" placeholder="Aman Sharma"/></label>
                    <label>{t("Area (optional)","इलाका (वैकल्पिक)")}<input name="location" maxLength="60" placeholder="Jaipur"/></label>
                    <button className="primary" disabled={busy}>{t("Create empty shop","खाली दुकान बनाएँ")}<ArrowRight size={18}/></button>
                </form> : <>
                    <div className="introMic"><Wave/><span><Mic size={29}/></span><Wave/></div>
                    <h2>{t("Welcome to MunimJi","मुनीमजी में स्वागत है")}</h2>
                    <p>{t("Speak to record a sale, check stock or collect udhaar. Review every entry before saving.","बोलकर बिक्री लिखें, स्टॉक जानें और उधार वसूलें। सेव करने से पहले हर एंट्री जाँचें।")}</p>
                    <button className="primary" aria-label={t("Start Empty Real Shop","खाली असली दुकान शुरू करें")} onClick={()=>setForm(true)}><Store size={19}/>{t("Set up my shop","अपनी दुकान बनाएँ")}<ArrowRight size={18}/></button>
                    <button className="secondary" disabled={busy} aria-label={t("Start with Sample Kirana (Demo)","नमूना दुकान से शुरू करें")} onClick={()=>start({name:"Sharma Kirana",ownerName:"Aman Sharma",location:"Jaipur"},true)}><ShoppingBag size={18}/>{t("Explore demo shop","डेमो दुकान देखें")}</button>
                </>}
                {!form && <button className="textBtn" onClick={()=>setRecover(true)}>{t("Restore a backup","बैकअप से वापस लाएँ")}</button>}
                {error && <p role="alert">{error}</p>}
                <small><ShieldCheck size={16}/>{t("Saved on this device · Works offline","इसी डिवाइस पर सेव · ऑफ़लाइन भी")}</small>
            </div>
        </div>}
    </div>
}

function isPendingUpi(row) {
    return !row.reversedBy && row.upiStatus === "PENDING" && row.pendingUpiPaise > 0 &&
        (row.type === "SALE" || row.type === "PAYMENT");
}

function TxList({ rows, hi, onReverse, pendingOnly = false }) {
    const t = (en, h) => (hi ? h : en);
    if (!rows.length && pendingOnly) return <p className="empty">{t("No pending UPI payments.", "कोई यूपीआई लंबित नहीं है।")}</p>;
    if (!rows.length) return <p className="empty">{t("No transactions yet.", "अभी कोई लेन-देन नहीं है।")}</p>;
    return (
        <div className="transactions">
            {rows.map((r) => (
                <div className="row" key={r.id}><span className="avatar">{r.partyName?.slice(0,1)}</span>
                    <span className="desc">
                        {r.partyName}
                        <small>{({SALE:r.note==="Direct udhaar"?t("Udhaar","उधार"):t("Sale","बिक्री"),PAYMENT:t("Repayment","वसूली"),PURCHASE:t("Purchase","खरीद"),REVERSAL:t("Reversal","रद्द"),SUPPLIER_PAY:t("Paid","भुगतान")})[r.type]} · {new Date(r.createdAtMillis).toLocaleString("en-IN")}{r.reversedBy ? " · " + t("Reversed", "रद्द") : ""}</small>
                    </span>
                    {!pendingOnly && isPendingUpi(r) && <span className="chip Credit">{t("UPI pending", "यूपीआई लंबित")}</span>}
                    <strong>{formatPaise(pendingOnly ? r.pendingUpiPaise : r.salesPaise || r.billPaise || (r.cashPaise + r.pendingUpiPaise))}</strong>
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
        for (const key of ["cash","upi","paid","opening","cost"]) {
            if (fd[key] && rupeesToPaise(fd[key]) == null) return setErr(t("Check the amount. Use up to two decimal places.","रकम जाँचें। दशमलव के बाद दो अंक तक लिखें।"));
        }
        if (["customer","editCustomer","editSupplier","product"].includes(modal.kind)) {
            if (!fd.name?.trim()) return setErr(t("Enter a name","नाम लिखें"));
            if (!window.confirm([t("Confirm these details?","विवरण सही हैं?"),...Object.entries(fd).filter(([,v])=>v).map(([k,v])=>k+" · "+v)].join("\n")))return;
        }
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
                if(stockBase > 0 && !costRate) return setErr(t("Enter the opening cost per unit.","पुरानी लागत प्रति इकाई लिखें।"));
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
                    <strong>{draft?t("Review entry","एंट्री जाँचें"):({customer:t("Add customer","ग्राहक जोड़ें"),editCustomer:t("Edit customer","ग्राहक बदलें"),editSupplier:t("Edit supplier","सप्लायर बदलें"),product:t("Add item","सामान जोड़ें"),sale:t("New sale","नई बिक्री"),repay:t("Collect udhaar","वसूली"),purchase:t("Buy stock","खरीद"),supplierPay:t("Pay supplier","भुगतान")})[modal.kind]}</strong>
                    <button className="icon" onClick={onClose}><X size={19} /></button>
                </div>
                <div style={{ padding: 18 }}>
                    {err && <div className="pwa-toast err">{err}</div>}
                    {draft ? (
                        <div className="va-draft">
                            <dl>
                                {draft.items?.map((line,i)=><div key={i}><dt>{line.productName} · {formatBaseQty(line.quantityBase,line.basis)}</dt><dd>{formatPaise(line.totalPaise)}</dd></div>)}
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
                            <button className="primary">{t("Review entry", "प्रीव्यू देखें")}</button>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}
