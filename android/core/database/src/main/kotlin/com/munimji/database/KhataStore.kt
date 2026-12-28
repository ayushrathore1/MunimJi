package com.munimji.database

import androidx.room.Room
import androidx.sqlite.SQLiteDriver
import java.io.Closeable

/** One shop per file. The caller supplies a driver. No default unencrypted database is opened. */
class KhataStore(
    path: String,
    driver: SQLiteDriver,
) : Closeable {
    internal val database =
        Room
            .databaseBuilder<KhataDatabase>(path)
            .setDriver(driver)
            .build()

    fun counter(): LedgerEngine = LedgerEngine(database.ledger())

    suspend fun balancePaise(customerId: String): Long? = database.ledger().account(customerId)?.balancePaise

    suspend fun stockBaseUnits(productId: String): Long? = database.ledger().item(productId)?.stock

    override fun close() = database.close()
}
