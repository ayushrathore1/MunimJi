package com.munimji.database

import androidx.room.execSQL
import androidx.room.immediateTransaction
import androidx.room.useWriterConnection
import androidx.sqlite.driver.bundled.BundledSQLiteDriver
import com.munimji.ledger.Stop
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.junit.runners.Parameterized

abstract class ShopFixture {
    @get:Rule
    val folder = TemporaryFolder()
    protected lateinit var store: KhataStore
    internal val db get() = store.database
    internal val dao get() = db.ledger()
    protected lateinit var counter: LedgerEngine
    protected val ramesh = listOf("r1")
    protected val sale = Request.Sale(listOf(Selection("atta", "5 kilo")), 10_000)
    protected var now = 0L

    private fun open() {
        store = KhataStore(folder.root.resolve("sample.db").absolutePath, BundledSQLiteDriver())
        counter = LedgerEngine(dao) { now }
    }

    @Before
    fun seed() =
        runBlocking {
            open()
            db.useWriterConnection { writer ->
                writer.immediateTransaction {
                    execSQL("INSERT INTO customers (id,balancePaise,pendingUpiPaise,revision) VALUES ('r1',30000,0,0)")
                    execSQL("INSERT INTO customer_ledger_entries VALUES ('opening','r1','OPENING',30000)")
                    execSQL(
                        "INSERT INTO products (id,basis,stock,pricePaise,packSize,revision,valuePaise,threshold) VALUES ('atta','KILO',12000,4000,NULL,0,24000,5000),('tel','PIECE',27,10000,12,0,216000,3)",
                    )
                    execSQL("INSERT INTO stock_movements VALUES ('opening','atta',12000),('opening','tel',27)")
                }
            }
        }

    @After
    fun close() = store.close()

    protected fun reopen() {
        close()
        open()
    }

    protected suspend fun post(request: StockRequest): Confirmation {
        val ready = counter.readBack(request) as Readback.StockReady
        assertEquals(Result.SAVED, counter.confirm(ready.confirmation))
        return ready.confirmation
    }

    protected suspend fun draft(
        request: Request = sale,
        engine: LedgerEngine = counter,
    ): Confirmation = (engine.readBack(request, ramesh) as Readback.Ready).confirmation

    protected suspend fun checkState(
        rows: Int,
        stock: Long,
        due: Long,
        sales: Long,
        cash: Long,
    ) {
        val receipts = dao.history()
        assertEquals(rows, receipts.size)
        assertEquals(stock, store.stockBaseUnits("atta"))
        assertEquals(stock, dao.journalStock("atta"))
        assertEquals(due, store.balancePaise("r1"))
        assertEquals(due, dao.journalBalance("r1"))
        assertEquals(sales, receipts.sumOf { it.salesPaise })
        assertEquals(cash, receipts.sumOf { it.cashPaise })
    }
}

@RunWith(Parameterized::class)
class PostingTest(
    private val id: String,
    private val example: JSONObject,
) : ShopFixture() {
    companion object {
        @JvmStatic
        @Parameterized.Parameters(name = "{0}")
        fun scenarios(): List<Array<Any>> =
            checkNotNull(PostingTest::class.java.getResourceAsStream("/edge_cases.jsonl"))
                .bufferedReader(Charsets.UTF_8)
                .useLines { lines ->
                    lines
                        .map(::JSONObject)
                        .filter { it.optString("suite") == "posting" }
                        .map { arrayOf<Any>(it.getString("id"), it) }
                        .toList()
                }
    }

    @Test
    fun runActions() =
        runBlocking {
            lateinit var token: Confirmation
            val results = mutableListOf<String>()
            for (action in example.getJSONArray("actions")) {
                when (action) {
                    "sale" -> token = draft()
                    "payment" -> token = draft(Request.Repayment(15_000))
                    "cancel" -> counter.cancel()
                    "expire" -> now += TTL_NANOS
                    "reopen" -> reopen()
                    "confirm" -> results += counter.confirm(token).name
                    "otherSale" -> {
                        val other = store.counter()
                        val bill = other.readBack(sale.copy(cashPaise = 20_000), emptyList()) as Readback.Ready
                        assertEquals(Result.SAVED, other.confirm(bill.confirmation))
                    }
                    "interrupt" -> {
                        // Abort the last update, after the receipt, line, movement and ledger entries.
                        db.useWriterConnection {
                            it.execSQL("CREATE TRIGGER fail BEFORE UPDATE ON customers BEGIN SELECT RAISE(ABORT, 'forced failure'); END")
                        }
                        val error = runCatching { counter.confirm(token) }.exceptionOrNull()
                        assertTrue(error.toString(), error?.message?.contains("forced failure") == true)
                        assertTrue(dao.lines(token.id).isEmpty())
                        results += "ROLLED_BACK"
                    }
                    else -> error("Unknown action $action")
                }
            }
            assertEquals(id, example.getJSONArray("expected").toList(), results)
            checkState(
                example.getInt("rows"),
                example.getLong("stock"),
                example.getLong("due"),
                example.getLong("sales"),
                example.getLong("cash"),
            )
        }
}

