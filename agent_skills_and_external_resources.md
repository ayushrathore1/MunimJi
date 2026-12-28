# Skills & External Resources Needed to Build BoloVyapar

AI agents and developers should fetch, install, or reference these specific skills, repositories, and documentation domains from the internet when executing `docs/PROTOTYPE_PLAN.md`.

## 1. On-Device Voice & Audio Pipeline Skills
- **`sherpa-onnx` Android Integration (`k2-fsa/sherpa-onnx`)**
  - *What to pull:* Android AAR setup, `KeywordSpotter` (open-vocabulary `"Hello Munim"` via `keywords.txt`), `SileroVadModelConfig`, and `OfflineRecognizer` (CTC int8).
  - *Key skill:* Streaming 16 kHz mono PCM from `AudioRecord` into KWS -> VAD -> ASR without writing audio files to disk.
- **Indic Speech Recognition Models**
  - *What to pull:* `AI4Bharat/IndicConformer` (int8 ONNX export for Hindi/22 Indic languages) and `Oriserve/hi-hinglish-swift` (Apache 2.0 Hinglish ASR).
  - *Key skill:* Benchmarking Word Error Rate (WER) on code-switched Hindi-English numbers and local kirana nouns under 70 dB background noise.
- **Android Low-Latency Audio & Foreground Services**
  - *What to pull:* Android `AudioRecord` (`MediaRecorder.AudioSource.VOICE_RECOGNITION`), hardware `AcousticEchoCanceler`, `NoiseSuppressor`, `ForegroundService` (`foregroundServiceType="microphone"`), and `TextToSpeech` offline `hi-IN` voice selection + audio focus ducking.

## 2. On-Device AI / SLM & Hinglish NLU Skills
- **Google AI Edge `LiteRT-LM` (`google-ai-edge/LiteRT-LM`)**
  - *What to pull:* Android Kotlin SDK (`litertlm-android`), `EngineConfig`, `Conversation`, constrained JSON decoding / tool calling, and GPU/NPU/CPU backend fallback.
  - *Key skill:* RAM-aware model routing (`ActivityManager.MemoryInfo` -> `Qwen3-0.6B` int4 on 4 GB RAM, `Gemma 4 E2B` on 6 GB+ RAM, disabled on ≤3 GB RAM).
- **Deterministic Hinglish & Indian Unit Parsing**
  - *What to pull:* Hindi number-word normalization (*ek, dedh, dhai, paav, adha, sava, sau, hazaar*), Indian packaging multipliers (*peti, bori, patta, darjan, dabba*), and phonetic fuzzy matching (Double Metaphone / Jaro-Winkler adapted for Romanized Hindi spellings like *aata/atta*, *cheeni/chini*).

## 3. Offline-First Android Data, Security & Sync Skills
- **Room + SQLCipher (`sqlcipher/android-database-sqlcipher`)**
  - *What to pull:* Encrypted SQLite setup with Android Keystore key wrapping, atomic `@Transaction` double-entry accounting, and immutable `audit_logs` tables.
- **Zero-Cost / Sub-₹11 Cloud Backup & Multi-Device Sync**
  - *What to pull:* Google Drive REST API (`appDataFolder` hidden backup for Pro), Cloudflare R2 (zero-egress model pack hosting), and lightweight delta/CRDT sync patterns (Supabase Realtime / PowerSync / Cloudflare D1) for Business 3-phone staff sync.
- **On-Demand Model Delivery**
  - *What to pull:* Resumable HTTP downloads with SHA-256 checksum verification into `context.filesDir` (WorkManager) so the base APK stays <25 MB.

## 4. Indian Payments, Messaging & Compliance Skills
- **UPI Notification Reconciliation**
  - *What to pull:* Android `NotificationListenerService` best practices, package-name allowlisting (Paytm, PhonePe, GPay, BharatPe, BHIM), regex amount/UTR extraction, and anti-spoofing checks (ensuring UPI stays `PENDING` until trusted provider confirmation).
- **Zero-Cost WhatsApp & UPI Deep Links**
  - *What to pull:* `https://wa.me/91<phone>?text=<encoded>` Android intents for udhaar slips & distributor reorder lists, plus `upi://pay?pa=...&am=...&cu=INR` payment links.
- **Google Play Billing & Subscriptions (India)**
  - *What to pull:* Play Billing Library v7+ (UPI AutoPay support in India, 14-day free trial offers, 15% small-business fee tier) + local `EntitlementManager` grace-period caching for offline shops.

## 5. Testing & Evaluation Skills
- **Synthetic Noisy-Shop Eval Generation**
  - *What to pull:* Python scripts using free-tier LLMs (e.g., Groq) to generate adversarial rural/urban Hinglish test sets (`evals/edge_cases.jsonl`) and Room in-memory JUnit tests to verify 0 paise drift.
- **Android Profiling & Soak Testing**
  - *What to pull:* Android Studio Memory/CPU Profiler, `adb shell dumpsys batterystats`, and thermal throttling verification on entry-level 4 GB RAM MediaTek/Snapdragon devices.