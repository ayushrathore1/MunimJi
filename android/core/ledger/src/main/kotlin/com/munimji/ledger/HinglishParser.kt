package com.munimji.ledger

enum class Intent {
    CREATE_CUSTOMER,
    ADD_CREDIT,
    RECORD_SALE,
    RECORD_PURCHASE,
    RECORD_REPAYMENT,
    RECORD_SUPPLIER_PAYMENT,
    CHECK_BALANCE,
    CHECK_STOCK,
    CHECK_PROFIT,
    DAILY_SUMMARY,
    LOW_STOCK_REPORT,
    CORRECT_TRANSACTION,
    CANCEL_TRANSACTION,
    CONFIRM,
    UNKNOWN,
}

data class ParsedItem(
    val product: String,
    val quantity: String? = null,
    val ratePaise: Long? = null,
)

data class ParsedUtterance(
    val intent: Intent,
    val raw: String,
    val customer: String? = null,
    val supplier: String? = null,
    val items: List<ParsedItem> = emptyList(),
    val amountPaise: Long? = null,
    val cashPaise: Long? = null,
    val upiPaise: Long? = null,
    val upiStatus: String = "NA",
    val oldAmountPaise: Long? = null,
    val newAmountPaise: Long? = null,
)

private val unitWords =
    mapOf(
        "kg" to "kilo",
        "kgs" to "kilo",
        "kilo" to "kilo",
        "kilos" to "kilo",
        "किलो" to "kilo",
        "g" to "gram",
        "gm" to "gram",
        "gms" to "gram",
        "gram" to "gram",
        "grams" to "gram",
        "ग्राम" to "gram",
        "l" to "litre",
        "ltr" to "litre",
        "litre" to "litre",
        "litres" to "litre",
        "liter" to "litre",
        "liters" to "litre",
        "लीटर" to "litre",
        "ml" to "ml",
        "peti" to "peti",
        "पेटी" to "peti",
        "bori" to "bori",
        "बोरी" to "bori",
        "darjan" to "darjan",
        "dozen" to "darjan",
        "packet" to "packet",
        "bottle" to "bottle",
        "piece" to "piece",
        "pieces" to "piece",
        "pcs" to "piece",
        "nag" to "piece",
    )

private val hindiQtyWords =
    mapOf(
        "paav" to "paav",
        "pao" to "paav",
        "pav" to "paav",
        "पाव" to "paav",
        "adha" to "adha",
        "aadha" to "adha",
        "आधा" to "adha",
        "ek" to "ek",
        "एक" to "ek",
        "sava" to "sava",
        "sawa" to "sava",
        "सवा" to "sava",
        "dedh" to "dedh",
        "डेढ़" to "dedh",
        "डेढ" to "dedh",
        "do" to "do",
        "दो" to "do",
        "dhai" to "dhai",
        "ढाई" to "dhai",
        "teen" to "teen",
        "तीन" to "teen",
        "char" to "char",
        "chaar" to "char",
        "चार" to "char",
        "paanch" to "paanch",
        "panch" to "paanch",
        "पांच" to "paanch",
        "पाँच" to "paanch",
        "das" to "das",
        "दस" to "das",
    )

private val productAliases =
    mapOf(
        "aata" to "aata",
        "atta" to "aata",
        "आटा" to "aata",
        "flour" to "aata",
        "cheeni" to "cheeni",
        "chini" to "cheeni",
        "shakkar" to "cheeni",
        "shakar" to "cheeni",
        "चीनी" to "cheeni",
        "शक्कर" to "cheeni",
        "sugar" to "cheeni",
        "tel" to "tel",
        "तेल" to "tel",
        "oil" to "tel",
        "sarson" to "sarson tel",
        "mustard" to "sarson tel",
        "chawal" to "chawal",
        "chaawal" to "chawal",
        "rice" to "chawal",
        "चावल" to "chawal",
        "doodh" to "doodh",
        "dudh" to "doodh",
        "milk" to "doodh",
        "दूध" to "doodh",
        "dal" to "dal",
        "daal" to "dal",
        "दाल" to "dal",
        "chai" to "chai",
        "चाय" to "chai",
        "biscuit" to "biscuit",
        "बिस्किट" to "biscuit",
        "बिस्कुट" to "biscuit",
        "namak" to "namak",
        "नमक" to "namak",
        "salt" to "namak",
        "sabun" to "sabun",
        "साबुन" to "sabun",
        "soap" to "sabun",
    )

