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
import com.munimji.ledger.preview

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
                is Request.Sale -> {
                    val lines =
                        request.items.map { selection ->
                            val row =
                                products.getOrPut(selection.productId) {
                                    item(selection.productId) ?: return Readback.Clarify(Stop.CHECK_PRODUCT)
                                }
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
        val fresh = calculate(pending.request, pending.customerId) as? Readback.Ready ?: return Result.STALE
        if (fresh.confirmation.contentHash != hash) return Result.STALE
        if (now() - pending.issuedNanos !in 0L until TTL_NANOS) return Result.EXPIRED
        val draft = fresh.draft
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
        draft.items.forEachIndexed { index, line ->
            insertLine(SaleLine(id, index, line.productId, line.quantityBase, line.basis, line.pricePaise, line.totalPaise))
        }
        for ((productId, stock) in draft.stockAfter) {
            val product = checkNotNull(item(productId))
            move(Movement(id, productId, stock - product.stock))
            check(updateStock(product.copy(stock = stock, revision = Math.incrementExact(product.revision))) == 1)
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
        return Result.SAVED
    }
}
