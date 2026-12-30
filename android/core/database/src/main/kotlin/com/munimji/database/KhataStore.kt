package com.munimji.database

import androidx.room.Room
import androidx.sqlite.SQLiteDriver
import java.io.Closeable

/** One shop per file. The caller supplies a driver. No default unencrypted database is opened. */
class KhataStore(
    path: String,
    driver: SQLiteDriver,
    private val entitlements: EntitlementManager = EntitlementManager(PlanTier.FREE),
) : Closeable {
    internal val database =
        Room
            .databaseBuilder<KhataDatabase>(path)
            .setDriver(driver)
            .build()

    fun counter(): LedgerEngine = LedgerEngine(database.ledger())

    suspend fun balancePaise(customerId: String): Long? = database.ledger().account(customerId)?.balancePaise

    suspend fun stockBaseUnits(productId: String): Long? = database.ledger().item(productId)?.stock

    suspend fun supplierDuePaise(id: String): Long? = database.ledger().supplier(id)?.duePaise

    suspend fun supplierHistory(id: String): List<SupplierEntry> = database.ledger().supplierHistory(id)

    suspend fun lowStock(): List<StockLevel> =
        database.ledger().lowStock().map {
            StockLevel(it.id, it.stock, checkNotNull(it.threshold))
        }

    /** Surface only after SAVED, never after a confirmation retry. */
    suspend fun alertsFor(txId: String): List<LowStockAlert> = database.ledger().alerts(txId)

    suspend fun grossProfitPaise(
        startInclusive: Long,
        endExclusive: Long,
    ): Long? {
        entitlements.requireReports()
        return database.ledger().grossProfit(startInclusive, endExclusive)
    }

    suspend fun restockSuggestions(
        endExclusive: Long,
        coverDays: Int = 3,
    ): List<Restock> {
        entitlements.requireReports()
        return database.ledger().reorder(endExclusive, coverDays)
    }

    suspend fun dailySummary(
        startInclusive: Long,
        endExclusive: Long,
    ): DailySummary = database.ledger().dailySummary(startInclusive, endExclusive)

    suspend fun auditLogs(): List<AuditLog> = database.ledger().auditLogs()

    suspend fun reverseTransaction(
        txId: String,
        reason: String,
        approvedByOwner: Boolean,
    ): Boolean = database.ledger().reverse(txId, reason, approvedByOwner)

    override fun close() = database.close()
}