private val wakePrefix = Regex("""^(?:(?:hello|हेलो|हैलो)\s+)?(?:munim(?:ji)?|मुनीम(?:\s*जी)?)\s*[,।]?\s*""")
private val punctuation = Regex("""[?,!।]+|\.(?![0-9])""")
private val whitespace = Regex("""\s+""")
private val decimalRupees = Regex("""^[0-9]+(?:\.[0-9]{1,2})?$""")

/** Converts exact decimal rupees string (e.g. "120.50") to integer paise. Zero floating point. */
fun rupeesToPaise(text: String): Long? {
    val clean = normalizeDigits(text).trim()
    if (!decimalRupees.matches(clean)) return null
    val parts = clean.split('.')
    val whole = parts[0].toLongOrNull() ?: return null
    val frac = if (parts.size == 2) parts[1].padEnd(2, '0').toLongOrNull() ?: return null else 0L
    return try {
        Math.addExact(Math.multiplyExact(whole, 100L), frac)
    } catch (_: ArithmeticException) {
        null
    }
}

private val spokenOnes =
    mapOf(
        "ek" to 1,
        "एक" to 1,
        "do" to 2,
        "दो" to 2,
        "teen" to 3,
        "तीन" to 3,
        "char" to 4,
        "chaar" to 4,
        "चार" to 4,
        "paanch" to 5,
        "panch" to 5,
        "पांच" to 5,
        "पाँच" to 5,
        "chhe" to 6,
        "छह" to 6,
        "saat" to 7,
        "सात" to 7,
        "aath" to 8,
        "आठ" to 8,
        "nau" to 9,
        "नौ" to 9,
        "das" to 10,
        "दस" to 10,
        "bees" to 20,
        "bis" to 20,
        "बीस" to 20,
        "tees" to 30,
        "तीस" to 30,
        "chalis" to 40,
        "चालीस" to 40,
        "pachas" to 50,
        "pachaas" to 50,
        "पचास" to 50,
        "saath" to 60,
        "साठ" to 60,
        "sattar" to 70,
        "सत्तर" to 70,
        "assi" to 80,
        "अस्सी" to 80,
        "nabbe" to 90,
        "नब्बे" to 90,
    )

/** Converts spoken Hindi/Hinglish numbers (e.g. "पांच सौ", "पचास", "बीस") into ASCII digits. */
fun spokenNumbersToDigits(text: String): String {
    val tokens = text.split(whitespace).filter { it.isNotEmpty() }
    val out = mutableListOf<String>()
    var i = 0
    while (i < tokens.size) {
        val w = tokens[i]
        val next = tokens.getOrNull(i + 1)
        val num = spokenOnes[w]
        if (num != null && (next == "sau" || next == "सौ" || next == "hundred")) {
            out += (num * 100).toString()
            i += 2
            continue
        }
        if (num != null && (next == "hazaar" || next == "hazar" || next == "हज़ार" || next == "हजार")) {
            out += (num * 1000).toString()
            i += 2
            continue
        }
        if (w == "sau" || w == "सौ") {
            out += "100"
            i++
            continue
        }
        if (w == "hazaar" || w == "hazar" || w == "हज़ार" || w == "हजार") {
            out += "1000"
            i++
            continue
        }
        if (num != null && next != null && unitWords.containsKey(next)) {
            out += w
            i++
            continue
        }
        // Preserve Hindi imperative verb "kar do / लिख दो / दे दो / सेव कर दो" (do ≠ 2)
        val prev = tokens.getOrNull(i - 1)
        if ((w == "do" || w == "दो") && prev in setOf("kar", "likh", "de", "rehne", "chhod", "बना", "कर", "लिख", "दे", "रहने", "छोड़")) {
            out += w
            i++
            continue
        }
        out += num?.toString() ?: w
        i++
    }
    return out.joinToString(" ")
}

private fun cleanText(raw: String): String {
    val lower = normalizeDigits(raw).trim().lowercase()
    val stripped =
        lower
            .replace(wakePrefix, "")
            .replace(punctuation, " ")
            .replace(whitespace, " ")
            .trim()
    return spokenNumbersToDigits(stripped)
}

private fun titleCasePreserveDevanagari(text: String): String =
    text
        .trim()
        .split(whitespace)
        .filter { it.isNotBlank() }
        .joinToString(" ") { word ->
            if (word[0] in 'a'..'z') word.replaceFirstChar { it.uppercaseChar() } else word
        }

/**
 * Deterministic Tier-1 Hindi/Hinglish parser. Extracts intent and structured slots only;
 * never performs accounting math or authorizes writes.
 */
