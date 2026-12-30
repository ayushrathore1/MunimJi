import { ask } from "./ask.js";

export function localVoice(voices) {
    const local = voices.filter((v) => v.localService === true);
    return (
        local.find((v) => /^hi([-_]|$)/i.test(v.lang)) || local.find((v) => /^en([-_]|$)/i.test(v.lang))
    );
}

export function voiceAnswer(transcript) {
    const text = transcript
        .trim()
        .replace(/^(?:(?:हेलो|हैलो|hello)\s+)?(?:मुनीम|munim)\s*(?:जी|ji)?\s*[,।]?\s*/i, "")
        .replace(/यू\s*पी\s*आई/g, "यूपीआई");
    const match = ask(text);
    const reply = (hi, en, auto = true) => ({ kind: match.kind, hi, en, auto });
    switch (match.kind) {
        case "product": {
            const [name, hindi, , quantity] = match.item;
            const units = quantity
                .replace(" kg", " किलो")
                .replace(" L", " लीटर")
                .replace(" pcs", name === "Cooking oil" ? " बोतलें" : " पैकेट");
            return reply(
                hindi + " उपलब्ध है। " + units + "।",
                name +
                    " in stock. " +
                    quantity.replace(" L", " litres").replace(" pcs", " pieces") +
                    ".",
            );
        }
        case "choose":
            return reply("कौन से रमेश? नाम चुनें।", "Which Ramesh? Choose a customer.");
        case "oils":
            return reply(
                "कौन सा तेल? सरसों का या बोतल वाला?",
                "Which oil? Mustard or bottled cooking oil?",
            );
        case "person": {
            const [name, , , amount] = match.person;
            return reply(
                name + " से " + amount.slice(1) + " रुपये लेने हैं।",
                name + " owes " + amount.slice(1) + " rupees.",
                false,
            );
        }
        case "receipt":
            return reply(
                "मोहन के " + match.row[2].slice(1) + " रुपये के यूपीआई भुगतान की पुष्टि बाकी है।",
                "Mohan's UPI payment of " + match.row[2].slice(1) + " rupees is still unverified.",
                false,
            );
        case "cancel":
            return reply("रद्द किया। कोई बदलाव नहीं हुआ।", "Cancelled. Nothing changed.");
        default:
            return {
                kind: "unknown",
                auto: true,
                hi: "समझ नहीं आया। एक सामान या ग्राहक के बारे में पूछें।",
                en: "I didn't catch that. Ask about one item or customer.",
            };
    }
}

// A short answer can only select an option from the immediately preceding turn.
export function followUp(kind, text) {
    const word = text.trim();
    if (kind === "choose" && /^(रमेश )?(कुमार|यादव)$/.test(word))
        return "रमेश " + word.split(" ").at(-1) + " का उधार";
    if (kind === "oils") {
        if (/^(सरसों|सरसों का)$/.test(word)) return "सरसों का तेल कितना है";
        if (/^(बोतल|बोतल वाला)$/.test(word)) return "बोतल वाला तेल कितना है";
    }
    return text;
}
