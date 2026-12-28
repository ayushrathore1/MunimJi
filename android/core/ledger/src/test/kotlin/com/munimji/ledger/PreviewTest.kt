package com.munimji.ledger

import org.junit.Assert.assertEquals
import org.junit.Test

class PreviewTest {
    private val sale = Command.Sale(listOf(Line(atta, "5 kilo")), 10_000)
    private val customers = listOf(ramesh)

    @Test
    fun counterExample() {
        val first = preview(sale, customers) as Draft
        assertEquals(
            Draft(
                "r1",
                20_000,
                10_000,
                0,
                10_000,
                40_000,
                mapOf("atta" to 7_000L),
                listOf(QuotedLine("atta", 5_000, UnitBasis.KILO, 4_000, 20_000)),
            ),
            first,
        )
        val updated = ramesh.copy(balancePaise = checkNotNull(first.balanceAfterPaise))
        val second = preview(Command.Repayment(15_000), listOf(updated)) as Draft
        assertEquals(25_000L, second.balanceAfterPaise)
        assertEquals(20_000L, first.salesPaise + second.salesPaise)
        assertEquals(25_000L, first.cashPaise + second.cashPaise)
        assertEquals(0L, second.newCreditPaise)
        assertEquals(emptyMap<String, Long>(), second.stockAfter)
        assertEquals(first, preview(sale, customers))
        assertEquals(30_000L, ramesh.balancePaise)
        assertEquals(12_000L, atta.stock)
    }

    @Test
    fun pendingIsStillOwed() {
        val draft = preview(sale.copy(upiClaimPaise = 6_000), customers) as Draft
        assertEquals(4_000L, draft.newCreditPaise)
        assertEquals(6_000L, draft.pendingUpiPaise)
        assertEquals(40_000L, draft.balanceAfterPaise)
        assertEquals(10_000L, draft.cashPaise)
    }

    @Test
    fun rejectInvalidPayments() {
        for (paid in listOf(-1L, 20_001L, Long.MAX_VALUE)) {
            assertEquals(Stop.CHECK_PAYMENT, preview(sale.copy(cashPaise = paid), customers))
        }
        for (claim in listOf(-1L, 10_001L, Long.MAX_VALUE)) {
            assertEquals(Stop.CHECK_PAYMENT, preview(sale.copy(upiClaimPaise = claim), customers))
        }
        for (amount in listOf(0L, -1L, 30_001L)) {
            assertEquals(Stop.CHECK_PAYMENT, preview(Command.Repayment(amount), customers))
        }
    }

    @Test
    fun doNotMislabelExistingAdvanceAsNewCredit() {
        val advance = listOf(ramesh.copy(balancePaise = -5000))
        assertEquals(Stop.REVIEW_ADVANCE, preview(sale, advance))
    }

    @Test
    fun anonymousCashSale() {
        val draft = preview(sale.copy(cashPaise = 20_000), emptyList()) as Draft
        assertEquals(null, draft.balanceAfterPaise)
        assertEquals(Stop.MISSING_CUSTOMER, preview(sale, emptyList()))
    }

    @Test
    fun roundHalfUpPerLineAndAccumulateRepeatedProducts() {
        val halfPaisaTie = Line(atta.copy(pricePaise = 1_500), "1 gram")
        val result = preview(Command.Sale(listOf(halfPaisaTie, halfPaisaTie), 4), emptyList()) as Draft
        assertEquals(4L, result.salesPaise)
        assertEquals(11_998L, result.stockAfter["atta"])
    }

    @Test
    fun conflictingCatalogOrInsufficientStockBlocksWholeBasket() {
        val extra = Line(atta, "8 kg")
        assertEquals(Stop.CHECK_STOCK, preview(sale.copy(lines = sale.lines + extra), customers))
        val conflict = Line(atta.copy(pricePaise = 5_000), "1 kg")
        assertEquals(Stop.CHECK_PRODUCT, preview(sale.copy(lines = sale.lines + conflict), customers))
    }

    @Test
    fun unitAndPackValidation() {
        for (phrase in listOf("paav piece", "1 kilo", "0 piece", "1 piece cancel", "1 peti")) {
            val line = Line(tel.copy(packSize = null), phrase)
            assertEquals(Stop.CHECK_QUANTITY, preview(Command.Sale(listOf(line), 0), customers))
        }
        val oil = Product("loose", UnitBasis.LITRE, 500, 12_345)
        val result = preview(Command.Sale(listOf(Line(oil, "adha litre")), 0), customers) as Draft
        assertEquals(6_173L, result.salesPaise)
    }

    @Test
    fun overflowNeverWrapsBalancesOrTotals() {
        assertEquals(Stop.AMOUNT_TOO_LARGE, preview(sale, listOf(Customer("x", Long.MAX_VALUE))))
        val expensive = Line(tel.copy(pricePaise = Long.MAX_VALUE), "2 piece")
        assertEquals(Stop.AMOUNT_TOO_LARGE, preview(Command.Sale(listOf(expensive), 0), customers))
    }

    @Test
    fun allCashSplitsConserveTheBill() {
        for (paid in 0L..20_000L) {
            val draft = preview(sale.copy(cashPaise = paid), customers) as Draft
            assertEquals(20_000L, draft.salesPaise)
            assertEquals(draft.salesPaise, draft.cashPaise + draft.newCreditPaise)
            assertEquals(50_000L - paid, draft.balanceAfterPaise)
        }
    }
}
