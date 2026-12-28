# MunimJi development roadmap

[Project overview](../README.md) · [How to contribute](../CONTRIBUTING.md)

**Current stage** · Repository setup complete. Product development starts with a device test. The milestones below are proposed work in dependency order. Numbers are acceptance targets, not measured results.

## 1. Device and speech check

**First decision** — Can the target Android phone understand a short Hindi command and speak a reply in airplane mode?

- [ ] Pick a representative phone. Record its Android version, available storage and installed Hindi language packs.
- [ ] Compare the device’s on-device speech recognizer with a bundled Hindi model. Compare offline text-to-speech options too.
- [ ] Try 20 phrases twice, once in a quiet room and once with shop noise. Include “dedh kilo”, “pachaas”, “paanch sau”, two customers called Ramesh and local item names.
- [ ] Record correct item, amount, unit and customer matches, reply delay, download size, and what happens when the microphone is denied.
- [ ] Decide between native Android with Kotlin and a cross-platform option such as Flutter. Document the choice, model licensing, minimum device, and any one-time setup.

**Exit check** — Share a comparison table and a reproducible airplane-mode test. If a device needs online recognition, keep manual entry available and label voice unavailable on that device.

## 2. Offline khata and inventory

Build a small, testable ledger before connecting it to the microphone.

- [ ] Create items with a stock unit, selling price and reorder level. Give each customer a stable ID so names can repeat.
- [ ] Record opening balances, deliveries, sales, new credit and repayments. Use integer paise and explicit quantity units. Define how packs convert to individual units.
- [ ] Show the proposed change before saving. Apply stock, sale and customer changes in one local database transaction. Give each confirmed operation a unique ID.
- [ ] Preserve a history of corrections. Reverse the original change before applying a replacement.
- [ ] Add setup instructions and automated ledger tests to the first app PR.

**Exit check** — Run the scenarios below without a network connection. After a restart, balances and history must agree. Simulate an interrupted write and verify that a sale is either complete or absent.

## 3. Counter workflow

- [ ] Build a home screen with today’s sales, cash received, customer dues and low-stock items.
- [ ] Add manual entry for stock received, a multi-item bill, split cash and credit, and repayment. Keep the summary visible before confirmation.
- [ ] Let the owner search a customer, see entries, and correct an amount. For a delivery, track supplier balance separately from customer dues.
- [ ] Show the reorder list when stock reaches its threshold. Clear that alert after restocking above the threshold.

**Exit check** — A new user can complete the [counter example](../README.md#one-sale-at-the-counter), check the balance and correct an error without using the microphone.

## 4. Hindi and Hinglish voice loop

Start with tap-to-talk. Route speech and manual input through the same ledger rules.

| Spoken example | Expected response |
| --- | --- |
| “Tel ki do peti aayi.” | Ask for pack size if unknown, then read back the quantity. |
| “Ramesh ka 100 udhaar likh do.” | Resolve the customer and read the proposed balance before saving. |
| “Ramesh ne 150 cash diye.” | Offer a repayment against existing dues. |
| “Atta kitna bacha hai?” | Read the current quantity without changing stock. |
| “500 nahi, 50 the.” | Replace the pending amount and ask for confirmation again. |
| “Rehne do.” | Clear the draft and leave balances unchanged. |

- [ ] Ask a short follow-up for missing or conflicting details. Reject unrelated speech and never guess an amount.
- [ ] Read the saved result aloud. Provide a visible way to stop listening and a manual fallback.
- [ ] Test “Hello Munim” only in user-enabled Shop Mode. Measure battery drain and false activations before enabling hands-free use. Keep raw audio out of storage by default.

**Exit check** — Complete the sale, repayment and stock query in airplane mode. Track first-pass recognition separately from confirmed entries. A wake phrase alone must never create an entry.

## 5. Shop pilot

- [ ] Start with fictional transactions on a few devices. Compare each result with a paper ledger before using real shop data.
- [ ] Target at least 95 correct first attempts in 100 noisy-counter commands and zero writes without confirmation. If a wrong balance is saved, stop the pilot and reproduce the fault.
- [ ] After the accuracy check, aim for 30 demos, 20 first sales and 12 shops using the app on at least three days in week four. Record how many return without help.
- [ ] Ask which tasks saved time, which commands failed, and what would make a paid plan useful. Decide whether to expand based on repeat use and ledger accuracy.

**Exit check** — Publish an anonymized summary of counts, failure cases and the next fixes. Keep shop identities and financial records private.

## Ledger acceptance tests

Use the same sample data as the README. Run the first three rows in sequence and reset to the stated starting balance for each remaining case.

| Test | Action | Expected result |
| --- | --- | --- |
| Opening | Start with 12 kg atta and ₹300 due from Ramesh | Today’s sales and cash both start at ₹0 |
| Split sale | Sell 5 kg at ₹40/kg and receive ₹100 cash | 7 kg left, ₹200 sales, ₹100 cash, ₹400 due |
| Repayment | Receive ₹150 from Ramesh | ₹250 due, ₹250 cash, ₹200 sales, 7 kg left |
| Duplicate | Confirm the same sale ID twice from opening state | Exactly one sale and 7 kg left |
| Oversell | Try selling 8 kg when 7 kg remain | Explain the shortage and change nothing |
| Excess repayment | Receive ₹500 against ₹250 due | Ask for correction, keep ₹250 due |
| Ambiguous name | Two customers named Ramesh | Ask which customer before changing either balance |
| Restock | Add two cartons of 12 to a stock of 3 bottles | 27 bottles and no new sale |
| Low stock | Sell 1 of 4 packets with reorder level 3 | One alert at 3 packets, cleared after restocking to 4 |

## Later releases

- **Payments** — Record UPI separately from cash. Keep unverified payments pending until a trusted provider confirms them. Handle duplicate notifications once.
- **Reports** — Add day-end reconciliation, purchase costs, gross profit, supplier summaries and opt-in reminders.
- **Recovery and staff** — Test backup restoration before multi-device sync. Define conflict handling, staff permissions and audit history.
- **Paid plans** — Validate demand for backups, reports and staff access before integrating subscriptions.
