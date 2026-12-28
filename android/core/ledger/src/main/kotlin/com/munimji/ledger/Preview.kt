package com.munimji.ledger

import java.math.BigInteger

enum class UnitBasis(
    val baseUnits: Long,
) {
    KILO(1000),
    LITRE(1000),
    PIECE(1),
}

data class Product(
    val id: String,
    val basis: UnitBasis,
    val stock: Long,
    val pricePaise: Long,
    val packSize: Long? = null,
)

data class Customer(
    val id: String,
    val balancePaise: Long,
)

data class Line(
    val product: Product,
    val quantity: String,
)

sealed interface Command {
    data class Sale(
        val lines: List<Line>,
        val cashPaise: Long,
        val upiClaimPaise: Long = 0,
    ) : Command

    data class Repayment(
        val cashPaise: Long,
    ) : Command

    data object Cancel : Command
}

sealed interface Preview

enum class Stop : Preview {
    CANCELLED,
    MISSING_CUSTOMER,
    AMBIGUOUS_CUSTOMER,
    CHECK_QUANTITY,
    CHECK_PRODUCT,
    CHECK_PAYMENT,
    REVIEW_ADVANCE,
    CHECK_STOCK,
    AMOUNT_TOO_LARGE,
}

data class QuotedLine(
    val productId: String,
    val quantityBase: Long,
    val basis: UnitBasis,
    val pricePaise: Long,
    val totalPaise: Long,
)

/** A proposed readback. No operation here can post a transaction. */
data class Draft(
    val customerId: String?,
    val salesPaise: Long,
    val cashPaise: Long,
    val pendingUpiPaise: Long,
    val balanceChangePaise: Long,
    val balanceAfterPaise: Long?,
    val stockAfter: Map<String, Long>,
    val items: List<QuotedLine> = emptyList(),
) : Preview {
    // A pending claim is included in the balance but is separate from ordinary new credit.
    val newCreditPaise: Long get() = if (salesPaise == 0L) 0L else balanceChangePaise - pendingUpiPaise
}

fun preview(
    command: Command,
    matches: List<Customer>,
): Preview {
    if (command == Command.Cancel) return Stop.CANCELLED
    if (matches.size > 1) return Stop.AMBIGUOUS_CUSTOMER
    val customer = matches.singleOrNull()
    if (customer != null && customer.id.isBlank()) return Stop.MISSING_CUSTOMER
    // Applying an existing advance needs its own readback and allocation rules.
    if (customer != null && customer.balancePaise < 0) return Stop.REVIEW_ADVANCE
    return try {
        when (command) {
            Command.Cancel -> Stop.CANCELLED
            is Command.Repayment -> repayment(command.cashPaise, customer)
            is Command.Sale -> sale(command, customer)
        }
    } catch (_: ArithmeticException) {
        Stop.AMOUNT_TOO_LARGE
    }
}

private fun repayment(
    cash: Long,
    customer: Customer?,
): Preview {
    if (customer == null) return Stop.MISSING_CUSTOMER
    // An advance would require a different explicit command.
    if (cash <= 0 || cash > customer.balancePaise) return Stop.CHECK_PAYMENT
    return Draft(customer.id, 0, cash, 0, -cash, customer.balancePaise - cash, emptyMap())
}

private fun sale(
    command: Command.Sale,
    customer: Customer?,
): Preview {
    val (lines, cash, pending) = command
    if (lines.isEmpty()) return Stop.CHECK_QUANTITY
    if (cash < 0 || pending < 0) return Stop.CHECK_PAYMENT
    val products = mutableMapOf<String, Product>()
    val remaining = mutableMapOf<String, Long>()
    val quoted = mutableListOf<QuotedLine>()
    var bill = 0L
    for ((item, phrase) in lines) {
        if (item.id.isBlank() || item.pricePaise <= 0) return Stop.CHECK_PRODUCT
        val previous = products.putIfAbsent(item.id, item)
        if (previous != null && previous != item) return Stop.CHECK_PRODUCT
        val units = baseQuantity(phrase, item) ?: return Stop.CHECK_QUANTITY
        val available = remaining[item.id] ?: item.stock
        if (units > available) return Stop.CHECK_STOCK
        remaining[item.id] = available - units
        val line = lineTotal(units, item)
        if (line == 0L) return Stop.CHECK_PAYMENT
        quoted += QuotedLine(item.id, units, item.basis, item.pricePaise, line)
        bill = Math.addExact(bill, line)
    }
    if (cash > bill || pending > bill - cash) return Stop.CHECK_PAYMENT
    val outstanding = bill - cash
    if (outstanding > 0 && customer == null) return Stop.MISSING_CUSTOMER
    return Draft(
        customer?.id,
        bill,
        cash,
        pending,
        outstanding,
        customer?.let { Math.addExact(it.balancePaise, outstanding) },
        remaining.toMap(),
        quoted.toList(),
    )
}

// Round each positive line half-up to one paisa. Intermediate products may exceed Long.
private fun lineTotal(
    units: Long,
    item: Product,
): Long {
    val basis = item.basis.baseUnits
    val numerator = BigInteger.valueOf(units) * BigInteger.valueOf(item.pricePaise)
    val rounded = (numerator + BigInteger.valueOf(basis / 2)) / BigInteger.valueOf(basis)
    requireFitsLong(rounded)
    return rounded.toLong()
}

private fun requireFitsLong(value: BigInteger) {
    if (value.bitLength() > 63) throw ArithmeticException("Amount out of range")
}