fun parseHinglish(raw: String): ParsedUtterance {
    val q = cleanText(raw)
    if (q.isBlank()) return ParsedUtterance(Intent.UNKNOWN, raw)

    // 1. Cancel always wins for safety ("Ramesh ko 5 kilo atta... rehne do")
    val cancelPattern =
        Regex(
            """(^| )(rehne do|rahne do|cancel|ruko|mat|मत|ruk jao|chhodo|रहने दो|रद्द|रुको|छोड़ो)( |$)""",
        )
    if (cancelPattern.containsMatchIn(q)) {
        return ParsedUtterance(Intent.CANCEL_TRANSACTION, raw)
    }

    if (Regex("""[0-9]\.[0-9]{3}|[0-9]\.[0-9]+\.|[0-9],[0-9]|(^| )\.[0-9]""").containsMatchIn(normalizeDigits(raw))) {
        return ParsedUtterance(Intent.UNKNOWN, raw)
    }

    // 2. Explicit confirmation
    val confirmPattern =
        Regex(
            """^(save kar do|haan save kar do|haan likh do|yes save|confirm and save|सेव कर दो|हाँ सेव कर दो|हां सेव कर दो|हाँ लिख दो)$""",
        )
    if (confirmPattern.matches(q)) {
        return ParsedUtterance(Intent.CONFIRM, raw)
    }

    // 3. Correction ("500 nahi 50 rupaye")
    val corr =
        Regex("""([0-9]+(?:\.[0-9]{1,2})?)\s*(?:nahi|nahin|नहीं)\s*([0-9]+(?:\.[0-9]{1,2})?)""")
            .find(q)
    if (corr != null) {
        val oldP = rupeesToPaise(corr.groupValues[1])
        val newP = rupeesToPaise(corr.groupValues[2])
        if (oldP != null && newP != null) {
            return ParsedUtterance(Intent.CORRECT_TRANSACTION, raw, oldAmountPaise = oldP, newAmountPaise = newP)
        }
    }

    if (Regex("""(^| )(nahi|nahin|नहीं|नही|no)( |$)""").containsMatchIn(q)) {
        return ParsedUtterance(Intent.CANCEL_TRANSACTION, raw)
    }

    // 4. Create customer ("Naya grahak jodo Suresh Azad Nagar")
    val createCustPattern =
        Regex(
            """^(?:naya grahak|new customer|grahak jodo|add customer|नया ग्राहक|ग्राहक जोड़ो)(?:\s+(?:jodo|add|बनाओ|जोड़ो))?\s+(.+)$""",
        )
    val createCust = createCustPattern.find(q)
    if (createCust != null) {
        return ParsedUtterance(
            Intent.CREATE_CUSTOMER,
            raw,
            customer = titleCasePreserveDevanagari(createCust.groupValues[1]),
        )
    }

    // 5. Reports: profit, daily summary, low stock
    if (Regex("""(profit|munafa|kamayi|kamai|मुनाफा|लाभ|कमाई|फायदा)""").containsMatchIn(q)) {
        return ParsedUtterance(Intent.CHECK_PROFIT, raw)
    }
    val lowStockPattern =
        Regex(
            """(khatam hone wala|low stock|kam stock|kaunsa samaan|konsa saman|kya khatam|कम स्टॉक|खत्म होने वाला|कौनसा सामान|कौन सा सामान)""",
        )
    if (lowStockPattern.containsMatchIn(q)) {
        return ParsedUtterance(Intent.LOW_STOCK_REPORT, raw)
    }
    val summaryPattern =
        Regex(
            """(kitni sale|aaj ki sale|aaj ka hisaab|aaj ka hisab|daily summary|total sale|biki|bikri|आज कितनी बिक्री|आज का हिसाब|बिक्री)""",
        )
    if (summaryPattern.containsMatchIn(q)) {
        return ParsedUtterance(Intent.DAILY_SUMMARY, raw)
    }

    // 6. Split Cash + UPI repayment / claim ("200 cash aur 300 UPI mila hai")
    val cashMatch = Regex("""([0-9]+(?:\.[0-9]{1,2})?)\s*(?:rupaye|rs|रुपये|₹)?\s*(?:cash|nakad|नकद)""").find(q)
    val channels = "upi|यूपीआई|online|ऑनलाइन|phone ?pe|paytm|gpay|google pay|फोनपे|पेटीएम|गूगल पे"
    val upiMatch = Regex("""([0-9]+(?:\.[0-9]{1,2})?)\s*(?:rupaye|rs|रुपये|₹)?\s*(?:$channels)""").find(q)
    val isPayment = Regex("""(mila|mile|diye|diya|payment|paid|मिला|मिले|दिए|दिया)""").containsMatchIn(q)
    if (cashMatch != null && upiMatch != null && extractItems(q, null).isEmpty() && isPayment) {
        val cashP = rupeesToPaise(cashMatch.groupValues[1])
        val upiP = rupeesToPaise(upiMatch.groupValues[1])
        if (cashP != null && upiP != null) {
            val cust = extractPartyBeforeVerb(q, Regex("""\s+(?:ne|ko|ने|को)\s+"""))
            return ParsedUtterance(
                intent = Intent.RECORD_REPAYMENT,
                raw = raw,
                customer = cust,
                amountPaise = cashP + upiP,
                cashPaise = cashP,
                upiPaise = upiP,
                upiStatus = "PENDING",
            )
        }
    }

    // 7. Supplier payment ("Shyam Traders ko 1000 rupaye payment ki")
    if (Regex("""(payment ki|pay kiya|bhugtan|supplier|traders|distributors|सप्लायर|भुगतान)""").containsMatchIn(q)) {
        val ko = Regex("""^(.+?)\s+(?:ko|को)\s+([0-9]+(?:\.[0-9]{1,2})?)""").find(q)
        if (ko != null) {
            val amt = rupeesToPaise(ko.groupValues[2])
            if (amt != null) {
                return ParsedUtterance(
                    intent = Intent.RECORD_SUPPLIER_PAYMENT,
                    raw = raw,
                    supplier = titleCasePreserveDevanagari(ko.groupValues[1]),
                    amountPaise = amt,
                )
            }
        }
    }

    // 8. Check balance ("Ramesh ka kitna paisa baki hai?")
    if (Regex("""(kitna|kitne|kitni|कितना|कितने|कितनी)""").containsMatchIn(q) &&
        Regex("""(udhar|udhaar|baki|baaki|bakaya|paisa|paise|khata|balance|उधार|बाकी|बकाया|पैसा|खाता)""").containsMatchIn(q)
    ) {
        val cust =
            Regex("""^(?:ab\s+|अब\s+)?(.+?)\s+(?:(?:ka|ke|ki|का|के|की)\s+|(?=kitna|kitni|kitne|कितना|कितनी|कितने))""")
                .find(q)
                ?.groupValues
                ?.get(1)
                ?.replace(Regex("""^(?:ab|अब)\s+"""), "")
        if (!cust.isNullOrBlank()) {
            return ParsedUtterance(Intent.CHECK_BALANCE, raw, customer = titleCasePreserveDevanagari(cust))
        }
    }

    // 9. Check stock ("आटा कितना बचा है?" / "Aata kitna bacha hai?")
    if (Regex("""(kitna|kitne|kitni|stock|bacha|bachi|bache|कितना|कितने|कितनी|स्टॉक|बचा|बची|बचे)""").containsMatchIn(q)) {
        val item = findKnownProduct(q)
        if (item != null) {
            return ParsedUtterance(Intent.CHECK_STOCK, raw, items = listOf(ParsedItem(item)))
        }
    }

    // 10. Stock purchase ("50 kilo aata aaya hai 32 rupaye kilo" / "Do peti biscuit aayi hain")
    if (Regex("""(aaya|aayi|aaye|naya maal|stock in|delivery|आया|आई|आए|नया माल|खरीद)""").containsMatchIn(q)) {
        val rate = extractRatePaise(q)
        val items = extractItems(q, rate)
        val supplierPattern = Regex("""(?:se|from|से)\s+([a-z\u0900-\u097F ]+?)(?:\s+(?:se|aaya|aayi|आया|आई|$))""")
        val supplier = supplierPattern.find(q)?.groupValues?.get(1)
        if (items.isNotEmpty()) {
            return ParsedUtterance(
                intent = Intent.RECORD_PURCHASE,
                raw = raw,
                supplier = supplier?.let(::titleCasePreserveDevanagari),
                items = items,
            )
        }
    }

    // 11. Customer repayment ("Ramesh ne 200 rupaye de diye")
    val repayVerb = Regex("""(de diye|de diya|diye|diya|mila|mile|vasooli|jama|वसूली|जमा|दे दिए|दे दिया|दिए|दिया|मिला)""")
    if (repayVerb.containsMatchIn(q) && Regex("""(^| )(ne|ने)( |$)""").containsMatchIn(q)) {
        val match = Regex("""^(.+?)\s+(?:ne|ने)\s+([0-9]+(?:\.[0-9]{1,2})?)""").find(q)
        if (match != null) {
            val amt = rupeesToPaise(match.groupValues[2])
            if (amt != null) {
                val isUpi = upiMatch != null
                return ParsedUtterance(
                    intent = Intent.RECORD_REPAYMENT,
                    raw = raw,
                    customer = titleCasePreserveDevanagari(match.groupValues[1]),
                    amountPaise = amt,
                    cashPaise = if (isUpi) 0L else amt,
                    upiPaise = if (isUpi) amt else 0L,
                    upiStatus = if (isUpi) "PENDING" else "NA",
                )
            }
        }
    }

    // 12. Direct credit entry ("Ramesh ke naam 500 rupaye udhaar likh do")
    val creditPattern =
        Regex(
            """^(.+?)\s+(?:ke naam|ke khate|ka|ke|के नाम|के खाते|का|के)\s+([0-9]+(?:\.[0-9]{1,2})?)\s*(?:rupaye|rs|रुपये|₹)?.*(?:udhar|udhaar|likh|उधार|लिख)""",
        )
    val credit = creditPattern.find(q)
    if (credit != null) {
        val amt = rupeesToPaise(credit.groupValues[2])
        if (amt != null) {
            return ParsedUtterance(
                intent = Intent.ADD_CREDIT,
                raw = raw,
                customer = titleCasePreserveDevanagari(credit.groupValues[1]),
                amountPaise = amt,
                cashPaise = 0L,
            )
        }
    }

    // 13. Sale with one or more items ("Shyam ko dedh kilo aata aur do kilo cheeni di hai")
    val items = extractItems(q, extractRatePaise(q))
    if (items.isNotEmpty() && Regex("""(di|diya|diye|becha|bechi|sold|sale|ले गया|दी|दिया|दिए|बेचा|बेची|को)""").containsMatchIn(q)) {
        val cust = Regex("""^(.+?)\s+(?:ko|को)\s+""").find(q)?.groupValues?.get(1)
        val cash = cashMatch?.groupValues?.get(1)?.let(::rupeesToPaise)
        val upi = upiMatch?.groupValues?.get(1)?.let(::rupeesToPaise)
        return ParsedUtterance(
            intent = Intent.RECORD_SALE,
            raw = raw,
            customer = cust?.let(::titleCasePreserveDevanagari),
            items = items,
            cashPaise = cash,
            upiPaise = upi,
            upiStatus = if ((upi ?: 0L) > 0L) "PENDING" else "NA",
        )
    }

    return ParsedUtterance(Intent.UNKNOWN, raw)
}

