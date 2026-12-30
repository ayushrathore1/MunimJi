package com.munimji.database

import androidx.sqlite.driver.bundled.BundledSQLiteDriver
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ReversalAuditTest : ShopFixture() {
    @Test
    fun saleAndRepaymentAuditLogsAndDailySummaryNeverDoubleCount() =
        runBlocking {
            val saleToken = draft(sale.copy(pendingUpiPaise = 4000))
            assertEquals(Result.SAVED, counter.confirm(saleToken))
            val repayToken = draft(Request.Repayment(5000))
            assertEquals(Result.SAVED, counter.confirm(repayToken))

            val summary = store.dailySummary(0, Long.MAX_VALUE)
            // Sale = 20000, cash = 10000 (sale) + 5000 (repayment) = 15000, repayments = 5000, pending UPI = 4000
            assertEquals(DailySummary(20000, 15000, 5000, 4000), summary)
            assertEquals(2, store.auditLogs().size)
            assertEquals(setOf("SALE", "PAYMENT"), store.auditLogs().map { it.action }.toSet())

            // Reversing repayment restores balance & cash without touching stock or sales revenue
            assertTrue(store.reverseTransaction(repayToken.id, "Mistake", approvedByOwner = true))
            assertEquals(DailySummary(20000, 10000, 0, 4000), store.dailySummary(0, Long.MAX_VALUE))
            assertEquals(7000L, store.stockBaseUnits("atta"))
            assertEquals(40000L, store.balancePaise("r1"))
            assertEquals(4000L, dao.account("r1")!!.pendingUpiPaise)

            // Reversing sale restores stock, value pool, balance, pending UPI & clears summary
            assertTrue(store.reverseTransaction(saleToken.id, "Customer returned", approvedByOwner = true))
            assertEquals(DailySummary(0, 0, 0, 0), store.dailySummary(0, Long.MAX_VALUE))
            assertEquals(12000L, store.stockBaseUnits("atta"))
            assertEquals(24000L, dao.item("atta")!!.valuePaise)
            assertEquals(30000L, store.balancePaise("r1"))
            assertEquals(0L, dao.account("r1")!!.pendingUpiPaise)
            assertEquals(30000L, dao.journalBalance("r1"))
            assertEquals(12000L, dao.journalStock("atta"))
            assertEquals(4, store.auditLogs().size)
        }

    @Test
    fun concurrentDoubleConfirmationCreatesSingleAuditAndPosting() =
        runBlocking {
            val token = draft()
            val results = coroutineScope { List(6) { async { counter.confirm(token) } }.awaitAll() }
            assertEquals(1, results.count { it == Result.SAVED })
            assertEquals(5, results.count { it == Result.ALREADY_SAVED })
            assertEquals(1, store.auditLogs().size)
            assertFalse(store.reverseTransaction(token.id, "No owner", approvedByOwner = false))
            assertEquals(1, store.auditLogs().size)
        }

    @Test
    fun pendingUpiNeverBecomesVerifiedByRepayment() =
        runBlocking {
            val saleToken = draft(sale.copy(pendingUpiPaise = 6000))
            assertEquals(Result.SAVED, counter.confirm(saleToken))
            // Customer owes 40000 total, 6000 is pending UPI -> max cash repayment is 34000
            assertEquals(Readback.Clarify(com.munimji.ledger.Stop.CHECK_PAYMENT), counter.readBack(Request.Repayment(34001), ramesh))
            assertEquals("PENDING", dao.receipt(saleToken.id)!!.upiStatus)
            assertEquals(6000L, dao.account("r1")!!.pendingUpiPaise)
        }

    @Test
    fun profitExcludesReversedSales() =
        runBlocking {
            val businessStore =
                KhataStore(
                    folder.root.resolve("sample.db").absolutePath,
                    BundledSQLiteDriver(),
                    EntitlementManager(PlanTier.BUSINESS),
                )
            try {
                val c = businessStore.counter()
                val token = (c.readBack(sale, ramesh) as Readback.Ready).confirmation
                assertEquals(Result.SAVED, c.confirm(token))
                // 5 kg sold at 40/kg = 20000; cost = 5/12 * 24000 = 10000; profit = 10000
                assertEquals(10000L, businessStore.grossProfitPaise(0, Long.MAX_VALUE))
                assertTrue(businessStore.reverseTransaction(token.id, "Cancel", approvedByOwner = true))
                // Reversed sale must not count toward gross profit
                assertEquals(0L, businessStore.grossProfitPaise(0, Long.MAX_VALUE))
            } finally {
                businessStore.close()
            }
        }
}
