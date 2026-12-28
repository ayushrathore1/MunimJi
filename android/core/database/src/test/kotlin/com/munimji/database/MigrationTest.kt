package com.munimji.database

import androidx.sqlite.driver.bundled.BundledSQLiteDriver
import androidx.sqlite.execSQL
import com.munimji.ledger.Stop
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class MigrationTest {
    @get:Rule val folder = TemporaryFolder()

    @Test
    fun openAnActualVersionOneFile() =
        runBlocking {
            val path = folder.root.resolve("old.db").absolutePath
            val driver = BundledSQLiteDriver()
            val json =
                checkNotNull(javaClass.getResourceAsStream("/com.munimji.database.KhataDatabase/1.json"))
                    .bufferedReader()
                    .use { it.readText() }
            val schema = JSONObject(json).getJSONObject("database")
            driver.open(path).use { db ->
                for (entity in schema.getJSONArray("entities")) {
                    val table = entity as JSONObject
                    db.execSQL(table.getString("createSql").replace("\${TABLE_NAME}", table.getString("tableName")))
                }
                for (query in schema.getJSONArray("setupQueries")) db.execSQL(query.toString())
                db.execSQL("INSERT INTO products VALUES ('atta','KILO',7000,4000,NULL,1)")
                db.execSQL("INSERT INTO customers VALUES ('r1',40000,0,1)")
                db.execSQL("INSERT INTO transactions VALUES ('old','hash','SALE','r1',20000,10000,0,'NA',5000)")
                db.execSQL("INSERT INTO transaction_items VALUES ('old',0,'atta',5000,'KILO',4000,20000)")
                db.execSQL("INSERT INTO stock_movements VALUES ('start','atta',12000),('old','atta',-5000)")
                db.execSQL("INSERT INTO customer_ledger_entries VALUES ('start','r1','OPENING',30000),('old','r1','SALE',10000)")
                db.execSQL("PRAGMA user_version = 1")
            }

            KhataStore(path, driver).use { store ->
                assertEquals(7000L, store.stockBaseUnits("atta"))
                assertEquals(40000L, store.balancePaise("r1"))
                assertEquals(
                    null,
                    store.database
                        .ledger()
                        .item("atta")!!
                        .valuePaise,
                )
                assertEquals(
                    null,
                    store.database
                        .ledger()
                        .lines("old")
                        .single()
                        .costPaise,
                )
                assertEquals(Result.ALREADY_SAVED, store.counter().confirm(Confirmation("old", "hash")))
                val engine = store.counter()
                val sale = Request.Sale(listOf(Selection("atta", "1 kilo")), 4000)
                val opening = StockRequest.Configure("atta", openingRatePaise = 2500, threshold = 5000)
                val missing = Readback.Clarify(Stop.OPENING_COST_REQUIRED, "atta")
                assertEquals(missing, engine.readBack(sale))
                val cancelled = engine.readBack(opening) as Readback.StockReady
                engine.cancel()
                assertEquals(Result.NO_DRAFT, engine.confirm(cancelled.confirmation))
                assertEquals(missing, engine.readBack(sale))
                val ready = engine.readBack(opening) as Readback.StockReady
                assertEquals(
                    17500L,
                    ready.draft.lines
                        .single()
                        .valueAfterPaise,
                )
                assertEquals(Result.SAVED, engine.confirm(ready.confirmation))
                assertEquals(Readback.Clarify(Stop.CHECK_COST), engine.readBack(opening))
                val newBill = engine.readBack(sale) as Readback.Ready
                assertEquals(Result.SAVED, engine.confirm(newBill.confirmation))
            }
            KhataStore(path, driver, EntitlementManager(PlanTier.BUSINESS)).use { reopened ->
                assertEquals(6000L, reopened.stockBaseUnits("atta"))
                assertEquals(40000L, reopened.balancePaise("r1"))
                assertEquals(null, reopened.grossProfitPaise(0, Long.MAX_VALUE))
                assertEquals(1500L, reopened.grossProfitPaise(5001, Long.MAX_VALUE))
            }
        }
}
