# MunimJi

**Dukaan ka hisaab, apni awaaz mein.**

[**Open MunimJi Web PWA ↗**](https://munimji-one.vercel.app/) · [Sample UI preview (`#preview`)](https://munimji-one.vercel.app/#preview) · [Web source](web/)

**MunimJi** is an installable, offline-first Web PWA for Indian kirana shops — no ZIP download, Java install, or CMD launcher required. On first open, choose **Set up my shop** (clean persistent IndexedDB ledger) or **Explore demo shop** (editable local demo).

- **Offline-first & persistent:** Service Worker caches the app shell; voice & spelling models cache on demand once loaded. IndexedDB holds the working ledger. Export encrypted .mji files and review a restore before replacing the local shop. Supabase uploads require a configured deployment, sign-in and explicit opt-in.
- **Voice-driven transactions:** Tap **Ask MunimJi** to speak or type Hindi/Hinglish commands (e.g., *"Ramesh ke naam 500 rupaye udhaar likh do"*, *"500 nahi 50 rupaye"*, *"Haan, save kar do"*, *"Ramesh ne 200 rupaye de diye"*, *"Aaj kitni sale hui?"*). Uses offline **Vosk + Silero VAD** with dynamic shop-specific grammar by default (`AudioWorkletNode`, RAM-only audio); online browser recognition requires explicit opt-in consent.
- **Accounting safety:** Integer-paise (`Long`/`BigInt`) arithmetic, confirm-before-commit drafts, pending UPI isolation, explicitly confirmed reversals, and local audit history. Repayments never inflate sales revenue.
- **Browser pilot** · Use a trusted browser profile. Reversal confirmation asks for approval without authenticating the operator. Anyone with access to that profile can view and edit entries. Keep private backups before clearing site data.
- **Legacy desktop pilot:** Kept under [desktop/](desktop/) as a reference only until Android/sync phases complete.

## Hindi voice on Windows and phones

Connect once and open the mic in Chrome or Edge. The first setup fetches about 65 MB including the recognizer and detector. The model arrives in 11 verified parts. **Retry Hindi pack** resumes from cached parts after a connection failure. Allow microphone access, then wait for Listening. Basic offline mode uses a simpler pause detector if Silero is unavailable. Keep the room quiet and check the readback before saving.

Replies are spoken in Hindi on both interface languages. Press **Hindi replies** to mute automatic playback or tap a message speaker to replay it. Devices without a working local Hindi system voice fetch about 19 MB of standalone eSpeak NG assets on the first reply. Its synthetic voice may sound robotic. Wait for one complete reply online before testing airplane mode. No reply text is sent to a remote synthesis service.

Storage limits, private browsing or browser cleanup can remove offline assets. Avoid clearing site data as this also erases the local shop. Use the encrypted backup first. To exercise interrupted setup and offline reload in a disposable Chromium profile, build the web app and run `python web/test/voice_pack_browser.py` with Playwright installed.

## Back up your shop

Open Settings, generate a recovery key and keep it separately from the file. Re-enter it to unlock backup actions, then choose **Save encrypted file**. Verify a test restore on a separate browser profile. Choose **Restore a backup** on the welcome screen or use Settings. A replacement clears the previous shop only in the final database transaction, after confirmation. Save an independent copy first. Legacy JSON can be imported, but its provenance cannot be verified.

The recovery key cannot be reset by email. Local IndexedDB remains readable to anyone using your browser profile. Locking backups clears this tab's key and login. It does not lock the local shop.

For cloud backups open **More → Settings** on mobile, or **Settings** on desktop. Unlock backups with the recovery key. Select **Create backup account** once, enter your Supabase team email and a separate password with at least 12 characters. After confirming by email, return to the original screen, sign in and choose **Back up & verify**. Existing users only need to sign in. The encrypted files and the password serve different purposes. Keep the recovery key separate from both. Backups are optional and signing in does not upload the shop.

### Supabase pilot setup

1. Use a dedicated Supabase project. Apply [the private storage migration](supabase/migrations/202612300001_private_khata.sql) once. It creates an owner-scoped bucket with Postgres RLS. Review existing policies before enabling it.
2. Enable email and password with confirmation. Set the Site URL to the precise production origin. Default SMTP only delivers to the project team. Configure a verified sender, abuse controls and custom SMTP before opening enrollment to other addresses.
3. Build with <code>MUNIMJI_SUPABASE_URL</code> and <code>MUNIMJI_SUPABASE_KEY</code> set to the project HTTPS URL and **publishable** key. Never put a secret or service-role key in a web build. Without configuration the cloud controls stay off.
4. Verify with two separate test accounts. Check that the other account cannot list or download the first account's encrypted file. Check offline edits, retry, wrong-key rejection, and a restore on a second device before using real records.
5. Optional backup runs every five minutes for changed revisions and on reconnect while this tab is unlocked and the access token valid. Re-authenticate after expiry. The pilot sends compressed full snapshots, shows the latest 50 files and has no automated pruning. Monitor usage. This is single-device backup, with no concurrent device sync or automatic restore.

Run <code>npm --prefix web test</code> and build, then run <code>python web/test/backup_browser.py</code>, <code>python web/test/storage_browser.py</code> and <code>python web/test/pwa_browser.py</code>. The storage suite simulates remote retry and verifies the race where a sale changes before upload acknowledgement. Run <code>python web/test/cloud_browser.py</code> against a configured build to exercise simulated signup, authentication, verification and restore, and <code>python web/test/hindi_reply_browser.py</code> for local audio playback. Live provider access is a separate test.

## Private laptop pilot (legacy reference)

The [desktop launcher](desktop/) starts a separate shop on a random port at `127.0.0.1`. It uses the Kotlin ledger and Room v2 with [Sealite](https://github.com/pasichDev/sealite) and SQLCipher. Nothing syncs with the public demo. The local API checks the host, origin and a random per-launch token. Keep the terminal link private. Anyone with access to the unlocked session can see or change the shop.

1. On Windows x64, install Java 21 or later, extract the entire distribution and run `Start-MunimJi.cmd`. Keep the terminal open. Open its private link in Chrome if needed.
2. Create a unique passphrase with at least 12 characters. **There is no password reset.** The shop starts empty. After a clean shutdown, back up the entire `%USERPROFILE%\.munimji` directory privately.
3. Choose **Receive stock**, enter a supplier, item, unit cost, selling price and quantity such as `10 kg`. Optionally set a low-stock threshold such as `5 kg`. Review, then confirm within 30 seconds.
4. Add a uniquely named customer. Try a sale of `dedh kg`, a cash collection or a supplier payment. Pending UPI remains due. Check the preview before confirming. Cancel discards the draft.
5. Ask about a saved item, e.g. “आटा कितना बचा है?” for Aata. Voice is read-only and uses a small Hindi vocabulary. Type unfamiliar names. Use **Lock** before leaving the laptop.

This pilot supports single-item forms. It has no undo, cloud backup or UPI settlement. Test with fictional records first. It does not import an existing Android database. The public site has no route to this database.

To build the laptop distribution, first run the web build below, then use JDK 21 and `./gradlew :desktop:installDist :desktop:distZip`. On Windows use `gradlew.bat`. The ZIP is in `desktop/build/distributions/`. Run `python desktop/test_browser.py` after installDist with Playwright and Chromium for the disposable shop test.

## Android app

MunimJi is a planned offline voice assistant for kirana shops. A shopkeeper will be able to speak in Hindi or Hinglish, hear what will change, and confirm a sale, a credit entry (*udhaar*) or a repayment (*vasooli*).

**Project status** · P0 in progress. The [Kotlin/JVM ledger](android/core/ledger/src/main/kotlin/com/munimji/ledger) previews a bill or a cash repayment. The [Room prototype](android/core/database) saves confirmed sales, repayments, supplier purchases and stock settings in a local test database. It tracks supplier dues, gross profit and low stock. The Android app has no UI, microphone integration or APK yet.

**Start here:** [Product blueprint](docs/PRODUCT_REQUIREMENTS.md) · [Development roadmap](docs/ROADMAP.md) · [Prototype plan](docs/PROTOTYPE_PLAN.md) · [Contributing](CONTRIBUTING.md)

**Planning library:** [GTM and unit economics](docs/GTM_AND_ECONOMICS.md) · [Research loop](docs/RESEARCH_LOOP.md) · [Skills and external resources](docs/SKILLS.md) · [Agent guide](AGENTS.md)

## [Open the live MunimJi preview](https://munimji-one.vercel.app/)

The [web preview](web/) is a separate, read-only walkthrough of a fictional shop. Try **Ask MunimJi** and type a question or choose a phrase, or use **New entry** to review a sample bill. Switch between Hindi and English, search the demo accounts, open a supplier receipt or inspect low stock and sample reports. Dates, chart trends and totals are illustrative fixtures. The transaction list is a selection of examples.

### Try a question

| Type in Ask MunimJi | What to expect |
| --- | --- |
| Aata kitna bacha hai? | Wheat flour, 4 kg |
| रमेश का कितना बाकी है? | Choose a customer by name and locality before seeing a balance |
| Tel kitna hai? | Choose mustard oil in litres or cooking oil in bottles |
| Mohan ki UPI pending hai? | ₹450 pending, still unverified |
| Chaawal kitna hai? | Choose **Suggest Hindi spelling**, then **चावल** to see 15 kg of rice |

Questions use local rules for one item or customer at a time. An unfamiliar Roman spelling can trigger an optional [IndicXlit](https://github.com/AI4Bharat/IndicXlit) suggestion. Only the **Suggest Hindi spelling** button loads the model and WebAssembly runtime (about 60 MB before compression, hosted with the preview). The worker receives one word, never a balance or a receipt. Only suggestions matching the fictional shop appear. Choose a suggestion to look it up.

Known questions work offline once the page has loaded. After a successful suggestion, the model stays available in that tab for two minutes after its last use. A refresh or a cold start may require a connection. There is no offline installation or promise that the browser will cache the pack.

### Ask by voice

The first tap loads the [Vosk Hindi 0.22 model](https://alphacephei.com/vosk/models) and [browser runtime](https://github.com/ccoreilly/vosk-browser). [vad-web](https://github.com/ricky0123/vad) uses Silero VAD to separate speech from pauses. In **Live conversation**, pause after each question. The mic stops before playback and reopens after the local voice finishes. Try “तेल कितना है?” followed by “सरसों”. Use **End live** to stop. Each turn listens for up to 12 seconds and the session lasts up to 90 seconds. Silence, a private answer or missing speech output also ends hands-free mode. **Speak in Hindi** takes one turn. Closing the dialog, changing the typed question or hiding the tab releases the model. There is no background wake word or simultaneous talking over replies.

The model uses a limited Hindi vocabulary. Check the transcript, especially for names. Local Hindi speech uses an installed voice or the offline engine. Text remains available if playback fails. Audio stays in memory. Once loaded, recognition works offline while this dialog remains open. Use HTTPS or localhost for microphone access. A fresh load may require a connection.

The preview never posts transactions, verifies payments or opens the Android database. Refreshing resets the preview controls. All fonts, icons and illustrations ship with the build. The application does not need an API key or runtime server.

### Build and test locally

Run from the repository root with Node.js 22 or 24 and npm.

```sh
npm --prefix web ci
npm --prefix web test
npm --prefix web run build
python -m http.server 4173 --directory web/build --bind 127.0.0.1
```

Open [the local preview](http://127.0.0.1:4173). The build downloads and verifies the official Hindi ZIP, then repacks it for Vosk. To use a previously downloaded copy, set `VOSK_HI_ZIP` to its absolute path. The build copies the [ONNX model files](https://github.com/cloudrumbles/indic-transliterate) and the ONNX Runtime Web assets. Install scripts are disabled in `web/.npmrc` since the native Node runtime is unused. The optional [browser checks](web/test/browser.py) use Python with Playwright and Chromium. After building, run `python web/test/browser.py` with Playwright's Chromium installed, or supply its executable path through `CHROMIUM_PATH`.

### Vercel Hosting

- **Git deployment** — Connect this repository and select `main`. Vercel reads [vercel.json](vercel.json), installs locked dependencies, runs `npm --prefix web test`, builds `web/build`, and serves `COOP`/`COEP` headers for WebAssembly and local storage workers.
- **PWA note** — After initial load, the Service Worker caches the app shell for offline use. Voice models are cached on demand when enabled. Keep the public demo free of private shop data and secrets.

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

During this JVM-only stage, `assembleDebug` builds the ledger and database JARs and `testDebugUnitTest` runs JUnit. Each module writes its results to `build/reports/tests/test/index.html` inside the module directory. After the first successful run, add `--offline` to repeat the checks without downloading dependencies.

### How a confirmation works

Open a prepared shop file with `KhataStore(path, driver)`. Use `store.counter()` for each session. Read saved values with `balancePaise` and `stockBaseUnits`, and close the store when finished.

1. Pass product IDs, quantity phrases, cash, any UPI claim and matching customer IDs to `LedgerEngine.readBack`. The engine looks up prices and balances. It returns a clarification or a draft with a confirmation token.
2. Show the draft to the operator. Call `confirm` with that token only after explicit approval. A second readback replaces the first. Cancellation, a restart before approval or a 30-second timeout invalidates a draft.
3. Room recalculates the bill inside a transaction. If the stock, price or balance has changed, the caller must request a fresh readback. A valid confirmation writes the receipt, item prices, stock movements and customer ledger entries together.
4. Retrying a saved token returns `ALREADY_SAVED`, including after closing and reopening the database. A fresh token permits a genuine repeat sale. UPI claims remain pending and cannot be silently cleared by a cash repayment.

Run just the [database scenarios](android/core/database/src/test/kotlin/com/munimji/database/PostingTest.kt) with `./gradlew :android:core:database:test`, or `.\gradlew.bat :android:core:database:test` in PowerShell.

**Test data only.** The JVM test fixture creates a temporary, unencrypted SQLite file with invented opening balances. The Android SQLCipher driver, key storage and real onboarding are still pending. Never enter real shop data into the fixture.

### Supplier purchases, opening costs and alerts

Room upgrades v1 shop files to v2 in place. If an item has stock but no cost, a sale or purchase containing it returns `OPENING_COST_REQUIRED` with the product ID. Other items remain usable. Ask the shopkeeper for the **purchase cost** per kg, litre or piece. Never assume the selling price.

For example, start with 12 kg of atta at an unknown cost and a selling price of ₹40/kg. Pass each request below to `counter.readBack` separately. For a `Readback.StockReady` result, show `result.draft` and call `counter.confirm(result.confirmation)` only after approval. Request a fresh sale or delivery after confirming the opening cost.

| Request | Result after confirmation |
| --- | --- |
| `StockRequest.Configure("atta", openingRatePaise = 2000, threshold = 5000)` | The existing 12 kg cost ₹240 in total. The alert level is 5 kg. |
| `StockRequest.Purchase("s", listOf(Delivery("atta", "12 kg", 3000)), paidPaise = 0, newSupplierName = "Shyam")` | 24 kg cost ₹600, averaging ₹25/kg. Shyam is owed ₹360. |
| Sell 4 kg for ₹160 | 20 kg remain. The sale cost ₹100 and earned ₹60 gross profit. |
| `StockRequest.Pay("s", 10000)` | Shyam is owed ₹260. Sales and customer balances stay unchanged. |

- Include the supplier name only on the first purchase. Supply one delivery per product and a `Listing` for each new product. A peti needs a known piece count and a rate per piece. Read `supplierDuePaise` and `supplierHistory` for outstanding amounts and payments.
- **Free** includes stock and supplier records. `lowStock()` lists items at or below their threshold. After a sale returns `SAVED`, read `alertsFor(confirmation.id)` for new crossings. Stock must rise above the threshold before another sale can trigger an alert. These records are ready for a future Android notification screen.
- **Pro and Business** add reports through the prototype `EntitlementManager`. `grossProfitPaise(startInclusive, endExclusive)` uses sale-time costs and epoch milliseconds. It returns `null` if any sale in the interval lacks historical cost. Opening rates never rewrite old sales.
- `restockSuggestions(endExclusive, coverDays = 3)` uses the previous seven days of sales. It rounds the projected demand up to a whole base unit, takes the higher of that demand and the threshold, then subtracts current stock. It only suggests positive quantities.

See the [inventory scenarios](android/core/database/src/test/kotlin/com/munimji/database/InventoryScenariosTest.kt) and [v1 migration test](android/core/database/src/test/kotlin/com/munimji/database/MigrationTest.kt).

### What the preview does

- Pass a structured sale, repayment or cancellation plus customer matches to `preview`. A `Draft` describes the proposed changes. A `Stop` identifies what to clarify or cancel. Neither writes data.
- Prices are paise per kg, litre or piece. Stock is in grams, millilitres or pieces. A product sold by peti must have a known pack size. Each line rounds half-up to the nearest paisa.
- A ₹200 bill with ₹100 cash and a ₹60 UPI claim leaves ₹100 outstanding. The draft separates ₹60 pending from ₹40 new credit. A spoken payment claim never verifies a transfer.
- Existing customer advances and excess payments need a separate decision. The preview stops for review in both cases.
- The [evaluation examples](evals/edge_cases.jsonl) pair fictional utterances with structured inputs. Only the quantity phrase is parsed. The preview suite checks calculations. The posting suite runs action sequences against Room and compares the journal with the closing balances. Full-command recognition is still pending.

Follow the [prototype gates](docs/PROTOTYPE_PLAN.md) for implementation order. The [device and speech check](docs/ROADMAP.md#1-device-and-speech-check) remains a separate research task.
