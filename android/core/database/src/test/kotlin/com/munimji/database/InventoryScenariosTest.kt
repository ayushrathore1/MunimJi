package com.munimji.database

import androidx.room.execSQL
import androidx.room.useWriterConnection
import com.munimji.ledger.Stop
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.Parameterized

@RunWith(Parameterized::class)
class InventoryScenariosTest(
    private val row: JSONObject,
) : ShopFixture() {
    companion object {
        @JvmStatic
        @Parameterized.Parameters(name = "{0}")
        fun scenarios() =
            checkNotNull(InventoryScenariosTest::class.java.getResourceAsStream("/edge_cases.jsonl"))
                .bufferedReader(Charsets.UTF_8)
                .useLines { lines ->
                    lines.map(::JSONObject).filter { it.optString("suite") == "stock" }.toList()
                }
    }

    @Test
    fun inventory() =
        runBlocking<Unit> {
            val id = row.getString("id")
            val sku = if (id == "two-cartons") "tel" else "atta"
            val purchase = StockRequest.Purchase("s", listOf(Delivery("atta", "10 kg", 3000)), 10000, "Shyam")
            val alerts = mutableListOf<LowStockAlert>()

            suspend fun sell(kg: Long) {
                val ready = counter.readBack(Request.Sale(listOf(Selection("atta", "$kg kg")), kg * 4000)) as Readback.Ready
                assertEquals(Result.SAVED, counter.confirm(ready.confirmation))
                alerts += store.alertsFor(ready.confirmation.id)
            }
            when (id) {
                "opening-first" -> {
                    db.useWriterConnection { it.execSQL("UPDATE products SET valuePaise=NULL WHERE id='atta'") }
                    val required = Readback.Clarify(Stop.OPENING_COST_REQUIRED, "atta")
                    assertEquals(required, counter.readBack(sale, ramesh))
                    assertEquals(required, counter.readBack(purchase))
                    assertEquals(0, dao.history().size)
                }
                "two-cartons" -> post(purchase.copy(deliveries = listOf(Delivery("tel", "do peti", 8000)), paidPaise = 100000))
                "supplier-partial" -> {
                    post(purchase)
                    post(StockRequest.Pay("s", 5000))
                }
                "retry-delivery" -> {
                    val key = post(purchase)
                    reopen()
                    assertEquals(Result.ALREADY_SAVED, counter.confirm(key))
                }
                "weighted-margin" -> {
                    post(purchase.copy(deliveries = listOf(Delivery("atta", "12 kg", 3000)), paidPaise = 0))
                    sell(4)
                    assertEquals(row.getLong("profit"), dao.grossProfit(0, Long.MAX_VALUE))
                }
                "rearm" -> {
                    sell(7)
                    assertEquals(1, store.lowStock().size)
                    reopen()
                    sell(1)
                    post(purchase.copy(deliveries = listOf(Delivery("atta", "10 kg", 3000)), paidPaise = 0))
                    assertEquals(emptyList<StockLevel>(), store.lowStock())
                    sell(9)
                    assertEquals(row.getInt("alerts"), alerts.size)
                }
                else -> error(id)
            }
            reopen()
            assertEquals(row.getLong("stock"), store.stockBaseUnits(sku))
            assertEquals(row.getLong("stock"), dao.journalStock(sku))
            assertEquals(row.getLong("due"), store.supplierDuePaise("s") ?: 0L)
            assertEquals(row.getInt("entries"), dao.history().size)
            assertEquals(30000L, store.balancePaise("r1"))
            assertEquals(row.getLong("due"), store.supplierHistory("s").sumOf { it.billPaise - it.paidPaise })
        }
}
