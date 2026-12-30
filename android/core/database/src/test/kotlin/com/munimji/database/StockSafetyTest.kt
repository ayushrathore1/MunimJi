package com.munimji.database

import androidx.room.execSQL
import androidx.room.useWriterConnection
import androidx.sqlite.driver.bundled.BundledSQLiteDriver
import com.munimji.ledger.Stop
import com.munimji.ledger.UnitBasis
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class StockSafetyTest : ShopFixture() {
    private val purchase = StockRequest.Purchase("r1", listOf(Delivery("atta", "2 kilo", 3000)), 2000, "Ramesh Traders")

    @Test
    fun onlyFirstConfirmedOpeningRateApplies() =
        runBlocking {
            db.useWriterConnection { it.execSQL("UPDATE products SET valuePaise=NULL WHERE id='atta'") }
            val opening = StockRequest.Configure("atta", openingRatePaise = 2500)
            val other = store.counter()
            val old = other.readBack(opening.copy(openingRatePaise = 3000)) as Readback.StockReady
            val token = post(opening)
            assertEquals(Result.STALE, other.confirm(old.confirmation))
            reopen()
            assertEquals(Result.ALREADY_SAVED, counter.confirm(token))
            assertEquals(30000L, dao.item("atta")?.valuePaise)
            post(purchase)
            assertEquals(36000L, dao.item("atta")?.valuePaise)
            checkState(2, 14000, 30000, 0, 0)
        }

    @Test
    fun openingValueMustBeAtLeastOnePaisa() =
        runBlocking {
            db.useWriterConnection { it.execSQL("UPDATE products SET stock=1, valuePaise=NULL WHERE id='atta'") }
            val opening = StockRequest.Configure("atta", openingRatePaise = 1)
            assertEquals(Readback.Clarify(Stop.CHECK_COST), counter.readBack(opening))
            assertEquals(null, dao.item("atta")?.valuePaise)
            assertTrue(dao.history().isEmpty())
        }

    @Test
    fun cancelledOrExpiredDeliveryDoesNothing() =
        runBlocking {
            val token = (counter.readBack(purchase) as Readback.StockReady).confirmation
            counter.cancel()
            assertEquals(Result.NO_DRAFT, counter.confirm(token))
            val retry = (counter.readBack(purchase) as Readback.StockReady).confirmation
            now += TTL_NANOS
            assertEquals(Result.EXPIRED, counter.confirm(retry))
            assertEquals(null, store.supplierDuePaise("r1"))
            checkState(0, 12000, 30000, 0, 0)
        }

    @Test
    fun supplierIdCanEqualCustomerIdAndPaymentCannotOverdraw() =
        runBlocking {
            post(purchase)
            assertEquals(4000L, store.supplierDuePaise("r1"))
            assertEquals(Readback.Clarify(Stop.CHECK_PAYMENT), counter.readBack(StockRequest.Pay("r1", 4001)))
            val key = post(StockRequest.Pay("r1", 4000))
            reopen()
            assertEquals(Result.ALREADY_SAVED, counter.confirm(key))
            assertEquals(0L, store.supplierDuePaise("r1"))
            checkState(2, 14000, 30000, 0, 0)
        }

    @Test
    fun stockChangedAfterReadback() =
        runBlocking {
            val token = (counter.readBack(purchase) as Readback.StockReady).confirmation
            val other = store.counter()
            assertEquals(Result.SAVED, other.confirm(draft(engine = other)))
            assertEquals(Result.STALE, counter.confirm(token))
            assertEquals(null, store.supplierDuePaise("r1"))
            checkState(1, 7000, 40000, 20000, 10000)
        }

    @Test
    fun failedSecondItemRollsBackSupplierAndFirstItem() =
        runBlocking {
            val deliveries = purchase.deliveries + Delivery("tel", "1 peti", 7500)
            val pending = counter.readBack(purchase.copy(deliveries = deliveries)) as Readback.StockReady
            db.useWriterConnection {
                it.execSQL("CREATE TRIGGER stop BEFORE UPDATE ON products WHEN NEW.id='tel' BEGIN SELECT RAISE(ABORT,'blocked'); END")
            }
            val failure = runCatching { counter.confirm(pending.confirmation) }.exceptionOrNull()
            assertTrue(failure?.message?.contains("blocked") == true)
            reopen()
            assertEquals(null, store.supplierDuePaise("r1"))
            assertTrue(store.supplierHistory("r1").isEmpty())
            assertTrue(dao.lines(pending.confirmation.id).isEmpty())
            checkState(0, 12000, 30000, 0, 0)
        }

    @Test
    fun newSkuNegativeMarginAndSalesVelocity() =
        runBlocking {
            val sku = Delivery("chai", "do peti", 900, Listing(UnitBasis.PIECE, 800, 6, 1))
            post(purchase.copy(deliveries = listOf(sku)))
            val ready = counter.readBack(Request.Sale(listOf(Selection("chai", "10 piece")), 8000)) as Readback.Ready
            assertEquals(Result.SAVED, counter.confirm(ready.confirmation))
            assertTrue(store.lowStock().isEmpty())
            assertTrue(runCatching { store.grossProfitPaise(0, Long.MAX_VALUE) }.exceptionOrNull() is IllegalStateException)
            assertTrue(runCatching { store.restockSuggestions(1) }.exceptionOrNull() is IllegalStateException)
            val at = dao.history().single { it.type == "SALE" }.createdAtMillis
            post(StockRequest.Purchase("r1", listOf(Delivery("chai", "1 piece", 500)), 0))
            store.close()
            store = KhataStore(folder.root.resolve("sample.db").absolutePath, BundledSQLiteDriver(), EntitlementManager(PlanTier.PRO))
            assertEquals(-1000L, store.grossProfitPaise(at, at + 1))
            assertEquals(0L, store.grossProfitPaise(0, at))
            assertEquals(listOf(Restock("chai", 10, 3, 2)), store.restockSuggestions(at + 1, 3))
            assertTrue(store.restockSuggestions(at + 7 * 86400000L + 1).isEmpty())
        }

    @Test
    fun overflowAndInvalidPacksRequireClarification() =
        runBlocking {
            val bad = purchase.copy(deliveries = listOf(Delivery("atta", "1 peti", 7000)))
            assertEquals(Readback.Clarify(Stop.CHECK_QUANTITY), counter.readBack(bad))
            val huge = purchase.copy(deliveries = listOf(Delivery("atta", "10 kilo", Long.MAX_VALUE)))
            assertEquals(Readback.Clarify(Stop.AMOUNT_TOO_LARGE), counter.readBack(huge))
            assertTrue(dao.history().isEmpty())
        }
}
