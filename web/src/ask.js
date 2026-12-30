import { customers, stock, entries } from "./fixtures.js";

// Match whole subjects. A partial name inside a longer request isn't an identity.
const products = new Map();
const people = new Map();
function register(map, rows, aliases) {
    for (const [name, words] of Object.entries(aliases)) {
        const row = rows.find((r) => r[0] === name);
        for (const word of [name.toLowerCase(), ...words.split("|")]) map.set(word, row);
    }
}
register(products, stock, {
    "Wheat flour": "aata|atta|आटा|गेहूँ आटा|gehun atta|flour",
    Sugar: "shakkar|shakar|cheeni|chini|चीनी|शक्कर",
    "Mustard oil": "sarson tel|sarso tel|सरसों तेल|mustard tel",
    "Cooking oil": "bottle tel|बोतल वाला तेल|खाना पकाने तेल",
    "Tea leaves": "chai|chai patti|tea|चाय|चाय पत्ती",
    "Basmati rice": "rice|chawal|चावल|बासमती चावल|basmati chawal",
    "Full cream milk": "milk|doodh|dudh|दूध",
    "Toor dal": "dal|daal|अरहर दाल|दाल|arhar dal",
});
register(people, customers, {
    "Ramesh Kumar": "रमेश कुमार",
    "Ramesh Yadav": "रमेश यादव",
    "Mohan Lal": "mohan|मोहन|मोहन लाल",
    "Anita Verma": "anita|अनीता|अनिता|अनीता वर्मा",
    "Sunita Devi": "sunita|सुनीता|सुनीता देवी",
    "Priya Sharma": "priya|प्रिया|प्रिया शर्मा",
});

const filler = new Set(
    "ka ke ki hai h hain me mein batao btao please का की के है हैं में बताओ".split(" "),
);
const quantity = new Set("kitna kitni kitne कितना कितनी कितने how much many".split(" "));
const balance = new Set("udhar udhaar उधार khata खाता balance dues bakaya बकाया".split(" "));
const inventory = new Set("stock stoke स्टॉक bacha bachi bache बचा बची बचे left".split(" "));
const remaining = new Set("baaki baki बाकी".split(" "));
const upi = new Set(["upi", "यूपीआई"]);
const pending = new Set(["pending", "पेंडिंग"]);
const unknown = { kind: "unknown" };
const normalize = (text) =>
    text
        .normalize("NFC")
        .toLowerCase()
        .replace(/[?.,!।]+/g, " ")
        .trim()
        .replace(/\s+/g, " ");

export function ask(text, allowSpelling = true) {
    const q = normalize(text);
    if (/(^| )(cancel|रद्द|rehne do|rahne do|रहने दो|छोड़ो)( |$)/u.test(q)) return { kind: "cancel" };
    if (!q || q.length > 120 || /[^a-z\u0900-\u0963 ]/u.test(q)) return unknown;
    const words = q.split(" ");
    const has = (set) => words.some((w) => set.has(w));
    const groups = [filler, quantity, balance, inventory, remaining, upi, pending];
    const subject = words.filter((w) => !groups.some((group) => group.has(w))).join(" ");
    if (!subject) return unknown;

    if (has(upi) || has(pending)) {
        if (!has(upi) || !has(pending) || has(inventory) || has(balance)) return unknown;
        const row = entries.find((r) => r[0] === people.get(subject)?.[0] && r[4] === "UPI pending");
        return row ? { kind: "receipt", row } : unknown;
    }
    if (![quantity, balance, inventory, remaining].some(has)) return unknown;
    if (!has(inventory) && (has(balance) || has(remaining))) {
        if (["ramesh", "रमेश"].includes(subject))
            return {
                kind: "choose",
                options: customers.filter((p) => p[0].startsWith("Ramesh ")).map((p) => p[0]),
            };
        if (people.has(subject)) return { kind: "person", person: people.get(subject) };
    }
    if (!has(balance)) {
        if (["tel", "तेल", "oil"].includes(subject))
            return { kind: "oils", options: stock.filter((p) => p[2] === "oil").map((p) => p[0]) };
        if (products.has(subject)) return { kind: "product", item: products.get(subject) };
    }
    if (allowSpelling && /^[a-z]{3,18}$/.test(subject) && !products.has(subject) && !people.has(subject))
        return { kind: "spelling", token: subject };
    return unknown;
}

// Never open a ledger directly from model output. Recheck the entire question.
export function replaceWord(text, token, word) {
    return normalize(text)
        .split(" ")
        .map((t) => (t === token ? word : t))
        .join(" ");
}
export function suggestions(text, spellings) {
    const { token } = ask(text);
    if (!token) return [];
    return [...new Set(spellings)].filter(
        (word) =>
            /^[\u0900-\u0963]+$/u.test(word) &&
            ["product", "person", "choose", "oils"].includes(
                ask(replaceWord(text, token, word), false).kind,
            ),
    );
}
