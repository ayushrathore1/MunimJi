package com.munimji.ledger

private val units = Regex("""([a-z]+|[0-9]+)\s+([a-z]+)""")
private val quarters =
    mapOf(
        "pao" to 1L,
        "pav" to 1L,
        "paav" to 1L,
        "adha" to 2L,
        "aadha" to 2L,
        "paune" to 3L,
        "ek" to 4L,
        "sava" to 5L,
        "sawa" to 5L,
        "dedh" to 6L,
        "do" to 8L,
        "dhai" to 10L,
        "teen" to 12L,
        "char" to 16L,
        "chaar" to 16L,
        "paanch" to 20L,
        "panch" to 20L,
        "chhe" to 24L,
        "saat" to 28L,
        "aath" to 32L,
        "nau" to 36L,
        "das" to 40L,
    )

internal fun normalizeDigits(input: String): String {
    val out = StringBuilder(input.length)
    for (ch in input) {
        if (ch in '\u0966'..'\u096F') {
            out.append(('0'.code + (ch.code - '\u0966'.code)).toChar())
        } else {
            out.append(ch)
        }
    }
    return out.toString()
}

/** Only the quantity slot is parsed here. Unknown or incompatible units require clarification. */
fun baseQuantity(
    phrase: String,
    item: Product,
): Long? {
    val (word, unit) = units.matchEntire(normalizeDigits(phrase).trim().lowercase())?.destructured ?: return null
    val scale =
        when (item.basis) {
            UnitBasis.KILO ->
                when (unit) {
                    "kg", "kgs", "kilo", "kilos" -> 1000L
                    "g", "gm", "gms", "gram", "grams" -> 1L
                    else -> return null
                }
            UnitBasis.LITRE ->
                when (unit) {
                    "l", "ltr", "litre", "litres", "liter", "liters" -> 1000L
                    "ml" -> 1L
                    else -> return null
                }
            UnitBasis.PIECE ->
                when (unit) {
                    "piece", "pieces", "pc", "pcs", "nag", "packet", "bottle" -> 1L
                    "darjan", "dozen" -> 12L
                    "peti", "bori", "dabba" -> item.packSize?.takeIf { it > 0 } ?: return null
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