private fun extractPartyBeforeVerb(
    q: String,
    pattern: Regex,
): String? {
    val idx = pattern.find(q)?.range?.first ?: return null
    val prefix = q.substring(0, idx).trim()
    return if (prefix.isNotBlank() && prefix.none { it.isDigit() }) titleCasePreserveDevanagari(prefix) else null
}

private fun extractRatePaise(q: String): Long? {
    val ratePattern =
        Regex(
            """([0-9]+(?:\.[0-9]{1,2})?)\s*(?:rupaye|rs|रुपये|₹)\s*(?:kilo|kg|litre|liter|bottle|piece|के हिसाब|किलो|लीटर|पीस)?""",
        )
    return ratePattern
        .find(q)
        ?.groupValues
        ?.get(1)
        ?.let(::rupeesToPaise)
}

private fun findKnownProduct(q: String): String? {
    for (token in q.split(whitespace)) {
        productAliases[token]?.let { return it }
    }
    return null
}

private fun extractItems(
    q: String,
    fallbackRatePaise: Long?,
): List<ParsedItem> {
    // Strip trailing rate/action clauses before splitting items
    val body =
        q
            .replace(Regex("""^[a-z\u0900-\u097F ]+?\s+(?:ko|को)\s+"""), "")
            .replace(Regex("""\s+(?:aaya|aayi|aaye|di|diya|diye|hai|hain|आया|आई|आए|दी|दिया|दिए|है|हैं).*$"""), "")
    val clauses = body.split(Regex("""\s+(?:aur|and|और)\s+|,\s*"""))
    val found = mutableListOf<ParsedItem>()
    for (clause in clauses) {
        val tokens = clause.trim().split(whitespace)
        var i = 0
        while (i + 2 < tokens.size) {
            val rawQty = tokens[i]
            val qty =
                hindiQtyWords[rawQty]
                    ?: rawQty.takeIf { it.all(Char::isDigit) && it.isNotEmpty() }
            val unit = unitWords[tokens[i + 1]]
            if (qty != null && unit != null) {
                val prodToken = tokens[i + 2]
                val product = productAliases[prodToken] ?: prodToken
                val rate = if (found.isEmpty()) fallbackRatePaise else null
                found +=
                    ParsedItem(
                        product = product,
                        quantity = "$qty $unit",
                        ratePaise = rate,
                    )
                i += 3
                continue
            }
            i++
        }
    }
    return found
}
