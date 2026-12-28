package com.munimji.database

import androidx.room.Database
import androidx.room.Entity
import androidx.room.PrimaryKey
import androidx.room.RoomDatabase
import com.munimji.ledger.UnitBasis

@Entity(tableName = "customers")
internal data class Account(
    @PrimaryKey val id: String,
    val balancePaise: Long,
    val pendingUpiPaise: Long = 0,
    val revision: Long = 0,
)

@Entity(tableName = "products")
internal data class Item(
    @PrimaryKey val id: String,
    val basis: UnitBasis,
    val stock: Long,
    val pricePaise: Long,
    val packSize: Long? = null,
    val revision: Long = 0,
)

@Entity(tableName = "transactions")
internal data class Receipt(
    @PrimaryKey val id: String,
    val contentHash: String,
    val type: String,
    val customerId: String?,
    val salesPaise: Long,
    val cashPaise: Long,
    val pendingUpiPaise: Long,
    val upiStatus: String,
    val createdAtMillis: Long,
)

@Entity(tableName = "transaction_items", primaryKeys = ["txId", "position"])
internal data class SaleLine(
    val txId: String,
    val position: Int,
    val productId: String,
    val quantityBase: Long,
    val basis: UnitBasis,
    val unitPricePaise: Long,
    val totalPaise: Long,
)

// Opening balances are journal entries too, so the materialized state can be checked.
@Entity(tableName = "customer_ledger_entries", primaryKeys = ["ref", "customerId", "kind"])
internal data class AccountEntry(
    val ref: String,
    val customerId: String,
    val kind: String,
    val deltaPaise: Long,
)

@Entity(tableName = "stock_movements", primaryKeys = ["ref", "productId"])
internal data class Movement(
    val ref: String,
    val productId: String,
    val delta: Long,
)

@Database(
    entities = [Account::class, Item::class, Receipt::class, SaleLine::class, AccountEntry::class, Movement::class],
    version = 1,
    exportSchema = true,
)
internal abstract class KhataDatabase : RoomDatabase() {
    abstract fun ledger(): PostingDao
}
