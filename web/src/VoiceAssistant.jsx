import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Send, Volume2, VolumeX, X, Check, RotateCcw, AlertTriangle, Sparkles, ShieldCheck, Radio } from "lucide-react";
import {
    parseHinglish,
    rupeesToPaise,
    matchEntities,
    previewSale,
    previewRepayment,
    previewDirectCredit,
    formatPaise,
    formatBaseQty,
    baseQuantity,
    proportional,
    UNIT_BASIS,
} from "./pwaLedger.js";
import { createSpeaker, spokenHindi } from "./hindiReply.js";
import { buildShopGrammar, loadHindi, listen } from "./mic.js";
import {
    commitCustomer,
    commitTransaction,
    prepareDraft,
    computeMetrics,
} from "./storage.js";

export function VoiceAssistant({ state, hi, onClose, onSaved, initialPrompt = "" }) {
    const t = (en, h) => (hi ? h : en);
    const [speaker] = useState(createSpeaker);
    const [sound,setSound] = useState("");
    const [muted,setMuted] = useState(() => {
        try { return localStorage.getItem("munimji.mute") === "yes"; } catch { return false; }
    });
    const mutedRef = useRef(muted);
    const [phase, setPhase] = useState("IDLE"); // IDLE | LISTENING | UNDERSTANDING | CLARIFYING | DRAFT_READBACK | CONFIRMED | CANCELLED
    const [input, setInput] = useState(initialPrompt);
    const [messages, setMessages] = useState(() => [
        {
            role: "assistant",
            spoken: "नमस्ते! बिक्री, उधार, वसूली या स्टॉक के बारे में पूछिए।",
            text: t(
                "Try “Ramesh ke naam 500 rupaye udhaar likh do”. I’ll read it back before you save.",
                "नमस्ते! हिंदी या हिंग्लिश में बिक्री, उधार, वसूली, खरीद या कोई सवाल बोलें या लिखें।",
            ),
        },
    ]);
    const [draft, setDraft] = useState(null);
    const [pendingContext, setPendingContext] = useState(null); // for clarification / multi-turn
    const [choices, setChoices] = useState([]);
    const [micError, setMicError] = useState("");
    const [energy, setEnergy] = useState([0.18, 0.3, 0.22, 0.36, 0.2, 0.28, 0.16]);
    const [engineMode, setEngineMode] = useState("offline"); // "offline" (default Vosk+Silero) | "online" (opt-in Web Speech)
    const [onlineConsent, setOnlineConsent] = useState(false);
    const [packProgress, setPackProgress] = useState("");
    const [voskStatus, setVoskStatus] = useState("idle"); // idle | loading | ready | error
    const [liveMode, setLiveMode] = useState(false);
    const recRef = useRef(null);
    const voskModelRef = useRef(null);
    const voskAbortRef = useRef(null);
    const voskTurnRef = useRef(null);
    const liveRef = useRef(false);
    const streamRef = useRef(null);
    const rafRef = useRef(null);
    const ctxRef = useRef(null);
    const endRef = useRef(null);
    const stateRef = useRef(state);
    stateRef.current = state;
    const saving = useRef(false);
    const generation = useRef(0);
    const followUp = useRef(null);
    const utterance = useRef(null);
    utterance.current = handleUtterance;
    const draftRef = useRef(draft);
    draftRef.current = draft;

    useEffect(() => {
        endRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, draft, choices]);

    useEffect(() => {
        function hide() {
            if (!document.hidden) return;
            liveRef.current=false; setLiveMode(false); stopMic();
            setDraft(null);setPendingContext(null);setChoices([]);setInput("");setPhase("IDLE");
        }
        document.addEventListener("visibilitychange",hide);
        return () => {
            document.removeEventListener("visibilitychange",hide);
            liveRef.current = false;
            stopMic();
            speaker.close();
            voskAbortRef.current?.abort();
            voskModelRef.current?.model?.worker?.terminate();
            voskModelRef.current = null;
        };
    }, []);

    function addMsg(role, text, extra = {}) {
        setMessages((prev) => [...prev, { role, text, ...extra }]);
    }

    function stopMic() {
        generation.current++;
        clearTimeout(followUp.current);
        if (!voskModelRef.current && voskAbortRef.current) {
            voskAbortRef.current.abort();
            setVoskStatus("idle");
        }
        if (recRef.current) {
            recRef.current.onend = recRef.current.onerror = recRef.current.onresult = null;
        }
        voskTurnRef.current?.cancel();
        voskTurnRef.current = null;
        try {
            recRef.current?.stop();
        } catch {
            // ignore
        }
        recRef.current = null;
        speaker.cancel();
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
        streamRef.current?.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
        if (ctxRef.current && ctxRef.current.state !== "closed") {
            ctxRef.current.close().catch(() => {});
        }
        ctxRef.current = null;
    }

    async function ensureOfflineModel() {
        if (voskModelRef.current) return voskModelRef.current;
        setVoskStatus("loading");
        setPackProgress("");
        setMicError("");
        const ctrl = new AbortController();
        voskAbortRef.current = ctrl;
        try {
            const loaded = await loadHindi(ctrl.signal, (done,total) => {
                if (!ctrl.signal.aborted) setPackProgress(done + "/" + total);
            });
            if (!ctrl.signal.aborted) {
                voskModelRef.current = loaded;
                setVoskStatus("ready");
                return loaded;
            }
        } catch (err) {
            if (!ctrl.signal.aborted) {
                ctrl.abort();
                setVoskStatus("error");
                const part = err.message.match(/^PART (\d+)$/)?.[1];
                setMicError(err.message === "UNSUPPORTED"
                    ? t("Open the HTTPS site in an updated Chrome or Edge with microphone access.", "अपडेट किए गए Chrome या Edge में HTTPS लिंक खोलें और माइक की अनुमति दें।")
                    : !navigator.onLine
                    ? t("Hindi pack incomplete. Reconnect and retry to resume.", "हिंदी पैक अधूरा है। इंटरनेट जोड़कर फिर कोशिश करें।")
                    : part
                    ? t(`Part ${part} failed verification or download. Retry to resume.`, `भाग ${part} डाउनलोड या जाँच में विफल रहा। फिर कोशिश करें।`)
                    : err.message === "TIMEOUT"
                    ? t("Voice setup timed out. Retry on a stable connection.", "वॉइस सेटअप में देर हुई। अच्छे इंटरनेट पर फिर कोशिश करें।")
                    : err.message === "ENGINE"
                    ? t("Hindi recognizer could not start. Close other tabs and retry.", "हिंदी पहचान शुरू नहीं हुई। दूसरे टैब बंद करके फिर कोशिश करें।")
                    : t("Voice script unavailable. Reconnect and retry.", "वॉइस फ़ाइल नहीं मिली। इंटरनेट जोड़कर फिर कोशिश करें।"));
            }
        }
        return null;
    }

    async function startOfflineListening(continuous = false) {
        stopMic();
        const token = generation.current;
        const model = await ensureOfflineModel();
        if (token !== generation.current) return;
        if (!model) {
            setPhase(draftRef.current ? "DRAFT_READBACK" : "IDLE");
            return;
        }
        liveRef.current = continuous;
        setLiveMode(continuous);
        setPhase("PREPARING");
        setMicError("");
        const dynamicGrammar = buildShopGrammar(stateRef.current);
        voskTurnRef.current = listen(model, {
            customGrammar: dynamicGrammar,
            level: volume => setEnergy([0.3,0.6,0.9,1,0.9,0.6,0.3].map(scale=>Math.max(.12,scale*volume))),
            openVocab: false,
            started: () => setPhase("LISTENING"),
            error: (reason) => {
                liveRef.current = false;
                setLiveMode(false);
                setPhase(draftRef.current ? "DRAFT_READBACK" : "IDLE");
                setMicError(
                    reason === "denied"
                        ? t("Microphone permission denied.", "माइक की अनुमति नहीं मिली।")
                        : t("Offline mic failed. Try again or type.", "ऑफ़लाइन माइक विफल हुआ। फिर कोशिश करें।"),
                );
            },
            answer: (text) => {
                voskTurnRef.current = null;
                const clean = String(text || "").trim();
                if (clean.includes("[unk]")) {
                    liveRef.current = false;
                    setLiveMode(false);
                    setDraft(null);
                    setPendingContext(null);
                    setChoices([]);
                    setPhase("IDLE");
                    setMicError(t("Unclear speech. Please repeat the full entry.", "आवाज़ स्पष्ट नहीं थी। पूरी एंट्री फिर बोलें।"));
                    return;
                }
                if (!clean) {
                    liveRef.current = false;
                    setLiveMode(false);
                    setPhase(draftRef.current ? "DRAFT_READBACK" : "IDLE");
                    return;
                }
                utterance.current(clean);
            },
        });
    }

    async function startVisualizer(token) {
        if (!navigator.mediaDevices?.getUserMedia) return;
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
            });
            if (token !== generation.current) {stream.getTracks().forEach(track=>track.stop());return;}
            streamRef.current = stream;
            const ctx = new AudioContext();
            ctxRef.current = ctx;
            const src = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 64;
            src.connect(analyser);
            const data = new Uint8Array(analyser.frequencyBinCount);
            const tick = () => {
                analyser.getByteFrequencyData(data);
                const bars = [2, 5, 8, 11, 14, 17, 20].map((idx) =>
                    Math.max(0.14, Math.min(1, (data[idx] || 0) / 190)),
                );
                setEnergy(bars);
                rafRef.current = requestAnimationFrame(tick);
            };
            tick();
        } catch {
            // Visualizer optional if mic blocked
        }
    }

    function startListening(continuous = false) {
        if (!mutedRef.current) speaker.prepare();
        setMicError("");
        speaker.cancel();
        if (engineMode === "offline") {
            startOfflineListening(continuous);
            return;
        }
        if (!onlineConsent) {
            setMicError(
                t(
                    "Enable explicit consent above to use online browser voice recognition.",
                    "ऑनलाइन ब्राउज़र वॉइस के लिए ऊपर सहमति दें।",
                ),
            );
            return;
        }
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) {
            setMicError(
                t(
                    "Voice recognition unavailable in this browser. Type your Hindi/Hinglish command below.",
                    "इस ब्राउज़र में वॉइस उपलब्ध नहीं है। नीचे हिंदी/हिंग्लिश में लिखें।",
                ),
            );
            return;
        }
        stopMic();
        setPhase("LISTENING");
        startVisualizer(generation.current);
        const rec = new SpeechRec();
        rec.lang = "hi-IN";
        rec.interimResults = true;
        rec.continuous = false;
        rec.maxAlternatives = 1;
        let finalText = "";
        rec.onresult = (event) => {
            let interim = "";
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const tr = event.results[i][0].transcript;
                if (event.results[i].isFinal) finalText += tr + " ";
                else interim += tr;
            }
            setInput((finalText + interim).trim());
        };
        rec.onerror = (err) => {
            stopMic();
            setPhase(draft ? "DRAFT_READBACK" : "IDLE");
            setMicError(
                err.error === "not-allowed"
                    ? t("Microphone permission denied.", "माइक की अनुमति नहीं मिली।")
                    : t("Could not hear clearly. Try again or type.", "साफ़ सुनाई नहीं दिया। फिर बोलें या लिखें।"),
            );
        };
        rec.onend = () => {
            stopMic();
            const spoken = finalText.trim();
            if (spoken) {
                setInput("");
                utterance.current(spoken);
            } else {
                setPhase(draft ? "DRAFT_READBACK" : "IDLE");
            }
        };
        recRef.current = rec;
        try { rec.start(); } catch {
            stopMic(); setPhase("IDLE"); setMicError(t("Use the keyboard or try again.","लिखकर पूछें या फिर कोशिश करें।"));
        }
    }

    function announce(enText, hiText, allowFollowUp = true) {
        const text = hi ? hiText : enText;
        const spoken = spokenHindi(hiText);
        addMsg("assistant", text, {spoken});
        const token=generation.current;
        clearTimeout(followUp.current);
        const after = ok => {
            if (token !== generation.current) return;
            if (!ok) {liveRef.current=false;setLiveMode(false);return;}
            if (allowFollowUp && liveRef.current && engineMode === "offline" && voskModelRef.current) {
                followUp.current=setTimeout(() => {
                    if (token === generation.current && liveRef.current) startOfflineListening(true);
                }, 350);
            }
        };
        if (mutedRef.current) after(false);
        else speaker.say(spoken,setSound,after);
    }

    function buildDraftFromParsed(parsed, resolvedCustomer = null, resolvedSupplier = null) {
        if (parsed.intent === "ADD_CREDIT") {
            const cust = resolvedCustomer;
            if (!cust) return askCustomer(parsed);
            const p = previewDirectCredit({ customer: cust, amountPaise: parsed.amountPaise });
            if (p.error) return clarifyError(p.error);
            showDraft(p);
            return;
        }
        if (parsed.intent === "RECORD_REPAYMENT") {
            const cust = resolvedCustomer;
            if (!cust) return askCustomer(parsed);
            const p = previewRepayment({
                customer: cust,
                cashPaise: parsed.cashPaise || 0,
                upiClaimPaise: parsed.upiPaise || 0,
            });
            if (p.error) return clarifyError(p.error);
            showDraft(p);
            return;
        }
        if (parsed.intent === "RECORD_SALE") {
            const lines = [];
            for (const item of parsed.items || []) {
                const matches = matchEntities(item.product, state.products);
                if (matches.length !== 1) {
                    setPhase("CLARIFYING");
                    setPendingContext({ kind: "unknownProduct", parsed });
                    announce(
                        `Could not uniquely match "${item.product}". Please select or add it in Inventory.`,
                        `"${item.product}" स्टॉक में स्पष्ट नहीं मिला। कृपया सही सामान चुनें।`,
                    );
                    setChoices(matches.map((m) => ({ label: m.name, action: () => {} })));
                    return;
                }
                lines.push({ product: matches[0], quantity: item.quantity });
            }
            const needsCustomer =
                parsed.customer != null ||
                (parsed.cashPaise == null && !parsed.upiPaise);
            const cust = resolvedCustomer;
            if (needsCustomer && !cust) return askCustomer(parsed);
            const previewOnly = previewSale({
                lines,
                cashPaise: parsed.cashPaise || 0,
                upiClaimPaise: parsed.upiPaise || 0,
                customer: cust,
            });
            if (previewOnly.error) return clarifyError(previewOnly.error);
            showDraft(previewOnly);
            return;
        }
        if (parsed.intent === "RECORD_PURCHASE") {
            const purchaseLines = [];
            let billPaise = 0;
            for (const item of parsed.items || []) {
                const matches = matchEntities(item.product, state.products);
                if (matches.length !== 1) {
                    setPhase("CLARIFYING");
                    announce(
                        `Product "${item.product}" not found in inventory. Add it first in Inventory.`,
                        `"${item.product}" स्टॉक में नहीं मिला। पहले इसे स्टॉक में जोड़ें।`,
                    );
                    return;
                }
                const prod = matches[0];
                const qtyBase = baseQuantity(item.quantity, prod);
                if (!qtyBase) {
                    setPhase("CLARIFYING");
                    announce(
                        `Pack size or unit for "${item.quantity}" ${prod.name} is missing or invalid.`,
                        `${prod.name} के लिए "${item.quantity}" की इकाई या पैक साइज़ स्पष्ट नहीं है।`,
                    );
                    return;
                }
                const ratePaise = item.ratePaise || null;
                if (!ratePaise) {
                    setPhase("CLARIFYING");
                    setPendingContext({ kind: "needRate", parsed, product: prod, qtyBase, supplier: resolvedSupplier });
                    announce(
                        `Got ${formatBaseQty(qtyBase, prod.basis)} ${prod.name}. What is the purchase rate per ${prod.basis.toLowerCase()}?`,
                        `${formatBaseQty(qtyBase, prod.basis)} ${prod.name}। खरीद दाम प्रति ${prod.basis.toLowerCase()} कितना है?`,
                    );
                    return;
                }
                const lineCost = proportional(ratePaise, qtyBase, Number(UNIT_BASIS[prod.basis]));
                billPaise += lineCost;
                purchaseLines.push({
                    productId: prod.id,
                    productName: prod.name,
                    basis: prod.basis,
                    quantityBase: qtyBase,
                    ratePaise,
                    totalPaise: lineCost,
                });
            }
            if (!resolvedSupplier) {
                if (parsed.supplier) {
                    const sm = matchEntities(parsed.supplier, state.suppliers);
                    if (sm.length === 1) resolvedSupplier = sm[0];
                    else if (sm.length > 1) {
                        setChoices(
                            sm.map((s) => ({
                                label: s.name,
                                action: () => buildDraftFromParsed(parsed, null, s),
                            })),
                        );
                        setPhase("CLARIFYING");
                        announce("Multiple suppliers matched. Choose one:", "कई सप्लायर मिले। एक चुनें:");
                        return;
                    } else {
                        resolvedSupplier = { id: null, name: parsed.supplier, duePaise: 0 };
                    }
                } else {
                    setPendingContext({ kind: "needSupplier", parsed, purchaseLines, billPaise });
                    setPhase("CLARIFYING");
                    setChoices(
                        state.suppliers.map((s) => ({
                            label: s.name,
                            action: () =>
                                showDraft({
                                    type: "PURCHASE",
                                    supplierId: s.id,
                                    supplierName: s.name,
                                    items: purchaseLines,
                                    billPaise,
                                    paidPaise: 0,
                                    dueAfterPaise: s.duePaise + billPaise,
                                }),
                        })),
                    );
                    announce(
                        `Purchase total ${formatPaise(billPaise)}. Which supplier sent this?`,
                        `खरीद का कुल ${formatPaise(billPaise)}। यह माल किस सप्लायर से आया है?`,
                    );
                    return;
                }
            }
            showDraft({
                type: "PURCHASE",
                supplierId: resolvedSupplier.id,
                supplierName: resolvedSupplier.name,
                items: purchaseLines,
                billPaise,
                paidPaise: 0,
                dueAfterPaise: (resolvedSupplier.duePaise || 0) + billPaise,
            });
        }
    }

    function askCustomer(parsed) {
        const query = parsed.customer || "";
        const matches = query ? matchEntities(query, state.customers) : state.customers;
        if (matches.length === 1 && query) {
            buildDraftFromParsed(parsed, matches[0]);
            return;
        }
        setPhase("CLARIFYING");
        setPendingContext({ kind: "chooseCustomer", parsed });
        if (matches.length > 0) {
            setChoices(
                matches.map((c) => ({
                    label: `${c.name}${c.locality ? " · " + c.locality : ""}`,
                    action: () => {
                        setChoices([]);
                        setPendingContext(null);
                        buildDraftFromParsed(parsed, c);
                    },
                })),
            );
            announce(
                query
                    ? `Found ${matches.length} customers named "${query}". Please choose one:`
                    : "Which customer is this for?",
                query
                    ? `"${query}" नाम के ${matches.length} ग्राहक हैं। कृपया सही ग्राहक चुनें:`
                    : "यह किस ग्राहक के लिए है?",
            );
        } else {
            setChoices([]);
            announce(
                `Customer "${query}" not found. Say "Naya grahak jodo ${query}" to add them.`,
                `ग्राहक "${query}" नहीं मिला। जोड़ने के लिए कहें "नया ग्राहक जोड़ो ${query}"।`,
            );
        }
    }

    function clarifyError(code) {
        setPhase("CLARIFYING");
        const map = {
            CHECK_STOCK: ["Not enough stock available. Check Inventory.", "स्टॉक कम है। कृपया इन्वेंट्री जाँचें।"],
            CHECK_PAYMENT: ["Check cash/UPI amount. Cash cannot clear pending UPI.", "नकद/यूपीआई रकम जाँचें। लंबित यूपीआई नकद से साफ नहीं होगा।"],
            OPENING_COST_REQUIRED: ["Please set opening purchase cost for this item first.", "पहले इस सामान का खरीद दाम सेट करें।"],
            REVIEW_ADVANCE: ["This customer has an advance balance. Review manually.", "इस ग्राहक का एडवांस जमा है। कृपया मैनुअल जाँचें।"],
            MISSING_CUSTOMER: ["Please choose a customer for credit or pending UPI.", "उधार या लंबित यूपीआई के लिए ग्राहक चुनें।"],
        };
        const [en, h] = map[code] || [`Check details (${code}).`, `विवरण जाँचें (${code})।`];
        announce(en, h);
    }

    function showDraft(nextDraft) {
        setChoices([]);
        setPendingContext(null);
        setDraft(prepareDraft(nextDraft));
        setPhase("DRAFT_READBACK");
        if (nextDraft.type === "CREDIT") {
            announce(`${nextDraft.customerName}: Bill ${formatPaise(nextDraft.salesPaise)}, Cash ₹0. Total due ${formatPaise(nextDraft.balanceAfterPaise)}. Save it?`,
                `${nextDraft.customerName} के नाम ${formatPaise(nextDraft.salesPaise)} उधार। कुल बकाया ${formatPaise(nextDraft.balanceAfterPaise)} होगा। क्या सेव कर दूँ?`);
        } else if (nextDraft.type === "SALE") {
            const cust = nextDraft.customerName || t("Walk-in", "नकद ग्राहक");
            announce(
                `${cust}: Bill ${formatPaise(nextDraft.salesPaise)}, Cash ${formatPaise(nextDraft.cashPaise)}${nextDraft.pendingUpiPaise ? ", UPI pending " + formatPaise(nextDraft.pendingUpiPaise) : ""}. ${nextDraft.balanceAfterPaise != null ? "Total due " + formatPaise(nextDraft.balanceAfterPaise) + "." : ""} Save it?`,
                `${cust}: बिल ${formatPaise(nextDraft.salesPaise)}, नकद ${formatPaise(nextDraft.cashPaise)}${nextDraft.pendingUpiPaise ? ", यूपीआई लंबित " + formatPaise(nextDraft.pendingUpiPaise) : ""}। ${nextDraft.balanceAfterPaise != null ? "कुल बकाया " + formatPaise(nextDraft.balanceAfterPaise) + "।" : ""} क्या सेव कर दूँ?`,
            );
        } else if (nextDraft.type === "PAYMENT") {
            announce(
                `Repayment from ${nextDraft.customerName}: Cash ${formatPaise(nextDraft.cashPaise)}${nextDraft.pendingUpiPaise ? ", UPI pending " + formatPaise(nextDraft.pendingUpiPaise) : ""}. New balance ${formatPaise(nextDraft.balanceAfterPaise)}. Sales unchanged. Save?`,
                `${nextDraft.customerName} से वसूली: नकद ${formatPaise(nextDraft.cashPaise)}${nextDraft.pendingUpiPaise ? ", यूपीआई लंबित " + formatPaise(nextDraft.pendingUpiPaise) : ""}। नया बकाया ${formatPaise(nextDraft.balanceAfterPaise)}। बिक्री नहीं बढ़ेगी। सेव कर दूँ?`,
            );
        } else if (nextDraft.type === "PURCHASE") {
            announce(
                `Purchase from ${nextDraft.supplierName}: Total ${formatPaise(nextDraft.billPaise)}. New supplier due ${formatPaise(nextDraft.dueAfterPaise)}. Save?`,
                `${nextDraft.supplierName} से माल: कुल ${formatPaise(nextDraft.billPaise)}। नया सप्लायर बकाया ${formatPaise(nextDraft.dueAfterPaise)}। सेव कर दूँ?`,
            );
        } else if (nextDraft.type === "CREATE_CUSTOMER") {
            announce(`Create new customer "${nextDraft.name}"?`, `नया ग्राहक "${nextDraft.name}" जोड़ दूँ?`);
        } else if (nextDraft.type === "SUPPLIER_PAY") {
            announce(
                `Pay ${formatPaise(nextDraft.paidPaise)} to ${nextDraft.supplierName}? New due ${formatPaise(nextDraft.dueAfterPaise)}.`,
                `${nextDraft.supplierName} को ${formatPaise(nextDraft.paidPaise)} भुगतान करूँ? नया बकाया ${formatPaise(nextDraft.dueAfterPaise)}।`,
            );
        }
    }

    async function confirmDraft() {
        if (!draft || saving.current) return;
        stopMic();
        if (Date.now() - draft.issuedAt > 60_000) {
            setDraft(null);
            setPhase("CANCELLED");
            announce("Preview expired for safety. Please repeat.", "सुरक्षा के लिए प्रीव्यू समाप्त हुआ। कृपया फिर से बोलें।");
            return;
        }
        saving.current = true;
        try {
            if (draft.type === "CREATE_CUSTOMER") {
                await commitCustomer({ name: draft.name, openingPaise: 0 });
                setDraft(null);
                setPhase("CONFIRMED");
                announce(`Customer ${draft.name} added.`, `ग्राहक ${draft.name} जोड़ दिया गया।`);
                onSaved?.();
                return;
            }
            const res = await commitTransaction(draft);
            setDraft(null);
            setPhase("CONFIRMED");
            let msgEn = "Saved securely in your khata.";
            let msgHi = "आपके खाते में सुरक्षित सेव हो गया।";
            if (res.alerts?.length) {
                const names = res.alerts.map((a) => a.productName).join(", ");
                msgEn += ` Low stock alert: ${names}.`;
                msgHi += ` कम स्टॉक चेतावनी: ${names}।`;
            }
            announce(msgEn, msgHi);
            onSaved?.();
        } catch (err) {
            setDraft(null);
            onSaved?.();
            clarifyError(err.message);
        } finally {
            saving.current = false;
        }
    }

    function cancelDraft() {
        stopMic();
        setDraft(null);
        setPendingContext(null);
        setChoices([]);
        setPhase("CANCELLED");
        announce("Cancelled. Nothing was saved.", "रद्द कर दिया। कोई बदलाव नहीं हुआ।");
    }

    function handleUtterance(raw) {
        if (!mutedRef.current) speaker.prepare();
        if (saving.current) return;
        const text = raw.trim();
        if (!text) return;
        stopMic();
        addMsg("user", text);
        setPhase("UNDERSTANDING");
        setChoices([]);

        let parsed = parseHinglish(text);
        if (parsed.intent === "UNKNOWN") {
            const ask = /^(.+?)\s+(?:kitna|kitni|कितनी|कितना)\s+(?:bacha|bachi|बचा|बची)(?: hai| है)?[?।]?$/iu.exec(text);
            if (ask) parsed = {intent:"CHECK_STOCK", items:[{product:ask[1]}]};
        }

        // Handle pending multi-turn clarifications first
        if (parsed.intent === "CANCEL_TRANSACTION") {
            cancelDraft();
            return;
        }
        if (parsed.intent === "CONFIRM" && !draft) {
            setPhase("IDLE");
            setPendingContext(null);
            announce("Nothing to confirm. Repeat the entry.","कोई एंट्री नहीं है। पूरी एंट्री फिर बोलें।");
            return;
        }
        if (parsed.intent === "CONFIRM" && draft) {
            confirmDraft();
            return;
        }
        if (draft && /^(haan|han|yes|ok|okay|हाँ|हां|ठीक है)$/i.test(text)) {
            setPhase("DRAFT_READBACK");
            announce("Check the details. Say Haan save kar do, or cancel.", "विवरण जाँचें। हाँ सेव कर दो या रद्द बोलें।");
            return;
        }
        if (draft) setDraft(null);
        if (parsed.intent === "CORRECT_TRANSACTION" && draft) {
            const np = parsed.newAmountPaise;
            const original = draft.type === "PAYMENT" ? draft.cashPaise + draft.pendingUpiPaise
                : draft.type === "CREDIT" ? draft.salesPaise : draft.paidPaise;
            if (!["PAYMENT","CREDIT","SUPPLIER_PAY"].includes(draft.type) || !np || parsed.oldAmountPaise !== original || (draft.cashPaise && draft.pendingUpiPaise)) {
                setPhase("CLARIFYING");
                announce("Amount unclear. Repeat the whole entry with the payment method.", "रकम साफ़ नहीं है। भुगतान के तरीके के साथ पूरी एंट्री फिर बोलें।");
                return;
            }
            if (draft.type === "CREDIT") {
                const cust = state.customers.find((c) => c.id === draft.customerId);
                const adjusted = previewDirectCredit({ customer: cust, amountPaise: np });
                if (adjusted.error) return clarifyError(adjusted.error);
                showDraft(adjusted);
                return;
            }
            if (draft.type === "PAYMENT") {
                const cust = state.customers.find((c) => c.id === draft.customerId);
                const p = previewRepayment({ customer: cust, cashPaise: draft.pendingUpiPaise ? 0 : np, upiClaimPaise: draft.pendingUpiPaise ? np : 0 });
                if (p.error) return clarifyError(p.error);
                showDraft(p);
                return;
            }
            if (draft.type === "SUPPLIER_PAY") {
                const s = state.suppliers.find((x) => x.id === draft.supplierId);
                if (np > s.duePaise) return clarifyError("CHECK_PAYMENT");
                showDraft({ ...draft, paidPaise: np, dueAfterPaise: s.duePaise - np });
                return;
            }
        }
        if (pendingContext?.kind === "chooseCustomer" && parsed.intent==="UNKNOWN") {
            const query = pendingContext.parsed.customer;
            const candidates = query ? matchEntities(query,state.customers) : state.customers;
            const spoken = text.toLowerCase();
            const selected = candidates.filter(c=>[c.name,c.locality].some(name=>name && name.toLowerCase()===spoken));
            if (selected.length===1) return buildDraftFromParsed(pendingContext.parsed,selected[0]);
            return askCustomer(pendingContext.parsed);
        }
        setPendingContext(null);
        if (pendingContext?.kind === "needSupplier" && parsed.intent==="UNKNOWN") {
            const sm = matchEntities(text, state.suppliers);
            const sup = sm.length === 1 ? sm[0] : { id: null, name: text, duePaise: 0 };
            showDraft({
                type: "PURCHASE",
                supplierId: sup.id,
                supplierName: sup.name,
                items: pendingContext.purchaseLines,
                billPaise: pendingContext.billPaise,
                paidPaise: 0,
                dueAfterPaise: (sup.duePaise || 0) + pendingContext.billPaise,
            });
            return;
        }
        if (pendingContext?.kind === "needRate" && parsed.intent==="UNKNOWN") {
            const num = text.match(/([0-9]+(?:\.[0-9]{1,2})?)/);
            if (num) {
                const ratePaise = rupeesToPaise(text);
                if (!ratePaise) return clarifyError("CHECK_PAYMENT");
                const nextParsed = {
                    ...pendingContext.parsed,
                    items: pendingContext.parsed.items.map((it, idx) => (idx === 0 ? { ...it, ratePaise } : it)),
                };
                setPendingContext(null);
                buildDraftFromParsed(nextParsed, null, pendingContext.supplier);
                return;
            }
        }

        // Standard intent dispatch
        const metrics = computeMetrics(state);
        switch (parsed.intent) {
            case "CREATE_CUSTOMER":
                showDraft({ type: "CREATE_CUSTOMER", name: parsed.customer });
                break;
            case "ADD_CREDIT":
            case "RECORD_REPAYMENT":
            case "RECORD_SALE":
            case "RECORD_PURCHASE":
                buildDraftFromParsed(parsed);
                break;
            case "RECORD_SUPPLIER_PAYMENT": {
                const sm = matchEntities(parsed.supplier || "", state.suppliers);
                if (sm.length !== 1) {
                    setPhase("CLARIFYING");
                    announce(
                        `Supplier "${parsed.supplier}" not found uniquely.`,
                        `सप्लायर "${parsed.supplier}" स्पष्ट नहीं मिला।`,
                    );
                    return;
                }
                const sup = sm[0];
                if (parsed.amountPaise > sup.duePaise) return clarifyError("CHECK_PAYMENT");
                showDraft({
                    type: "SUPPLIER_PAY",
                    supplierId: sup.id,
                    supplierName: sup.name,
                    paidPaise: parsed.amountPaise,
                    dueAfterPaise: sup.duePaise - parsed.amountPaise,
                });
                break;
            }
            case "CHECK_BALANCE": {
                const matches = matchEntities(parsed.customer || "", state.customers);
                if (matches.length > 1) {
                    setPhase("CLARIFYING");
                    setChoices(
                        matches.map((c) => ({
                            label: `${c.name}${c.locality ? " · " + c.locality : ""}`,
                            action: () => {
                                setChoices([]);
                                announce(
                                    `${c.name} owes ${formatPaise(c.balancePaise)}${c.pendingUpiPaise ? ` (${formatPaise(c.pendingUpiPaise)} UPI pending)` : ""}.`,
                                    `${c.name} का ${formatPaise(c.balancePaise)} बकाया है${c.pendingUpiPaise ? ` (${formatPaise(c.pendingUpiPaise)} यूपीआई लंबित)` : ""}।`,
                                );
                                setPhase("IDLE");
                            },
                        })),
                    );
                    announce(
                        `Multiple customers named "${parsed.customer}". Choose one:`,
                        `"${parsed.customer}" नाम के कई ग्राहक हैं। एक चुनें:`,
                    );
                } else if (matches.length === 1) {
                    const c = matches[0];
                    setPhase("IDLE");
                    announce(
                        `${c.name} owes ${formatPaise(c.balancePaise)}${c.pendingUpiPaise ? ` (${formatPaise(c.pendingUpiPaise)} UPI pending, unverified)` : ""}.`,
                        `${c.name} का ${formatPaise(c.balancePaise)} बाकी है${c.pendingUpiPaise ? ` (${formatPaise(c.pendingUpiPaise)} यूपीआई लंबित)` : ""}।`,
                    );
                } else {
                    setPhase("IDLE");
                    announce(`No customer found matching "${parsed.customer}".`, `"${parsed.customer}" नाम का ग्राहक नहीं मिला।`);
                }
                break;
            }
            case "CHECK_STOCK": {
                const prodName = parsed.items?.[0]?.product || "";
                const matches = matchEntities(prodName, state.products);
                setPhase("IDLE");
                if (matches.length === 1) {
                    const p = matches[0];
                    const left = formatBaseQty(p.stock, p.basis);
                    announce(`${p.name}: ${left} in stock.`, spokenHindi(`स्टॉक में ${left} ${p.name} है।`, [p]));
                } else if (matches.length > 1) {
                    setChoices(
                        matches.map((p) => ({
                            label: p.name,
                            action: () => {
                                setChoices([]);
                                announce(
                                    `${p.name}: ${formatBaseQty(p.stock, p.basis)} in stock.`,
                                    spokenHindi(`स्टॉक में ${formatBaseQty(p.stock, p.basis)} ${p.name} है।`, [p]),
                                );
                            },
                        })),
                    );
                    announce("Which item?", "कौन सा सामान?");
                } else {
                    announce(`"${prodName}" is not in inventory yet.`, `"${prodName}" अभी स्टॉक में नहीं है।`);
                }
                break;
            }
            case "CHECK_PROFIT":
                setPhase("IDLE");
                if (metrics.grossProfitToday == null) {
                    announce(
                        "Some sales today lack purchase cost, so exact profit cannot be computed.",
                        "आज की कुछ बिक्री का खरीद दाम दर्ज नहीं है, इसलिए सटीक लाभ नहीं निकाला जा सकता।",
                    );
                } else {
                    announce(
                        `Today's gross profit is ${formatPaise(metrics.grossProfitToday)}.`,
                        `आज का कुल लाभ ${formatPaise(metrics.grossProfitToday)} है।`,
                    );
                }
                break;
            case "DAILY_SUMMARY":
                setPhase("IDLE");
                announce(
                    `Today: Sales ${formatPaise(metrics.salesToday)}, Cash received ${formatPaise(metrics.cashToday)}, Repayments ${formatPaise(metrics.repaymentsToday)}, UPI pending ${formatPaise(metrics.pendingUpiTotal)}.`,
                    `आज: बिक्री ${formatPaise(metrics.salesToday)}, नकद मिला ${formatPaise(metrics.cashToday)}, वसूली ${formatPaise(metrics.repaymentsToday)}, यूपीआई लंबित ${formatPaise(metrics.pendingUpiTotal)}।`,
                );
                break;
            case "LOW_STOCK_REPORT":
                setPhase("IDLE");
                if (!metrics.lowStock.length) {
                    announce("All tracked items are above reorder level.", "सभी सामान पर्याप्त मात्रा में हैं।");
                } else {
                    const list = metrics.lowStock
                        .map((p) => `${p.name} (${formatBaseQty(p.stock, p.basis)})`)
                        .join(", ");
                    announce(`Low stock items: ${list}.`, `कम स्टॉक वाले सामान: ${list}।`);
                }
                break;
            default:
                setPhase("IDLE");
                announce(
                    "Sorry, I didn't catch that. Try: 'Ramesh ke naam 500 rupaye udhaar likh do' or 'Aaj kitni sale hui?'",
                    "माफ़ कीजिए, समझ नहीं आया। बोलें: 'रमेश के नाम 500 रुपये उधार लिख दो' या 'आज कितनी बिक्री हुई?'",
                );
        }
    }

    const suggestions = hi ? ["आज कितनी बिक्री हुई","कम स्टॉक","आज कितना लाभ हुआ"] : ["Aaj kitni sale hui?", "Low stock", "Aaj kitna profit hua?"];

    const stateLabel = {
        IDLE: t("Ready", "तैयार"),
        PREPARING: t("Starting mic…","माइक शुरू हो रहा है…"),
        LISTENING: t("Listening…", "सुन रहा हूँ…"),
        UNDERSTANDING: t("Understanding…", "समझ रहा हूँ…"),
        CLARIFYING: t("Needs info", "जानकारी चाहिए"),
        DRAFT_READBACK: t("Confirm to save", "सेव की पुष्टि करें"),
        CONFIRMED: t("Saved", "सेव हो गया"),
        CANCELLED: t("Cancelled", "रद्द"),
    }[phase];

    return (
        <div className="va-backdrop" role="dialog" aria-modal="true" aria-label="MunimJi Voice Assistant">
            <div className="va-sheet">
                <div className="va-head">
                    <div className="va-brand">
                        <span className={"va-dot " + phase.toLowerCase()} />
                        <div>
                            <strong>MunimJi</strong>
                            <small>
                                {stateLabel}
                                {voskStatus === "loading" && ` · ${t("Loading offline Hindi…", "ऑफ़लाइन हिंदी लोड हो रही…")}`}
                                {liveMode && ` · ${t("Live", "लाइव")}`}
                            </small>
                        </div>
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        {engineMode === "offline" && (
                            <button
                                className="pwa-pill-btn"
                                onClick={() => {
                                    if (liveMode) {
                                        liveRef.current = false;
                                        setLiveMode(false);
                                        stopMic();
                                        setPhase(draft ? "DRAFT_READBACK" : "IDLE");
                                    } else {
                                        startListening(true);
                                    }
                                }}
                                disabled={voskStatus === "loading" || muted} title={t("Hands-free continuous Hindi conversation", "लगातार हिंदी बातचीत")}
                            >
                                <Radio size={13} /> {liveMode ? t("End live", "रोकें") : t("Live", "लाइव")}
                            </button>
                        )}
                        <button
                            className="pwa-pill-btn"
                            onClick={() => {
                                liveRef.current = false;
                                setLiveMode(false);
                                stopMic();
                                setOnlineConsent(false); setInput(""); setMicError(""); setPhase(draft?"DRAFT_READBACK":"IDLE");
                                setEngineMode((m) => (m === "offline" ? "online" : "offline"));
                            }}
                            title={t("Switch voice engine", "वॉइस इंजन बदलें")}
                        >
                            <ShieldCheck size={13} /> {engineMode === "offline" ? t("Offline", "ऑफ़लाइन") : t("Online", "ऑनलाइन")}
                        </button>
                        <button className="icon" onClick={onClose} aria-label={t("Close", "बंद करें")}>
                            <X size={20} />
                        </button>
                    </div>
                </div>
                <div className="voiceReplyBar">
                    <button type="button" className="pwa-pill-btn" aria-pressed={!muted}
                        onClick={() => {
                            const next = !muted;
                            mutedRef.current = next;
                            setMuted(next);
                            try { localStorage.setItem("munimji.mute", next ? "yes" : "no"); } catch { /* Tab only. */ }
                            liveRef.current = false; setLiveMode(false);
                            stopMic(); setPhase(draft ? "DRAFT_READBACK" : "IDLE");
                            if (!next) speaker.say("हिंदी में जवाब चालू हैं।", setSound);
                        }}>
                        {muted ? <VolumeX size={15}/> : <Volume2 size={15}/>}
                        {muted ? t("Replies muted", "आवाज़ बंद") : t("Hindi replies", "हिंदी में जवाब")}
                    </button>
                    <small role="status">{sound === "loading" ? t("Preparing audio…", "आवाज़ तैयार हो रही है…") :
                        sound === "speaking" ? t("Speaking…", "बोल रहा हूँ…") :
                        sound === "failed" ? t("Connect once and tap the speaker.", "इंटरनेट जोड़कर स्पीकर दबाएँ।") :
                        muted ? t("Tap to unmute", "चालू करें") : t("On device", "इसी डिवाइस पर")}</small>
                </div>
                {engineMode === "online" && (
                    <label style={{ display: "flex", gap: 8, alignItems: "center", padding: "8px 16px", background: "#fff7ed", fontSize: 12, color: "#9a3412", borderBottom: "1px solid #fed7aa" }}>
                        <input
                            type="checkbox"
                            checked={onlineConsent}
                            onChange={(e) => {stopMic();setPhase(draft?"DRAFT_READBACK":"IDLE");setOnlineConsent(e.target.checked)}}
                        />
                        {t(
                            "I consent to send mic audio to my browser's speech service (required for online Hinglish STT).",
                            "मैं ऑनलाइन हिंग्लिश पहचान के लिए ब्राउज़र स्पीच सेवा को ऑडियो भेजने की सहमति देता हूँ।",
                        )}
                    </label>
                )}

                {messages.length===1 && <div className="micWelcome">
                    <button type="button" aria-label={t("Voice input","बोलकर लिखें")} disabled={voskStatus==="loading" || phase==="PREPARING"} className={"orb "+(phase==="LISTENING"?"hot":"")} onClick={()=>{
                        if(phase==="LISTENING"){liveRef.current=false;setLiveMode(false);stopMic();setPhase("IDLE")}
                        else startListening(false)
                    }}>{phase==="LISTENING"?<MicOff size={29}/>:<Mic size={29}/>}</button>
                    <b>{phase==="PREPARING"?t("Allow mic access, then wait for Listening","माइक की अनुमति दें, फिर बोलें"):phase==="LISTENING"?t("Listening · tap to stop","सुन रहा हूँ · रोकने के लिए दबाएँ"):voskStatus==="loading"?t("Preparing Hindi voice…","आवाज़ तैयार हो रही है…"):t("Tap the mic to speak","बोलने के लिए माइक दबाएँ")}</b>
                    <small>{engineMode==="offline"?t("Hindi · First use ≈65 MB + 19 MB if Hindi speech is missing","हिंदी · पहली बार करीब 65 MB, हिंदी आवाज़ न हो तो 19 MB और"):t("Online · browser speech service","ऑनलाइन · ब्राउज़र वॉइस सेवा")}</small>
                </div>}
                <div className="va-messages" role="log" aria-live="polite">
                    {messages.map((m, i) => (
                        <div key={i} className={"va-bubble " + m.role}>
                            <p>{m.text}</p>
                            {m.role === "assistant" && (
                                <button
                                    className="va-speak"
                                    onClick={() => {
                                        liveRef.current=false; setLiveMode(false); stopMic();
                                        setPhase(draft ? "DRAFT_READBACK" : "IDLE");
                                        speaker.say(m.spoken || m.text, setSound);
                                    }}
                                    aria-label={t("Read aloud", "सुनें")}
                                >
                                    <Volume2 size={14} />
                                </button>
                            )}
                        </div>
                    ))}

                    {choices.length > 0 && (
                        <div className="va-choices">
                            {choices.map((c, idx) => (
                                <button key={idx} className="secondary" onClick={c.action}>
                                    {c.label}
                                </button>
                            ))}
                        </div>
                    )}

                    {draft && (
                        <div className="va-draft">
                            <div className="va-draft-title">
                                <Sparkles size={16} />
                                <span>
                                    {draft.type === "SALE" && t("Sale Preview", "बिक्री प्रीव्यू")}
                                    {draft.type === "CREDIT" && t("Udhaar Preview", "उधार प्रीव्यू")}
                                    {draft.type === "PAYMENT" && t("Repayment Preview", "वसूली प्रीव्यू")}
                                    {draft.type === "PURCHASE" && t("Purchase Preview", "खरीद प्रीव्यू")}
                                    {draft.type === "SUPPLIER_PAY" && t("Supplier Payment", "सप्लायर भुगतान")}
                                    {draft.type === "CREATE_CUSTOMER" && t("New Customer", "नया ग्राहक")}
                                </span>
                            </div>
                            <dl>
                                {(draft.customerName || draft.name) && (
                                    <div>
                                        <dt>{t("Customer", "ग्राहक")}</dt>
                                        <dd>{draft.customerName || draft.name}</dd>
                                    </div>
                                )}
                                {draft.supplierName && (
                                    <div>
                                        <dt>{t("Supplier", "सप्लायर")}</dt>
                                        <dd>{draft.supplierName}</dd>
                                    </div>
                                )}
                                {draft.items?.map((it, i) => (
                                    <div key={i}>
                                        <dt>{it.productName}</dt>
                                        <dd>
                                            {formatBaseQty(it.quantityBase, it.basis)} · {formatPaise(it.totalPaise)}
                                        </dd>
                                    </div>
                                ))}
                                {(draft.salesPaise > 0 || draft.billPaise > 0) && (
                                    <div>
                                        <dt>{t("Total Bill", "कुल बिल")}</dt>
                                        <dd>{formatPaise(draft.salesPaise || draft.billPaise)}</dd>
                                    </div>
                                )}
                                {(draft.cashPaise > 0 || draft.paidPaise > 0) && (
                                    <div>
                                        <dt>{t("Cash", "नकद")}</dt>
                                        <dd>{formatPaise(draft.cashPaise || draft.paidPaise)}</dd>
                                    </div>
                                )}
                                {draft.pendingUpiPaise > 0 && (
                                    <div className="warn-row">
                                        <dt>
                                            <AlertTriangle size={13} /> {t("UPI Pending", "यूपीआई लंबित")}
                                        </dt>
                                        <dd>{formatPaise(draft.pendingUpiPaise)}</dd>
                                    </div>
                                )}
                                {draft.balanceAfterPaise != null && (
                                    <div className="total-row">
                                        <dt>{t("Balance After", "नया बकाया")}</dt>
                                        <dd>{formatPaise(draft.balanceAfterPaise)}</dd>
                                    </div>
                                )}
                                {draft.dueAfterPaise != null && (
                                    <div className="total-row">
                                        <dt>{t("Supplier Due After", "सप्लायर बकाया")}</dt>
                                        <dd>{formatPaise(draft.dueAfterPaise)}</dd>
                                    </div>
                                )}
                            </dl>
                            <p className="confirmHint">{t("Check the details, then say “Haan save kar do” or “Cancel”.","जाँचकर “हाँ सेव कर दो” या “रद्द” बोलें।")}</p>
                            <div className="va-draft-actions">
                                <button className="primary" onClick={confirmDraft}>
                                    <Check size={17} /> {t("Confirm & Save", "हाँ, सेव करें")}
                                </button>
                                <button className="secondary" onClick={cancelDraft}>
                                    <RotateCcw size={15} /> {t("Cancel", "रद्द")}
                                </button>
                            </div>
                        </div>
                    )}
                    <div ref={endRef} />
                </div>

                {phase === "LISTENING" && (
                    <div className="va-wave" aria-hidden="true">
                        {energy.map((h, i) => (
                            <i key={i} style={{ height: `${Math.round(h * 42)}px` }} />
                        ))}
                    </div>
                )}

                {voskStatus === "loading" && <div className="va-pack" role="status">
                    {t("Preparing Hindi", "हिंदी पैक")} {packProgress}
                    <button className="pwa-pill-btn" type="button" onClick={stopMic}>{t("Stop setup", "सेटअप रोकें")}</button>
                </div>}
                {engineMode === "offline" && voskStatus === "ready" && <div className="va-pack">
                    {voskModelRef.current?.temporary && t("Storage full or blocked. Pack may need downloading again.", "स्टोरेज खाली करें। पैक फिर डाउनलोड करना पड़ सकता है।")}
                    {voskModelRef.current?.basic && t("Basic offline mode · Pause after speaking", "ऑफ़लाइन मोड · बोलने के बाद रुकें")}
                </div>}
                {micError && <div role="alert" className="va-error">{micError}
                    {voskStatus === "error" && engineMode === "offline" && <button type="button" className="pwa-pill-btn" onClick={() => startListening(false)}>{t("Retry Hindi pack", "पैक फिर लोड करें")}</button>}
                </div>}

                {!draft && !choices.length && messages.length===1 && <div className="va-chips">
                    {suggestions.map((s) => (
                        <button key={s} onClick={() => handleUtterance(s)}>
                            {s}
                        </button>
                    ))}
                </div>}

                <form
                    className="va-input-bar"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (!input.trim()) return;
                        const text = input;
                        setInput("");
                        handleUtterance(text);
                    }}
                >
                    <button
                        type="button" disabled={voskStatus==="loading" || phase==="PREPARING"}
                        className={"va-mic-btn " + (phase === "LISTENING" ? "active" : "")}
                        onClick={phase === "LISTENING" ? () => { liveRef.current = false; setLiveMode(false); stopMic(); setPhase(draft ? "DRAFT_READBACK" : "IDLE"); } : () => startListening(false)}
                        aria-label={phase === "LISTENING" ? t("Stop listening", "रोकें") : t("Speak", "बोलें")}
                    >
                        {phase === "LISTENING" ? <MicOff size={20} /> : <Mic size={20} />}
                    </button>
                    <input
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder={t("Type here…", "हिंदी या हिंग्लिश में बोलें या लिखें…")}
                        autoComplete="off"
                    />
                    <button type="submit" className="primary va-send" disabled={!input.trim()} aria-label={t("Send", "भेजें")}>
                        <Send size={17} />
                    </button>
                </form>
                <p className="va-privacy">
                    {t(
                        "No audio recordings saved · Zero unconfirmed writes · Say '500 nahi 50' to correct or 'Cancel' to discard.",
                        "आवाज़ रिकॉर्डिंग सेव नहीं होती · बिना पुष्टि कुछ सेव नहीं होता · बदलने के लिए '500 नहीं 50' बोलें।",
                    )}
                </p>
            </div>
        </div>
    );
}
