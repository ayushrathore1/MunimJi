package com.munimji.ledger

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.Parameterized

@RunWith(Parameterized::class)
class HinglishParserTest(
    private val id: String,
    private val row: JSONObject,
) {
    companion object {
        @JvmStatic
        @Parameterized.Parameters(name = "{0}")
        fun cases(): List<Array<Any>> =
            checkNotNull(HinglishParserTest::class.java.getResourceAsStream("/edge_cases.jsonl"))
                .bufferedReader(Charsets.UTF_8)
                .useLines { lines ->
                    lines
                        .map(::JSONObject)
                        .filter { it.optString("suite") == "nlu" }
                        .map { arrayOf<Any>(it.getString("id"), it) }
                        .toList()
                }
    }

    @Test
    fun parsesIntentAndSlots() {
        val parsed = parseHinglish(row.getString("text"))
        assertEquals(id, row.getString("intent"), parsed.intent.name)
        if (row.has("customer")) assertEquals(id, row.getString("customer"), parsed.customer)
        if (row.has("supplier")) assertEquals(id, row.getString("supplier"), parsed.supplier)
        if (row.has("amountPaise")) assertEquals(id, row.getLong("amountPaise"), parsed.amountPaise)
        if (row.has("cashPaise")) assertEquals(id, row.getLong("cashPaise"), parsed.cashPaise)
        if (row.has("upiPaise")) assertEquals(id, row.getLong("upiPaise"), parsed.upiPaise)
        if (row.has("upiStatus")) assertEquals(id, row.getString("upiStatus"), parsed.upiStatus)
        if (row.has("oldAmountPaise")) assertEquals(id, row.getLong("oldAmountPaise"), parsed.oldAmountPaise)
        if (row.has("newAmountPaise")) assertEquals(id, row.getLong("newAmountPaise"), parsed.newAmountPaise)
        if (row.has("items")) {
            val expected = row.getJSONArray("items")
            assertEquals(id, expected.length(), parsed.items.size)
            for (i in 0 until expected.length()) {
                val e = expected.getJSONObject(i)
                assertEquals(id, e.getString("product"), parsed.items[i].product)
                if (e.has("quantity")) assertEquals(id, e.getString("quantity"), parsed.items[i].quantity)
                if (e.has("ratePaise")) assertEquals(id, e.getLong("ratePaise"), parsed.items[i].ratePaise)
            }
        }
    }
}
