package com.munimji.database

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.Query
import androidx.room.Transaction
import androidx.room.Update
import com.munimji.ledger.Command
import com.munimji.ledger.Customer
import com.munimji.ledger.Draft
import com.munimji.ledger.Line
import com.munimji.ledger.Product
import com.munimji.ledger.Stop
import com.munimji.ledger.crossedThreshold
import com.munimji.ledger.preview
import com.munimji.ledger.proportional

@Dao
internal abstract class PostingDao {
    @Query("SELECT * FROM products WHERE id = :id")
    abstract suspend fun item(id: String): Item?

    @Query("SELECT * FROM customers WHERE id = :id")
    abstract suspend fun account(id: String): Account?

    @Query("SELECT contentHash FROM transactions WHERE id = :id")
    abstract suspend fun postedHash(id: String): String?

    @Query("SELECT * FROM transactions ORDER BY createdAtMillis, id")
    abstract suspend fun history(): List<Receipt>

    @Query("SELECT * FROM transaction_items WHERE txId = :id ORDER BY position")
    abstract suspend fun lines(id: String): List<SaleLine>

    @Query("SELECT COALESCE(SUM(deltaPaise), 0) FROM customer_ledger_entries WHERE customerId = :id")
    abstract suspend fun journalBalance(id: String): Long

    @Query("SELECT COALESCE(SUM(delta), 0) FROM stock_movements WHERE productId = :id")
    abstract suspend fun journalStock(id: String): Long

    @Query("SELECT * FROM suppliers WHERE id = :id")
    abstract suspend fun supplier(id: String): Supplier?

    @Query("SELECT * FROM supplier_entries WHERE supplierId = :id ORDER BY revision")
    abstract suspend fun supplierHistory(id: String): List<SupplierEntry>

    @Query("SELECT * FROM low_stock_alerts WHERE txId = :id ORDER BY productId")
    abstract suspend fun alerts(id: String): List<LowStockAlert>

    @Query("SELECT * FROM products WHERE threshold IS NOT NULL AND stock <= threshold ORDER BY id")
    abstract suspend fun lowStock(): List<Item>

    @Query("SELECT * FROM audit_logs ORDER BY timestampMillis DESC, id DESC LIMIT 100")
    abstract suspend fun auditLogs(): List<AuditLog>

    @Insert
    abstract suspend fun insertAuditLog(log: AuditLog)

    @Query("SELECT * FROM shop_settings WHERE id = 'default'")
    abstract suspend fun shopSettings(): ShopSettings?

    @Insert
    abstract suspend fun upsertShopSettings(settings: ShopSettings)

    @Query("UPDATE transactions SET reversedBy = :reversalId WHERE id = :originalId AND reversedBy IS NULL")
    protected abstract suspend fun markReversed(
        originalId: String,
        reversalId: String,
    ): Int

    @Query("SELECT * FROM transactions WHERE id = :id")
    abstract suspend fun receipt(id: String): Receipt?

    @Query(
        "SELECT * FROM transactions WHERE createdAtMillis >= :start " +
            "AND createdAtMillis < :end AND reversedBy IS NULL ORDER BY createdAtMillis, id",
    )
    abstract suspend fun activeBetween(
        start: Long,
        end: Long,
    ): List<Receipt>

    @Query("SELECT * FROM products ORDER BY id")
    abstract suspend fun allProducts(): List<Item>

    @Query("SELECT * FROM customers ORDER BY id")
    abstract suspend fun customers(): List<Account>

    @Query("SELECT * FROM suppliers ORDER BY name")
    abstract suspend fun suppliers(): List<Supplier>

    @Query("SELECT * FROM supplier_entries WHERE txId = :tx")
    abstract suspend fun payment(tx: String): SupplierEntry?

    @Query("SELECT * FROM transactions ORDER BY createdAtMillis DESC, id DESC LIMIT 30")
    abstract suspend fun recent(): List<Receipt>

    @Insert
    abstract suspend fun addCustomer(row: Account)

    @Query(
        """
        SELECT i.* FROM transaction_items i JOIN transactions t ON i.txId=t.id
        WHERE t.type='SALE' AND t.reversedBy IS NULL AND t.createdAtMillis >= :start AND t.createdAtMillis < :end
    """,
    )
    protected abstract suspend fun soldLines(
        start: Long,
        end: Long,
    ): List<SaleLine>

