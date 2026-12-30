// Integer-paise deterministic accounting & Hinglish Tier-1 parser for the Web PWA.
// Exact parity with android/core/ledger (Preview.kt, Quantity.kt, StockMath.kt, HinglishParser.kt).
// Tested against the shared evals/edge_cases.jsonl corpus.
// NEVER uses floating-point arithmetic for money.

export const UNIT_BASIS = {
    KILO: 1000n,
    LITRE: 1000n,
    PIECE: 1n,
};

const QUARTERS = {
    pao: 1n,
    pav: 1n,
    paav: 1n,
    adha: 2n,
    aadha: 2n,
    paune: 3n,
    ek: 4n,
    sava: 5n,
    sawa: 5n,
    dedh: 6n,
    do: 8n,
    dhai: 10n,
    teen: 12n,
    char: 16n,
    chaar: 16n,
    paanch: 20n,
    panch: 20n,
    chhe: 24n,
    saat: 28n,
    aath: 32n,
    nau: 36n,
    das: 40n,
};

const UNIT_WORDS = {
    kg: "kilo",
    kgs: "kilo",
    kilo: "kilo",
    kilos: "kilo",
    किलो: "kilo",
    g: "gram",
    gm: "gram",
    gms: "gram",
    gram: "gram",
    grams: "gram",
    ग्राम: "gram",
    l: "litre",
    ltr: "litre",
    litre: "litre",
    litres: "litre",
    liter: "litre",
    liters: "litre",
    लीटर: "litre",
    ml: "ml",
    peti: "peti",
    पेटी: "peti",
    bori: "bori",
    बोरी: "bori",
    darjan: "darjan",
    dozen: "darjan",
    packet: "packet",
    bottle: "bottle",
    piece: "piece",
    pieces: "piece",
    pcs: "piece",
    nag: "piece",
};

const HINDI_QTY_WORDS = {
    paav: "paav",
    pao: "paav",
    pav: "paav",
    पाव: "paav",
    adha: "adha",
    aadha: "adha",
    आधा: "adha",
    ek: "ek",
    एक: "ek",
    sava: "sava",
    sawa: "sava",
    सवा: "sava",
    dedh: "dedh",
    डेढ़: "dedh",
    डेढ: "dedh",
    do: "do",
    दो: "do",
    dhai: "dhai",
    ढाई: "dhai",
    teen: "teen",
    तीन: "teen",
    char: "char",
    chaar: "char",
    चार: "char",
    paanch: "paanch",
    panch: "paanch",
    पांच: "paanch",
    पाँच: "paanch",
    das: "das",
    दस: "das",
};

export const PRODUCT_ALIASES = {
    aata: "aata",
    atta: "aata",
    आटा: "aata",
    flour: "aata",
    cheeni: "cheeni",
    chini: "cheeni",
    shakkar: "cheeni",
    shakar: "cheeni",
    चीनी: "cheeni",
    शक्कर: "cheeni",
    sugar: "cheeni",
    tel: "tel",
    तेल: "tel",
    oil: "tel",
    sarson: "sarson tel",
    mustard: "sarson tel",
    chawal: "chawal",
    chaawal: "chawal",
    rice: "chawal",
    चावल: "chawal",
    doodh: "doodh",
    dudh: "doodh",
    milk: "doodh",
    दूध: "doodh",
    dal: "dal",
    daal: "dal",
    दाल: "dal",
    chai: "chai",
    चाय: "chai",
    biscuit: "biscuit",
    बिस्किट: "biscuit",
    बिस्कुट: "biscuit",
    namak: "namak",
    नमक: "namak",
    salt: "namak",
    sabun: "sabun",
    साबुन: "sabun",
    soap: "sabun",
};

export function normalizeDigits(input) {
    let out = "";
    for (const ch of String(input || "")) {
        const code = ch.charCodeAt(0);
        out += code >= 0x0966 && code <= 0x096f ? String(code - 0x0966) : ch;
    }
    return out;
}