class ConfirmationTest : ShopFixture() {
    @Test
    fun readbackCannotWriteOrSurviveRestart() =
        runBlocking {
            val token = draft()
            checkState(0, 12_000, 30_000, 0, 0)
            reopen()
            assertEquals(Result.NO_DRAFT, counter.confirm(token))
            checkState(0, 12_000, 30_000, 0, 0)
        }

    @Test
    fun editedOrMismatchedDraftNeedsNewConfirmation() =
        runBlocking {
            val first = draft()
            val second = draft(sale.copy(cashPaise = 20_000))
            assertEquals(Result.NO_DRAFT, counter.confirm(first))
            assertEquals(Result.NO_DRAFT, counter.confirm(second.copy(contentHash = first.contentHash)))
            assertEquals(Result.SAVED, counter.confirm(second))
            checkState(1, 7_000, 30_000, 20_000, 20_000)
        }

    @Test
    fun sameBillCanBeSoldAgainWithFreshReadback() =
        runBlocking {
            repeat(2) { assertEquals(Result.SAVED, counter.confirm(draft())) }
            checkState(2, 2_000, 50_000, 40_000, 20_000)
        }

    @Test
    fun paymentDoublesAreSerialized() =
        runBlocking {
            val key = draft(Request.Repayment(15_000))
            val answers = coroutineScope { List(8) { async { counter.confirm(key) } }.awaitAll() }
            assertEquals(1, answers.count { it == Result.SAVED })
            assertEquals(7, answers.count { it == Result.ALREADY_SAVED })
            checkState(1, 12_000, 15_000, 0, 15_000)
        }

    @Test
    fun pendingClaimRemainsSeparateAcrossRestart() =
        runBlocking {
            val token = draft(sale.copy(pendingUpiPaise = 6000))
            assertEquals(Result.SAVED, counter.confirm(token))
            reopen()
            assertEquals("PENDING", dao.history().single().upiStatus)
            assertEquals(6000L, dao.account("r1")!!.pendingUpiPaise)
            assertEquals(Readback.Clarify(Stop.CHECK_PAYMENT), counter.readBack(Request.Repayment(35_000), ramesh))
            checkState(1, 7_000, 40_000, 20_000, 10_000)
        }

    @Test
    fun packSaleStoresIndividualLinesAndOneMovementPerProduct() =
        runBlocking {
            val basket =
                Request.Sale(
                    listOf(Selection("tel", "do peti"), Selection("tel", "1 piece"), Selection("atta", "dedh kilo")),
                    256_000,
                )
            val readback = counter.readBack(basket, emptyList()) as Readback.Ready
            val token = readback.confirmation
            assertEquals(Result.SAVED, counter.confirm(token))
            reopen()
            assertEquals(listOf(24L, 1L, 1500L), dao.lines(token.id).map { it.quantityBase })
            assertEquals(listOf(240_000L, 10_000L, 6000L), dao.lines(token.id).map { it.totalPaise })
            assertEquals(2L, dao.journalStock("tel"))
            assertEquals(2L, dao.item("tel")!!.stock)
            checkState(1, 10_500, 30_000, 256_000, 256_000)
        }

    @Test
    fun repaymentNeedsFreshReadbackWhenBalanceChanges() =
        runBlocking {
            val token = draft(Request.Repayment(5_000))
            val other = store.counter()
            val first = draft(Request.Repayment(10_000), other)
            assertEquals(Result.SAVED, other.confirm(first))
            assertEquals(Result.STALE, counter.confirm(token))
            checkState(1, 12_000, 20_000, 0, 10_000)
        }

    @Test
    fun ambiguousCustomerInvalidatesThePreviousDraft() =
        runBlocking {
            val first = draft()
            val result = counter.readBack(sale, listOf("r1", "r2"))
            assertEquals(Readback.Clarify(Stop.AMBIGUOUS_CUSTOMER), result)
            assertEquals(Result.NO_DRAFT, counter.confirm(first))
            checkState(0, 12_000, 30_000, 0, 0)
        }
}
