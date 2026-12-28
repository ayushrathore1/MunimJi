package com.munimji.ledger

import java.math.BigInteger

// Keep the whole cost pool in paise. Selling the final unit consumes every residual paisa.
fun proportional(
    value: Long,
    quantity: Long,
    basis: Long,
): Long {
    require(value >= 0 && quantity >= 0 && basis > 0)
    val rounded = (value.toBigInteger() * quantity.toBigInteger() + (basis / 2).toBigInteger()) / basis.toBigInteger()
    if (rounded.bitLength() > 63) throw ArithmeticException("Amount out of range")
    return rounded.toLong()
}

fun crossedThreshold(
    before: Long,
    after: Long,
    threshold: Long?,
) = threshold != null && before > threshold && after <= threshold

// Demand over a rolling seven-day window. Round up to the next base unit.
fun reorderQuantity(
    sold: Long,
    stock: Long,
    threshold: Long?,
    coverDays: Int,
): Long {
    require(sold >= 0 && stock >= 0 && coverDays in 1..365)
    val demand = (sold.toBigInteger() * coverDays.toBigInteger() + BigInteger.valueOf(6)) / BigInteger.valueOf(7)
    if (demand.bitLength() > 63) throw ArithmeticException("Demand out of range")
    return (maxOf(threshold ?: 0L, demand.toLong()) - stock).coerceAtLeast(0L)
}
