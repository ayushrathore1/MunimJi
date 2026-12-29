# MunimJi

**Dukaan ka hisaab, apni awaaz mein.**

[**Open the live MunimJi demo ↗**](https://munimji-one.vercel.app/) · [Web preview source](https://github.com/ayushrathore1/MunimJi/tree/proto/web-amplify-preview/web)

Try **Ask MunimJi** → **“Ramesh ka kitna baaki hai?”** and choose a customer to see their balance. Explore stock, supplier payments and reports in Hindi or English. The demo uses fictional shop data. It never saves entries or accesses the microphone.

## Android app

MunimJi is a planned offline voice assistant for kirana shops. A shopkeeper will be able to speak in Hindi or Hinglish, hear what will change, and confirm a sale, a credit entry (*udhaar*) or a repayment (*vasooli*).

**Project status** · Planning. This repository contains product planning, the development roadmap and contribution guidelines. There is no runnable app yet.

**Start here:** [Product blueprint](docs/PRODUCT_REQUIREMENTS.md) · [Development roadmap](docs/ROADMAP.md) · [Prototype plan](docs/PROTOTYPE_PLAN.md) · [Contributing](CONTRIBUTING.md)

**Planning library:** [GTM and unit economics](docs/GTM_AND_ECONOMICS.md) · [Research loop](docs/RESEARCH_LOOP.md) · [Skills and external resources](docs/SKILLS.md) · [Agent guide](AGENTS.md)

## One sale at the counter

Suppose Ramesh already owes ₹300 and the shop has 12 kg of atta.

> **Dukandaar** — “Hello Munim, Ramesh ko 5 kilo atta diya, 40 rupaye kilo. 100 cash mile, baaki udhaar likh do.”
>
> **MunimJi** — “Bill ₹200 ka hai. ₹100 cash aur ₹100 udhaar. Ramesh ka kul udhaar ₹400 ho jayega. Likh doon?”
>
> **Dukandaar** — “Haan, likh do.”
>
> **MunimJi** — “Likh diya. Ab 7 kilo atta bacha hai.”

| What changes | Before | After sale | After ₹150 repayment |
| --- | ---: | ---: | ---: |
| Atta in stock | 12 kg | 7 kg | 7 kg |
| Ramesh owes | ₹300 | ₹400 | ₹250 |
| Sales today | ₹0 | ₹200 | ₹200 |
| Cash received today | ₹0 | ₹100 | ₹250 |

The repayment increases cash and reduces Ramesh’s balance. Counting it as a second sale would overstate revenue.

## First working demo

- Record a delivery, a sale and a repayment on one phone in airplane mode.
- Ask “Atta kitna bacha hai?” or “Ramesh ka kitna baaki hai?” and hear the current balance.
- Ask for clarification when a name, quantity or amount is ambiguous. Save only after confirmation.
- Reopen the app and check the same balances. Alert the owner when an item reaches its reorder level.

## Where to start

The first development decision is how to run speech recognition and spoken replies on the target phone. Compare the options in [the first milestone](docs/ROADMAP.md#1-device-and-speech-check) before choosing a stack. Use fictional shop data in every public example.
