package com.munimji.database

import androidx.sqlite.SQLiteDriver
import com.munimji.ledger.Product
import com.munimji.ledger.UnitBasis
import com.munimji.ledger.baseQuantity
import kotlinx.coroutines.runBlocking
import java.io.Closeable
import java.math.BigDecimal

private typealias Fields = Map<String, String>
private typealias Answer = Map<String, Any>

private fun Long.rupees() = BigDecimal.valueOf(this, 2).toPlainString()

private fun Fields.money(field: String): Long {
    val text = get(field).orEmpty().ifBlank { "0" }
    require(Regex("[0-9]{1,13}([.][0-9]{1,2})?").matches(text))
    return BigDecimal(text).movePointRight(2).longValueExact()
}

private fun Fields.label(field: String): String =
    getValue(field).trim().replace(Regex("\\s+"), " ").also { s ->
        require(s.length in 1..80 && s.none { it.isISOControl() })
    }

private fun Item.remaining(): String {
    val unit =
        when (basis) {
            UnitBasis.KILO -> "kg"
            UnitBasis.LITRE -> "L"
            UnitBasis.PIECE -> "pcs"
        }
    return BigDecimal(stock).divide(BigDecimal(basis.baseUnits)).stripTrailingZeros().toPlainString() + " " + unit
}

/** One local session. The browser never supplies a calculated balance or a posting. */
class ShopCounter(
    path: String,
    driver: SQLiteDriver,
) : Closeable {
    private val store = KhataStore(path, driver)
    private val dao = store.database.ledger()
    private val engine = store.counter()

    private data class NewCustomer(
        val id: String,
        val name: String,
        val issued: Long,
    )

    private var pending: NewCustomer? = null

    @Synchronized
    fun call(
        action: String,
        fields: Fields,
    ): Answer =
        runBlocking {
            when (action) {
                "state" -> state()
                "confirm" -> confirm(fields)
                "preview", "cancel" -> {
                    pending = null
                    engine.cancel()
                    if (action == "cancel") mapOf("cancelled" to true) else preview(fields)
                }
                else -> throw IllegalArgumentException()
            }
        }

    private suspend fun confirm(fields: Fields): Answer {
        val id = fields.getValue("id")
        val candidate = pending
        if (candidate != null && candidate.id == id) {
            pending = null
            if (System.nanoTime() - candidate.issued !in 0L until TTL_NANOS) return mapOf("error" to "EXPIRED")
            dao.addCustomer(Account(candidate.name, 0))
            return mapOf("saved" to true)
        }
        val result = engine.confirm(Confirmation(id, fields["hash"].orEmpty()))
        return when (result) {
            Result.SAVED, Result.ALREADY_SAVED -> mapOf("saved" to true, "duplicate" to (result == Result.ALREADY_SAVED))
            else -> mapOf("error" to result.name)
        }
    }

    private suspend fun preview(f: Fields): Answer {
        val kind = f.getValue("kind")
        val party = f.label("party")
        if (kind == "customer") {
            if (dao.customers().any { it.id.equals(party, true) }) return mapOf("error" to "DUPLICATE_NAME")
            val entry = NewCustomer(newId(), party, System.nanoTime())
            pending = entry
            return mapOf("id" to entry.id, "kind" to kind, "party" to party)
        }
        val amount = f.money("amount")
        val quote =
            when (kind) {
                "sale" ->
                    engine.readBack(
                        Request.Sale(listOf(Selection(f.label("item"), f.label("quantity"))), amount, f.money("upi")),
                        listOf(party),
                    )
                "repay" -> engine.readBack(Request.Repayment(amount), listOf(party))
                "pay" -> engine.readBack(StockRequest.Pay(party, amount))
                "purchase" -> {
                    val item = f.label("item")
                    val existing = dao.allProducts().find { it.id.equals(item, true) }
                    val vendor = dao.suppliers().find { it.id.equals(party, true) }
                    require((existing == null || existing.id == item) && (vendor == null || vendor.id == party))
                    val fresh =
                        if (existing == null) {
                            val basis = UnitBasis.valueOf(f.getValue("basis"))
                            val price = f.money("sell")
                            val threshold =
                                f["threshold"]?.takeIf { it.isNotBlank() }?.let {
                                    requireNotNull(baseQuantity(it, Product(item, basis, 0, price)))
                                }
                            Listing(basis, price, threshold = threshold)
                        } else {
                            null
                        }
                    engine.readBack(
                        StockRequest.Purchase(
                            party,
                            listOf(Delivery(item, f.label("quantity"), f.money("rate"), fresh)),
                            amount,
                            if (vendor == null) party else null,
                        ),
                    )
                }
                else -> throw IllegalArgumentException()
            }
        val details = mutableMapOf<String, Any>("kind" to kind, "party" to party, "amount" to amount.rupees())
        if (kind == "sale" || kind == "purchase") {
            details["item"] = f.label("item")
            details["quantity"] = f.label("quantity")
        }
        val token =
            when (quote) {
                is Readback.Clarify -> return mapOf("error" to quote.reason.name)
                is Readback.Ready -> {
                    val d = quote.draft
                    details["due"] = checkNotNull(d.balanceAfterPaise).rupees()
                    if (kind == "sale") {
                        details["bill"] = d.salesPaise.rupees()
                        details["upi"] = d.pendingUpiPaise.rupees()
                    }
                    quote.confirmation
                }
                is Readback.StockReady -> {
                    val d = quote.draft
                    details["due"] = d.dueAfterPaise.rupees()
                    if (kind == "purchase") {
                        details["bill"] = d.billPaise.rupees()
                        details["sell"] =
                            d.lines
                                .single()
                                .listing.sellPaise
                                .rupees()
                        details["rate"] = f.money("rate").rupees()
                        if (d.lines.single().revision == null) details["threshold"] = f["threshold"].orEmpty()
                    }
                    quote.confirmation
                }
            }
        return details + mapOf("id" to token.id, "hash" to token.contentHash)
    }

    private suspend fun state(): Answer =
        mapOf(
            "customers" to
                dao.customers().map {
                    mapOf("name" to it.id, "due" to it.balancePaise.rupees(), "pending" to it.pendingUpiPaise.rupees())
                },
            "suppliers" to dao.suppliers().map { mapOf("name" to it.name, "due" to it.duePaise.rupees()) },
            "items" to
                dao.allProducts().map {
                    mapOf(
                        "name" to it.id,
                        "remaining" to it.remaining(),
                        "sell" to it.pricePaise.rupees(),
                        "basis" to it.basis.name,
                        "low" to (it.threshold?.let { threshold -> it.stock <= threshold } ?: false),
                    )
                },
            "history" to
                dao.recent().map {
                    val payment = if (it.customerId == null) dao.payment(it.id) else null
                    mapOf(
                        "kind" to it.type,
                        "party" to (it.customerId ?: payment?.supplierId.orEmpty()),
                        "time" to it.createdAtMillis,
                        "amount" to (payment?.paidPaise ?: it.cashPaise).rupees(),
                        "bill" to (payment?.billPaise ?: it.salesPaise).rupees(),
                        "upi" to it.pendingUpiPaise.rupees(),
                        "item" to dao.lines(it.id).joinToString { line -> line.productId },
                    )
                },
        )

    override fun close() = store.close()
}
