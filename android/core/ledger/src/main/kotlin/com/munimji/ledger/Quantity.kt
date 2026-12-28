package com.munimji.ledger

private val units = Regex("""([a-z]+|[0-9]+)\s+([a-z]+)""")
private val quarters =
    mapOf(
        "paav" to 1L,
        "adha" to 2L,
        "ek" to 4L,
        "sava" to 5L,
        "dedh" to 6L,
        "do" to 8L,
        "dhai" to 10L,
    )

/** Only the quantity slot is parsed here. Unknown or incompatible units require clarification. */
internal fun baseQuantity(
    phrase: String,
    item: Product,
): Long? {
    val (word, unit) = units.matchEntire(phrase.trim().lowercase())?.destructured ?: return null
    val scale =
        when (item.basis) {
            UnitBasis.KILO ->
                when (unit) {
                    "kg", "kilo" -> 1000L
                    "g", "gram" -> 1L
                    else -> return null
                }
            UnitBasis.LITRE ->
                when (unit) {
                    "litre", "liter" -> 1000L
                    "ml" -> 1L
                    else -> return null
                }
            UnitBasis.PIECE ->
                when (unit) {
                    "piece", "pieces" -> 1L
                    "peti" -> item.packSize?.takeIf { it > 0 } ?: return null
                    else -> return null
                }
        }
    val fraction = quarters[word]
    if (fraction != null) {
        val scaled = Math.multiplyExact(fraction, scale)
        return if (scaled % 4 == 0L) scaled / 4 else null
    }
    val count = word.toLongOrNull()?.takeIf { it > 0 } ?: return null
    return Math.multiplyExact(count, scale)
}
