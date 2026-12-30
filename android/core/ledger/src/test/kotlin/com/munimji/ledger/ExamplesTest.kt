package com.munimji.ledger

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.Parameterized

internal val atta = Product("atta", UnitBasis.KILO, 12_000, 4_000)
internal val tel = Product("tel", UnitBasis.PIECE, 27, 10_000, packSize = 12)
internal val ramesh = Customer("r1", 30_000)

@RunWith(Parameterized::class)
class ExamplesTest(
    private val id: String,
    private val example: JSONObject,
) {
    companion object {
        @JvmStatic
        @Parameterized.Parameters(name = "{0}")
        fun examples(): List<Array<Any>> =
            checkNotNull(ExamplesTest::class.java.getResourceAsStream("/edge_cases.jsonl"))
                .bufferedReader(Charsets.UTF_8)
                .useLines { lines ->
                    lines
                        .map(::JSONObject)
                        .filter { it.optString("suite", "preview") == "preview" }
                        .map { row ->
                            arrayOf<Any>(row.getString("id"), row)
                        }.toList()
                }
    }

    @Test
    fun checkPreview() {
        val matches = List(example.optInt("matches", 1)) { Customer("r$it", 30_000) }
        val cash = example.getLong("cash")
        val pending = example.optLong("upi", 0)
        val products = listOf(atta, tel).associateBy { it.id }
        val items = example.optJSONObject("items") ?: JSONObject()
        val command =
            when {
                example.optBoolean("cancelled") -> Command.Cancel
                example.optBoolean("payment") -> Command.Repayment(cash)
                else ->
                    Command.Sale(
                        items.keySet().map { Line(products.getValue(it), items.getString(it)) },
                        cash,
                        pending,
                    )
            }
        val result = preview(command, matches)
        if (example.has("stop")) {
            assertEquals(id, example.getString("stop"), (result as Stop).name)
            return
        }
        val expected = example.getJSONObject("expect")
        val stock = expected.getJSONObject("stock")
        val draft = result as Draft
        assertEquals(id, expected.getLong("sale"), draft.salesPaise)
        assertEquals(id, expected.getLong("debt"), draft.balanceChangePaise)
        assertEquals(id, 30_000L + expected.getLong("debt"), draft.balanceAfterPaise)
        assertEquals(id, cash, draft.cashPaise)
        assertEquals(id, pending, draft.pendingUpiPaise)
        assertEquals(id, stock.keySet().associateWith { stock.getLong(it) }, draft.stockAfter)
    }
}
