# MunimJi

**Dukaan ka hisaab, apni awaaz mein.**

MunimJi is a planned offline voice assistant for kirana shops. A shopkeeper will be able to speak in Hindi or Hinglish, hear what will change, and confirm a sale, a credit entry (*udhaar*) or a repayment (*vasooli*).

**Project status** · P0 in progress. The [Kotlin/JVM ledger](android/core/ledger/src/main/kotlin/com/munimji/ledger) previews a bill or a cash repayment. No database, microphone, UI or APK yet.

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

## Run the P0 checks

Install a JDK (tested with Java 21) and run these commands from the repository root. The Gradle wrapper downloads Gradle 8.9, Kotlin 2.0.21 and test dependencies on the first run. The ledger itself works offline.

**Windows PowerShell**

```powershell
.\gradlew.bat assembleDebug testDebugUnitTest ktlintCheck
```

**Linux or macOS**

```sh
./gradlew assembleDebug testDebugUnitTest ktlintCheck
```

During this JVM-only stage, `assembleDebug` builds a library JAR and `testDebugUnitTest` runs JUnit. Open `android/core/ledger/build/reports/tests/test/index.html` for results. After the first successful run, add `--offline` to repeat the checks without downloading dependencies.

### What the preview does

- Pass a structured sale, repayment or cancellation plus customer matches to `preview`. A `Draft` describes the proposed changes. A `Stop` identifies what to clarify or cancel. Neither writes data.
- Prices are paise per kg, litre or piece. Stock is in grams, millilitres or pieces. A product sold by peti must have a known pack size. Each line rounds half-up to the nearest paisa.
- A ₹200 bill with ₹100 cash and a ₹60 UPI claim leaves ₹100 outstanding. The draft separates ₹60 pending from ₹40 new credit. A spoken payment claim never verifies a transfer.
- Existing customer advances and excess payments need a separate decision. The preview stops for review in both cases.
- The [evaluation examples](evals/edge_cases.jsonl) pair fictional utterances with structured inputs. Only the quantity phrase is parsed. These tests measure draft behaviour, not speech recognition or full intent F1.

Follow the [prototype gates](docs/PROTOTYPE_PLAN.md) for implementation order. The [device and speech check](docs/ROADMAP.md#1-device-and-speech-check) remains a separate research task.