    @Insert protected abstract suspend fun insertSupplier(row: Supplier)

    @Update protected abstract suspend fun updateSupplier(row: Supplier): Int

    @Insert protected abstract suspend fun addSupplierEntry(row: SupplierEntry)

    @Insert protected abstract suspend fun addProduct(row: Item)

    @Insert protected abstract suspend fun logSetting(row: StockSetting)

    @Insert protected abstract suspend fun alert(row: LowStockAlert)

    @Insert protected abstract suspend fun insertReceipt(receipt: Receipt)

    @Insert protected abstract suspend fun insertLine(line: SaleLine)

    @Insert protected abstract suspend fun addEntry(entry: AccountEntry)

    @Insert protected abstract suspend fun move(movement: Movement)

    @Update protected abstract suspend fun updateStock(item: Item): Int

    @Update protected abstract suspend fun updateAccount(account: Account): Int

    @Transaction
    open suspend fun quote(
        request: Request,
        customerId: String?,
    ): Readback = calculate(request, customerId)

    private suspend fun calculate(
        request: Request,
        customerId: String?,
    ): Readback {
        val account = customerId?.let { account(it) ?: return Readback.Clarify(Stop.MISSING_CUSTOMER) }
        val products = mutableMapOf<String, Item>()
        val command =
            when (request) {
                is StockRequest -> return if (customerId == null) stockQuote(request) else Readback.Clarify(Stop.CHECK_SUPPLIER)
                is Request.Sale -> {
                    val lines =
                        request.items.map { selection ->
                            val row =
                                products.getOrPut(selection.productId) {
                                    item(selection.productId) ?: return Readback.Clarify(Stop.CHECK_PRODUCT)
                                }
                            if (row.stock > 0L && row.valuePaise == null) return Readback.Clarify(Stop.OPENING_COST_REQUIRED, row.id)
                            Line(Product(row.id, row.basis, row.stock, row.pricePaise, row.packSize), selection.quantity)
                        }
                    Command.Sale(lines, request.cashPaise, request.pendingUpiPaise)
                }
                is Request.Repayment -> {
                    // A cash repayment must not silently settle a pending UPI claim.
                    if (account != null && request.cashPaise > account.balancePaise - account.pendingUpiPaise) {
                        return Readback.Clarify(Stop.CHECK_PAYMENT)
                    }
                    Command.Repayment(request.cashPaise)
                }
            }
        val matches = listOfNotNull(account?.let { Customer(it.id, it.balancePaise) })
        return when (val draft = preview(command, matches)) {
            is Stop -> Readback.Clarify(draft)
            is Draft -> Readback.Ready(Confirmation(newId(), fingerprint(draft, account, products)), draft)
        }
    }

