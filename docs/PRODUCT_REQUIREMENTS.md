# MunimJi / BoloVyapar — Product Requirements and Technical Blueprint

> **Repository and current product name:** `MunimJi` · **Concept-poster working name:** BoloVyapar
> **Status:** Product definition and technical blueprint · pre-build (no application code yet)
> **Related docs:** [Project overview](../README.md) · [Development roadmap](ROADMAP.md) · [Prototype plan](PROTOTYPE_PLAN.md) · [GTM and unit economics](GTM_AND_ECONOMICS.md)

**One line:** BoloVyapar turns an Android phone into an offline-first, voice-first *munim* for a kirana shop. The shopkeeper speaks a sale, udhaar, repayment or stock update in Hindi/Hinglish; the app understands it, reads the numbers back, and writes the ledger **only after confirmation** — no typing, no internet needed for the core ledger.

---

## Contents

1. [Executive summary](#1-executive-summary)
2. [What the poster describes](#2-what-the-poster-describes)
3. [Problem statement](#3-problem-statement)
4. [Goals, non-goals and product principles](#4-goals-non-goals-and-product-principles)
5. [Users and personas](#5-users-and-personas)
6. [Core user journeys](#6-core-user-journeys)
7. [Scope and functional requirements](#7-scope-and-functional-requirements)
8. [Conversation and accounting rules](#8-conversation-and-accounting-rules)
9. [Data model](#9-data-model)
10. [Edge cases for the Indian market](#10-edge-cases-for-the-indian-market)
11. [Other use cases](#11-other-use-cases)
12. [Additional features and roadmap](#12-additional-features-and-roadmap)
13. [UX requirements](#13-ux-requirements)
14. [Non-functional requirements](#14-non-functional-requirements)
15. [Technical architecture and stack](#15-technical-architecture-and-stack)
16. [India-specific compliance](#16-india-specific-compliance-and-policy-considerations)
17. [Metrics, testing and pilot plan](#17-metrics-testing-and-pilot-plan)
18. [Risks and mitigations](#18-risks-and-mitigations)
19. [Open questions and decisions needed](#19-open-questions-and-decisions-needed)
20. [Delivery roadmap and MVP acceptance criteria](#20-delivery-roadmap-and-mvp-acceptance-criteria)
21. [Glossary](#21-glossary)

---

## 1. Executive summary

- **What we are building:** A voice-first khata + stock assistant for a single-phone kirana shop. The operator says *"Hello Munim, Ramesh ko 40 rupaye kilo ke hisaab se 5 kilo atta diya, 100 cash mile, baaki udhaar"*; the app shows and speaks a draft, then commits the sale, customer ledger and stock in one local transaction after an explicit "yes".
- **Wedge:** Udhaar and stock recorded correctly in 5–10 seconds, hands-free, in a noisy shop, on a cheap Android phone, with no network.
- **MVP intents:** cash sale, credit/partial-credit sale, customer repayment, stock-in, customer balance query, stock query, day summary, low-stock alert, undo/reversal. Hindi and Hinglish first.
- **Non-negotiable rules:**
  1. **No write without operator confirmation.** Spoken or on-screen readback always precedes a commit.
  2. **AI interprets; a deterministic ledger engine calculates.** No LLM arithmetic and no LLM directly writing to the database.
  3. **Offline is the default.** Speech recognition, speech output, parsing, ledger and alerts work with no network.
  4. **Pending UPI is not paid.** Payment verification comes from a payment provider webhook, never from a customer's claim or screenshot.
  5. **Never silently edit or delete money records.** Corrections are reversal entries with an audit trail.
- **Recommended stack:** Native Android (Kotlin + Jetpack Compose), Room/SQLite + SQLCipher, on-device VAD + wake word + ASR + TTS (e.g. sherpa-onnx with a Hinglish model), a deterministic parser plus a fine-tuned slot extractor, and a NestJS + PostgreSQL backend (India region) for sync, verified UPI and reminders.
- **Biggest risk:** Hinglish ASR accuracy, latency and battery use in real noisy shops on entry-level phones. Validate this with a field bake-off before scaling the build. Push-to-talk and on-screen confirmation are the reliable fallbacks; hands-free spoken confirmation in a crowd needs speaker verification.
- **Proposed next step:** A 4–5 week discovery and voice-feasibility sprint (20–30 shops, consented utterance corpus, ASR bake-off, Wizard-of-Oz dialogue test), followed by a 10–12 week single-shop MVP build and a 6–8 week pilot with 20–30 shops.

---

## 2. What the poster describes

### 2.1 Promise-to-requirement map

| Poster promise | What it implies for the product |
|---|---|
| "Bheed mein bhi kholne ka time kahan?" | Recording must be faster than typing, tolerate crowd noise, and fit a busy counter workflow. |
| "Shop Mode on karke phone counter par rakh de" | A dedicated, persistent, large-UI mode with a visible listening state, foreground service, clear stop control and operator-bound confirmation. |
| "Hello Munim bolkar Hindi ya Hinglish mein hisaab rakh sake" | Offline wake word, code-switched Hindi/Hinglish speech recognition, spoken readback and Hinglish TTS. |
| "Bina type kiye, internet na ho tab bhi" | On-device ASR, NLU, TTS and local encrypted database. No mandatory login or network for core use. |
| Sale example (Ramesh, 5 kg atta, ₹40/kg, ₹100 cash, rest udhaar) | Multi-slot sale capture: customer, product, quantity, unit, price basis, cash received, credit; checks the existing balance; previews the result before writing. |
| Summary card: Bill ₹200 · Cash mila ₹100 · Kul udhaar ₹400 · Aata bacha 7 kg | Structured result card plus spoken confirmation. "Kul udhaar" is Ramesh's **total** outstanding, not the new credit on this bill. |
| "Naya maal: 20 kilo aata aur aaya" → stock 7 to 27 kg | Stock-in intent with quantity, unit and product resolution. |
| "Ramesh ne ₹150 cash diye" → udhaar ₹250, "sale dobara nahi judegi" | Repayment intent that reduces the customer ledger and never creates a sale or stock movement. |
| "Aata kitna hai?" and alert at 5 kg | Stock query and low-stock threshold alerts with re-arm logic. |
| "Hisaab phone par save hoga" | Durable local storage, crash safety, encrypted export/backup and restore. |
| "UPI payment verify karne ke liye internet chahiye" | UPI verification is an online capability. Offline UPI claims are held as "pending", never shown as received. |

### 2.2 The poster example, worked out

**Starting state:** Atta stock = 12 kg · Ramesh's outstanding udhaar = ₹300 · Atta price = ₹40/kg · Low-stock threshold = 5 kg.

**Operator:** *"Hello Munim, Ramesh ko 40 rupaye kilo ke hisaab se 5 kilo atta diya. 100 cash mile, baaki udhaar."*

| Field | Calculation | Value |
|---|---|---|
| Bill | 5 kg × ₹40/kg | **₹200** |
| Cash received now | stated and confirmed | **₹100** |
| Verified UPI now | none | ₹0 |
| New credit on this sale | ₹200 − ₹100 − ₹0 | ₹100 |
| Ramesh's previous udhaar | opening balance | ₹300 |
| Ramesh's total udhaar after sale | ₹300 + ₹100 | **₹400** |
| Atta stock after sale | 12 kg − 5 kg | **7 kg** |

**Munim's readback (draft; nothing written yet):**
> *"Bill ₹200 ka hai. ₹100 cash mila. Ramesh ka purana ₹300 aur naya ₹100, total udhaar ₹400 ho jayega. Aata 7 kilo bachega. Likhoon?"*

**Operator:** *"Haan, likh do."*

**After commit:**
- Sale posted for ₹200; cash payment ₹100; customer ledger shows Ramesh owes ₹400.
- Stock movement of −5 kg; atta stock = 7 kg.
- UI card: **Bill ₹200 · Cash mila ₹100 · Ramesh ka kul udhaar ₹400 · Aata bacha 7 kg**.
- Spoken: *"Likh diya. Ab 7 kilo atta bacha hai."*

**Then:**
- *"20 kilo aata aur aaya."* → draft: stock 7 + 20 = 27 kg → confirm → stock = 27 kg.
- *"Ramesh ne ₹150 cash diye."* → draft: Ramesh ₹400 − ₹150 = ₹250; sale total unchanged; stock unchanged → confirm → Ramesh owes ₹250. (No new sale, no stock movement.)
- When a sale brings atta from above 5 kg to 5 kg or below, Munim says *"Aata kam ho gaya, mangwa lo"* once for that breach. Stocking up above 5 kg re-arms the alert.

### 2.3 Naming note

The concept poster uses **BoloVyapar** and calls the assistant **Munim**. This repository and the root README currently use **MunimJi** for both. Pick one name before launch and use it consistently in the app, legal documents, Play Store listing and brand assets. This blueprint keeps **BoloVyapar** for the product and **Munim** for the assistant so it stays traceable to the poster, and uses `MunimJi` when referring to this repository. If **MunimJi** is chosen as the launch name, replace the product name in a follow-up docs pass.

---

## 3. Problem statement

Small kirana and general-trade shops run on cash, udhaar and memory. Their books are a notebook, loose slips, a WhatsApp chat, or nothing at all. The consequences are familiar:

- Forgotten or disputed udhaar, slow recovery and strained customer relationships.
- No reliable view of outstanding balances, daily cash, or which items are running out.
- Existing khata apps and POS software assume typing, reading, formal product catalogs, stable internet, or a monthly fee that a small shop cannot justify.
- Voice assistants are built for general conversation, not for shop-floor accounting; they hallucinate, mishear amounts, or require the cloud.
- Shop floors are noisy, busy and shared. A wrong AI entry is worse than no entry, because it destroys trust in the ledger.

**The gap:** a dependable, offline, voice-first "munim" that is fast enough for a crowd, safe enough for money, and simple enough for someone who has never typed a ledger entry.

**Why now:** On-device speech models and low-cost Android phones have improved enough to attempt an offline Hinglish voice loop, and UPI has made digital payment verification mainstream. Both claims must be validated on target devices and real shop audio before they are treated as facts.

---

## 4. Goals, non-goals and product principles

### 4.1 Goals

1. Record a typical sale or repayment by voice in **under 10 seconds** including confirmation, with no typing.
2. Make customer udhaar, repayments and stock balances **more accurate than the notebook**, and auditable when something goes wrong.
3. Work fully **offline** for all MVP money and stock workflows.
4. Be usable by a low-literacy operator in a noisy shop on an entry-level Android phone.
5. Make UPI handling **honest**: never say money arrived until verified; make offline pending states obvious.
6. Lay a data model and sync foundation that can expand to cloud backup, staff, verified UPI, reports and adjacent shop types without rewriting the ledger.

### 4.2 Non-goals for the MVP

- Full GST accounting, e-invoicing, or filing returns.
- Lending, credit scoring, buy-now-pay-later, or recovery agents.
- A consumer shopping app, marketplace, or delivery platform.
- Replacing a payment gateway/PSP or storing card credentials.
- Regulated pharmacy workflows (batch, expiry, prescription drugs) or serialized electronics.
- iOS, desktop, feature phones, or a full web dashboard.
- Unattended, always-on auto-bookkeeping without confirmation.
- Turning every shop into a stock-audited supermarket; stock tracking is optional per product.

### 4.3 Product principles

1. **Speak → verify → write.** The operator confirms the exact draft; changes invalidate the draft and trigger a fresh readback.
2. **Deterministic money.** AI only turns speech into structured slots. Arithmetic, stock, balances and posting rules live in a tested ledger engine.
3. **Offline by default; online is an enhancement.** Any online-only feature must degrade to a clearly labelled pending or unavailable state.
4. **Physical reality beats the database.** If the shelf has more stock than the app thinks, do not block the real sale; allow an owner-confirmed negative-stock override and prompt for a count.
5. **No silent edits, no hard deletes.** Financial records are reversed, not erased.
6. **The operator is in control.** Background chatter, customers and children must not be able to confirm a transaction.
7. **Privacy by default.** Raw audio is discarded after transcription unless the user explicitly opts into a labelled research programme.
8. **Progressive setup.** Never require a 500-SKU catalog before the first sale. Start with top items, voice-add products and customers as they appear.
9. **Show the numbers, not just the sentence.** Every important voice response is paired with a large, numeric result card.

---

## 5. Users and personas

| Persona | Context | Main needs | Success looks like |
|---|---|---|---|
| **Owner-dukandaar (primary)** | 25–55, runs a kirana or general store, often low digital literacy, works 10–14 hours/day | Fast khata, udhaar recovery, stock reminders, no typing, works without data | Records a sale or payment in seconds; can see who owes what; trusts the balance |
| **Family member / shop helper (secondary)** | Runs the counter while the owner is away; shares the owner's phone or uses their own | Simple permissioned recording, no accidental edits to prices or old records | Sales attributed to them; owner can review and close the day |
| **Urban counter operator (secondary)** | Busy city shop, high UPI usage, multiple staff, queues | Speed, verified UPI, printed/WhatsApp bill, stock and cash handover | Queue moves quickly; UPI does not need manual checking; day close reconciles |
| **Accountant / part-time bookkeeper (later)** | Visits weekly or monthly, uses Excel/Tally | Export of sales, udhaar, collections, purchases | Clean CSV/PDF export; no need to decipher a notebook |
| **Customer (indirect user)** | Buys on credit or cash; hears the readback | Correct balance, clear bill/reminder, no harassment | Receives an accurate bill or statement; disputes reduce |
| **Distributor / FMCG salesperson (future)** | Visits many shops; takes orders and collects | Voice order capture, van stock, route ledger | Orders and collections sync to the wholesaler |
| **Anti-persona** | Large supermarket with POS, pharmacy needing regulated batch/prescription flows, shop with no smartphone | Not the MVP target | — |

**Design target user:** a 40-year-old kirana owner with a ₹8,000–₹12,000 Android phone, 3–4 GB RAM, intermittent 4G, who uses WhatsApp voice notes and UPI but has never used a bookkeeping app.

---

## 6. Core user journeys

| # | Journey | Trigger | Happy path | Guardrails |
|---|---|---|---|---|
| J1 | **First-run setup** | Opens app first time | Pick language → optional shop name → add 5–20 products (templates or voice) → add customers with opening udhaar (optional) → mic/voice test → ready | Works in airplane mode; no mandatory OTP; skippable steps; demo replay of the poster example |
| J2 | **Cash sale** | Customer pays cash | Wake/PTT → "2 kilo chawal aur 1 tel" → app resolves products/prices → readback bill → confirm → paid | Unknown product or price prompts; untracked products still sell without stock updates |
| J3 | **Credit / partial sale** | Customer buys on udhaar | "Ramesh ko 5 kilo atta, 100 cash, baaki udhaar" → app finds Ramesh, computes old + new udhaar and stock → readback → confirm → sale + ledger + stock posted together | Ambiguous customer must be clarified; no customer name means no credit sale |
| J4 | **Repayment** | Customer pays old udhaar | "Ramesh ne 150 cash diye" → readback new balance, explicitly "koi naya sale nahi" → confirm → balance drops | Must not create a sale or stock movement; overpayment asks change vs advance |
| J5 | **Stock-in / count** | Goods arrive or owner counts shelf | "20 kilo aata aaya" → readback old + 20 → confirm → stock updated | Cost price optional; stock-in is not customer udhaar; duplicates need clarification |
| J6 | **Query / day close** | Owner asks before sleeping or at closing | "Aaj ka hisaab" → sales, cash, verified UPI, new udhaar, repayments, pending UPI → share/read out | Sales, cash in hand and udhaar are always shown as separate numbers |
| J7 | **Correction / undo** | Wrong amount, customer or product | "Ruko/cancel" before confirm → draft dropped. After commit: "pichhla entry galat hai" → readback reversal → confirm → reversing entries posted | Only latest entry via voice; older ones need owner PIN; nothing deleted |
| J8 | **UPI sale (online)** | Customer wants to pay by UPI | App creates dynamic QR/collect request for the draft → customer pays → signed webhook confirms → sale posts with verified UPI | If pending/timed out, sale is not marked paid; customer gets a pending state or the sale is saved as udhaar |
| J9 | **Upgrade / new phone** | Phone lost or replaced | Sign in → restore latest encrypted backup → verify balances → continue | Core local data is lost without backup; app must warn and make export easy |

---

## 7. Scope and functional requirements

Priority legend: **P0** = MVP / pilot-critical · **P1** = next after pilot validation · **P2** = later / partnership-dependent.

### 7.1 MVP scope in one sentence

**One shop, one Android phone, one operator at a time; offline Hindi/Hinglish voice capture with push-to-talk and wake word; confirmed cash/credit/partial sales, repayments, stock-in, queries, low-stock alerts and reversals, backed by an encrypted local ledger.**

### 7.2 Functional requirements

#### P0 — MVP

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-01 | **Offline onboarding & shop profile** | Complete setup and first confirmed sale in airplane mode. No account, phone number or OTP required for local use. Shop name is optional. |
| FR-02 | **Voice readiness check** | On first run, a short mic/voice test plays a sample readback and captures a sample command; if ASR fails or the model is missing, the app offers push-to-talk + text/buttons without blocking setup. |
| FR-03 | **Product catalog** | Add/edit products by voice or buttons: name, aliases, sell unit, price, optional `track stock`, optional low-stock threshold. Starts with a kirana template. Fuzzy duplicate warning before creating. Untracked products can be sold without stock updates. |
| FR-04 | **Customers & khata** | Add customer with name and optional phone/alias. Warn on likely duplicates. Support opening udhaar/advance as an `OPENING` ledger entry, not as a sale. List/search customers with outstanding balance. |
| FR-05 | **Shop Mode** | Operator-started mode with persistent notification, large high-contrast UI, visible listening/processing/speaking state, and a large Stop button. Supports push-to-talk (primary), typed/button fallback, and offline wake word "Hello Munim" (default-on only if noise/battery gates pass; otherwise prominently available as beta). Android microphone foreground-service rules respected. |
| FR-06 | **Sale capture — cash, credit and partial** | Capture customer (required for any credit/pending UPI), one or more items, quantity + unit, price basis (unit price or line total), explicit discount, cash retained, UPI claimed, and credit remainder. Support multi-turn slot filling. Read back bill, cash, new credit, customer's total udhaar, and stock-after for tracked items. |
| FR-07 | **Repayment** | "Ramesh ne ₹150 cash diye" reduces Ramesh's outstanding by ₹150. Never creates a sale line or stock movement. Overpayment must be confirmed as change or advance, never guessed. |
| FR-08 | **Stock-in** | Increase tracked stock by stated quantity/unit. Unknown product offers creation. Cost price is optional and not required to update quantity. Read back before/after stock. |
| FR-09 | **Queries & day summary** | Customer balance, product stock and "aaj ka hisaab" work offline. Day summary separates total sales, cash received, verified UPI, manual-unverified UPI, new udhaar given, repayments collected, pending UPI, and cash refunds/expenses if enabled. |
| FR-10 | **Low-stock alert** | For tracked products with a threshold, if a posted movement leaves stock `<= threshold`, announce and notify once for that breach. Re-arm only after stock rises above threshold. Stock query always answers with current quantity. |
| FR-11 | **Readback and confirmation gate** | Every write shows a draft card and speaks the key numbers before posting. Commit requires explicit operator confirmation bound to that exact draft. Spoken "haan" alone can confirm only in a private/headset session or with speaker verification; default Shop Mode confirms by on-screen action or push-to-talk. Drafts expire (e.g. 90 s), are discarded on cancel/reboot and never auto-commit. |
| FR-12 | **Corrections and undo** | Cancel before commit changes nothing. "Undo last" after commit posts a reversal (ledger + stock) linked to the original, with audit log. Older records, price changes, waivers and destructive actions require owner PIN. No hard deletes of financial data. |
| FR-13 | **UPI claimed / pending / manual unverified** | Record a UPI claim as `PENDING_VERIFICATION`; it is not counted as verified or received. If the operator explicitly chooses "mark paid (unverified)" after seeing proof, post it with `verification=UNVERIFIED_MANUAL` and flag it everywhere. Never say "paise aa gaye" without provider verification. |
| FR-14 | **Stock mismatch handling** | If a sale would take tracked stock below zero, explain the mismatch ("stock 3 kg dikha raha hai, 5 kilo bech rahe hain"). Allow the operator to confirm the sale anyway; post negative stock, flag the override, and prompt for a stock count. Do not block recording real udhaar. |
| FR-15 | **Explicit discount, round-off and advance** | Discounts and round-offs are separate, read-back values; never inferred silently. Payment above outstanding creates an advance (negative balance) only after confirmation. A new credit sale against an advance shows "advance adjust" explicitly. |
| FR-16 | **Local persistence, export and restore** | Money/stock mutations are atomic; committed data survives kill/reboot. Database encrypted at rest. Export an encrypted backup plus CSV/JSON; restore validates schema and balances. Raw audio is not persisted by default. |
| FR-17 | **Hindi/Hinglish voice & text UX** | Hindi and Hinglish launch languages; Indian number words, fractions and units normalized; bundled offline TTS voice; all key prompts available as on-screen text. i18n framework used from day one (no hard-coded strings). |
| FR-18 | **Audit log & basic diagnostics** | Log every commit, reversal, override, manual-unverified payment and master-data edit with actor, device, timestamp and before/after values. In-app diagnostics show model version, sync status and last error without exposing customer PII. |

#### P1 — after pilot validation

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-19 | **Cloud account, backup & multi-device sync** | Optional account. Encrypted backup, restore on a new phone, and sync between owner and counter devices via outbox/inbox. Works offline and catches up later without duplicates. |
| FR-20 | **Staff roles, PIN and attribution** | Owner, manager and staff roles. Owner PIN for reports, price changes, waivers, reopen/close and older reversals. Every entry tagged with staff and device; shift handover report. |
| FR-21 | **Verified UPI via PSP** | Dynamic QR / UPI collect for the draft amount, signed provider webhook, state machine pending → success/failed/reversed, unmatched-payment queue, idempotent reconciliation. A verified payment auto-closes a pending claim or draft; failures notify the operator. |
| FR-22 | **Returns, refunds and exchanges** | Link to original sale; choose restock vs damaged/no-restock; refund by cash (cash out) or reduce udhaar; post linked reversal/credit entries. Readback before commit. |
| FR-23 | **Purchases and suppliers** | Record supplier purchase with items, quantities, cost and paid/due split. Supplier payable is separate from customer udhaar. Enables gross-margin reporting. |
| FR-24 | **Expenses, owner drawings and cash drawer** | Record cash expenses/drawings and opening/closing cash count. Day close shows expected vs counted cash and variance; UPI settlements shown separately. |
| FR-25 | **Bills, sharing and printing** | Share a bill/statement via WhatsApp share sheet or PDF; Bluetooth ESC/POS thermal print; barcode scan for packaged goods with pack-size conversion. |
| FR-26 | **Credit controls and reminders** | Optional credit limit with warning; ageing buckets (0–30, 31–60, 61–90, 90+); FIFO payment allocation; opt-in WhatsApp/SMS reminders and customer statement. |
| FR-27 | **More languages and voices** | Add Marathi, Gujarati, Bengali, Tamil, Telugu, Kannada, Punjabi, Odia and Bhojpuri/Hindi dialects as downloadable language packs after evaluation. Each pack includes catalog alias normalization and TTS. |
| FR-28 | **Speaker-verified hands-free mode** | After owner voice enrolment, spoken confirmation is accepted only from the enrolled operator; otherwise default to tap/PTT confirmation. Evaluate spoofing/false-accept rate before enabling. |
| FR-29 | **Reports and exports** | Daily/weekly/monthly sales, collections, new udhaar, top customers/products, stock movement, low-stock history; CSV/PDF export; owner web dashboard. |
| FR-30 | **Backdated entries and closed-day reopen** | Entries into an open business day can be backdated with explicit date readback. Closed days require owner PIN to reopen; every reopen/post-close adjustment is audited. |
| FR-31 | **Multi-counter / multi-shop** | Several devices or shops under one owner; consolidated dashboard; stock transfer between shops with in-transit state. |

#### P2 — later / partner-dependent

| ID | Requirement | Notes |
|---|---|---|
| FR-32 | **GST invoicing and tax exports** | Optional registered-dealer mode, GSTIN, HSN, tax-inclusive/exclusive pricing, composition vs regular dealer, GSTR-ready exports. Build with a tax partner; never enable by default for small unregistered shops. |
| FR-33 | **Offers, loyalty and WhatsApp orders** | Combo pricing, festival advances/orders, loyalty points, WhatsApp catalog and order capture. High complexity; only after billing and customer identity are reliable. |
| FR-34 | **Restock suggestions and supplier ordering** | Demand-based reorder suggestions, voice purchase orders to distributors, WhatsApp confirmations. |
| FR-35 | **Embedded finance via regulated partners** | Consent-based cash-flow statements for working-capital offers from RBI-regulated lenders/NBFCs. BoloVyapar does not lend or set credit terms itself. |
| FR-36 | **Customer passbook / QR statement** | Customer scans a shop QR to see their own ledger and pay. Requires strong auth, consent and dispute handling. |
| FR-37 | **Hardware and channel integrations** | Smart weighing scales, UPI soundboxes, POS printers, delivery-aggregator order feeds, tablet/desktop and iOS apps. |
| FR-38 | **Fully on-device open-ended dialogue** | Small on-device LLM tool-calling for freer phrasing, only if it meets latency/memory/correctness budgets and still passes every output through the deterministic engine. |

### 7.3 Explicitly out of MVP

- Cloud login wall, OTP-first onboarding, or internet-dependent speech.
- Verified UPI, WhatsApp automation, thermal printing, barcode scanning, GST, supplier purchases, staff accounts.
- Multi-shop, multi-counter, iOS, web app.
- Any feature that posts to the ledger without confirmation.

---

## 8. Conversation and accounting rules

### 8.1 Dialogue state machine

```
IDLE ──wake word / PTT──▶ LISTENING ──end of speech──▶ UNDERSTANDING
  ▲                                                         │
  │                                              ┌──────────┴──────────┐
  │                                              ▼                     ▼
  │                                        NEEDS_CLARIFICATION    DRAFT_READY
  │                                              │                     │
  │                                        answer └──────▶ UNDERSTANDING
  │                                                                    ▼
  │                                                          AWAITING_CONFIRMATION
  │                                                                    │
  │                                     confirm ──▶ COMMITTING ──▶ SPOKEN_RESULT
  │                                     cancel/timeout/edit ──▶ IDLE (draft invalidated)
```

**Dialogue rules**

1. One focused clarification at a time. After two failed clarifications on the same slot, switch to guided buttons/text ("Ramesh — 1) Ramesh Kumar 2) Ramesh Yadav 3) Naya customer").
2. Slots may arrive across turns: *"Ramesh ko 5 kilo atta"* → *"40 rupaye kilo"* → *"100 cash, baaki udhaar"*. Draft state is preserved between turns within TTL.
3. Any edit after a readback (e.g. *"nahi, 6 kilo"*) invalidates the previous draft and requires a fresh readback.
4. Barge-in words — "ruko", "cancel", "nahi", "galat" — stop TTS/listening and cancel the draft. They never partially commit.
5. A confirmation is valid only for the draft ID and content hash it was read for. A duplicate "haan" or double tap is idempotent: the second request returns "already likh diya" without posting again.
6. A **new** command with the same content after a committed sale (e.g. a second genuine 5 kg sale to Ramesh) is a new draft and is allowed. Deduplication applies to retries of the same draft/sync event, not to real repeat business.
7. Unknown or low-confidence utterances get "Samajh nahi aaya" + one concrete example or the text fallback; never a guessed write.
8. No destructive action by voice alone: undo of non-latest entries, price overwrites, credit waivers, stock write-offs and reopening closed days require owner PIN.
9. After commit, the spoken result and the screen card must agree. The screen persists until the next command.

### 8.2 Supported intents

| Intent | Example utterance | Key slots | Effect after confirmation |
|---|---|---|---|
| `record_sale` (cash) | "2 kilo chawal, 1 litre tel, 350 cash liye" | items, price basis, cash | Sale + cash payment; stock out for tracked items |
| `record_sale` (credit/partial) | "Ramesh ko 5 kilo atta 40 rupaye kilo, 100 cash, baaki udhaar" | customer, items, cash, UPI claim, credit | Sale + immediate payment(s) + ledger entries + stock out |
| `record_repayment` | "Ramesh ne 150 cash diye" | customer, amount, method | Payment + ledger credit; **no** sale or stock change |
| `record_advance` | "Suresh ne 500 advance diye" | customer, amount, method | Payment + negative ledger balance (advance) |
| `record_stock_in` | "20 kilo aata aaya" | product, qty, unit | Positive stock movement; optional cost |
| `record_stock_adjustment` (P1, basic mismatch override in P0) | "Aata 18 kilo hai, gin ke dekha" | product, counted qty, reason | Stock adjustment to counted quantity with audit |
| `query_customer_balance` | "Ramesh ka kitna baaki hai?" | customer | Read-only answer: total, breakdown, pending UPI note |
| `query_stock` | "Aata kitna hai?" | product | Read-only stock answer + threshold status |
| `day_summary` | "Aaj ka hisaab" | date (default today) | Read-only summary; optional share |
| `undo_last` | "Pichhli entry galat hai" | none (latest by default) | Reversal transaction linked to original |
| `set_price` | "Aaj se atta 45 rupaye kilo" | product, new price | Effective for future drafts; historical sale items unchanged |
| `add_product` / `add_customer` | "Naya maal hai paneer, 400 rupaye kilo" | name, unit, price, track flag | Master data created only after readback/confirmation |
| `help` / `repeat` / `cancel` | "Phir se bolo", "Ruko" | none | Re-read last response / cancel draft |

### 8.3 Accounting and inventory rules

**Representation**

- Money is stored as **integer paise** (`long`/`BIGINT`). Never floating point. Display uses Indian grouping (`₹1,23,456.50`).
- Quantities are stored as **fixed-point integers in a base unit** (g, ml, piece) or exact thousandths; unit conversions live in a tested conversion table. Never floats.
- Each sale line snapshots `product_id`, `qty`, `sale_unit`, `unit_price_paise`, `line_total_paise`, and `price_source` so later catalog price changes never rewrite history.

**Sale arithmetic**

```
line_total   = round(qty × unit_price_paise)        # round half-up per line, to paise
bill_total   = Σ line_total − discount_paise + round_off_paise   # round_off may be negative
posted_paid_now = cash_retained + verified_upi_now + applied_advance + manual_unverified_paid_now
new_credit      = bill_total − posted_paid_now
```

- `bill_total >= 0`, `new_credit >= 0`. If payments exceed the bill, ask whether the extra is change, repayment of old udhaar, or advance; never silently keep it.
- `manual_unverified_paid_now` is included **only** when the operator explicitly chooses "mark paid (unverified)". It reduces the customer's balance like any posted payment but is permanently flagged as unverified and reported separately. A pending or claimed UPI is never part of `posted_paid_now`.
- For a named customer, the sale posts ledger debit `+bill_total`; each payment posted with it credits `−amount`. For an anonymous cash sale, no customer ledger entry is needed.
- Any amount not confirmed paid (credit or pending UPI) requires a customer name so the money can be recovered if a claim fails.

**Customer balance**

```
balance = Σ ledger entries
        = opening + Σ sale debits − Σ posted payments − Σ return credits + Σ adjustments − Σ write-offs
```

- Positive balance = customer owes the shop (udhaar).
- Negative balance = shop holds a customer **advance**.
- A new credit sale against an advance simply nets in the ledger; readback states "₹X advance adjust hua, ₹Y aur baaki".
- Pending UPI creates **no payment ledger entry**. The amount remains outstanding and is labelled "UPI pending", separate from confirmed udhaar, until verified or explicitly marked unverified-paid. If it fails or reverses, it becomes udhaar.
- Immediate cash and the sale itself post in **one database transaction**; there is no state where the sale exists without its payment/ledger effects.

**Stock arithmetic**

```
on_hand_base_after = on_hand_base_before + Σ movement_deltas
sale movement       = −(qty × factor_to_base_unit)      # tracked products only
stock-in movement   = +(qty × factor_to_base_unit)
reversal movement   = −(original movement delta)
```

- Loose and packaged forms are separate SKUs unless explicitly configured otherwise (e.g. loose atta vs 5 kg atta bag). Do not silently pool their stock.
- Negative stock is allowed only with an explicit operator override; it is flagged and prompts a stock count.
- **Low-stock alert:** fire when a posted movement takes a tracked product from `> threshold` to `<= threshold`. Do not fire again while it stays at/below threshold. Re-arm when stock rises above threshold. If stock enters the alert state without having been above threshold since the last alert (e.g. after a skip), stay quiet.
- Opening stock and stock adjustments are audit-logged and never counted as sales.

**Repayments, returns, waivers, reversals**

| Event | Sale total | Stock | Customer balance | Cash drawer |
|---|---|---|---|---|
| Cash/credit sale | increases by bill | decreases (tracked items) | increases by bill − posted payments (pending UPI not posted) | increases by cash retained |
| Repayment | unchanged | unchanged | decreases by payment; overpayment → advance | increases by cash received (net of change) |
| Return with restock + udhaar credit (P1) | unchanged; linked return credit | increases by returned qty | decreases by return value | unchanged |
| Return with cash refund (P1) | unchanged; linked return/refund | increases only if restocked/resalable | unchanged (unless linked to udhaar) | decreases by refund |
| Discount / waiver (e.g. settle ₹200 for ₹150) | unchanged after posting | unchanged | decreases by allowed discount/waiver; requires confirmation, PIN for waivers | unchanged unless cash is also received |
| Reversal/undo | original retained; reversing sale entry posted | reversed | reversed | reversed in today's business day |

**Day close**

```
expected_cash = opening_cash + cash_sales_retained + cash_repayments + cash_advances
                − cash_refunds − cash_expenses − owner_drawings
variance      = counted_cash − expected_cash
```

- Sales, cash in drawer, verified UPI, manual-unverified UPI, pending UPI, repayments and new udhaar are always reported separately. "Aaj ki sale" is never equated with "aaj ka cash".
- Verified UPI settlement to the bank is separate from the sale day and is shown as a PSP settlement view, not mixed into the cash drawer.

**Business day**

- Use the shop's configured business day (default local midnight-to-midnight, configurable; late-night shops can shift the cut-off, e.g. 2 a.m.).
- Late entries after midnight but before cut-off belong to the open business day.
- Backdating into an already closed day is not allowed in P0; P1 allows reopening with owner PIN and audit.

### 8.4 Poster example as invariant checks

| Check | Before | Action | After |
|---|---|---|---|
| Sale bill | — | 5 × ₹40 | ₹200 |
| Cash retained | — | customer pays ₹100 | ₹100 |
| New credit | old balance ₹300 | ₹200 − ₹100 | ₹100 |
| Ramesh total | ₹300 | ₹300 + ₹100 | ₹400 |
| Atta stock | 12 kg | 12 − 5 | 7 kg |
| Stock-in | 7 kg | +20 kg | 27 kg |
| Repayment | Ramesh ₹400; sale total ₹200; stock 27 kg | −₹150 cash | Ramesh ₹250; sale still ₹200; stock 27 kg; cash drawer +₹150 |
| Low-stock state | threshold 5 kg | stock goes from 6 to 4 | alert once; no repeat at 4→3; re-arm only after stock > 5 |

---

## 9. Data model

The local encrypted database is the source of truth for the device; the server (when enabled) stores the same entities plus sync metadata. All IDs are client-generated UUIDv7 so offline creation and sync are safe.

| Entity | Purpose | Key fields |
|---|---|---|
| `shops` | Shop profile and settings | `id`, `name`, `language`, `business_day_cutoff`, `default_rounding`, `gst_mode` (later), `created_at` |
| `devices` | Device registration and sync cursor | `id`, `shop_id`, `name`, `last_pull_cursor`, `last_push_at` |
| `staff_users` | Operator identity and permissions | `id`, `shop_id`, `name`, `role` (owner/manager/staff), `pin_hash`, `is_active` |
| `products` | Sellable items and stock policy | `id`, `shop_id`, `name`, `aliases[]`, `sell_unit`, `base_unit`, `factor_to_base`, `price_paise`, `track_stock`, `stock_qty_base`, `low_stock_threshold_base`, `is_active`, `version` |
| `customers` | Khata holders | `id`, `shop_id`, `name`, `aliases[]`, `phone?`, `notes?`, `is_active`, `version` |
| `sales` | Sale header | `id`, `shop_id`, `customer_id?`, `business_date`, `subtotal_paise`, `discount_paise`, `round_off_paise`, `total_paise`, `status` (posted/reversed), `reversed_by?`, `created_by`, `device_id`, `created_at`, `source` (voice/text/button), `note?` |
| `sale_items` | Sale lines with price snapshots | `id`, `sale_id`, `product_id`, `qty_milli`, `sale_unit`, `factor_to_base`, `unit_price_paise`, `line_total_paise`, `qty_base` |
| `payments` | All money movements and claims | `id`, `shop_id`, `customer_id?`, `sale_id?`, `amount_paise`, `method` (cash/upi/card/adjustment), `direction` (in/out), `status` (pending_verification/confirmed/failed/reversed), `verification` (provider_verified/unverified_manual/not_applicable), `provider_payment_id?`, `utr?`, `business_date`, `created_by`, `created_at`, `verified_at?` |
| `payment_intents` | Online UPI QR/collect requests (P1) | `id`, `shop_id`, `draft_id?`, `sale_id?`, `amount_paise`, `ref_code`, `provider_order_id`, `status`, `expires_at`, `matched_payment_id?` |
| `customer_ledger_entries` | Append-only khata | `id`, `shop_id`, `customer_id`, `type` (opening/sale/payment/return/adjustment/waiver/reversal), `amount_paise` (signed: + owes, − credit), `ref_type`, `ref_id`, `reversal_of?`, `business_date`, `created_by`, `created_at`, `note?` |
| `stock_movements` | Append-only stock changes | `id`, `shop_id`, `product_id`, `qty_delta_base`, `type` (opening/sale/sale_reversal/stock_in/return/adjustment/wastage/purchase), `ref_type`, `ref_id`, `negative_override` (bool), `reason?`, `business_date`, `created_by`, `created_at` |
| `drafts` | Short-lived pending confirmations | `id`, `shop_id`, `device_id`, `intent`, `slots_json`, `preview_json`, `content_hash`, `status` (active/committed/cancelled/expired), `expires_at`, `idempotency_key` |
| `audit_log` | Who changed what and why | `id`, `shop_id`, `actor_id`, `action`, `entity_type`, `entity_id`, `before_json?`, `after_json?`, `device_id`, `occurred_at` |
| `sync_outbox` / `sync_state` | Reliable upload/download | `id`, `entity_type`, `entity_id`, `operation`, `payload_hash`, `device_seq`, `created_at`, `synced_at?`; per-entity server version/cursor |
| **P1:** `suppliers`, `purchases`, `purchase_items`, `payment_allocations`, `expenses`, `reminders` | Purchases, FIFO ageing, cash expenses, reminder history | Separate from customer khata; supplier payables never appear as customer udhaar |

**Storage notes**

- Maintain materialized `customers.outstanding_paise` and `products.stock_qty_base` for fast reads, updated in the same transaction as the append-only entries. Rebuild them from ledger/movements in tests and repair jobs.
- All money writes go through one domain service (`LedgerEngine`) with transactions; UI, parsers and sync handlers cannot write tables directly.
- **Invariants to test:** `outstanding = Σ customer_ledger_entries.amount_paise`; `stock = Σ stock_movements.qty_delta_base`; every posted sale has matching stock movements for tracked items; every reversal negates its original; sum of confirmed allocations never exceeds a sale's credit portion; no draft can be committed twice.

---

## 10. Edge cases for the Indian market

This is the section that decides whether the product survives a real shop. Each row states the expected behaviour so it can become a test case.

### 10.1 Language, voice and conversation

| # | Edge case | Expected behaviour |
|---|---|---|
| V1 | Hinglish code-switching within one sentence ("Ramesh ko paanch kilo atta diya, ek sau cash, baaki udhaar") | ASR + parser handle Hindi grammar with English nouns/numbers; no need to switch language mode. |
| V2 | Same name in Devanagari, Latin and mixed script ("रमेश", "Ramesh", "Rameshji") | Normalize with transliteration keys; match against stored aliases; read back the canonical name before posting. |
| V3 | Indian number words and fractions ("dedh sau" = 150, "dhai sau" = 250, "paune do sau" = 175, "sawa kilo" = 1.25 kg, "pao" = 250 g, "dedh kilo" = 1.5 kg) | Built-in number/unit normalizer with tests. If a phrase has two readings (e.g. "do kilo aadha"), ask and read back the parsed quantity. |
| V4 | "40 rupaye atta" with quantity 5 kg — is ₹40 per kg or ₹40 total? | If a unit price and quantity are both stated but the price basis is ambiguous, ask: "40 rupaye kilo hai ya poora 40 rupaye?" Never silently use catalog price when the owner stated a different number. |
| V5 | Two or more customers share a name ("Ramesh") | Never auto-pick. List candidates with disambiguators (phone suffix, locality, outstanding); allow "Naya Ramesh" creation. Warn before creating a near-duplicate. |
| V6 | Unknown product or local synonym ("chokar", "besan", "mota namak") | Fuzzy/phonetic match against names and aliases; if still unsure, ask or offer "Naya product banao" with name, unit and price. Never guess a product or price. |
| V7 | Noise: crowd, TV, pressure cooker, multiple people talking, child repeating the wake word | VAD + noise-robust ASR + confidence threshold; low confidence triggers one clarification or text/button fallback. Background speech must never post an entry. |
| V8 | A customer in the crowd says "haan, likh do" while the owner is busy | Spoken confirmation only counts from the operator. Default Shop Mode requires on-screen confirm or push-to-talk by the operator; open-mic spoken "haan" is allowed only with a headset/private session or verified speaker profile. |
| V9 | Multi-command or multi-customer utterance ("Ramesh ko 5 kilo atta aur Suresh ko 2 kilo chawal") | MVP supports multi-item for one customer; if two customers/transactions are detected, ask to split into separate entries. Never invent a split. |
| V10 | Interrupted or self-corrected speech ("Ramesh ko 5 kilo… ruko, 6 kilo") | Cancel/reset on barge-in; use only the final complete command; read back the final quantity. |
| V11 | Dialect, fast/slow speech, older voice, speech difficulty, phone far from speaker | Hindi/Hinglish standard first; push-to-talk and text/buttons always available. Field-test Bhojpuri, Haryanvi, Marathi-influenced Hindi, etc.; do not claim universal understanding. |
| V12 | Phone TTS voice missing or needs a network download | Bundle an offline Hindi TTS voice; if it fails to load, use pre-recorded critical prompts plus on-screen text; never silently skip readback. |
| V13 | Name pronunciation errors by TTS or ambiguous nicknames ("Sharma ji", "Ramesh bhaiya") | Read back numbers slowly and show them on screen; display "Ramesh Kumar (Sharma ji)" if alias exists; allow alias linking after confirmation. |
| V14 | Very large or absurd value ("500 kilo" or "₹50,000" for one atta sale) | Outlier sanity check based on product/typical basket; ask for confirmation and read digits carefully ("pachaas hazaar rupaye"). |

### 10.2 Money, udhaar and repayments

| # | Edge case | Expected behaviour |
|---|---|---|
| M1 | Partial payment on top of an old balance (poster example) | Bill ₹200, cash ₹100 → new credit ₹100; total = old ₹300 + ₹100 = ₹400; all three numbers read back separately. |
| M2 | Customer hands more than the bill ("500 diye, bill 200 ka hai") | Ask: change ₹300, pay old udhaar, or keep as advance? Never assume. If change, net cash retained = ₹200 and readback shows "₹500 liye, ₹300 change". |
| M3 | Old udhaar exists and customer pays a round amount | Clarify allocation only if a new sale is simultaneous; for a standalone repayment against total outstanding, apply to balance. Show resulting balance, and negative balance as advance. |
| M4 | Repayment after a sale | Never creates a new sale or changes stock; only payment + ledger credit (and cash drawer if cash). Readback says "koi naya sale nahi judega". |
| M5 | Overpayment with no old udhaar ("Ramesh ne 500 diye" when he owes 400) | Ask whether ₹100 is change or advance. If advance, ledger becomes −₹100 and UI says "Ramesh ka ₹100 advance". |
| M6 | Advance adjustment on a later credit sale | Ledger nets automatically: advance ₹100, credit sale ₹200, no payment → balance +₹100. Readback: "₹100 advance adjust hua, ₹100 aur baaki". Cash-only sale does not auto-spend an advance unless the operator says "advance se". |
| M7 | Discount/negotiation ("200 ka hai, 180 de do") | Record ₹20 discount explicitly, read back net ₹180, cash/credit split and margin impact if cost known. Do not silently overwrite the catalog price. A separate explicit command ("aaj se 180") changes price only for future drafts. |
| M8 | Paise and rounding (2.5 kg × ₹43.50 = ₹108.75) | Store ₹108.75; if the shop rounds to ₹109 or ₹108, show a separate round-off line and read it back. Never silently round. |
| M9 | Payment made by someone else ("Ramesh ke bhai ne ₹200 diye") | Ask whose khata to credit; store payer note; never credit by guess. |
| M10 | Final settlement / waiver ("Ramesh se 150 leke hisaab khatam") | Requires explicit waiver amount (₹250 in this example) and confirmation; owner PIN for waivers if configured. Waiver is not a payment and is reported separately. |
| M11 | Payment against an unidentified or new customer, or a customer with no phone | Name is mandatory for any khata entry; phone optional but warned. Fuzzy duplicate check on voice-spelled names; create only after readback. |
| M12 | Opening udhaar of old customers ("Ramesh ka ₹300 pehle se baaki hai") | Posts `OPENING` ledger entry, not a sale, not today's revenue, no stock effect. Shown separately in reports. |
| M13 | Customer pays in instalments over weeks; "kitna baaki hai?" | Balance query shows total; P1 shows breakdown by sale and ageing. Payments don't re-open or duplicate sales. |
| M14 | Wrong customer credited, discovered later | Reverse the payment/credit and re-post to the correct customer with owner PIN; audit both entries. No silent edit. |

### 10.3 Inventory, products and units

| # | Edge case | Expected behaviour |
|---|---|---|
| S1 | Loose atta vs 5 kg atta packet vs 1 kg packet | Separate SKUs; selling "aata" when multiple variants exist triggers a clarification. Do not pool loose and packaged stock implicitly. |
| S2 | Fractional quantities and local units ("pao", "sawa kilo", "dedh dozen", "ek peti") | Normalize supported units/fractions. Pack conversions ("peti = 24 bottle") must be configured per product; unknown conversion → ask, never guess. |
| S3 | Packaged/counted goods must be whole ("2.5 biscuit packet", "1.5 eggs") | Reject fractional count for piece-only SKUs and ask again; allow weight-based items to be fractional. |
| S4 | Stock says 3 kg, selling 5 kg | Explain mismatch; allow owner-confirmed sale with negative stock flagged; prompt for stock count. The udhaar must still be recordable. |
| S5 | Stock-in from a supplier who is owed money ("20 kilo aata aaya, 800 udhaar") | MVP records stock-in only; supplier payable is a purchase (P1) and must never be added to customer udhaar. Ask/flag that supplier khata is not tracked yet. |
| S6 | Physical count, wastage, expiry, damage or self-use ("aata 18 kilo nikla", "2 kilo kharab hua") | Stock adjustment/wastage with reason and audit; not a sale, no revenue. Damaged returned goods are not auto-restocked. |
| S7 | Low-stock alert timing and fatigue | Alert once when stock crosses from above threshold to at/below threshold after a posted movement; stay quiet until restocked above; threshold is per tracked SKU; no alert for untracked SKUs. |
| S8 | Restock before the end of day, or crossing the threshold twice in a day | Re-arm whenever stock goes above threshold; a second crossing later the same day alerts again. |
| S9 | Unknown product sold by voice ("ek naya masala packet, 30 rupaye") | Offer quick create: name, sell unit, price, track stock yes/no, optional opening stock; then rebuild and read back the draft. |
| S10 | Duplicate product creation ("Atta" vs "Aata" vs "Gehu atta") | Fuzzy/phonetic duplicate warning with "use existing / create separate" choice. Keep distinct SKUs separate when confirmed. |
| S11 | Return of loose or damaged goods | P1: ask resalable vs damaged; only resalable stock returns to inventory; refund or udhaar credit must be explicit. |
| S12 | Price change mid-day or per customer | Price snapshot per sale; current catalog price changes only on explicit command; customer-specific rates are P1 and must be shown on readback. |

### 10.4 Connectivity, device and daily operations

| # | Edge case | Expected behaviour |
|---|---|---|
| D1 | No internet for the whole day, including first run | Onboarding, ASR/TTS, parsing, ledger, alerts, export and restore all work offline. Models are bundled or installed before setup. No login wall. |
| D2 | 2G, flaky 4G, or network drops mid-sync | Outbox-based sync with exponential backoff; UI never waits for network; resumable batches; server deduplicates by event ID. |
| D3 | Phone reboots or app is killed while awaiting confirmation | Committed entries survive. The uncommitted draft is discarded on restart, and the app says so; no auto-commit. A half-written sale is impossible due to a single DB transaction. |
| D4 | Shared phone used by owner, family and staff | Operator profiles with PIN for sensitive actions; entries attributed; owner can review/undo with PIN. Shop Mode lock prevents accidental navigation; help content explains limits. |
| D5 | Phone lost, broken or replaced | P0: encrypted export/restore and a visible backup reminder. P1: automatic encrypted cloud backup and restore on a new device; old device can be revoked. |
| D6 | Low-end phone: 3 GB RAM, slow storage, low battery, heating | Define memory/battery budgets; test on real entry-level devices; low-battery mode drops wake word and uses push-to-talk; no bloated animations; DB queries indexed. |
| D7 | Android foreground-service and battery-optimisation restrictions (OEM killers) | Shop Mode is user-started from the foreground with a persistent notification, correct microphone foreground-service type and clear disclosure. Wake word may pause when screen is off on some OEMs; push-to-talk remains reliable. Test Xiaomi/Redmi, Realme, Samsung, vivo, OPPO, Motorola. |
| D8 | Clock wrong, timezone changed, or late-night entry after midnight | Entries carry device time + local business date; server flags suspicious clock skew rather than reordering history. Business-day cut-off is configurable; the open day stays open until closed. |
| D9 | Repeated "haan" or double-tap on confirm | Idempotent by draft ID + idempotency key: one commit only; subsequent confirmations return "already likh diya". |
| D10 | Genuine repeat sale (same customer, same item, back-to-back) | Treated as a new draft and allowed. Dedupe applies only to retries of the same draft/sync event, not to new commands. |
| D11 | Backdated entry ("kal Ramesh ko 2 kilo diya tha") after day close | P0: offer to post in the current open day with a note, or explain it needs P1 day-reopen. Never silently alter a closed day. P1: owner PIN reopens with audit. |
| D12 | Storage almost full or database corruption risk | Warn before full; prune audio/old logs automatically; keep WAL/checkpoint healthy; DB integrity check on open; export backup before migrations. |
| D13 | SIM/phone-number change or account recovery | Local ledger remains; cloud account recovery by verified phone/email plus recovery code. Do not tie local data to a SIM. |
| D14 | Power cut / low battery during sale | Draft may be lost, committed data is not; operation resumes with a quick "pichhla entry" check; low-battery mode reduces voice output and background listening. |

### 10.5 UPI and online payments

| # | Edge case | Expected behaviour |
|---|---|---|
| U1 | Shop phone is offline; customer says "UPI kar diya" and shows a screenshot | Record sale with UPI as `PENDING_VERIFICATION` (not received). Ask customer name/phone for recovery. Show "UPI pending" separately from confirmed udhaar. Verify when online or let owner explicitly mark "paid unverified". |
| U2 | Fake or edited payment screenshot; "payment ho gaya" social engineering | Never mark verified from a claim or screenshot. Only a signed PSP webhook or provider API confirmation sets `provider_verified`. Manual override is always flagged as unverified. |
| U3 | Same UTR/screenshot reused for two sales | Provider payment ID/UTR uniqueness enforced; duplicates flagged and rejected from auto-matching. |
| U4 | Payment succeeds late, fails, or is reversed after the sale was posted | Webhook state machine updates the payment. If pending → confirmed, post the payment and notify. If confirmed later reversed, post a reversal and restore the receivable/udhaar with owner alert. |
| U5 | Customer underpays or overpays versus the bill | Dynamic QR amount mismatch creates an unmatched payment; owner decides apply as partial payment + udhaar, advance, or refund. Never auto-adjust silently. |
| U6 | Static shop QR; two customers pay the same amount around the same time | Amount alone cannot identify the payer; do not auto-attribute. Use dynamic QR/collect with unique reference per sale for auto-match; otherwise manual claim/mark. |
| U7 | Split payment: cash + UPI + udhaar, or multiple UPI apps | Support split lines; only posted components (cash, provider-verified UPI, applied advance, or explicit manual-unverified mark) reduce outstanding — pending UPI never does. Card payments are recorded as manual claims in MVP, not verified. |
| U8 | Owner marks "paid unverified" and the UPI later fails | Payment state can be reversed with audit; customer balance and reports correct; owner notified. Unverified payments are excluded from verified collection totals. |
| U9 | PSP onboarding/KYC pending; webhook downtime; settlement delay | MVP works without PSP using manual pending/override. Verified UPI integration is behind provider KYC and a kill switch; settlement view is separate from sale/payment confirmation. |
| U10 | Reading UPI SMS or notifications to detect payments | Do not rely on SMS/notification scraping: restricted permissions, unreliable, privacy risk and Play policy risk. Use PSP APIs/webhooks. |

### 10.6 Rural vs urban shops

| Dimension | Rural / village / small semi-urban shop | Urban / city shop |
|---|---|---|
| **Connectivity & power** | Often no data or weak 2G; frequent power cuts; phone is also the only camera/light | Usually 4G/Wi-Fi but outages and crowded networks happen; power backup common |
| **Device & ownership** | Shared entry-level Android, low storage/RAM, one phone for family and shop | Owner + staff phones, possibly multiple counters; better devices but high staff turnover |
| **Literal literacy & language** | Hindi/regional dialects, low English literacy; voice and icons are essential; almost no typing | Hindi/Hinglish/English mix; migrant customers and staff; some familiarity with apps |
| **Voice environment** | Small shop with TV/radio, children, neighbours; operator may speak softly or from a distance | High ambient noise, crowd chatter, queue pressure, announcements, multiple conversations |
| **Payment mix** | Cash-dominant; some UPI via static QR; UPI claims need offline pending handling | UPI-heavy; cards, split payments, payment screenshots, multiple soundboxes; verification matters most |
| **Credit culture** | Udhaar is central and trust-based; small frequent amounts, festive spikes, part payments, advances, family members paying on behalf | Udhaar alongside cards/UPI; larger balances, credit limits, ageing, staff-managed accounts, occasional defaults |
| **Basket & units** | Loose staples repacked from bags; pao/sawa/dedh; prices change with mandi; low SKU tracking | Packaged/barcoded goods, MRP/discounts, offers, combos, batch/expiry, more SKUs |
| **Price behaviour** | Daily/weekly rate changes; negotiated rates; less fixed catalog | MRP, schemes, printed bills, price updates across many SKUs |
| **Existing records** | Notebook, memory, slips, sometimes a relative's help; low willingness to type | Khata app/Excel/POS maybe; expectations of bills, reports, UPI reconciliation, GST |
| **Staffing** | Owner or family; one operator; trust is personal | Owner + hired staff; shifts and cash handover; fraud/attribution risk |
| **Biggest product risks** | ASR mismatch with dialect, battery, phone sharing, accidental entries, low tolerance for new tech | Crowd-triggered confirmations, UPI fraud, duplicate names, staff misuse, high-volume latency |
| **MVP fit** | Very high need; push-to-talk, offline, shared-phone PIN, voice readback, simple stock | High value; verified UPI, staff roles, printing/bills, reports matter earlier |

**Implication:** build one voice-first core, but tune defaults by segment: rural defaults to push-to-talk, cash, low data and strict privacy on a shared phone; urban defaults to faster confirmations, verified UPI, staff attribution and bill sharing. Do not force either segment into the other's workflow.

---

## 11. Other use cases

BoloVyapar's core job is **"record a trust-based sale or payment by voice, in seconds, without typing."** That job exists well beyond the kirana counter.

| Segment | Shared need | Differences that matter | Fit after MVP |
|---|---|---|---|
| **Kirana / general store** (beachhead) | Cash + udhaar khata, loose staples, noisy counter, low typing | Wide but shallow SKU range; price changes; small tickets | **Core MVP** |
| **Dairy booth / milk route / bakery** | Daily recurring customers, monthly khata, quick cash/UPI sales | Route-wise daily entries, subscriptions, morning rush, returns of unsold bread | High — needs recurring deliveries/subscriptions |
| **Tea stall / snack counter / tiffin service** | Fast cash sales, small udhaar, daily expenses, no time to type | Tiny tickets, monthly tiffin khata, expense tracking, low stock tracking | High — expense/udhaar-first, stock optional |
| **Flour mill / grain depot** | Weight-based transactions, advances, monthly settlement | Job-work (customer's grain), bran/by-product, bags, grinding charges | Medium-high — needs job orders and by-products |
| **Fruit & vegetable shop** | Voice khata and daily rate updates | Prices change daily, spoilage/wastage, crate-to-kg conversion, variable weights | Medium — daily price mode and wastage are essential |
| **Sweet shop / namkeen** | Festival orders, advances, credit, boxes | Advance orders, delivery dates, festive peaks, short shelf life | Medium — order/advance workflow first |
| **Stationery / photocopy shop** | Student khata, many small cash sales | High SKU count, low ticket, seasonal spikes, some services (printing) | Medium — catalog/barcode later |
| **Hardware / sanitary / building material** | Contractor udhaar, bulk units, long receivables | Bags/boxes/trucks, delivery, part payments, larger credit and ageing | Medium-long — credit limits, units, delivery notes |
| **Auto-parts / mobile accessories** | Model-specific sales, credit to mechanics, warranty | Fitment/compatibility, serial/IMEI, warranty returns, low margins | Later — variant catalog and serial tracking |
| **Agri-input dealer** (seeds, fertiliser, pesticides) | Seasonal credit to farmers, stock-in before sowing | Seasonal lumpy credit, licensing/regulation, batch/expiry, subsidies | Later — regulated and seasonal complexity |
| **Pharmacy / chemist** | Quick billing and khata | Batch/expiry, prescription drugs, Schedule H, drug licence | Not a near-term fit — regulatory scope |
| **Wholesaler / distributor / van sales** | Order taking, route collections, outstanding by retailer | Salesperson attribution, van stock, supplier purchase ledger, credit limits | P2 — separate B2B product surface |
| **Salon / tailor / repair services** | Advance + balance, service packages, customer history | Service catalog (no stock), appointments, staff commission | Medium — services + advances variant |
| **Self-help groups / micro-merchants** | Group savings/credit records | Group roles, meeting-based entries, multiple signatories, higher fraud surface | Research only; separate compliance review |

**Non-obvious product opportunities**

1. **Udhaar recovery assistant:** ageing list, polite opt-in WhatsApp reminders, promise-to-pay notes, partial-payment history, festival collection drives. This is the pain owners feel most.
2. **Daily "munim report" in 60 seconds:** morning opening summary, evening close, cash-vs-UPI split, top udhaar customers, stock to reorder. Delivered as voice + card, later on WhatsApp.
3. **Voice-first purchase/restock list:** "aata khatam ho raha hai, 2 bori mangwa do" → supplier order draft; ties into P1 purchases.
4. **Customer-facing readback:** speak the bill and udhaar in front of the customer at the counter, reducing disputes at the source.
5. **Credit-readiness statement:** a consented, ledger-derived cash-flow summary for regulated lenders; monetization without lending.
6. **Multi-language expansion packs:** the same voice loop for Marathi, Gujarati, Bengali, Tamil, Telugu, Kannada, Punjabi, Odia and Bhojpuri-speaking shopkeepers.
7. **Offline-first field sales:** distributor salespersons taking orders and collecting payments in low-network markets, syncing at day end.
8. **Seasonal/festival mode:** advance bookings, delivery dates and reminders for sweets, grains, crackers and festival stock.

---

## 12. Additional features and roadmap

### 12.1 Now / Next / Later

| Horizon | Feature | Why it matters | Depends on |
|---|---|---|---|
| **Now (MVP)** | Offline voice ledger: cash/credit/partial sale, repayment, stock-in, queries, day summary | Proves the core voice loop and accuracy | ASR, parser, ledger engine |
| **Now** | Confirmation gate, reversals, audit log | Trust and safety for money | Draft/idempotency model |
| **Now** | Optional stock tracking + low-stock alerts | Delivers the second half of the poster promise | Catalog + inventory ledger |
| **Now** | Encrypted local DB + export/restore | Prevents data loss on shared/cheap phones | SQLCipher, backup format |
| **Now** | Hindi/Hinglish, push-to-talk, wake word (gated) | Accessibility for the target user | Voice model bake-off |
| **Next** | Verified UPI (dynamic QR/collect + webhook) | Removes manual UPI checking, the biggest urban friction | PSP onboarding, backend |
| **Next** | Optional cloud backup, sync and new-phone restore | Protects the ledger if the phone is lost | Backend sync API |
| **Next** | Staff roles, owner PIN, shift handover | Makes shared phones and city shops safe | Auth model |
| **Next** | Returns/refunds/exchanges, discounts, advances | Covers real counter events without breaking balances | Reversal engine extended |
| **Next** | WhatsApp bill/statement share, Bluetooth thermal print, barcode scan | Meets urban customer and billing expectations | PDF/intent, ESC/POS, ML Kit |
| **Next** | Purchases, suppliers, expenses, cash-drawer close | Gives true margin and cash reconciliation | Purchase/expense schema |
| **Next** | Customer credit limits, ageing, FIFO allocation, reminders | Directly attacks udhaar recovery | Payment allocation |
| **Next** | Reports + owner web dashboard | Retention and accountant trust | Sync backend |
| **Next** | Marathi, Gujarati, Bengali, Tamil, Telugu, Kannada, Punjabi, Odia packs | Large adjacent language markets | Voice data + TTS per language |
| **Later** | GST invoices/e-invoicing/tax exports | Needed by registered dealers and larger shops | Tax partner, GST rules |
| **Later** | WhatsApp catalog, order-taking, delivery/aggregator feeds | Expands from bookkeeping to selling | Catalog, payments, integrations |
| **Later** | Customer passbook/QR, loyalty, festival advance orders | Deeper customer relationship and repeat sales | Identity/consent, auth |
| **Later** | Multi-shop, warehouse transfers, consolidated dashboard | Chain and distributor use cases | Sync + org model |
| **Later** | Embedded finance via regulated partners | Monetization and working capital | Data quality, consent, partner agreements |
| **Later** | On-device open-ended LLM dialogue, smart-scale/soundbox integrations, iOS/tablet | Future differentiation and channel expansion | Voice/model maturity, hardware partnerships |

### 12.2 Monetization hypotheses (to test, not yet decided)

- **Freemium subscription:** free offline voice khata up to a monthly entry limit or single device; paid tier adds cloud backup, multiple staff/devices, verified UPI, reports and reminders.
- **UPI/payments revenue share:** via PSP partnership on verified merchant payments; must never bias payment truthfulness or auto-mark payments.
- **Distributor/FMCG partnerships:** shops get the app through wholesalers; distributors get consented restock/order signals.
- **Embedded finance referral:** consent-based cash-flow statements with regulated lenders; transparent, opt-in, no predatory collection.
- **Hardware bundle:** low-cost Bluetooth printer/scale/soundbox with the app preloaded.

Do not charge for the core "don't lose my udhaar" promise in the pilot; willingness to pay must be tested against real udhaar recovered and time saved, not feature count.

---

## 13. UX requirements

### 13.1 Design principles

1. **Voice first, screen always.** Every spoken statement has a visible numeric counterpart. A hearing-impaired operator or a noisy moment must never block a task.
2. **One primary action per state.** Listening → stop; draft → confirm/cancel; committed → next sale. No nested menus during a sale.
3. **Big, thumb-friendly, low-clutter.** Minimum 48 dp touch targets, high contrast, large tabular numerals (`₹400`, `7 kg`), icons paired with Hindi labels. The result card must be readable from an arm's length.
4. **Show whose money and which number.** Label "Ramesh ka kul udhaar", not just "Udhaar"; distinguish "Bill", "Cash mila", "Naya udhaar" and "Kul udhaar".
5. **Confirm with a snapshot.** The draft card shows: customer, items, bill math, cash/UPI/credit split, resulting total udhaar, and stock after. If any number changes, cancel and rebuild the card.
6. **Honest states.** Use distinct visual labels for `Verified UPI`, `UPI pending`, `Unverified — aapne paid mark kiya`, `Cash`, and `Udhaar`. Never use the same green tick for verified and manual.
7. **Forgiving, not clever.** A failed parse gets one clarifying question and a button/text fallback. Never a lecture, never a guess.
8. **Speak less when busy.** Readback includes only the numbers that changed: bill, cash, new credit, total udhaar, stock after. Full breakdown stays on screen.
9. **No dead ends.** Every error state offers retry, type instead, choose from list, or cancel.

### 13.2 Shop Mode screen

| Element | Behaviour |
|---|---|
| Top bar | Shop name, language toggle, connectivity pill (`Offline — sab chal raha hai`), sync status, lock/end Shop Mode |
| Big listening orb / push-to-talk button | Press-and-hold (or tap-to-toggle) with clear listening animation; shows partial transcript live; large Stop/Cancel |
| Transcript strip | Last utterance in large type, with recognized numbers highlighted ("5 kg", "₹200") for quick visual verification |
| Draft card | Customer chip, line items, bill math, cash/UPI/credit split, "Ramesh ka kul udhaar ₹400", "Aata bacha 7 kg"; warnings (negative stock, UPI pending, duplicate name) |
| Confirm bar | Primary **"Haan, likh do"** button + secondary **"Cancel"**; button is the safe default confirm in Shop Mode. Edit asks to re-speak or opens guided form |
| Result card | Committed state with the poster-style four-tile summary, "Undo" and "Naya hisaab" actions |
| Persistent tray | Quick access: Customers, Stock, Aaj ka hisaab, Products, Settings |

### 13.3 Other screens (minimum set)

- **Onboarding:** language → shop profile → voice test → add top products → add khata customers/opening balances → optional UPI note → done. Every step skippable; show progress in plain Hindi.
- **Khata list:** customers sorted by outstanding/last activity, search by voice or text, total outstanding at top, pending-UPI tags.
- **Customer detail:** outstanding balance, ledger timeline, call/WhatsApp actions, "Paisa mila" and "Naya udhaar" shortcuts.
- **Stock list:** tracked products with quantity, threshold, status chip, quick "Maal aaya" and "Count karo" actions; untracked products accessible under "Stock track nahi hota".
- **Day close:** business date, sales/cash/UPI/udhaar/repayments tiles, expected cash (if opening cash set), export/share, close button with confirmation.
- **Settings:** language, voice speed, wake word toggle, confirmation mode (safe/hands-free), business-day cut-off, rounding, owner PIN, backup/export, privacy and diagnostics.
- **Help / demo:** replay the poster example, 60-second tutorial, example utterances for each task, "what to say" cards.

### 13.4 Voice and error UX rules

| Situation | UX response |
|---|---|
| Wake word detected | Earcon + orb wakes; no speech needed before listening |
| No speech detected for ~5 s | Gentle timeout ("Kuch sunai nahi diya") and return to idle; no error tone |
| ASR low confidence | "Shayad maine sahi nahi suna. Phir se boliye, ya screen par likhiye." + show n-best if useful |
| Missing slot | One question: "Kitna cash mila?" / "Kaunsa Ramesh — Ramesh Kumar ya Ramesh Yadav?" |
| Two failed clarifications | Switch to candidate buttons or quick guided form |
| Ambiguous price basis | Ask "₹40 kilo hai ya poora ₹40?" and read back both quantity and amount |
| Confirmation timeout | Draft expires; say "Cancel kar diya. Phir se boliye." Keep screen clean |
| Network unavailable | Core actions unaffected; online tiles show "Internet aane par verify hoga" |
| TTS takes too long | Allow barge-in; cap readback length; never block confirm on TTS finishing |
| Manual unverified UPI | Amber badge: "Aapne paid mark kiya — verify nahi hua"; readback says the same |

### 13.5 Accessibility and inclusion

- Screen-reader labels (TalkBack) for all controls; logical focus order; confirm/cancel reachable by keyboard/switch access.
- Colour is never the only indicator: verified/pending/unverified each have text + icon.
- Support system font scaling without clipping the draft card; large-numerals mode.
- Plain-language Hindi/Hinglish microcopy; avoid accounting jargon ("ledger", "receivable") in the UI.
- No reliance on reading long sentences: voice output + short labels + icons.
- Left/right-hand reachability; one-handed confirm button placement configurable later.
- Do not require phone number, contacts permission, SMS permission, location or notification-listener access for core use.

---

## 14. Non-functional requirements

Targets below are **product budgets to validate in the pilot**, not measured claims.

| Category | Requirement / target |
|---|---|
| **Offline capability** | 100% of P0 write/query intents work with no network. No login needed for local use. Models bundled or pre-installed before first use. |
| **Voice latency** | On a reference entry-level device (3–4 GB RAM, mid-tier SoC): p50 end-of-speech → draft readback ≤ 2.0 s; p95 ≤ 4.0 s for a typical 6–10 second command. Confirm → committed card ≤ 300 ms. Measure per device tier. |
| **Task accuracy** | ≥ 90% of top-intent voice commands reach a correct confirmed entry with at most one clarification. Wrong committed entries (operator did not intend the posted values) ≤ 0.5% in pilot, trending to ≤ 0.1%. Zero unconfirmed writes. |
| **ASR robustness** | Model selection judged on end-to-end task success, not WER alone, across Hindi/Hinglish, accents, gender, age and 3 noise levels. ASR confidence must be calibrated; low confidence triggers clarification. |
| **Reliability** | Crash-free sessions ≥ 99.5% in pilot. No partial transactions. All money/stock mutations atomic. Backup/restore and migration tests pass. Database integrity check on every open. |
| **Durability** | Committed entries survive force-kill, reboot, battery death and app update. Pending drafts are never auto-committed after restart. |
| **Device support** | Android 8.0+ (minSdk 26) or as agreed; primary target Android 11–16 on 3–4 GB RAM phones. Benchmarked on at least one device each from Xiaomi/Redmi, Realme, Samsung, vivo, OPPO and Motorola. |
| **Resource budget** | Base download + bundled Hindi/Hinglish voice pack target ≤ 200 MB compressed where feasible; optional language/voice packs downloaded on Wi-Fi with storage check. Wake-word mode target ≤ 10% battery/hour on reference device; auto-suggest push-to-talk under 20% battery or thermal throttling. Peak memory and model size fixed after bake-off. |
| **Capacity** | Support at least 10,000 products, 50,000 customers and 5 years of ledger data (≈300k–500k entries) per shop with lists opening ≤ 1 s and day summary ≤ 2 s on reference low-end hardware. Archive/index older entries as needed. |
| **Security** | AES-256 encryption at rest for the local DB (SQLCipher) with keys protected by Android Keystore; TLS 1.2+ for all network calls; no PSP secrets or admin keys in the app; provider webhooks signature-verified; least-privilege staff roles. |
| **Privacy** | Raw audio discarded after transcription by default; no PII in logs or crash reports; diagnostics opt-in and redacted; customer data export/deletion supported; no sale of personal data. |
| **Localization** | i18n framework from day one; no string concatenation; Indian digit grouping (`₹1,23,456.50`), `DD/MM/YYYY`, local business-day boundary; Hindi/Hinglish launch with a translation QA checklist. |
| **Availability** | Online features target 99.9% monthly backend availability; local core keeps working during backend or PSP outages. Graceful degradation everywhere. |
| **Maintainability** | Ledger engine pure Kotlin/JVM module with high unit/property-test coverage; versioned DB migrations; voice/parse pipeline behind interfaces so ASR/TTS/LLM vendors can be swapped without touching accounting. |
| **Observability** | Structured, PII-free logs; opt-in crash reporting; metrics for task success, latency, fallbacks, sync lag, webhook lag; no raw utterances in production telemetry unless explicitly consented for research. |

---

## 15. Technical architecture and stack

### 15.1 Architecture at a glance

```mermaid
flowchart LR
  subgraph Phone["Android phone — offline-first"]
    MIC[Mic / PTT / Headset] --> VAD[VAD + echo/noise handling]
    VAD --> KWS[Offline wake word or PTT]
    KWS --> ASR[On-device ASR: Hindi / Hinglish]
    ASR --> PARSE[Deterministic parser + number/unit normalizer + entity matcher]
    PARSE --> DIALOG[Dialogue & draft manager]
    DIALOG --> READBACK[Screen card + on-device TTS]
    READBACK -->|operator confirms| ENGINE[Ledger & stock engine: pure, deterministic]
    ENGINE --> DB[(Room / SQLite + SQLCipher)]
    ENGINE --> AUDIT[Audit log & sync outbox]
    DIALOG --> FALLBACK[Text / guided button fallback]
    FALLBACK --> ENGINE
  end

  subgraph Cloud["India-region backend — online only"]
    API[Sync & account API] --> PG[(PostgreSQL)]
    UPI[UPI PSP] -->|signed webhook| PAY[Payments service]
    PAY --> PG
    PAY --> PUSH[FCM notifications]
    MSG[WhatsApp / SMS provider] --> REM[Reminder worker]
    REM --> PG
  end

  OUTBOX[Sync outbox] -. resumable HTTPS when online .-> API
  AUDIT --> OUTBOX
  Phone -. dynamic QR / status .-> PAY
```

**Core rule:** the phone can run the entire P0 loop with no server. The cloud is an enhancement for backup, verified UPI, reminders, reports and multi-device.

### 15.2 Required tech stack

#### Mobile — MVP

| Layer | Recommended choice | Why | Alternatives considered |
|---|---|---|---|
| Platform | **Native Android**, Kotlin, current stable Android SDK/AGP, `minSdk 26`, target latest Play requirement | Best access to microphone, foreground service, audio routing, on-device ML and OEM battery handling; target users are Android-only | Flutter (good UI reuse, still needs native Kotlin for voice/FGS); React Native (weaker fit for offline audio/foreground service); PWA (cannot reliably wake-word/background-listen on low-end devices) |
| UI | **Jetpack Compose + Material 3**, large-type design system | Fast state-driven UI for listening/draft/result states; easy custom large-number cards | XML views (unnecessary) |
| Architecture | MVVM/MVI + clean domain modules; single source of truth = local DB | Keeps ledger engine pure and testable; decouples voice vendor | — |
| DI / async | Hilt, Kotlin Coroutines + Flow | Standard, testable | Koin |
| Local DB | **Room over SQLite + SQLCipher**, WAL mode | ACID transactions, migrations, encryption; strong offline story | ObjectBox (fast but encryption/ecosystem trade-offs), Realm (sync complexity) |
| Preferences | DataStore | Settings, model versions, flags | SharedPreferences |
| Background work | Foreground Service (microphone type, user-started) for Shop Mode; WorkManager for sync/backups | Meets Android 14+ foreground-service rules and gives reliable sync retries | — |
| Barcode (P1) | ML Kit on-device barcode scanning (bundled model) | Works without network | ZXing |
| Printing (P1) | ESC/POS over Bluetooth + Android PDF/Print/share intents | Works with common thermal printers; share sheet for WhatsApp | — |

#### Voice and language stack

| Capability | Recommended approach | Why / caveats |
|---|---|---|
| Wake word "Hello Munim" | On-device keyword spotter (e.g. **openWakeWord/ONNX** custom model, or **Picovoice Porcupine** custom wake word) | Must run offline with low battery; validate false-trigger/false-reject in shop noise. Check commercial/licence terms. **Push-to-talk is primary; wake word is gated by field results.** |
| VAD / endpointing | **Silero VAD** (ONNX) or WebRTC VAD + simple energy gating | Needed for barge-in and trimming silence; test on Hindi speech and shop noise |
| ASR | **sherpa-onnx** runtime with a compact streaming/offline Hinglish-capable model (Zipformer/Whisper-family candidate) or **whisper.cpp** with a quantized multilingual model | **Bake-off required** before selection. Judge on end-to-end task success, latency, peak RAM, battery and apk/model size on 3–4 GB phones. Hinglish accuracy may need fine-tuning on consented field audio. |
| Audio conditioning | Android `AcousticEchoCanceler` / `NoiseSuppressor` where available + far-field/noise training data | Do not over-process audio; ASR trained on clean audio can degrade. Test with and without. |
| TTS | Bundled on-device **Piper** (via sherpa-onnx) Hindi voice, or equivalent offline neural TTS | Android system TTS may lack an offline Hindi voice or require downloads. Bundle for reliable readback; pre-record critical prompts as fallback. |
| Number/unit normalization | Custom Kotlin module + Indic transliteration library (e.g. ICU transliterators) | Handles Devanagari/Latin, Indian number words, fractions, units; fully unit-testable |
| Intent/slot parsing (MVP) | **Deterministic grammar/template parser** + fuzzy/phonetic entity matcher against local catalog and customers | Predictable, offline, testable, tiny. Covers top intents and multi-turn slot filling. |
| Intent/slot parsing (V1) | Small fine-tuned on-device slot extractor (e.g. MuRIL/IndicBERT-class or distilled model) that outputs strict JSON slots, OR optional cloud LLM parse fallback with explicit opt-in | Only if deterministic parser plateaus on real phrasing. Model only extracts slots; engine computes and validates. No direct DB access. |
| Open-ended LLM | Not required for MVP; optional cloud fallback only for understanding, never for arithmetic or writes | On-device LLM adds size/latency risk on entry phones; revisit when benchmarks support it. |
| Speech/NLU evaluation harness | Python + PyTorch/ONNX/sherpa-onnx tooling (offline only) | Used for model baking, fine-tuning and regression evaluation; not shipped on device |

#### Backend — only when online features are enabled (P1; minimal in MVP)

| Layer | Recommended choice | Why | Alternatives |
|---|---|---|---|
| Runtime | **TypeScript + NestJS** (or Fastify) on Node LTS | Strong typing, modular services for sync, payments, reminders, admin; shares language with future dashboard | Kotlin Ktor (one language with app), Go (leaner but slower to build) |
| Database | **PostgreSQL** (managed, India region), `NUMERIC`/`BIGINT` for money, append-only ledger tables | Reliable transactions and reporting; easy RLS/role separation | MySQL |
| Cache/queue | **Redis** (queues, idempotency keys, rate limits) + BullMQ or managed queue | Webhook retries, reminders, throttling | SQS/Cloud Tasks |
| Object storage | S3-compatible bucket in India region | Backups, exports, future attachments | — |
| Auth | Optional account after local use: phone OTP or email + recovery codes, device-bound access/refresh tokens, revocable devices | Offline-first means accounts are optional and never block local setup | Firebase Auth/Supabase Auth |
| Sync API | REST/JSON delta sync: push outbox batches, pull by server cursor; idempotent by client-generated UUID; append-only records | Simple to reason about, robust on 2G, testable | PowerSync / ElectricSQL if read-heavy multi-device grows |
| UPI | **PSP/payment aggregator** supporting UPI Collect and/or dynamic QR with signed webhooks (e.g. shortlist Razorpay, Cashfree, PhonePe, Paytm and choose on UPI success rate, webhook reliability, dynamic-QR API, settlement and merchant support) | Merchant KYC and UPI rails handled by regulated provider; never store card data | Direct bank UPI integration (not appropriate) |
| Messaging | WhatsApp Business Cloud API via a BSP for automated bills/reminders (template + opt-in); Android share sheet for MVP | Consent-friendly, scalable | SMS gateway (cost/DND), manual share sheet |
| Push | Firebase Cloud Messaging | Payment verified, unmatched UPI, low-stock/reminder notifications | — |
| Admin/support | Next.js/React internal console behind SSO | Support, PSP reconciliation, feature flags, model rollout | Retool |
| Hosting | India region (e.g. AWS Mumbai `ap-south-1` / GCP `asia-south1`), containers (ECS/Fargate or Cloud Run), managed Postgres | Data localization expectations, latency, managed reliability | Render/Railway for prototype only |

**Lean-MVP variant:** if the team is very small, use **Supabase** (Postgres, Auth, Storage, Edge Functions) for account/backup and a thin webhook function, and keep the heavy sync/payment logic minimal until the pilot proves demand. The mobile architecture and ledger engine do not change.

#### Tooling and operations

- GitHub monorepo, trunk-based development, PR checks (lint, unit tests, Compose UI tests, ledger property tests, migration tests, model eval gate).
- Gradle, Detekt/ktlint, JUnit 5, Turbine, Robolectric, Compose UI Test, Android Baseline Profiles for startup.
- Firebase Crashlytics + opt-in analytics (PostHog or similar) with PII redaction; backend OpenTelemetry + Prometheus/Grafana or managed equivalent.
- Docker Compose for local backend; Terraform optional; staging + production environments; feature flags and remote model-version config.
- Python evaluation workspace for ASR/NLU benchmarks; model cards and dataset consent manifests committed, raw audio never in git.

### 15.3 Voice pipeline in detail

1. **Capture:** 16 kHz mono PCM, push-to-talk or wake-word-triggered; echo cancellation and noise suppression where available; Bluetooth/headset mic routing supported.
2. **Endpointing:** VAD detects speech end, with a max utterance length and barge-in cancel words.
3. **Wake word vs PTT:** PTT press is an explicit operator action. Wake-word session opens on "Hello Munim", plays an earcon, and binds to the current operator session.
4. **Transcribe:** on-device ASR returns text, confidence, optional n-best. Hinglish output may be Devanagari, Latin, or mixed; no assumptions about script.
5. **Normalize:** transliterate to comparison keys; expand number words/fractions; normalize units; map synonyms to canonical units.
6. **Parse:** deterministic grammar fills intent + slots; track which slots came from the utterance vs catalog defaults. Unsupported or low-confidence parse → clarification or fallback.
7. **Resolve entities:** match customer/product names and aliases locally. If 0 matches → offer create; if 1 high-confidence match → use it; if multiple or weak → ask, never pick silently.
8. **Validate and compute:** ledger engine builds a draft preview with snapshot prices, bill math, payment split, resulting customer balance, resulting stock and warnings (negative stock, pending UPI, advance adjustment, outlier).
9. **Read back:** render draft card + TTS. Readback is derived from the draft object, never from free-form generation.
10. **Confirm:** operator action / verified spoken confirmation. The commit request carries draft ID, content hash and idempotency key.
11. **Commit:** single SQLite transaction: sale, items, payments, ledger entries, stock movements, audit, draft status, outbox event. Then speak result and show result card. Low-stock check runs after commit and triggers at most one alert per breach.
12. **Sync:** outbox uploads when online; server dedupes by IDs and returns server sequence; phone pulls changes.

**Why not an LLM-only pipeline?** LLMs are useful for messy phrasing, but they are non-deterministic, weak at exact arithmetic, hallucinate catalog items, are heavy offline and cannot be audited. The "AI munim" experience comes from robust speech understanding + a trustworthy deterministic engine. An LLM can be added later behind the parser boundary, with strict schema validation, never as the accountant.

### 15.4 Offline-first sync and consistency

- **Client-generated UUIDv7 IDs** for every entity and event. No server round-trip needed to create a sale offline.
- **Append-only money and stock facts.** Sales, payments, ledger entries, stock movements and reversals are immutable; corrections are new entries. Mutable master data (product name/price, customer phone) carries a `version`/`updated_at`.
- **Outbox pattern.** Every commit writes an outbox row in the same DB transaction. WorkManager uploads batches when online with backoff, auth and batch-level idempotency.
- **Server dedupe.** Unique constraints on client IDs and idempotency keys; duplicate uploads are acknowledged, not re-applied.
- **Pull cursor.** Device stores `last_pull_cursor`; server streams changes after cursor. For single-device shops, pull is mostly empty.
- **Conflicts:** with one device there are none by design. With multiple devices, money/stock events never conflict because they are additive and synced in whole transactions; master-data edits use optimistic concurrency (`version`) and surface a conflict to the owner rather than silently overwriting. Duplicate customer/product creation across devices is handled by a merge tool with audit (P1).
- **Clock skew:** entries carry device `created_at` and business date; server records `received_at` and flags implausible clocks. Reports rely on business date, not device wall-clock ordering across devices.
- **Encryption:** TLS in transit; server-side encryption at rest; optional client-side encryption for backup blobs so the server cannot read ledger contents (key derived from user secret/recovery code). Losing the key means losing the backup — recovery must be explained clearly.

### 15.5 Verified UPI flow (P1; manual pending in P0)

```mermaid
sequenceDiagram
  participant O as Operator / App
  participant B as Backend
  participant P as UPI PSP
  participant C as Customer's UPI app

  O->>B: Create payment intent (draft id, amount, ref)
  B->>P: Create dynamic QR / collect request
  P-->>O: QR / collect reference (via B)
  C->>P: Customer pays
  P-->>B: Signed webhook: success / failed / reversed
  B->>B: Verify signature, dedupe, update payment, post ledger (or notify app)
  B-->>O: Payment state via push/response
  O->>O: Attach verified payment to sale or close pending claim
```

Rules:
- Amount comes from the draft's `bill_total`; the QR/collect reference is unique per draft.
- Only `provider_verified` success (webhook/API verify, signature checked, idempotent) counts as received.
- Pending/failed/expired states never reduce udhaar. If a sale is posted while UPI is pending, it remains outstanding and tagged "UPI pending".
- Late success/failure/reversal updates or reverses the payment and notifies the operator; customer balance changes are audited.
- Unmatched payments (amount mismatch, no draft, two customers same amount) go to an operator queue; nothing is auto-applied without confirmation.
- The app never stores card numbers, UPI PINs or bank credentials. Store only provider IDs, UTR, amount, state and timestamps.

### 15.6 Security and privacy architecture

- **At rest:** SQLCipher-encrypted Room DB; passphrase generated on device, wrapped by Android Keystore; no plaintext exports by default (encrypted `.bvbackup` + optional user-readable CSV with explicit warning).
- **In transit:** TLS 1.2+; certificate pinning considered for backend but not mandatory if it risks breakage; no cleartext traffic.
- **Secrets:** PSP keys, webhook secrets, WhatsApp tokens, admin credentials live only in backend secret manager. The app contains no server secrets.
- **AuthZ:** staff roles enforced in backend and app; owner PIN hashed with Argon2id/bcrypt (never plain); rate-limited attempts; destructive actions re-auth.
- **Payment integrity:** webhook signature verification, replay protection, unique provider IDs, strict state machine; all manual overrides flagged and audited.
- **Privacy:** audio processed on device and discarded; optional transcript snippets only for the current draft, not long-term. Crash/analytics exclude names, amounts and phone numbers. Data export/delete flows for customers/shops. DPDP-style consent notice for cloud backup, reminders and any research audio collection.
- **Abuse:** no SMS/notification-listener/accessibility abuse; no hidden background microphone; visible persistent notification in Shop Mode; microphone stops when Shop Mode ends.

### 15.7 Suggested repository layout

```
MunimJi/
├── README.md
├── docs/                          # PRD updates, ADRs, research notes, model cards (no raw audio)
├── android/
│   ├── app/                       # Compose app shell, navigation, DI
│   ├── core/
│   │   ├── model/                 # Money, Quantity, Unit, IDs, domain types
│   │   ├── database/              # Room entities, DAOs, migrations, SQLCipher
│   │   ├── ledger/                # Pure deterministic ledger & inventory engine
│   │   ├── voice/                 # VAD, wake word, ASR, TTS adapters + models
│   │   ├── language/              # Number/unit normalizer, transliteration, parser, matcher
│   │   ├── sync/                  # Outbox, WorkManager workers, API client
│   │   └── designsystem/          # Large-type components, result cards, tokens
│   └── feature/
│       ├── onboarding/  shopmode/  sales/  khata/  stock/  dayclose/  settings/
├── backend/                       # P1 NestJS service: sync, payments webhook, reminders, admin API
├── web-admin/                     # P1 internal console / owner dashboard (Next.js)
├── voice-eval/                    # Python bake-off, NLU eval, corpus manifests (no raw audio in git)
├── scripts/                       # Dev setup, DB seed, backup tooling
└── .github/workflows/             # CI: lint, tests, model eval gate, backend deploy
```

### 15.8 Backend API sketch (P1)

| Method & path | Purpose |
|---|---|
| `POST /v1/auth/otp/request`, `POST /v1/auth/otp/verify` | Optional account login for sync; never required for local use |
| `POST /v1/sync/push` | Upload outbox batches; idempotent by event ID; returns accepted/rejected IDs and server cursor |
| `GET /v1/sync/pull?cursor=` | Download changes after cursor for the shop/device |
| `POST /v1/payments/upi/intents` | Create a dynamic QR/collect intent for a draft amount; returns QR/reference and expiry |
| `GET /v1/payments/upi/intents/:id` | Poll payment state when push is delayed |
| `POST /v1/webhooks/upi/:provider` | Signed provider webhook; verify, dedupe, update state, post payment ledger/outbox event |
| `GET /v1/payments/unmatched` | Operator queue of unmatched/amount-mismatch payments |
| `POST /v1/payments/:id/manual-resolve` | Owner-confirmed resolution (apply, advance, refund, mark failed) with audit |
| `POST /v1/reminders` | Opt-in WhatsApp/SMS reminder/statement jobs with consent log |
| `GET /v1/reports/*` | Owner dashboard/report queries |

All write endpoints take an `Idempotency-Key`; all responses include request IDs; webhooks are verified before parsing business logic.

---

## 16. India-specific compliance and policy considerations

> Not legal advice. Engage an Indian lawyer/compliance adviser before launch, especially for payments, privacy and any lending-adjacent feature.

| Area | What applies | Product requirement |
|---|---|---|
| **DPDP Act, 2023 and rules** | Notice, consent, purpose limitation, data-principal rights (access, correction, erasure), breach handling, children's data caution | Plain-language privacy notice in Hindi/English; granular consent for cloud backup and reminders; audio not retained for research without explicit opt-in; export/delete request flow; vendor data-processing agreements; incident response runbook |
| **UPI / payment regulation (RBI and NPCI)** | UPI must flow through a regulated PSP/PA; no unauthorized payment aggregation; payment data localization; digital lending rules if credit is offered | Integrate a licensed PSP for merchant onboarding, QR/collect and settlement; never store card/UPI credentials; keep payment data in India; do not lend or set credit terms—only partner with RBI-regulated lenders with consent |
| **Google Play policies** | Microphone foreground-service declaration and prominent disclosure; background mic limits; restricted SMS/Call Log permissions; data safety form; financial features declarations | User-started Shop Mode with persistent notification and in-app disclosure; push-to-talk default; no SMS/Notification-listener hack for UPI; accurate Data Safety disclosure; no hidden tracking |
| **GST and tax** | GST registration thresholds, composition vs regular dealer, tax invoices, HSN, e-invoicing for larger turnover | No GST by default; optional registered-dealer mode only with correct configuration or partner integration; never show a "GST bill" that is not tax-compliant; exports/CA handoff |
| **Legal Metrology / weights & measures** | Packaged goods MRP declarations, verified weighing instruments | App is a record-keeping and voice interface, not a certified weighing scale or label printer; do not alter MRP illegally; printed bills clearly distinguish estimate/internal receipt from tax invoice |
| **Consumer protection / reminders** | Harassment, unfair trade practices, DND/TRAI rules for SMS/voice calls, WhatsApp Business policy | Udhaar reminders only with shop-level and customer consent where required; polite templates; quiet hours; opt-out; no public shaming; manual share is default in P1 |
| **Labour / staff data** | Employee PIN, shift and sales attribution are personal data | Minimal staff data; no continuous location tracking; role-based access; retention limits |
| **Accessibility** | Rights of persons with disabilities; practical inclusion for low-literacy users | Voice + large text + TalkBack support; do not require reading English; test with low-literacy users |
| **Consumer-facing accuracy** | Shopkeepers rely on balances for money claims | Clear audit trail, reversal history, "unverified" labels, exportable statements; in-app explanation that verified UPI needs network/PSP and manual marks are at owner's risk |

**Data localization:** prefer India-region hosting for production databases, backups and logs. If using global SaaS (analytics/crash reporting), redact PII and document cross-border transfers in the privacy notice.

---

## 17. Metrics, testing and pilot plan

### 17.1 Success metrics

**North-star metric:** **Weekly Confirmed Voice Entries per Active Shop** — the number of sale, repayment, stock-in and correction entries confirmed through the voice loop per active shop per week. It measures real habit, not installs.

| Category | Metric | Pilot target / hypothesis |
|---|---|---|
| Activation | % of shops completing onboarding and a first confirmed sale within 15 minutes | ≥ 70% with assisted onboarding |
| Voice success | % of top-intent commands reaching a correct confirmed entry with ≤ 1 clarification | ≥ 90% |
| Safety | Committed entries later reversed because the system misheard/misparsed (not operator mistake) | ≤ 0.5% in pilot; zero unconfirmed writes |
| Speed | Median time from end of utterance to committed result; confirm-to-commit latency | ≤ 4 s end-to-end; commit ≤ 300 ms |
| Fallback | % of commands needing text/button fallback; reasons breakdown | Track; target < 15% by week 6 |
| Habit | Voice share of a shop's recorded entries; weekly confirmed entries per shop | ≥ 60% voice share; ≥ 20 confirmed entries/week by week 4 for active shops |
| Retention | Shop retention at 7 / 30 / 60 days after activation | ≥ 60% at 30 days in pilot (hypothesis) |
| Trust | Support tickets about wrong balances per 100 shops per week; customer disputes reported | Trend down weekly; root-cause every balance complaint |
| Stock value | % of shops with ≥ 3 tracked SKUs; stock queries and stock-ins per week; alerts acted on | ≥ 50% track ≥ 3 SKUs; measure alert-to-restock rate |
| Online features | Verified UPI match rate; unmatched payment rate; time to reconcile | ≥ 95% auto-match when enabled; unmatched queue cleared same day |
| Reliability | Crash-free sessions; sync failure rate; backup restore success | ≥ 99.5% crash-free; < 1% sync failures; 100% tested restores |
| Business | Willingness to pay, referral intent, CAC via distributor vs direct | Validate with 5–10 pricing conversations before building billing |

### 17.2 Testing strategy

| Test layer | What to test | Examples |
|---|---|---|
| **Ledger/inventory unit + property tests** | Every invariant from Section 9 | Random sequences of sales, payments, returns, advances and reversals preserve `balance = Σ ledger` and `stock = Σ movements`; no negative credit or double allocation |
| **Money & units** | Paise rounding, fractions, unit conversions, Hindi number words | 2.5 kg × ₹43.50; "sawa kilo"; "paune do sau"; round-off positive/negative |
| **Dialogue golden tests** | Transcript → expected intent, slots, draft preview, readback, action | 150+ scripted utterances including poster examples, ASR-style errors, ambiguity and cancel/undo paths |
| **Voice evaluation** | End-to-end task success across accents, gender, age, noise and devices | Consented corpus + scripted noise playback in real shops; report per-intent and per-device results, not a single WER number |
| **Database/migrations** | Atomicity, crash recovery, schema migration, backup/restore | Kill app at every step of commit; restore on fresh install; corrupted export rejected safely |
| **Offline/sync chaos** | Airplane mode, 2G/timeouts, duplicate uploads, out-of-order webhooks, clock changes | No lost or duplicated sales; outbox retries converge; server dedupe works |
| **UPI state machine** | Pending → confirmed/failed/reversed; late webhooks; amount mismatch; duplicate UTR | Sandbox/webhook replay tests; manual-unverified reversal |
| **Device matrix** | Real hardware performance, battery, thermal, mic, OEM killers | Redmi/Realme/Samsung/vivo/OPPO/Motorola at 3–4 GB RAM; measure p50/p95 latency, RAM, battery/hour and crash-free sessions |
| **Usability** | First-run comprehension, confirmation trust, error recovery | Moderated tests with 5–8 low-literacy shopkeepers per language; "can you tell me what will be written?" after readback |
| **Security** | Encryption at rest, secrets, auth, webhook signatures, export handling | Static/dynamic scans, dependency audit, penetration test before verified UPI launch |

**Release gates:** zero failing ledger/property tests; migration tests pass; voice benchmark regression within agreed budgets; crash-free staging session; manual exploratory test on at least 3 physical phones; privacy review of any telemetry change.

### 17.3 Discovery, bake-off and pilot plan

Assume a small cross-functional team (2 Android, 1 backend, 1 voice/ML, 1 product/design, QA support). Timelines are indicative.

| Phase | Duration | Activities | Exit criteria |
|---|---|---|---|
| **0. Field discovery** | Weeks 0–3 | Visit 20–30 shops (mix of rural/semi-urban and urban); observe sales, udhaar, UPI, noise, phone sharing; collect consented utterance corpus and failure stories; paper/Wizard-of-Oz test the dialogue | Top 30 real utterances, 5–10 clear pain patterns, dialogue prototype understood by 8/10 owners |
| **1. Voice feasibility spike** | Weeks 2–5 | ASR bake-off (sherpa-onnx/whisper.cpp candidates) on collected audio; measure task success, latency, RAM, battery, model size on low-end devices; test wake word vs PTT; build deterministic parser + entity matcher prototype | Go/no-go: on-device voice meets agreed latency and ≥ 85% task success in noise after readback, or pivot to PTT + structured voice forms with a clear plan |
| **2. MVP build** | Weeks 4–14 | Ledger engine, Room/SQLCipher, Shop Mode, intents, confirmation/reversal, export/restore, onboarding, Hindi/Hinglish UI, audit/diagnostics; internal dogfood daily | All P0 acceptance criteria pass; 10+ internal users record a week of simulated shop data with reconciliation |
| **3. Alpha with 5–8 shops** | Weeks 14–18 | Assisted onboarding, daily check-ins, manual cash/stock reconciliation, fix top 20 issues; tune readback wording and fallback | Ledger matches manual count; ≥ 70% activation; no unresolved P0 data-loss issues |
| **4. Paid/assisted pilot with 20–30 shops** | Weeks 18–26 | Mix rural/urban; measure metrics; test pricing conversations; shadow-build P1 verified UPI if PSP ready | Voice task success ≥ 90%; 30-day retention signal; go/no-go for P1 investment |
| **5. P1 build** | After pilot | Verified UPI, cloud backup, staff roles, returns, purchases, reports, more languages based on pilot demand | Separate release plan |

**Stop / pivot rules:** If users keep reverting to the notebook, the voice loop is not faster/trustworthy enough — fix latency, noise handling, readback or confirmation before adding features. If ASR fails mainly on dialects, narrow the launch geography/language rather than claiming pan-India support. If shopkeepers do not correct wrong drafts, the readback is not being understood — redesign the card/readback, not just the model.

---

## 18. Risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Hinglish/dialect ASR accuracy too low in noisy shops | High | High | Field bake-off before scale; push-to-talk default; deterministic grammar/templates; one-question clarification; collect consented domain data; narrow launch language/region; optional online fallback only with consent |
| Wrong entry destroys trust ("AI ne galat likh diya") | Medium | Very high | Mandatory readback + operator-bound confirmation; numeric draft card; reversal not deletion; audit; daily reconciliation in pilot; never auto-commit |
| Customer or bystander confirms in a crowd | Medium | High | Safe confirm default (tap/PTT by operator); spoken confirm only in headset/private mode or with speaker verification; confirmation bound to draft; no bare wake-word commit |
| Wake word drains battery, fails on OEMs, or violates Play policy | Medium | Medium | User-started Shop Mode; persistent notification and correct FGS type; battery budget; auto-switch to PTT on low battery; wake word opt-in beta until proven; no hidden background capture |
| UPI fraud via fake screenshots / false claims | High | High | Only PSP webhooks/API verify; pending claims labelled; unverified manual marks clearly flagged and reversible; dynamic QR with unique reference; never scrape SMS |
| PSP onboarding, API limits or webhook outages block launch | Medium | Medium | MVP works without PSP using manual pending; choose provider after KYC shortlist; outbox/poll fallback; kill switch; settlement tracked separately |
| Scope creep into GST, lending, marketplace, hardware | High | High | Strict non-goals; validate core habit first; partner integrations only after pilot; P1/P2 gates |
| Data loss on lost/broken/shared phone | Medium | Very high | Encrypted export/restore in P0; visible backup reminders; cloud backup P1; auto-backup once account exists; test restores |
| Low-end device performance: RAM, storage, install size, heat | High | Medium | Compact quantized models; optional language pack downloads; measure budgets on real 3 GB phones; lazy-load TTS/ASR; prune logs; profile DB queries |
| Complexity of units, loose vs packaged stock, advances | Medium | High | Separate SKUs for loose vs packaged; integer paise/fixed-point quantities; explicit unit conversion table; explicit advance/change rules; property-based tests; keep MVP units limited |
| Privacy/regulatory breach (voice, customer data, payments) | Low–Medium | Very high | Local-first, no raw audio retention, PII-free telemetry, DPDP notice/consent, India hosting, PSP-only payment handling, legal review before launch |
| Support burden for low-literacy users | High | Medium | Assisted onboarding via distributor/field agent; in-app demo and help; regional WhatsApp/phone support; diagnostics screen; simple recovery; measure tickets per 100 shops |
| Monetization weak at kirana willingness-to-pay | Medium | High | Test pricing early; free core; paid backup/UPI/reports/staff; distributor and PSP partnerships; value metric = udhaar recovered/time saved |
| Key-person dependency on voice/ML pipeline | Medium | Medium | Document model cards, eval harness and benchmarks; keep vendor adapters; CI eval gate; no raw-audio lock-in |
| Manual "unverified paid" becomes the default, hiding fraud | Medium | Medium | Default workflow never suggests it; amber label persists; separate reports; periodic nudge to use verified UPI; audit list for owner |

---

## 19. Open questions and decisions needed

| # | Question | Why it matters | Suggested way to decide |
|---|---|---|---|
| Q1 | **Product name:** BoloVyapar or MunimJi? | Brand, domain, Play listing, legal entity | Decide before pilot recruitment; check trademark/domain availability |
| Q2 | **Wake word in MVP default?** | Battery, OEM restrictions, crowd false triggers, build effort | Gate on week-5 bake-off: if wake word does not meet false-trigger/battery/latency budgets, ship PTT-first with wake word as opt-in beta |
| Q3 | **Safe confirm vs spoken "haan"** | Hands-free convenience vs crowd safety | Default safe confirm; enable spoken confirm only for headset/private sessions or after speaker-ID proves reliable |
| Q4 | **Launch geography and languages** | Speech data, support, GTM | Pick one Hindi-belt cluster (e.g. one city + surrounding towns) for pilot; add languages only after the loop works |
| Q5 | **Minimum stock tracking scope in P0** | Setup friction vs poster promise | Track only top 5–10 staples by default; stock optional per product; untracked products still sell |
| Q6 | **Backdating and day boundary** | Accounting correctness vs real shop habit | Current open business day only in P0; configurable cut-off; P1 reopen with PIN |
| Q7 | **Payment provider and merchant onboarding** | Verified UPI timeline/cost | Shortlist 2 PSPs; validate KYC requirements for small merchants; build PSP-agnostic payment interface |
| Q8 | **Offline ASR model and licence** | Core feasibility, app size, commercial terms | Evaluate accuracy, model licence, redistribution rights, quantized size, CPU latency; document model card |
| Q9 | **Cloud backup architecture and encryption key recovery** | Data safety vs complexity | Decide whether server can read backups; if E2E encrypted, design recovery-code UX and accept unrecoverable loss without it |
| Q10 | **Staff/owner auth model** | Shared phones in rural, fraud in urban | 4–6 digit PIN + optional biometric for owner; device-bound sessions; no mandatory phone OTP |
| Q11 | **Business model** | Investment and pricing | Run 5–10 willingness-to-pay interviews in alpha; test free core + paid backup/UPI/reports bundle |
| Q12 | **Data retention for voice improvement** | Model quality vs privacy | Default no audio retention; separate explicit opt-in research programme with compensation, redaction and delete-on-request |
| Q13 | **Target Android floor and device baseline** | Reach vs performance | Confirm with pilot phone survey; start minSdk 26 and pick 2 reference low-end devices for all perf tests |
| Q14 | **When to add purchases/cost price** | Margin insight vs scope | P1 after pilot; in P0 let stock-in record quantity only, optionally capture cost if spoken |

---

## 20. Delivery roadmap and MVP acceptance criteria

### 20.1 Roadmap summary

| Milestone | Focus | Key deliverable |
|---|---|---|
| **M0 — Discovery** | Field research, corpus, dialogue prototype | Pain map, top intents, consented utterance set, validated readback pattern |
| **M1 — Voice spike** | ASR/TTS/wake-word bake-off, parser prototype, ledger engine skeleton | Go/no-go memo with measured task success, latency, RAM, battery and device matrix |
| **M2 — Core MVP** | Offline ledger, Shop Mode, P0 intents, confirmation/reversal, export/restore, Hindi/Hinglish UI | Installable Android build meeting P0 requirements |
| **M3 — Alpha** | 5–8 shops, reconciliation, bug fixes, onboarding support | Ledger accuracy and activation evidence; no data-loss issues |
| **M4 — Pilot** | 20–30 shops, metrics, pricing conversations, P1 scoping | Go/no-go for P1: verified UPI, cloud backup, staff roles, reports |
| **M5 — P1** | Online enhancements and language expansion | Verified UPI, sync/backup, returns, purchases, bills, reports, additional language packs |

### 20.2 MVP acceptance criteria

The MVP is ready for pilot only when all of these are true:

- [ ] **Offline core:** A new user can install, onboard, add products/customers, record a credit sale, a repayment, a stock-in, ask balances/stock, view a day summary and undo the last entry in airplane mode.
- [ ] **Poster example passes end-to-end:** The exact Ramesh/atta flow produces Bill ₹200, Cash ₹100, Ramesh's total udhaar ₹400, atta stock 7 kg; stock-in +20 → 27 kg; repayment ₹150 → ₹250 with sale and stock unchanged; low-stock alert fires once at ≤ 5 kg and re-arms after restock.
- [ ] **Confirmation gate:** No write path bypasses draft readback + explicit operator confirmation. Reboot/cancel/timeout never commits. Double confirmation commits once. Bystander speech cannot confirm in default Shop Mode.
- [ ] **Accounting invariants:** Automated property tests prove ledger, stock, reversal and idempotency invariants on thousands of randomized event sequences.
- [ ] **Ambiguity handling:** Duplicate customer names, unknown products, ambiguous price basis, unit mismatches, overpayment, negative stock and missing prices all trigger safe clarification or explicit confirmation; none are silently guessed.
- [ ] **UPI honesty:** Offline/unverified UPI is never shown as received; manual-unverified payments are clearly flagged and excluded from verified totals.
- [ ] **Data safety:** Database is encrypted; export and restore work on a fresh install; force-kill during commit never corrupts balances; raw audio is not retained.
- [ ] **Voice quality:** On agreed reference devices, the top intents meet latency budgets and ≥ 85–90% task success in pilot conditions; text/button fallback is available for every voice step.
- [ ] **Low-stock behavior:** Alert fires only for tracked SKUs with thresholds, once per breach, and never blocks a sale.
- [ ] **Usability:** At least 8 of 10 tested low-literacy shopkeepers can explain what will be written after a draft readback and can cancel/confirm correctly.
- [ ] **Audit and reversal:** Every committed entry, override, manual-unverified payment and reversal has an audit record; no hard deletes exist in money/stock tables.
- [ ] **Pilot operations:** Diagnostics, backup reminder, help/demo content, feedback capture and a rollback/kill-switch plan for online features are in place.

---

## 21. Glossary

| Term | Meaning in this document |
|---|---|
| **Munim** | Traditional bookkeeper/accountant; used as the in-app assistant persona |
| **Dukandaar** | Shop owner/operator |
| **Kirana** | Neighbourhood grocery/general store |
| **Khata** | Customer ledger, especially credit/udhaar accounts |
| **Udhaar** | Credit given to a customer; amount the customer owes |
| **Vasooli** | Collection/recovery of outstanding udhaar |
| **Naya maal** | New stock arriving at the shop |
| **Kul udhaar** | Total outstanding udhaar for a customer (not just the new credit on the current bill) |
| **Bill** | Net value of the current sale after explicit discount and round-off |
| **Cash mila** | Net cash retained by the shop for the current sale |
| **Hinglish** | Hindi grammar with English words/numbers, often in Latin or mixed script |
| **Paise** | Smallest Indian currency unit; all money stored as integer paise |
| **Pao / sawa / dedh / paune** | Common Indian quantity words: 250 g; 1.25×; 1.5×; 0.25 less than the stated unit (e.g. "paune do sau" = ₹175) |
| **PTT** | Push-to-talk: operator presses/holds a button to speak |
| **VAD** | Voice activity detection; finds where speech starts and ends |
| **ASR** | Automatic speech recognition (speech → text) |
| **TTS** | Text-to-speech (text → spoken audio) |
| **NLU / parser** | Converts recognized words into structured intent and slots |
| **Draft** | A computed preview of a transaction awaiting explicit confirmation |
| **Idempotency** | Retrying the same request has no additional effect (no duplicate sale/payment) |
| **Outbox** | Local queue of committed changes waiting to sync |
| **PSP / PA** | Payment service provider / payment aggregator regulated to process UPI payments |
| **UPI Collect / dynamic QR** | A payment request/QR generated for a specific amount/reference so the payment can be matched automatically |
| **UTR** | Unique Transaction Reference for a bank/UPI payment |
| **Provider-verified** | Payment confirmed by signed PSP webhook/API, not by a claim or screenshot |
| **Unverified manual paid** | Owner explicitly marked a payment paid on their own judgment; flagged and reported separately |
| **P0 / P1 / P2** | MVP / after pilot / later, partner-dependent |
| **DPDP Act** | India's Digital Personal Data Protection Act, 2023 |
| **ESC/POS** | Common command set for thermal receipt printers |

---

*This blueprint is the working product and technical requirements document for MunimJi/BoloVyapar. Update it as discovery, the voice bake-off and the pilot replace assumptions with measured evidence.*
