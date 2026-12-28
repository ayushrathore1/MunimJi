# GTM, Pricing & Unit Economics Guardrails

## Positioning & Wedge
- **Hook:** *"Bheed mein bahi kholne ka time kahan? Phone counter par rakho, 'Hello Munim' bolo — bikri, udhaar aur stock teeno likh jayega, bina internet."*
- **Competitive Benchmarks:**
  - *VoiceBill Kirana:* ₹149/mo; notes voice may need internet on some phones.
  - *Samaan-Bol:* Voice billing, udhaar & stock updates.
  - *Khatabook / OkCredit:* Free digital udhaar, but manual typing during rush hour and weak unified stock tracking.
- **BoloVyapar Edge:** True hands-free **offline** accuracy in loud shops + instant owner-safe error correction + unified stock/profit + sub-₹100 Pro entry.

## Pricing Tiers (0% Commission on Sales)
- **Free (₹0/mo):** 1 phone. Offline voice billing, customer + supplier khata, stock check, low-stock alerts.
- **Pro (₹99/mo):** Free + cloud backup (phone-change safety), gross profit reports, auto purchase list (*khareedari ki list*), WhatsApp reminders.
- **Business (₹199/mo):** Pro + 3-phone sync, separate staff login/permissions, owner edit history.

## Unit Economics Guardrails (Agents Must Respect Cost Caps)
- **Target Paid Mix (100 shops):** 80 Pro (₹7,920) + 20 Business (₹3,980) = ₹11,900/mo -> **₹119 ARPU**.
- **Variable Cost Cap = ₹39/paid shop/mo:**
  - Platform/billing fee (~15%): ₹18
  - **Cloud storage, sync & messaging ceiling: ₹11** *(NEVER add paid per-call LLM/SMS/WABA APIs that breach this cap)*
  - Support cost: ₹10
  - **Contribution Margin:** ₹80/paid shop/mo.
- **Fixed Budget:** ₹20,000/mo (infra/Free support ₹5k + part-time ops/training ₹10k + QA/admin ₹5k; excludes founder salary/tax/dev).
- **CAC & Break-Even:**
  - Target CAC = ₹300 (₹1,500 demo/referral budget -> 5 paid shops) -> **3.75-mo payback**.
  - At **4% monthly churn** (₹12/shop replacement CAC -> ₹68 net): **295 paid shops** break-even.
  - Sensitivity: **8% churn -> 358 shops**; **4% churn + ₹30k founder salary -> 736 shops**.

## Pilot Funnel (Jaipur & Gangapur City)
- **Outreach Mix (₹1,500 budget):** 15 direct self-demos + 10 via local wholesalers + 5 referrals from early users = **30 demos**.
- **Conversion Gates:**
  1. **30 demos -> 20 first sales** (offline, hands-free on 20 seeded local items).
  2. **20 -> 12 active shops** (used ≥3 days/wk; matches paper bahi; ≥95/100 noisy commands right).
  3. **12 -> 5 paid plans** (after 14-day Pro/Business trial).
  4. **5 -> ≥4 Month-2 renewals**.
- **Organic Growth Loops:**
  - *WhatsApp Slip Footer:* Every udhaar reminder / distributor reorder list carries a 1-line *"BoloVyapar AI Munim se bolkar banaya — Free download"* link.
  - *Wholesaler Anchor:* Onboard local FMCG wholesalers who receive clean voice-generated reorder lists from retailers.
  - *"Upgrade Parents' Shop" Reels:* Raw 30-second noisy-counter demos showing zero typing & zero internet.
- **Hard Decision Rules:** Wrong math saved -> STOP rollout. <4 renewals -> pivot pricing/features. All gates met -> replicate in 50 new shops.