package com.munimji.database

import androidx.room.AutoMigration
import androidx.room.ColumnInfo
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
    @ColumnInfo(defaultValue = "''") val name: String = "",
    @ColumnInfo(defaultValue = "''") val aliases: String = "",
    val phone: String? = null,
    val locality: String? = null,
    val nextDueDate: String? = null,
)

@Entity(tableName = "products")
internal data class Item(
    @PrimaryKey val id: String,
    val basis: UnitBasis,
    val stock: Long,
    val pricePaise: Long,
    val packSize: Long? = null,
    val revision: Long = 0,
    val valuePaise: Long? = null,
    val threshold: Long? = null,
    @ColumnInfo(defaultValue = "''") val name: String = "",
    @ColumnInfo(defaultValue = "''") val aliases: String = "",
    @ColumnInfo(defaultValue = "1") val trackStock: Boolean = true,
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
    val reversedBy: String? = null,
    @ColumnInfo(defaultValue = "'OWNER'") val actorRole: String = "OWNER",
    val note: String? = null,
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
    val costPaise: Long? = null,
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

@Entity(tableName = "suppliers")
internal data class Supplier(
    @PrimaryKey val id: String,
    val name: String,
    val duePaise: Long,
    val revision: Long,
    val phone: String? = null,
    @ColumnInfo(defaultValue = "''") val aliases: String = "",
)

@Entity(tableName = "audit_logs")
data class AuditLog(
    @PrimaryKey val id: String,
    val txId: String,
    val actorRole: String,
    val action: String,
    val oldJson: String?,
    val newJson: String?,
    val approvedByOwner: Boolean,
    val timestampMillis: Long,
)

@Entity(tableName = "shop_settings")
data class ShopSettings(
    @PrimaryKey val id: String = "default",
    val name: String,
    val ownerName: String,
    val location: String,
    val language: String = "en",
    val planTier: String = "FREE",
)

@Entity(tableName = "supplier_entries")
data class SupplierEntry(
    @PrimaryKey val txId: String,
    val supplierId: String,
    val billPaise: Long,
    val paidPaise: Long,
    val dueAfterPaise: Long,
    val revision: Long,
)

@Entity(tableName = "stock_settings")
internal data class StockSetting(
    @PrimaryKey val txId: String,
    val productId: String,
    val openingRatePaise: Long?,
    val threshold: Long?,
)

@Entity(tableName = "low_stock_alerts", primaryKeys = ["txId", "productId"])
data class LowStockAlert(
    val txId: String,
    val productId: String,
    val remaining: Long,
    val threshold: Long,
)

@Database(
    entities = [
        Account::class,
        Item::class,
        Receipt::class,
        SaleLine::class,
        AccountEntry::class,
        Movement::class,
        Supplier::class,
        SupplierEntry::class,
        StockSetting::class,
        LowStockAlert::class,
        AuditLog::class,
        ShopSettings::class,
    ],
    version = 3,
    autoMigrations = [
        AutoMigration(from = 1, to = 2),
        AutoMigration(from = 2, to = 3),
    ],
    exportSchema = true,
)
internal abstract class KhataDatabase : RoomDatabase() {
    abstract fun ledger(): PostingDao
}
