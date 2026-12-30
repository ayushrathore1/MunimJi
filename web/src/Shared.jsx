import { createContext, useContext } from "react";
import { Package, ChevronRight, ShoppingBag, ArrowDownLeft, ArrowUpRight, Check } from "lucide-react";
const types = {
    sale: ["Sale", "बिक्री", ShoppingBag, "green"],
    repayment: ["Payment in", "वसूली", ArrowDownLeft, "blue"],
    purchase: ["Purchase", "खरीद", Package, "orange"],
    paid: ["Payment out", "भुगतान", ArrowUpRight, "purple"],
};
const modes = { Cash: "नकद", Credit: "उधार", Split: "नकद + उधार", "UPI pending": "यूपीआई लंबित" };
const Context = createContext(null);
const useShop = () => useContext(Context);
function Transactions({ rows }) {
    const { t, show } = useShop();
    return (
        <div className="transactions">
            {rows.map((row) => {
                const [name, type, amount, time, mode] = row;
                const [en, h, Icon, color] = types[type];
                return (
                    <button
                        className={"row " + color}
                        key={time}
                        onClick={() => show({ kind: "receipt", row })}
                    >
                        <span className="tile">
                            <Icon />
                        </span>
                        <span className="desc">
                            {name === "Walk-in customer" ? t(name, "नकद ग्राहक") : name}
                            <small>
                                {t(en, h)} <i>•</i> {time}
                            </small>
                        </span>
                        <span className={"chip " + mode.split(" ")[0]}>{t(mode, modes[mode])}</span>
                        <strong className={type === "repayment" ? "plus" : ""}>
                            {type === "repayment"
                                ? "+ "
                                : type === "paid" || type === "purchase"
                                  ? "− "
                                  : ""}
                            {amount}
                        </strong>
                        <ChevronRight className="chev" />
                    </button>
                );
            })}
        </div>
    );
}
function Empty() {
    const { t } = useShop();
    return (
        <p className="empty">
            {t("No matches. Try another name or item.", "कुछ नहीं मिला। दूसरा नाम लिखें।")}
        </p>
    );
}
function Person({ person, vendor }) {
    const { t, show } = useShop();
    return (
        <button className="row" onClick={() => show({ kind: "person", person, vendor })}>
            <span className="avatar">{person[1]}</span>
            <span className="desc">
                {person[0]}
                <small>{person[2]}</small>
            </span>
            <span className="right">
                {person[3]}
                <small>{vendor ? t("To pay", "देना है") : t("To collect", "लेना है")}</small>
            </span>
            <ChevronRight className="chev" />
        </button>
    );
}
function Option({ icon: Icon = ChevronRight, title, note, act, active }) {
    return (
        <button className="row option" onClick={act}>
            <span className="tile pale">
                <Icon />
            </span>
            <span className="desc">
                {title}
                {note && <small>{note}</small>}
            </span>
            {active ? <Check /> : <ChevronRight className="chev" />}
        </button>
    );
}

export { Context, useShop, types, modes, Transactions, Empty, Person, Option };
