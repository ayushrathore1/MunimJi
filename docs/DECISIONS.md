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