    @Transaction
    open suspend fun post(
        pending: Pending,
        now: () -> Long,
    ): Result {
        val (id, hash) = pending.token
        val posted = postedHash(id)
        if (posted != null) return if (posted == hash) Result.ALREADY_SAVED else Result.STALE
        val fresh = calculate(pending.request, pending.customerId)
        if (now() - pending.issuedNanos !in 0L until TTL_NANOS) return Result.EXPIRED
        val draft =
            when (fresh) {
                is Readback.Clarify -> return Result.STALE
                is Readback.StockReady -> {
                    if (fresh.confirmation.contentHash != hash) return Result.STALE
                    postStock(pending.token, fresh.draft)
                    return Result.SAVED
                }
                is Readback.Ready -> {
                    if (fresh.confirmation.contentHash != hash) return Result.STALE
                    fresh.draft
                }
            }
        val type = if (pending.request is Request.Sale) "SALE" else "PAYMENT"
        insertReceipt(
            Receipt(
                id,
                hash,
                type,
                draft.customerId,
                draft.salesPaise,
                draft.cashPaise,
                draft.pendingUpiPaise,
                if (draft.pendingUpiPaise > 0) "PENDING" else "NA",
                System.currentTimeMillis(),
            ),
        )
        val sold = mutableMapOf<String, Item>()
        val opening = mutableMapOf<String, Item>()
        draft.items.forEachIndexed { index, line ->
            val sku = line.productId
            val product = sold[sku] ?: checkNotNull(item(sku))
            opening.putIfAbsent(sku, product)
            val value = checkNotNull(product.valuePaise)
            val cost = proportional(value, line.quantityBase, product.stock)
            insertLine(SaleLine(id, index, sku, line.quantityBase, line.basis, line.pricePaise, line.totalPaise, cost))
            sold[sku] = product.copy(stock = product.stock - line.quantityBase, valuePaise = value - cost)
        }
        for ((sku, closing) in sold) {
            val product = opening.getValue(sku)
            check(closing.stock == draft.stockAfter[sku])
            move(Movement(id, sku, closing.stock - product.stock))
            check(updateStock(closing.copy(revision = Math.incrementExact(product.revision))) == 1)
            if (crossedThreshold(product.stock, closing.stock, product.threshold)) {
                alert(LowStockAlert(id, sku, closing.stock, checkNotNull(product.threshold)))
            }
        }
        draft.customerId?.let { customerId ->
            val customer = checkNotNull(account(customerId))
            if (draft.salesPaise > 0) addEntry(AccountEntry(id, customerId, "SALE", draft.salesPaise))
            if (draft.cashPaise > 0) addEntry(AccountEntry(id, customerId, "CASH", -draft.cashPaise))
            val updated =
                customer.copy(
                    balancePaise = checkNotNull(draft.balanceAfterPaise),
                    pendingUpiPaise = Math.addExact(customer.pendingUpiPaise, draft.pendingUpiPaise),
                    revision = Math.incrementExact(customer.revision),
                )
            check(updateAccount(updated) == 1)
        }
        insertAuditLog(
            AuditLog(
                id = newId(),
                txId = id,
                actorRole = "OWNER",
                action = type,
                oldJson = null,
                newJson =
                    """{"type":"$type","salesPaise":${draft.salesPaise},""" +
                        """"cashPaise":${draft.cashPaise},"pendingUpiPaise":${draft.pendingUpiPaise}}""",
                approvedByOwner = true,
                timestampMillis = System.currentTimeMillis(),
            ),
        )
        return Result.SAVED
    }

    private suspend fun postStock(
        token: Confirmation,
        draft: StockDraft,
    ) {
        val id = token.id
        // Cash received stays zero. Outgoing money lives only in the supplier journal.
        insertReceipt(Receipt(id, token.contentHash, draft.type, null, 0, 0, 0, "NA", System.currentTimeMillis()))
        draft.supplierId?.let { supplierId ->
            val rev = Math.incrementExact(draft.supplierRevision ?: 0L)
            val vendor = Supplier(supplierId, checkNotNull(draft.supplierName), draft.dueAfterPaise, rev)
            if (draft.supplierRevision == null) insertSupplier(vendor) else check(updateSupplier(vendor) == 1)
            addSupplierEntry(SupplierEntry(id, supplierId, draft.billPaise, draft.paidPaise, draft.dueAfterPaise, rev))
        }
        draft.lines.forEachIndexed { index, line ->
            val (basis, price, pack, threshold) = line.listing
            val updated =
                Item(
                    line.productId,
                    basis,
                    Math.addExact(line.before, line.added),
                    price,
                    pack,
                    Math.incrementExact(line.revision ?: 0L),
                    line.valueAfterPaise,
                    threshold,
                )
            if (line.revision == null) addProduct(updated) else check(updateStock(updated) == 1)
            if (draft.type == "ADJUSTMENT") {
                logSetting(StockSetting(id, line.productId, line.ratePaise, threshold))
            } else {
                move(Movement(id, line.productId, line.added))
                insertLine(SaleLine(id, index, line.productId, line.added, basis, checkNotNull(line.ratePaise), line.linePaise))
            }
        }
    }

    @Transaction
    open suspend fun grossProfit(
        start: Long,
        end: Long,
    ): Long? {
        require(start < end)
        var profit = 0L
        for (line in soldLines(start, end)) {
            val cost = line.costPaise ?: return null
            profit = Math.addExact(profit, Math.subtractExact(line.totalPaise, cost))
        }
        return profit
    }