export function rupeesToPaise(text) {
    const clean = normalizeDigits(text).trim();
    if (!clean) return 0;
    if (!/^[0-9]+(?:\.[0-9]{1,2})?$/.test(clean)) return null;
    const [whole, frac = ""] = clean.split(".");
    const val = BigInt(whole) * 100n + BigInt(frac.padEnd(2, "0"));
    if (val > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    return Number(val);
}

export function formatPaise(paise) {
    const neg = paise < 0;
    const abs = BigInt(Math.abs(Math.trunc(paise || 0)));
    const rupees = abs / 100n;
    const frac = String(abs % 100n).padStart(2, "0");
    const rStr = rupees.toString();
    // Indian digit grouping: 1,23,456
    let grouped = rStr;
    if (rStr.length > 3) {
        const last3 = rStr.slice(-3);
        const rest = rStr.slice(0, -3);
        grouped = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + last3;
    }
    return (neg ? "−₹" : "₹") + (frac === "00" ? grouped : grouped + "." + frac);
}

export function formatBaseQty(qtyBase, basis) {
    const unit = basis === "KILO" ? "kg" : basis === "LITRE" ? "L" : "pcs";
    const divisor = basis === "PIECE" ? 1 : 1000;
    if (divisor === 1) return `${qtyBase} ${unit}`;
    const whole = Math.floor(Math.abs(qtyBase) / divisor);
    const rem = Math.abs(qtyBase) % divisor;
    const sign = qtyBase < 0 ? "−" : "";
    if (rem === 0) return `${sign}${whole} ${unit}`;
    const frac = String(rem).padStart(3, "0").replace(/0+$/, "");
    return `${sign}${whole}.${frac} ${unit}`;
}

export function proportional(value, quantity, basis) {
    const v = BigInt(value);
    const q = BigInt(quantity);
    const b = BigInt(basis);
    if (v < 0n || q < 0n || b <= 0n) throw new Error("Invalid proportional input");
    const rounded = (v * q + b / 2n) / b;
    if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("AMOUNT_TOO_LARGE");
    return Number(rounded);
}

export function crossedThreshold(before, after, threshold) {
    return threshold != null && before > threshold && after <= threshold;
}

export function baseQuantity(phrase, product) {
    const match = /^([a-z]+|[0-9]+)\s+([a-z]+)$/.exec(
        normalizeDigits(phrase).trim().toLowerCase(),
    );
    if (!match) return null;
    const [, word, unit] = match;
    let scale = null;
    if (product.basis === "KILO") {
        if (["kg", "kgs", "kilo", "kilos"].includes(unit)) scale = 1000n;
        else if (["g", "gm", "gms", "gram", "grams"].includes(unit)) scale = 1n;
    } else if (product.basis === "LITRE") {
        if (["l", "ltr", "litre", "litres", "liter", "liters"].includes(unit)) scale = 1000n;
        else if (unit === "ml") scale = 1n;
    } else if (product.basis === "PIECE") {
        if (["piece", "pieces", "pc", "pcs", "nag", "packet", "bottle"].includes(unit)) scale = 1n;
        else if (["darjan", "dozen"].includes(unit)) scale = 12n;
        else if (["peti", "bori", "dabba"].includes(unit)) {
            if (!product.packSize || product.packSize <= 0) return null;
            scale = BigInt(product.packSize);
        }
    }
    if (scale === null) return null;
    if (Object.hasOwn(QUARTERS, word)) {
        const scaled = QUARTERS[word] * scale;
        if (scaled % 4n !== 0n) return null;
        return Number(scaled / 4n);
    }
    if (!/^[0-9]+$/.test(word)) return null;
    const count = BigInt(word);
    if (count <= 0n) return null;
    return Number(count * scale);
}

export function previewSale({ lines, cashPaise = 0, upiClaimPaise = 0, customer = null }) {
    if (!lines || !lines.length) return { error: "CHECK_QUANTITY" };
    if (cashPaise < 0 || upiClaimPaise < 0) return { error: "CHECK_PAYMENT" };
    if (customer && customer.balancePaise < 0) return { error: "REVIEW_ADVANCE" };

    const remaining = new Map();
    const quoted = [];
    let bill = 0;

    for (const { product, quantity } of lines) {
        if (!product || !product.id || product.pricePaise <= 0) return { error: "CHECK_PRODUCT" };
        if (product.stock > 0 && product.valuePaise == null) {
            return { error: "OPENING_COST_REQUIRED", productId: product.id };
        }
        const units = baseQuantity(quantity, product);
        if (units == null || units <= 0) return { error: "CHECK_QUANTITY", productId: product.id };
        const avail = remaining.has(product.id) ? remaining.get(product.id) : product.stock;
        if (units > avail) return { error: "CHECK_STOCK", productId: product.id };
        remaining.set(product.id, avail - units);
        const basisUnits = Number(UNIT_BASIS[product.basis]);
        const lineTotal = proportional(product.pricePaise, units, basisUnits);
        if (lineTotal <= 0) return { error: "CHECK_PAYMENT" };
        quoted.push({
            productId: product.id,
            productName: product.name,
            quantityBase: units,
            basis: product.basis,
            unitPricePaise: product.pricePaise,
            totalPaise: lineTotal,
        });
        bill += lineTotal;
    }

    if (cashPaise > bill || upiClaimPaise > bill - cashPaise) return { error: "CHECK_PAYMENT" };
    const outstanding = bill - cashPaise;
    if (outstanding > 0 && !customer) return { error: "MISSING_CUSTOMER" };
    const newCreditPaise = outstanding - upiClaimPaise;
    return {
        type: "SALE",
        customerId: customer?.id ?? null,
        customerName: customer?.name ?? null,
        salesPaise: bill,
        cashPaise,
        pendingUpiPaise: upiClaimPaise,
        newCreditPaise,
        balanceChangePaise: outstanding,
        balanceAfterPaise: customer ? customer.balancePaise + outstanding : null,
        stockAfter: Object.fromEntries(remaining),
        items: quoted,
    };
}

export function previewRepayment({ customer, cashPaise = 0, upiClaimPaise = 0 }) {
    if (!customer) return { error: "MISSING_CUSTOMER" };
    const total = cashPaise + upiClaimPaise;
    if (total <= 0 || cashPaise < 0 || upiClaimPaise < 0) return { error: "CHECK_PAYMENT" };
    const collectible = customer.balancePaise - (customer.pendingUpiPaise || 0);
    if (cashPaise > collectible) return { error: "CHECK_PAYMENT" };
    if (upiClaimPaise > collectible - cashPaise) return { error: "CHECK_PAYMENT" };
    return {
        type: "PAYMENT",
        customerId: customer.id,
        customerName: customer.name,
        salesPaise: 0,
        cashPaise,
        pendingUpiPaise: upiClaimPaise,
        newCreditPaise: 0,
        balanceChangePaise: -cashPaise,
        balanceAfterPaise: customer.balancePaise - cashPaise,
        items: [],
    };
}

export function previewDirectCredit({ customer, amountPaise }) {
    if (!customer) return { error: "MISSING_CUSTOMER" };
    if (!amountPaise || amountPaise <= 0) return { error: "CHECK_PAYMENT" };
    return {
        type: "CREDIT",
        customerId: customer.id,
        customerName: customer.name,
        salesPaise: amountPaise,
        cashPaise: 0,
        pendingUpiPaise: 0,
        newCreditPaise: amountPaise,
        balanceChangePaise: amountPaise,
        balanceAfterPaise: customer.balancePaise + amountPaise,
        items: [],
    };
}

function titleCasePreserveDevanagari(text) {
    return text
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => (/^[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w))
        .join(" ");
}

const SPOKEN_ONES = {
    ek: 1, एक: 1, do: 2, दो: 2, teen: 3, तीन: 3, char: 4, chaar: 4, चार: 4,
    paanch: 5, panch: 5, पांच: 5, पाँच: 5, chhe: 6, chhah: 6, छह: 6, छे: 6,
    saat: 7, सात: 7, aath: 8, आठ: 8, nau: 9, नौ: 9, das: 10, दस: 10,
    gyarah: 11, ग्यारह: 11, barah: 12, बारह: 12, pandrah: 15, पंद्रह: 15, पन्द्रह: 15,
    bees: 20, bis: 20, बीस: 20, pachees: 25, पच्चीस: 25,
    tees: 30, tis: 30, तीस: 30, chalis: 40, chaalis: 40, चालीस: 40,
    pachas: 50, pachaas: 50, पचास: 50, saath: 60, साठ: 60,
    sattar: 70, सत्तर: 70, assi: 80, अस्सी: 80, nabbe: 90, नब्बे: 90,
};

/** Converts spoken Hindi/Hinglish numbers (e.g. "पांच सौ", "पचास", "बीस") into ASCII digit strings. */
export function spokenNumbersToDigits(text) {
    const tokens = String(text || "").split(/\s+/);
    const out = [];
    for (let i = 0; i < tokens.length; i++) {
        const w = tokens[i];
        const next = tokens[i + 1];
        if ((next === "sau" || next === "सौ" || next === "hundred") && Object.hasOwn(SPOKEN_ONES, w)) {
            out.push(String(SPOKEN_ONES[w] * 100));
            i++;
            continue;
        }
        if ((next === "hazaar" || next === "hazar" || next === "हज़ार" || next === "हजार") && Object.hasOwn(SPOKEN_ONES, w)) {
            out.push(String(SPOKEN_ONES[w] * 1000));
            i++;
            continue;
        }
        if (w === "sau" || w === "सौ") {
            out.push("100");
            continue;
        }
        if (w === "hazaar" || w === "hazar" || w === "हज़ार" || w === "हजार") {
            out.push("1000");
            continue;
        }
        // Preserve quantity words when immediately followed by a unit (e.g. "do kilo", "दो किलो")
        if (Object.hasOwn(SPOKEN_ONES, w) && next && Object.hasOwn(UNIT_WORDS, next)) {
            out.push(w);
            continue;
        }
        // Preserve Hindi imperative verb "kar do / लिख दो / दे दो / सेव कर दो" (do ≠ 2)
        const prev = tokens[i - 1];
        if ((w === "do" || w === "दो") && ["kar", "likh", "de", "rehne", "chhod", "बना", "कर", "लिख", "दे", "रहने", "छोड़"].includes(prev)) {
            out.push(w);
            continue;
        }
        if (Object.hasOwn(SPOKEN_ONES, w)) {
            out.push(String(SPOKEN_ONES[w]));
            continue;
        }
        out.push(w);
    }
    return out.join(" ");
}

function cleanText(raw) {
    const base = normalizeDigits(raw)
        .trim()
        .toLowerCase()
        .replace(/^(?:(?:hello|हेलो|हैलो)\s+)?(?:munim(?:ji)?|मुनीम(?:\s*जी)?)\s*[,।]?\s*/u, "")
        .replace(/[?,!।]+|\.(?![0-9])/gu, " ")
        .replace(/\s+/g, " ")
        .trim();
    return spokenNumbersToDigits(base);
}

function extractRatePaise(q) {
    const m = /([0-9]+(?:\.[0-9]{1,2})?)\s*(?:rupaye|rs|रुपये|₹)\s*(?:kilo|kg|litre|liter|bottle|piece|के हिसाब|किलो|लीटर|पीस)?/u.exec(q);
    return m ? rupeesToPaise(m[1]) : null;
}

function extractItems(q, fallbackRatePaise) {
    const body = q
        .replace(/^[a-z\u0900-\u097f ]+?\s+(?:ko|को)\s+/u, "")
        .replace(/\s+(?:aaya|aayi|aaye|di|diya|diye|hai|hain|आया|आई|आए|दी|दिया|दिए|है|हैं).*$/u, "");
    const clauses = body.split(/\s+(?:aur|and|और)\s+|,\s*/u);
    const found = [];
    for (const clause of clauses) {
        const tokens = clause.trim().split(/\s+/).filter(Boolean);
        for (let i = 0; i + 2 < tokens.length; i++) {
            const rawQty = tokens[i];
            const qty =
                HINDI_QTY_WORDS[rawQty] || (/^[0-9]+$/.test(rawQty) ? rawQty : null);
            const unit = UNIT_WORDS[tokens[i + 1]];
            if (qty && unit) {
                const prodToken = tokens[i + 2];
                const product = PRODUCT_ALIASES[prodToken] || prodToken;
                found.push({
                    product,
                    quantity: `${qty} ${unit}`,
                    ratePaise: found.length === 0 ? fallbackRatePaise : null,
                });
                i += 2;
            }
        }
    }
    return found;
}

function findKnownProduct(q) {
    for (const token of q.split(/\s+/)) {
        if (PRODUCT_ALIASES[token]) return PRODUCT_ALIASES[token];
    }
    return null;
}

export function parseHinglish(raw) {
    const q = cleanText(raw);
    if (!q) return { intent: "UNKNOWN", raw };

    if (/(^| )(rehne do|rahne do|cancel|ruko|mat|मत|ruk jao|chhodo|रहने दो|रद्द|रुको|छोड़ो)( |$)/u.test(q)) {
        return { intent: "CANCEL_TRANSACTION", raw };
    }
    if (/[0-9]\.[0-9]{3}|[0-9]\.[0-9]+\.|[0-9],[0-9]|(^| )\.[0-9]/u.test(normalizeDigits(raw))) return {intent:"UNKNOWN", raw};
    const corr = /([0-9]+(?:\.[0-9]{1,2})?)\s*(?:nahi|nahin|नहीं)\s*([0-9]+(?:\.[0-9]{1,2})?)/u.exec(q);
    if (corr) {
        const oldAmountPaise = rupeesToPaise(corr[1]);
        const newAmountPaise = rupeesToPaise(corr[2]);
        if (oldAmountPaise != null && newAmountPaise != null) {
            return { intent: "CORRECT_TRANSACTION", raw, oldAmountPaise, newAmountPaise };
        }
    }
    if (/(^| )(nahi|nahin|नहीं|नही|no)( |$)/u.test(q)) return {intent:"CANCEL_TRANSACTION", raw};
    if (/^(save kar do|haan save kar do|haan likh do|yes save|confirm and save|सेव कर दो|हाँ सेव कर दो|हां सेव कर दो|हाँ लिख दो)$/u.test(q)) {
        return { intent: "CONFIRM", raw };
    }
    const createCust = /^(?:naya grahak|new customer|grahak jodo|add customer|नया ग्राहक|ग्राहक जोड़ो)(?:\s+(?:jodo|add|बनाओ|जोड़ो))?\s+(.+)$/u.exec(q);
    if (createCust) {
        return { intent: "CREATE_CUSTOMER", raw, customer: titleCasePreserveDevanagari(createCust[1]) };
    }
    if (/(profit|munafa|kamayi|kamai|मुनाफा|लाभ|कमाई|फायदा)/u.test(q)) {
        return { intent: "CHECK_PROFIT", raw };
    }
    if (/(khatam hone wala|low stock|kam stock|kaunsa samaan|konsa saman|kya khatam|कम स्टॉक|खत्म होने वाला|कौनसा सामान|कौन सा सामान)/u.test(q)) {
        return { intent: "LOW_STOCK_REPORT", raw };
    }
    if (/(kitni sale|aaj ki sale|aaj ka hisaab|aaj ka hisab|daily summary|total sale|biki|bikri|आज कितनी बिक्री|आज का हिसाब|बिक्री)/u.test(q)) {
        return { intent: "DAILY_SUMMARY", raw };
    }

    const cashMatch = /([0-9]+(?:\.[0-9]{1,2})?)\s*(?:rupaye|rs|रुपये|₹)?\s*(?:cash|nakad|नकद)/u.exec(q);
    const upiMatch = /([0-9]+(?:\.[0-9]{1,2})?)\s*(?:rupaye|rs|रुपये|₹)?\s*(?:upi|यूपीआई|online|ऑनलाइन|phone ?pe|paytm|gpay|google pay|फोनपे|पेटीएम|गूगल पे)/u.exec(q);
    if (cashMatch && upiMatch && !extractItems(q, null).length && /(mila|mile|diye|diya|payment|paid|मिला|मिले|दिए|दिया)/u.test(q)) {
        const cashPaise = rupeesToPaise(cashMatch[1]);
        const upiPaise = rupeesToPaise(upiMatch[1]);
        const verbMatch = /\s+(?:ne|ko|ने|को)\s+/u.exec(q);
        const prefix = verbMatch ? q.slice(0, verbMatch.index).trim() : "";
        const customer = prefix && !/\d/.test(prefix) ? titleCasePreserveDevanagari(prefix) : null;
        return {
            intent: "RECORD_REPAYMENT",
            raw,
            customer,
            amountPaise: cashPaise + upiPaise,
            cashPaise,
            upiPaise,
            upiStatus: "PENDING",
        };
    }

    if (/(payment ki|pay kiya|bhugtan|supplier|traders|distributors|सप्लायर|भुगतान)/u.test(q)) {
        const ko = /^(.+?)\s+(?:ko|को)\s+([0-9]+(?:\.[0-9]{1,2})?)/u.exec(q);
        if (ko) {
            return {
                intent: "RECORD_SUPPLIER_PAYMENT",
                raw,
                supplier: titleCasePreserveDevanagari(ko[1]),
                amountPaise: rupeesToPaise(ko[2]),
            };
        }
    }

    if (/(kitna|kitne|kitni|कितना|कितने|कितनी)/u.test(q) && /(udhar|udhaar|baki|baaki|bakaya|paisa|paise|khata|balance|उधार|बाकी|बकाया|पैसा|खाता)/u.test(q)) {
        const m = /^(?:ab|अब\s+)?(.+?)\s+(?:(?:ka|ke|ki|का|के|की)\s+|(?=kitna|kitni|kitne|कितना|कितनी|कितने))/u.exec(q);
        if (m) return { intent: "CHECK_BALANCE", raw, customer: titleCasePreserveDevanagari(m[1].replace(/^(?:ab|अब)\s+/u, "")) };
    }

    if (/(kitna|kitne|kitni|stock|bacha|bachi|bache|कितना|कितने|कितनी|स्टॉक|बचा|बची|बचे)/u.test(q)) {
        const prod = findKnownProduct(q);
        if (prod) return { intent: "CHECK_STOCK", raw, items: [{ product: prod }] };
    }

    if (/(aaya|aayi|aaye|naya maal|stock in|delivery|आया|आई|आए|नया माल|खरीद)/u.test(q)) {
        const items = extractItems(q, extractRatePaise(q));
        const supMatch = /(?:se|from|से)\s+([a-z\u0900-\u097f ]+?)(?:\s+(?:se|aaya|aayi|आया|आई|$))/u.exec(q);
        if (items.length) {
            return {
                intent: "RECORD_PURCHASE",
                raw,
                supplier: supMatch ? titleCasePreserveDevanagari(supMatch[1]) : null,
                items,
            };
        }
    }

    if (/(de diye|de diya|diye|diya|mila|mile|vasooli|jama|वसूली|जमा|दे दिए|दे दिया|दिए|दिया|मिला)/u.test(q) && /(^| )(ne|ने)( |$)/u.test(q)) {
        const m = /^(.+?)\s+(?:ne|ने)\s+([0-9]+(?:\.[0-9]{1,2})?)/u.exec(q);
        if (m) {
            const amountPaise = rupeesToPaise(m[2]);
            const isUpi = Boolean(upiMatch);
            return {
                intent: "RECORD_REPAYMENT",
                raw,
                customer: titleCasePreserveDevanagari(m[1]),
                amountPaise,
                cashPaise: isUpi ? 0 : amountPaise,
                upiPaise: isUpi ? amountPaise : 0,
                upiStatus: isUpi ? "PENDING" : "NA",
            };
        }
    }

    const credit = /^(.+?)\s+(?:ke naam|ke khate|ka|ke|के नाम|के खाते|का|के)\s+([0-9]+(?:\.[0-9]{1,2})?)\s*(?:rupaye|rs|रुपये|₹)?.*(?:udhar|udhaar|likh|उधार|लिख)/u.exec(q);
    if (credit) {
        return {
            intent: "ADD_CREDIT",
            raw,
            customer: titleCasePreserveDevanagari(credit[1]),
            amountPaise: rupeesToPaise(credit[2]),
            cashPaise: 0,
        };
    }

    const items = extractItems(q, extractRatePaise(q));
    if (items.length && /(di|diya|diye|becha|bechi|sold|sale|ले गया|दी|दिया|दिए|बेचा|बेची|को)/u.test(q)) {
        const custMatch = /^(.+?)\s+(?:ko|को)\s+/u.exec(q);
        const cashPaise = cashMatch ? rupeesToPaise(cashMatch[1]) : null;
        const upiPaise = upiMatch ? rupeesToPaise(upiMatch[1]) : null;
        return {
            intent: "RECORD_SALE",
            raw,
            customer: custMatch ? titleCasePreserveDevanagari(custMatch[1]) : null,
            items,
            cashPaise,
            upiPaise,
            upiStatus: (upiPaise || 0) > 0 ? "PENDING" : "NA",
        };
    }

    return { intent: "UNKNOWN", raw };
}

export function matchEntities(query, list) {
    const q = normalizeDigits(query).trim().toLowerCase();
    if (!q) return [];
    const canonical = PRODUCT_ALIASES[q] || q;
    const exact = list.filter((row) => {
        const name = (row.name || "").toLowerCase();
        const aliases = (row.aliases || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
        return name === q || name === canonical || aliases.includes(q) || aliases.includes(canonical);
    });
    if (exact.length) return exact;
    return list.filter((row) => {
        const name = (row.name || "").toLowerCase();
        const aliases = (row.aliases || "").toLowerCase();
        return name.includes(q) || name.includes(canonical) || aliases.includes(q) || aliases.includes(canonical);
    });
}
