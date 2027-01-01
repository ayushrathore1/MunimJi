# 001 · Offline khata preview
**Date** · 2026-12-28
**Choice** · [Kotlin/JVM](https://github.com/JetBrains/kotlin) calculates read-only drafts from structured inputs. Use integer paise, exact base units and half-up rounding per line. No inference or network calls.
**Alternatives** · Defer [IndicXlit](https://github.com/AI4Bharat/IndicXlit) and [LiteRT-LM](https://github.com/google-ai-edge/LiteRT-LM) for text interpretation. Neither can authorize a write or calculate money. Phone RAM, power and latency remain unmeasured.
**Revisit** · Before storage, repeat the calculations against current balances inside a confirmed [Room transaction](https://developer.android.com/reference/kotlin/androidx/room/Transaction). Revisit language fallback when full-command evaluation identifies missed slots.

# 002 · Confirmed offline entries
**Date** · 2026-12-28
**Choice** · Keep one draft in memory per counter. Bind its ID to a readback hash, check it against current data and post all rows in one [Room transaction](https://developer.android.com/reference/kotlin/androidx/room/Transaction). Keep confirmed IDs on disk.
**Alternatives** · An in-memory journal loses retry history on restart. Persisting unapproved drafts adds recovery work and risks replaying obsolete orders.
**Revisit** · Before device use, integrate SQLCipher and key management, test power loss and measure the 30-second draft timeout with shopkeepers. The plain SQLite driver is test-only.

# 003 · Confirm the cost of existing stock
**Date** · 2026-12-28
**Choice** · Use a [Room migration](https://developer.android.com/training/data-storage/room/migrating-db-versions) from v1 to v2. Require a confirmed opening rate before buying or selling an item with unpriced stock. Track total cost in paise and allocate it proportionally at sale time. Keep supplier payments in their own journal.
**Alternatives** · Allowing sales while costs remain unknown leaves gaps in future profit reports. Guessing from the selling price distorts margins. Historical sales with missing costs remain unpriced.
**Revisit** · Review the seven-day demand window and three-day cover with shopkeepers. Measure report cost on large shops and test the upgrade on an encrypted Android database before rollout.

# 004 · Read-only web preview
**Date** · 2026-12-28
**Choice** · Render fictional shop examples with React and bundle static assets for [Amplify Hosting](https://docs.aws.amazon.com/amplify/hosting/userguide/yml-specification-syntax.html). Keep state in memory and ask for no microphone access. The Android ledger stays separate.
**Alternatives** · A browser ledger would duplicate accounting rules. Live integration requires an authenticated API and a shop access model. A Web Speech recognizer could send audio outside the device.
**Revisit** · Before enabling real entries, agree on an authenticated preview and confirmation API, offline behaviour and device privacy tests. Keep the current prototype gates unchanged.

# 005 · Typed stock and customer questions
**Date** · 2026-12-29
**Choice** · Match complete subjects locally. Offer a user-initiated IndicXlit worker for unfamiliar Roman spellings, then require a tap before lookup. Keep pending UPI unverified and ask for a choice when names or oils overlap.
**Alternatives** · Rules alone miss spellings. Running the model for every question downloads about 60 MB before compression. Cloud suggestions would send shop words off-device.
**Revisit** · Measure cold load, peak RAM, battery use and spelling accuracy on 4 GB Android hardware before wider use. This browser preview has no microphone, real records or transaction writes.

# 006 · One spoken question at a time
**Date** · 2026-12-29
**Choice** · Load Vosk Hindi on request, process mic audio in memory, and reuse the read-only lookup rules. Speak with a local system voice. Require a separate tap to read a balance or pending receipt aloud.
**Alternatives** · Browser speech recognition can use a server and local Hindi support varies. Cloud recognition would send audio off-device. Typing stays available if voice fails.
**Revisit** · Desktop Chromium used roughly 344 MiB more aggregate RSS after one synthetic question. Measure on a 4 GB Android phone in a noisy shop before expanding grammar or enabling continuous listening.

# 007 · Private desktop ledger and opt-in live Hindi questions
**Date** · 2026-12-30
**Choice** · Keep the public site fictional. Serve the laptop UI on loopback with a per-launch token, Kotlin/Room v2 and [Sealite](https://github.com/pasichDev/sealite) SQLCipher. Use [vad-web](https://github.com/ricky0123/vad) with Silero, Vosk and local speech synthesis. Stop the mic for playback. Only an explicit form confirmation can post.
**Alternatives** · One-shot endpointing cut some phrases short. [LiveKit](https://github.com/livekit/agents) and [Pipecat](https://github.com/pipecat-ai/pipecat) offer richer server integrations but add a service to operate for this offline pilot.
**Revisit** · A synthetic two-turn Linux Chromium run loaded voice in 6.72 s and added about 404 MiB aggregate RSS over the open dialog. Other runs missed words. Measure latency, peak memory, battery and accuracy on physical Windows and 4 GB Android devices in shop noise before wider rollout.

# 008 · Installable offline-first Web PWA with shared Kotlin ledger core
**Date** · 2026-12-30
**Choice** · Adopt Option C (phased hybrid): eliminate the manual ZIP/CMD launcher UX by shipping an installable offline-first Web PWA on Vercel (`web/`, persistent local IndexedDB/OPFS storage, Service Worker, on-demand voice model caching), followed by a native Android app (`android/app/`) sharing the same deterministic Kotlin accounting and Hinglish parser logic (target: Kotlin Multiplatform). Keep `desktop/` as a reference until the Web PWA reaches functional parity. Remove obsolete Amplify configs.
**Alternatives** · A ZIP + Java launcher requires manual installs and breaks mobile onboarding. Cloud real-time voice APIs (LiveKit/Pipecat/Gemini Live/OpenAI Realtime) violate the ₹0 AI and ≤₹11/paid shop/mo cost caps and break offline core invariants. Maintaining two independent accounting engines risks paise drift.
**Revisit** · Validate KMP `wasmJs` build size and browser cold-load time before migrating the full core. Revisit native Android `sherpa-onnx` + SQLCipher integration once Web PWA voice transactions pass end-to-end tests.

# 009 · KMP JS ES-module feasibility and exact-paise ABI
**Date** · 2026-12-30
**Choice** · Confirmed Kotlin 2.0.21 Multiplatform `js(IR)` (`MODULE_ES`) compiles cleanly in standalone prototype (`24.8 KB` total `.mjs` without maps: `23.5 KB` stdlib + `1.2 KB` app + `0.1 KB` dom-api-compat; `42.8 KB` with `.map`). Because `kotlin.Long` triggers `NON_EXPORTABLE_TYPE` on `@JsExport`, expose exact integer-paise amounts as base-10 strings (parsed into `Long` in Kotlin / `BigInt` in JS) when migrating `android/core/ledger` to `commonMain`. Keep `pwaLedger.js` contract-tested against shared `evals/edge_cases.jsonl` (`preview` + `nlu` suites) until the full `commonMain` module replaces it.
**Alternatives** · Porting `kotlin.Long` as JS `Number` risks silent rounding above `2^53`. Full `wasmJs` adds runtime complexity and `COOP/COEP` coupling before business workflows stabilize.
**Revisit** · Migrate `android/core/ledger` (including `HinglishParser.kt`, `Quantity.kt`, `StockMath.kt`, `Preview.kt`) into a single `commonMain` KMP module once `build.gradle.kts` drops `java.math.BigInteger` in favor of a pure-Kotlin exact-decimal/BigInt helper.

# 010 · Browser transaction integrity
**Date** · 2026-12-30
**Choice** · Allocate a stable ID per preview, validate amounts and current data at save time, and explicitly abort failed IndexedDB transactions. Ask before reversing. Use local reply voices only.
**Alternatives** · Disabling the button alone leaves concurrent callbacks unprotected. An exception between IndexedDB requests can leave earlier writes in place.
**Revisit** · Add authenticated owner access before use on shared devices. Run web/test/storage_browser.py alongside the PWA browser tests.

# 011 · Voice-first PWA and encrypted recovery pilot
**Date** · 2026-12-30
**Choice** · Keep IndexedDB authoritative. Add a coalescing revision in the same transaction, authenticated compressed AES-GCM snapshots, local file recovery and optional Supabase private storage with per-owner RLS. Verify downloaded bytes by decrypting and comparing ledger payloads. Ask for explicit save words or a tap and keep UPI claims pending.
**Alternatives** · A second writable ledger risks divergence. Agora offers limited trial minutes followed by usage pricing, so offline Vosk with Silero stays the default. Responsive navigation uses the existing Lucide icons and original shop illustration with patterns from Android adaptive navigation and shadcn/ui.
**Revisit** · Gate a broad rollout on live two-account isolation, quotas, retention, incremental uploads, entitlement checks, owner authentication and noisy-shop testing on physical devices. Re-measure RAM, latency, power and recognition before selecting any online model.

# 012 · Offline Hindi voice recovery
**Date** · 2026-12-31
**Choice** · Verify content-addressed 4 MiB model parts before caching in a dedicated worker. Check voice scripts on reuse. Show progress, retry and stop. Use a bounded local energy detector if Silero fails.
**Alternatives** · A monolithic archive lost interrupted progress. Sending audio to an online service requires separate consent. No ledger or schema changes.
**Revisit** · Measure low-end Windows and phone memory, speech accuracy in noise, and storage eviction. Recheck the worker hook when upgrading vosk-browser.

# 013 · Local Hindi replies and verified email login
**Date** · 2026-12-31
**Choice** · Speak the Hindi reply independently from screen language. Prefer native local Hindi, then a separate on-demand eSpeak NG CLI worker with in-memory playback. Backups use confirmed email and password, in-memory access tokens, a separate local recovery key and opt-in upload.
**Alternatives** · Remote synthesis would disclose ledger text. The default Supabase email template uses a confirmation link, so a numeric OTP flow would need custom SMTP. The pilot is limited to team email addresses.
**Revisit** · Test on physical Windows and Android devices in shop noise. Measure memory and compare voice quality against neural engines. Before wider enrollment configure SMTP, test real email and two-account isolation, and budget for file retention.

# 014 · Review pending UPI from the dashboard
**Date** · 2027-01-01
**Choice** · Filter existing local sales and repayments, excluding reversed entries. Show only the pending paise in this view. Opening the list changes no balances or payment status.
**Alternatives** · A separate queue would duplicate ledger state. Full bill totals would overstate pending UPI on split sales.
**Revisit** · Reconcile individual claims when provider confirmation is available. On the two-entry Chromium sample, opening the list took 6–17 ms to the next animation frame. Device RAM impact was not measured.
