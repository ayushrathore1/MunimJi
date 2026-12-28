package com.munimji.database

enum class PlanTier { FREE, PRO, BUSINESS }

class EntitlementManager(
    private val tier: PlanTier,
) {
    internal fun requireReports() {
        check(tier == PlanTier.PRO || tier == PlanTier.BUSINESS) { "Reports require Pro or Business" }
    }
}

data class Restock(
    val productId: String,
    val soldLastWeek: Long,
    val remaining: Long,
    val orderBaseUnits: Long,
)

data class StockLevel(
    val productId: String,
    val remaining: Long,
    val threshold: Long,
)
