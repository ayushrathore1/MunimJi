# Dynamic Requirement & Research Loop (Token-Efficient)

Trigger: Any new feature request, shopkeeper feedback, performance bottleneck, or new open-source model release.

## Step 1: Delta Check (≤50 tokens)
- Read `docs/DECISIONS.md` (last 10 entries) and `evals/edge_cases.jsonl`.
- Check if request conflicts with any Hard Invariant in `AGENTS.md` or the ₹11/shop cloud cap in `docs/GTM_AND_ECONOMICS.md`.

## Step 2: Multi-Path Research
Search current open-source repos, Android APIs, and Indic AI benchmarks for **2–3 distinct ways** to build the feature:
- **Path A (Deterministic / Heuristic):** Zero-RAM Kotlin/SQLite/regex/OS-API approach.
- **Path B (On-Device AI):** Lightweight ONNX / LiteRT-LM / Vision model (<500 MB, int4/int8).
- **Path C (Hybrid / Optional Online):** Offline-safe core + optional online enhancement when connected.

Verify for each path: License (Apache-2.0/MIT/BSD?), RAM peak, latency on 4 GB budget Android, battery/thermal impact, offline fallback.

## Step 3: Edge-Case Matrix (Mandatory Rural + Urban Split)
Generate minimum 6 edge cases before proposing code:
- **Rural (3+):** dialect/number slang (*paav/sava/dedh/bori/peti*), duplicate names (*3 Ramesh*), proxy buyer (child/spouse), rupee-based qty (*"₹20 ka tel"*), 2G/offline, low-end mic/fan noise.
- **Urban (3+):** SKU/brand variants, multi-item basket + mid-sentence cancel, counter privacy (loud udhaar readback), split cash+UPI / fake UPI screenshot, damaged return (non-sellable stock), multi-staff edit permissions.

## Step 4: Compact RFC Output (STRICT MAX: 200 tokens)
Present ONLY this structure to human:
```yaml
feature: <name>
goal: <1-line measurable outcome>
options:
  - id: A | approach: <x> | cost: ₹0 | ram_mb: <n> | latency_ms: <n> | trade_off: <y>
  - id: B | approach: <x> | cost: ₹0 | ram_mb: <n> | latency_ms: <n> | trade_off: <y>
recommendation: <id> (<1-line reason>)
edge_cases_to_test: [<6 short slugs>]
prototype_scope: <smallest verifiable slice>
```

## Step 5: Build -> Stress -> Log
1. On human approval, append new edge cases to `evals/edge_cases.jsonl`.
2. Build smallest verifiable prototype slice.
3. Append 5-line ADR to `docs/DECISIONS.md` (Date, Choice, Rejected Alternatives, Trigger to Revisit).
4. If a prototype fails real-shop testing, delete dead code immediately—do not accumulate bloat.