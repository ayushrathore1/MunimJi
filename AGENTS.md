# AGENTS.md — BoloVyapar (Dukaan ka AI Munim)

## Mission
Offline-first Android Hindi/Hinglish voice ledger, supplier/customer khata, & stock OS for Indian kirana shops. Zero commission; 3 plans (Free ₹0 / Pro ₹99 / Business ₹199); cloud+sync+msg cost MUST stay ≤ ₹11/paid shop/mo.

## Context Routing (READ ON DEMAND ONLY)
- Gate-driven build stages -> `docs/PROTOTYPE_PLAN.md`
- New/changing requirements -> `docs/RESEARCH_LOOP.md` (MANDATORY before coding)
- Pricing, unit economics, pilot funnel -> `docs/GTM_AND_ECONOMICS.md`
- External skills, repos & APIs to fetch -> `docs/SKILLS.md`
- Past ADRs & test utterances -> `docs/DECISIONS.md`, `evals/edge_cases.jsonl`

## Hard Invariants (NEVER VIOLATE)
1. **Money = `Long` paise.** Never `Float`/`Double` (`₹40.50` -> `4050L`).
2. **Zero LLM arithmetic.** SLMs output JSON slots only; Kotlin executes all math (bills, pack multipliers, weighted-avg gross profit, balances) inside Room `@Transaction`.
3. **Confirm-before-commit.** `IDLE -> LISTENING -> DRAFT_READBACK -> CONFIRMED -> COMMITTED`. Zero unconfirmed writes. Any wrong calculation saved = **hard rollout blocker**.
4. **No raw audio saved.** Process mic PCM strictly in RAM; NEVER write audio recordings to disk or cloud.
5. **UPI stays `PENDING`.** Never mark UPI verified from spoken claim alone; require payment provider confirmation.
6. **Intent separation.** `PAYMENT` (*vasooli*) reduces udhaar + adds cash; NEVER increases sales revenue.
7. **Owner-gated edits + audit trail.** Corrections (*"500 nahi, 50 the"*) read back original entry first, require Owner approval, and append to immutable `audit_logs`.
8. **100% offline core (Free tier).** Voice billing, customer/supplier khata, multi-item bills, stock checks, low-stock alerts MUST work in Airplane Mode. Internet = Pro backup/WhatsApp & Business 3-phone staff sync only.
9. **APK < 25 MB & ₹0 runtime AI.** Download Apache-2.0/MIT ASR & SLM packs on-demand to `filesDir`. Never bundle `.onnx` or `.litertlm` in APK.
10. **LiteRT-LM safety.** Init `Engine` off main thread; bind `Engine` + `Conversation` to one single-thread executor; never double-`close()` or close failed init; cancel active stream before close.
11. **Feature-flag discipline.** Gate features strictly by `PlanTier` (`FREE`, `PRO`, `BUSINESS`) via `EntitlementManager`.
12. **Branch discipline.** Use `main` as the canonical branch with minimal branches; avoid unnecessary permanent branches and never force-push or perform destructive Git operations.

## Stack Anchors (Upgradable via Research Loop)
- **App:** Kotlin, Jetpack Compose, Room + SQLCipher, ForegroundService (`microphone`), `minSdk 24`.
- **Voice:** `sherpa-onnx` (KWS `"Hello Munim"` + Silero VAD + `IndicConformer`/`hi-hinglish-swift` int8) + Android offline `hi-IN` TTS.
- **NLU:** Tier-1 deterministic Kotlin Hinglish parser (<5 ms) -> Tier-2 `LiteRT-LM` (`Qwen3-0.6B` on 4 GB; `Gemma 4 E2B` on 6 GB+; off on ≤3 GB) with constrained JSON tool calling.
- **Sync (Pro/Business):** Delta sync via Supabase/Cloudflare D1 + R2 (≤ ₹11/paid shop/mo); WhatsApp reminders via zero-cost Android deep-link intent before paid WABA APIs.

## Verification Commands (Run before marking DONE)
- `./gradlew assembleDebug`
- `./gradlew testDebugUnitTest`
- `./gradlew ktlintCheck`

## Execution Protocol
1. Restate goal + files to touch in ≤5 bullets. Wait for human OK on multi-file or schema changes.
2. Add ≥5 failing rural/urban edge cases to `evals/edge_cases.jsonl` BEFORE implementing.
3. Build minimal prototype -> run verification commands -> report test diff + latency/RAM impact.
4. Stop after 3 failed debug loops; report root cause and options.