package com.munimji.ledger

import org.junit.Assert.assertEquals
import org.junit.Test

class StockMathTest {
    @Test
    fun preserveEveryPaisaAcrossPartialSales() {
        var value = 101L
        val costs =
            (3L downTo 1L).map { remaining ->
                proportional(value, 1, remaining).also { value -= it }
            }
        assertEquals(listOf(34L, 34L, 33L), costs)
        assertEquals(0L, value)
        assertEquals(Long.MAX_VALUE, proportional(Long.MAX_VALUE, 1000, 1000))
    }

    @Test(expected = ArithmeticException::class)
    fun refuseOverflow() {
        proportional(Long.MAX_VALUE, 2, 1)
    }

    @Test
    fun roundUpDemandThenOrderOnlyTheShortfall() {
        assertEquals(1L, reorderQuantity(8, 3, 0, 3))
        assertEquals(0L, reorderQuantity(0, 10, 5, 3))
        assertEquals(3L, reorderQuantity(0, 2, 5, 3))
    }

    @Test
    fun alertOnlyOnDownwardCrossing() {
        assertEquals(true, crossedThreshold(6, 5, 5))
        assertEquals(false, crossedThreshold(5, 4, 5))
        assertEquals(false, crossedThreshold(4, 6, 5))
        assertEquals(false, crossedThreshold(6, 0, null))
    }
}