    @Transaction
    open suspend fun reorder(
        end: Long,
        days: Int,
    ): List<Restock> {
        require(days in 1..365)
        val start = Math.subtractExact(end, 7L * 86_400_000)
        val sold = mutableMapOf<String, Long>()
        for (line in soldLines(start, end)) {
            sold[line.productId] = Math.addExact(sold[line.productId] ?: 0L, line.quantityBase)
        }
        return allProducts().mapNotNull { row ->
            val units = sold[row.id] ?: 0L
            val needed = com.munimji.ledger.reorderQuantity(units, row.stock, row.threshold, days)
            if (needed > 0) Restock(row.id, units, row.stock, needed) else null
        }
    }

    @Transaction
    open suspend fun dailySummary(
        start: Long,
        end: Long,
    ): DailySummary {
        require(start < end)
        var sales = 0L
        var cash = 0L
        var pendingUpi = 0L
        var repayments = 0L
        for (tx in activeBetween(start, end)) {
            when (tx.type) {
                "SALE" -> {
                    sales = Math.addExact(sales, tx.salesPaise)
                    cash = Math.addExact(cash, tx.cashPaise)
                    pendingUpi = Math.addExact(pendingUpi, tx.pendingUpiPaise)
                }
                "PAYMENT" -> {
                    cash = Math.addExact(cash, tx.cashPaise)
                    repayments = Math.addExact(repayments, tx.cashPaise)
                    pendingUpi = Math.addExact(pendingUpi, tx.pendingUpiPaise)
                }
            }
        }
        return DailySummary(sales, cash, repayments, pendingUpi)
    }

    @Transaction
    open suspend fun reverse(
        originalTxId: String,
        reason: String,
        approvedByOwner: Boolean,
    ): Boolean {
        if (!approvedByOwner) return false
        val orig = receipt(originalTxId) ?: return false
        if (orig.reversedBy != null || (orig.type != "SALE" && orig.type != "PAYMENT")) return false
        val reversalId = newId()
        check(markReversed(orig.id, reversalId) == 1)
        val now = System.currentTimeMillis()
        insertReceipt(
            Receipt(
                id = reversalId,
                contentHash = "reversal:${orig.id}",
                type = "REVERSAL",
                customerId = orig.customerId,
                salesPaise = -orig.salesPaise,
                cashPaise = -orig.cashPaise,
                pendingUpiPaise = -orig.pendingUpiPaise,
                upiStatus = "NA",
                createdAtMillis = now,
                actorRole = "OWNER",
                note = reason,
            ),
        )
        for (line in lines(orig.id)) {
            val product = checkNotNull(item(line.productId))
            val restoredValue = product.valuePaise?.let { base -> line.costPaise?.let { c -> Math.addExact(base, c) } ?: base }
            move(Movement(reversalId, line.productId, line.quantityBase))
            check(
                updateStock(
                    product.copy(
                        stock = Math.addExact(product.stock, line.quantityBase),
                        valuePaise = restoredValue,
                        revision = Math.incrementExact(product.revision),
                    ),
                ) == 1,
            )
        }
        orig.customerId?.let { customerId ->
            val customer = checkNotNull(account(customerId))
            var delta = 0L
            if (orig.salesPaise > 0) {
                addEntry(AccountEntry(reversalId, customerId, "SALE_REVERSAL", -orig.salesPaise))
                delta -= orig.salesPaise
            }
            if (orig.cashPaise > 0) {
                addEntry(AccountEntry(reversalId, customerId, "CASH_REVERSAL", orig.cashPaise))
                delta += orig.cashPaise
            }
            check(
                updateAccount(
                    customer.copy(
                        balancePaise = Math.addExact(customer.balancePaise, delta),
                        pendingUpiPaise = Math.subtractExact(customer.pendingUpiPaise, orig.pendingUpiPaise),
                        revision = Math.incrementExact(customer.revision),
                    ),
                ) == 1,
            )
        }
        insertAuditLog(
            AuditLog(
                id = newId(),
                txId = originalTxId,
                actorRole = "OWNER",
                action = "REVERSAL",
                oldJson = """{"type":"${orig.type}","salesPaise":${orig.salesPaise},"cashPaise":${orig.cashPaise}}""",
                newJson = """{"reversalId":"$reversalId","reason":"${reason.replace("\"", "'")}"}""",
                approvedByOwner = true,
                timestampMillis = now,
            ),
        )
        return true
    }
}
