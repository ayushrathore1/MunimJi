import { LocalShop } from "./LocalShop.jsx";
import { PwaShop } from "./PwaShop.jsx";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
    LayoutDashboard,
    ArrowLeftRight,
    Truck,
    Package,
    ChartNoAxesCombined,
    Settings,
    Store,
    ChevronDown,
    ChevronRight,
    Search,
    Bell,
    Languages,
    Mic,
    Plus,
    CalendarDays,
    ArrowRight,
    ShoppingBag,
    Wallet,
    BookOpen,
    TriangleAlert,
    ArrowUpRight,
    Menu,
    X,
    FileText,
    Eye,
    IndianRupee,
    NotebookText,
    CalendarRange,
    MessageCircleQuestion,
    Boxes,
} from "lucide-react";
import { customers, suppliers, stock, entries, periods } from "./fixtures.js";
import { ProductArt, Shop } from "./Art.jsx";
import { Context, useShop, types, Transactions, Empty, Person, Option } from "./Shared.jsx";
import "@fontsource-variable/dm-sans/wght.css";
import "./styles.css";
import "./shop.css";
import { Dialog } from "./Dialog.jsx";
const nav = [
    ["home", "Dashboard", "डैशबोर्ड", LayoutDashboard],
    ["transactions", "Transactions", "लेन-देन", ArrowLeftRight],
    ["customers", "Customer khata", "ग्राहक खाता", BookOpen],
    ["suppliers", "Suppliers", "सप्लायर", Truck],
    ["inventory", "Inventory", "स्टॉक", Package],
    ["reports", "Reports", "रिपोर्ट", ChartNoAxesCombined],
    ["settings", "Settings", "सेटिंग्स", Settings],
    ["help", "Help & support", "सहायता", MessageCircleQuestion],
];
function App() {
    const [hi, language] = useState(false),
        [menu, setMenu] = useState(false),
        [modal, show] = useState(null);
    const route = () =>
        nav.some((n) => n[0] === location.hash.slice(1)) ? location.hash.slice(1) : "home";
    const [page, setPage] = useState(route),
        [filters, setFilters] = useState({});
    const filter = filters[page] ?? "all";
    const setFilter = (value) => setFilters((old) => ({ ...old, [page]: value }));
    const t = (en, h) => (hi ? h : en);
    function go(id, f = "all") {
        show(null);
        setMenu(false);
        setFilters((old) => ({ ...old, [id]: f }));
        location.hash = id;
        setPage(id);
        window.scrollTo(0, 0);
    }
    useEffect(() => {
        function change() {
            setPage(route());
            show(null);
            setMenu(false);
            window.scrollTo(0, 0);
        }
        function key(e) {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                show({ kind: "search" });
            }
            if (e.key === "Escape" && !document.querySelector("dialog[open]")) setMenu(false);
        }
        window.addEventListener("hashchange", change);
        window.addEventListener("keydown", key);
        return () => {
            window.removeEventListener("hashchange", change);
            window.removeEventListener("keydown", key);
        };
    }, []);
    useEffect(() => {
        document.documentElement.lang = hi ? "hi" : "en";
        document.title = "MunimJi · " + nav.find((n) => n[0] === page)[hi ? 2 : 1];
    }, [page, hi]);
    const link = ([id, en, h, Icon]) => (
        <button
            key={id}
            className={"link " + (page === id ? "selected" : "")}
            aria-current={page === id ? "page" : undefined}
            onClick={() => go(id)}
        >
            <Icon />
            {t(en, h)}
        </button>
    );
    useEffect(() => {
        const sync = () => {
            if (window.innerWidth > 1020) setMenu(false);
        };
        window.addEventListener("resize", sync);
        return () => window.removeEventListener("resize", sync);
    }, []);
    return (
        <Context.Provider value={{ hi, t, language, show, go, filter, setFilter }}>
            <div className={"shell " + (hi ? "hindi" : "")}>
                {menu && (
                    <button
                        aria-label={t("Close menu", "मेन्यू बंद करें")}
                        className="overlay"
                        onClick={() => setMenu(false)}
                    />
                )}
                <aside className={menu ? "open" : ""}>
                    <div className="brand">
                        <span className="brandIcon">
                            <IndianRupee size={22} strokeWidth={2.6} />
                        </span>
                        Munim<span>Ji</span>
                        {menu && (
                            <button
                                className="mobile icon close"
                                onClick={() => setMenu(false)}
                                aria-label={t("Close menu", "मेन्यू बंद करें")}
                            >
                                <X />
                            </button>
                        )}
                    </div>
                    <button className="shopSelect" onClick={() => show({ kind: "shop" })}>
                        <span className="tile pale">
                            <Store />
                        </span>
                        <span>
                            Sharma Kirana<small>{t("Jaipur, Rajasthan", "जयपुर, राजस्थान")}</small>
                        </span>
                        <ChevronDown size={15} />
                    </button>
                    <div className="navLabel">{t("Menu", "मेन्यू")}</div>
                    <nav>{nav.slice(0, 6).map(link)}</nav>
                    <div className="sideBottom">
                        <div className="demo">
                            <span>
                                <Eye size={17} />
                                {t("Preview mode", "पूर्वावलोकन")}
                            </span>
                            <small>
                                {t(
                                    "Sample data only. Changes won’t be saved.",
                                    "डेमो डेटा है। बदलाव सेव नहीं होंगे।",
                                )}
                            </small>
                        </div>
                        {nav.slice(6).map(link)}
                    </div>
                </aside>
                <div className="workspace" inert={menu ? "" : undefined}>
                    <header>
                        <button
                            className="mobile icon"
                            onClick={() => setMenu(true)}
                            aria-label={t("Open menu", "मेन्यू खोलें")}
                        >
                            <Menu />
                        </button>
                        <b className="mobile mini">
                            Munim<span>Ji</span>
                            <small>{t("Preview", "डेमो")}</small>
                        </b>
                        <button
                            className="searchTrigger"
                            aria-label={t("Search", "खोजें")}
                            onClick={() => show({ kind: "search" })}
                        >
                            <Search size={19} />
                            <span>
                                {t(
                                    "Search customers, items, transactions...",
                                    "ग्राहक, सामान, लेन-देन खोजें...",
                                )}
                            </span>
                            <kbd>Ctrl K</kbd>
                        </button>
                        <button className="lang" onClick={() => show({ kind: "language" })}>
                            <Languages size={19} />
                            {t("English", "हिंदी")}
                            <ChevronDown size={14} />
                        </button>
                        <button
                            className="icon bell"
                            aria-label={t("Notifications", "सूचनाएँ")}
                            onClick={() => show({ kind: "alerts" })}
                        >
                            <Bell size={21} />
                        </button>
                        <button
                            className="profile"
                            aria-label={t("Shop profile", "दुकान प्रोफ़ाइल")}
                            onClick={() => show({ kind: "shop" })}
                        >
                            <span className="avatar">AS</span>
                            <div>
                                Aman Sharma<small>{t("Owner", "मालिक")}</small>
                            </div>
                            <ChevronDown size={14} />
                        </button>
                    </header>
                    <main key={page} data-page={page}>
                        {page === "home" ? <Home /> : <Page page={page} />}
                        <div className="foot">
                            {t(
                                "MunimJi preview · Sample data only",
                                "मुनीमजी पूर्वावलोकन · सिर्फ़ डेमो डेटा",
                            )}
                        </div>
                    </main>
                </div>
                {modal && <Dialog key={modal.kind} data={modal} />}
            </div>
        </Context.Provider>
    );
}
function Home() {
    const { t, show } = useShop();
    return (
        <>
            <section className="hero">
                <Shop />
                <div className="welcome">
                    <div className="date">
                        <CalendarDays size={16} />
                        {t("Monday, 28 December 2026", "सोमवार, 28 दिसंबर 2026")}
                    </div>
                    <h1>
                        {t("Namaste, Aman", "नमस्ते, अमन")}!
                        <svg viewBox="0 0 34 36" width="32" aria-hidden="true">
                            <path
                                d="M4 16 9 5m3 16L26 10M15 28l13-1"
                                stroke="#eda537"
                                fill="none"
                                strokeWidth="3.6"
                                strokeLinecap="round"
                            />
                        </svg>
                    </h1>
                    <div className="actions">
                        <button className="primary" onClick={() => show({ kind: "voice" })}>
                            <Mic />
                            {t("Ask MunimJi", "मुनीमजी से पूछें")}
                            <Wave />
                        </button>
                        <button className="secondary" onClick={() => show({ kind: "new" })}>
                            <Plus />
                            {t("New entry", "नई एंट्री")}
                        </button>
                    </div>
                </div>
            </section>
            <div className="sectionLine">
                <h2>{t("Shop overview", "दुकान का सारांश")}</h2>
                <button className="textBtn" onClick={() => show({ kind: "period" })}>
                    <CalendarRange size={16} />
                    {t("Today", "आज")} <ChevronDown size={15} />
                </button>
            </div>
            <Metrics />
            <div className="split">
                <section className="panel">
                    <PanelTitle id="transactions" title={t("Recent transactions", "हाल के लेन-देन")} />
                    <Transactions rows={entries.slice(0, 5)} />
                </section>
                <section className="panel">
                    <PanelTitle id="inventory" title={t("Low stock", "कम स्टॉक")} filter="low" />
                    <LowList />
                </section>
            </div>
        </>
    );
}
function Wave() {
    return (
        <span className="wave" aria-hidden="true">
            {[5, 11, 18, 8, 14, 6].map((n) => (
                <i key={n} style={{ height: n }} />
            ))}
        </span>
    );
}
function PanelTitle({ title, id, filter }) {
    const { t, go } = useShop();
    return (
        <div className="panelTitle">
            <h2>{title}</h2>
            <button className="textBtn" onClick={() => go(id, filter)}>
                {t("View all", "सभी देखें")}
                <ArrowRight size={16} />
            </button>
        </div>
    );
}
const paths = [
    "M0 34 Q9 34 16 25T30 24T48 18T65 16T82 14T100 5",
    "M0 33 Q9 34 15 29T29 31T44 24T56 23T70 16T86 16T100 7",
    "M0 19 Q8 20 14 26T30 20T47 21T65 25T83 16T100 10",
    "M0 33 Q12 34 18 25T35 20T50 17T69 19T86 10T100 5",
];
function Metrics() {
    const { t, go } = useShop();
    const cards = [
        [
            ShoppingBag,
            "green",
            t("Today’s sales", "आज की बिक्री"),
            "₹12,480",
            "12.8%",
            () => go("transactions", "sale"),
        ],
        [Wallet, "blue", t("Cash received", "नकद मिला"), "₹8,240", "8.2%", () => go("reports")],
        [
            NotebookText,
            "orange",
            t("Udhaar pending", "कुल बकाया"),
            "₹6,850",
            "4.5%",
            () => go("customers"),
        ],
        [Boxes, "purple", t("Low stock", "कम स्टॉक"), "4", null, () => go("inventory", "low")],
    ];
    return (
        <section className="metrics">
            {cards.map(([Icon, color, title, value, diff, click], i) => (
                <button key={i} onClick={click} className={"metric panel " + color}>
                    <div>
                        <span className="tile">
                            <Icon />
                        </span>
                        {title}
                    </div>
                    <strong>
                        {value}
                        {!diff && <em>{t("items", "वस्तुएँ")}</em>}
                    </strong>
                    {diff ? (
                        <small>
                            <b className={i === 2 ? "warn" : ""}>
                                <ArrowUpRight size={14} />
                                {diff}
                            </b>{" "}
                            {t("vs yesterday", "कल से")}
                        </small>
                    ) : (
                        <small className="alertText">
                            <TriangleAlert size={15} />
                            {t("Restock needed", "स्टॉक बढ़ाएँ")}
                        </small>
                    )}
                    <svg className="spark" viewBox="0 0 102 46" aria-hidden="true">
                        <defs>
                            <linearGradient id={"spark" + i} x2="0" y2="1">
                                <stop stopColor="currentColor" stopOpacity=".23" />
                                <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
                            </linearGradient>
                        </defs>
                        <path d={paths[i] + "V46H0Z"} fill={"url(#spark" + i + ")"} />
                        <path
                            stroke="currentColor"
                            strokeWidth="2.4"
                            d={paths[i]}
                            fill="none"
                            strokeLinecap="round"
                        />
                    </svg>
                </button>
            ))}
        </section>
    );
}
function LowList() {
    const { t, hi, show } = useShop();
    return (
        <div className="lowList">
            {stock.slice(0, 4).map((item, i) => (
                <div className="row" key={item[0]}>
                    <button className="productLink" onClick={() => show({ kind: "product", item })}>
                        <ProductArt kind={item[2]} />
                        <span className="desc">
                            {item[hi ? 1 : 0]}
                            <small>
                                <b>
                                    {item[3]} {t("left", "बचा")}
                                </b>
                            </small>
                        </span>
                    </button>
                    <button
                        className="restock"
                        onClick={() => show({ kind: "draft", type: "purchase", index: i + 1 })}
                    >
                        <Plus size={15} />
                        {t("Restock", "मंगाएँ")}
                    </button>
                </div>
            ))}
        </div>
    );
}
function Page({ page }) {
    const { t, hi, show, go, filter, setFilter } = useShop();
    const [q, query] = useState("");
    useEffect(() => query(""), [filter]);
    const found = (a) => a.join(" ").toLowerCase().includes(q.trim().toLowerCase());
    const list = ["customers", "suppliers", "transactions", "inventory"].includes(page);
    const isStock = page === "inventory",
        isTx = page === "transactions",
        isSupplier = page === "suppliers";
    const rows = isTx
        ? entries.filter((x) => filter === "all" || x[1] === filter)
        : isStock
          ? stock.filter((x) => filter !== "low" || x[6])
          : isSupplier
            ? suppliers
            : customers;
    const data = rows.filter(found);
    const filters = isTx
        ? [["all", "All", "सभी"], ...Object.entries(types).map(([id, a]) => [id, a[0], a[1]])]
        : isStock
          ? [
                ["all", "All items", "सभी"],
                ["low", "Low stock", "कम स्टॉक"],
            ]
          : [];
    return (
        <>
            <div className="titleLine">
                <h1>{nav.find((n) => n[0] === page)[hi ? 2 : 1]}</h1>
                {list && (
                    <button
                        className="primary"
                        onClick={() =>
                            show(isStock ? { kind: "draft", type: "purchase" } : { kind: "new" })
                        }
                    >
                        <Plus />
                        {isStock ? t("Add stock", "स्टॉक जोड़ें") : t("New entry", "नई एंट्री")}
                    </button>
                )}
            </div>
            {list && (
                <section className="panel">
                    <div className="toolbar">
                        <label className="field">
                            <Search size={18} />
                            <input
                                value={q}
                                onChange={(e) => query(e.target.value)}
                                autoComplete="off"
                                aria-label={t("Search", "खोजें")}
                                placeholder={t("Search this list", "सूची में खोजें")}
                            />
                        </label>
                        <div className="tabs">
                            {filters.map(([id, en, h]) => (
                                <button
                                    key={id}
                                    aria-pressed={filter === id}
                                    onClick={() => setFilter(id)}
                                >
                                    {t(en, h)}
                                </button>
                            ))}
                        </div>
                    </div>
                    {!data.length ? (
                        <Empty />
                    ) : isTx ? (
                        <Transactions rows={data} />
                    ) : isStock ? (
                        data.map((item) => (
                            <button
                                key={item[0]}
                                className="row"
                                onClick={() => show({ kind: "product", item })}
                            >
                                <ProductArt kind={item[2]} />
                                <span className="desc">
                                    {item[hi ? 1 : 0]}
                                    <small>
                                        {item[5]} / {item[3].split(" ")[1]}
                                    </small>
                                </span>
                                <span className={"chip " + (item[6] ? "Credit" : "Cash")}>
                                    {item[6] ? t("Low stock", "कम स्टॉक") : t("In stock", "उपलब्ध")}
                                </span>
                                <strong>{item[3]}</strong>
                                <ChevronRight className="chev" />
                            </button>
                        ))
                    ) : (
                        data.map((person) => (
                            <Person key={person[0]} person={person} vendor={isSupplier} />
                        ))
                    )}
                </section>
            )}
            {page === "reports" && <Report />}
            {page === "settings" && (
                <section className="panel">
                    <Option
                        icon={Store}
                        title="Sharma Kirana"
                        note={t("Shop profile", "दुकान प्रोफ़ाइल")}
                        act={() => show({ kind: "shop" })}
                    />
                    <Option
                        icon={Languages}
                        title={t("Language", "भाषा")}
                        note={t("English", "हिंदी")}
                        act={() => show({ kind: "language" })}
                    />
                    <Option
                        icon={Eye}
                        title={t("About this preview", "इस डेमो के बारे में")}
                        act={() => go("help")}
                    />
                </section>
            )}
            {page === "help" && (
                <section className="panel help">
                    <h2>{t("Explore the sample shop", "डेमो दुकान देखें")}</h2>
                    <p>
                        {t(
                            "Try a sample sale, check an account or review a delivery. This preview uses fictional data. No transactions, preferences or audio are saved.",
                            "बिक्री, खाता या खरीद के उदाहरण देखें। यह काल्पनिक डेटा है। लेन-देन, सेटिंग्स और आवाज़ सेव नहीं होते।",
                        )}
                    </p>
                    <Option
                        icon={Mic}
                        title={t("Ask about stock or udhaar", "स्टॉक या उधार के बारे में पूछें")}
                        note={t("Type or speak in Hindi", "हिंदी में लिखें या बोलें")}
                        act={() => show({ kind: "voice" })}
                    />
                    <Option
                        icon={FileText}
                        title={t("Review a sample entry", "एंट्री का उदाहरण देखें")}
                        act={() => show({ kind: "new" })}
                    />
                    <Option
                        icon={TriangleAlert}
                        title={t("What does UPI pending mean?", "यूपीआई लंबित क्यों है?")}
                        note={t(
                            "Until verified, a claimed UPI transfer remains outstanding.",
                            "पुष्टि तक यूपीआई का पैसा बकाया है।",
                        )}
                        act={() => show({ kind: "receipt", row: entries[4] })}
                    />
                </section>
            )}
        </>
    );
}
function Report() {
    const { t, hi, filter, setFilter } = useShop();
    const n = Number(filter) || 0,
        row = periods[n];
    return (
        <section className="panel report">
            <div className="tabs">
                {periods.map((p, i) => (
                    <button key={i} aria-pressed={n === i} onClick={() => setFilter(String(i))}>
                        {p[hi ? 1 : 0]}
                    </button>
                ))}
            </div>
            <div className="totals">
                {[
                    t("Sales", "बिक्री"),
                    t("Cash received", "नकद मिला"),
                    t("Gross profit · Pro", "सकल लाभ · प्रो"),
                ].map((name, i) => (
                    <div key={i}>
                        <small>{name}</small>
                        <strong>{row[i + 2]}</strong>
                    </div>
                ))}
            </div>
            <h2>{t("Sales trend", "बिक्री का रुझान")}</h2>
            <div className="bars">
                {row[5].map((v, i) => (
                    <i key={i} style={{ height: v + "%" }} />
                ))}
            </div>
            <div className="scale">
                {row[6].map((s) => (
                    <small key={s}>{s}</small>
                ))}
            </div>
        </section>
    );
}
if ("serviceWorker" in navigator && !document.querySelector("meta[name=munimji-local]")) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
}
// Confirmation links can contain sensitive fragments. Discard them immediately.
// This app accepts a session only from an explicit password sign-in.
if (/^#(?:access_token|error|error_code|refresh_token)=/.test(location.hash)) {
    const failed = new URLSearchParams(location.hash.slice(1)).has("error");
    history.replaceState(null, "", location.pathname);
    const notice = document.createElement("button");
    notice.className = "auth-return";
    notice.textContent = failed ? "Email link expired or invalid · Dismiss ×" :
        "Return to your backup screen and sign in · बैकअप में लॉग इन करें ×";
    notice.onclick = () => notice.remove();
    document.body.prepend(notice);
}
const rootEl = document.getElementById("root");
const root = createRoot(rootEl);
let stayInPreview = location.hash === "#preview" || new URLSearchParams(location.search).has("preview");
function renderRoot() {
    if (document.querySelector("meta[name=munimji-local]")) {
        root.render(<LocalShop />);
    } else if (location.hash === "#preview" || new URLSearchParams(location.search).has("preview")) {
        stayInPreview = true;
        root.render(<App />);
    } else if (location.hash === "#app") {
        stayInPreview = false;
        root.render(<PwaShop />);
    } else if (stayInPreview) {
        root.render(<App />);
    } else {
        root.render(<PwaShop />);
    }
}
renderRoot();
window.addEventListener("hashchange", renderRoot);
