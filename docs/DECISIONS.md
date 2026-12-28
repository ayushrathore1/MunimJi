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
