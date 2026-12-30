// Only map known alternate spellings. Never consult sample people, items or amounts.
const aliases = new Map();
for (const names of [
    "aata atta आटा flour",
    "cheeni चीनी chini sugar",
    "doodh dudh milk दूध",
    "tel oil तेल",
    "sarson mustard सरसों",
    "daal dal दाल",
    "chawal rice चावल",
    "chai tea चाय",
    "patti पत्ती",
    "ramesh रमेश",
    "kumar कुमार",
    "yadav यादव",
    "mohan मोहन",
    "anita अनीता",
    "priya प्रिया",
    "sunita सुनीता",
    "shyam श्याम",
])
    for (const w of names.split(" ")) aliases.set(w, names.split(" ")[0]);
const norm = (s) => s.normalize("NFC").toLowerCase().trim().replace(/\s+/g, " ");
const canonical = (s) =>
    norm(s)
        .split(" ")
        .map((w) => aliases.get(w) || w)
        .join(" ");
const unknown = {
    kind: "unknown",
    auto: true,
    hi: "एक सामान का स्टॉक या ग्राहक का पूरा नाम और उधार पूछें।",
    en: "Ask for one saved item or a customer's full name and balance.",
};

function account(person, pending) {
    const amount = (pending ? person.pending : person.due).replace(/^₹/, "");
    return {
        kind: "person",
        auto: false,
        hi:
            person.name +
            " · " +
            (pending ? "यूपीआई की पुष्टि बाकी" : "उधार") +
            " " +
            amount +
            " रुपये।",
        en: person.name + (pending ? " · Unverified UPI ₹" : " · Balance ₹") + amount,
    };
}

export function shopAnswer(shop, question, previous) {
    const text = norm(question)
        .replace(/^(?:हेलो )?मुनीम जी /, "")
        .replace(/यू पी आई/g, "यूपीआई")
        .replace(/[?।!]+$/, "");
    if (/(^| )(cancel|रद्द|रहने दो|rehne do)( |$)/u.test(text))
        return { kind: "cancel", auto: true, hi: "रद्द किया।", en: "Cancelled." };
    if (previous?.kind === "customerChoice" && text) {
        const choices = previous.options.filter(
            (o) =>
                canonical(o.label) === canonical(text) ||
                canonical(o.label).endsWith(" " + canonical(text)),
        );
        if (choices.length === 1) return choices[0].answer;
    }
    const words = text.split(" ");
    const has = (re) => words.some((w) => re.test(w));
    const pending = has(/^(upi|यूपीआई)$/);
    const debt = has(/^(उधार|udhaar|udhar|खाता|khata|बाकी|baaki|baki|balance|बकाया)$/);
    const stock = has(/^(stock|स्टॉक|बचा|बची|बचे|bacha|bachi|left)$/);
    if (
        !text ||
        text.length > 120 ||
        (stock && (debt || pending)) ||
        (pending && !has(/^(pending|पेंडिंग)$/))
    )
        return unknown;
    const subject = canonical(
        words
            .filter(
                (w) =>
                    !/^(ka|ki|ke|का|की|के|hai|है|हैं|kitna|kitne|kitni|कितना|कितने|कितनी|उधार|udhaar|udhar|खाता|khata|बाकी|baaki|baki|balance|बकाया|stock|स्टॉक|बचा|बची|बचे|bacha|bachi|left|upi|यूपीआई|pending|पेंडिंग)$/.test(
                        w,
                    ),
            )
            .join(" "),
    );
    if (!subject) return unknown;
    if (debt || pending) {
        const matches = shop.customers.filter(
            (c) => canonical(c.name) === subject || canonical(c.name).startsWith(subject + " "),
        );
        if (matches.length > 1)
            return {
                kind: "customerChoice",
                auto: true,
                hi: "कौन से ग्राहक? पूरा नाम चुनें।",
                en: "Which customer? Select a full name.",
                options: matches.map((c) => ({
                    label: c.name,
                    answer: account(c, pending),
                })),
            };
        if (matches.length !== 1 || canonical(matches[0].name) !== subject) return unknown;
        return account(matches[0], pending);
    }
    if (!stock && !has(/^(kitna|kitni|kitne|कितना|कितनी|कितने)$/)) return unknown;
    const items = shop.items.filter((i) => canonical(i.name) === subject);
    if (items.length !== 1) return unknown;
    const item = items[0],
        left = item.remaining.replace(" kg", " किलो").replace(" L", " लीटर").replace(" pcs", " नग");
    return {
        kind: "product",
        auto: true,
        hi: item.name + " " + left + " बचा है।",
        en: item.name + " in stock. " + item.remaining + ".",
    };
}
