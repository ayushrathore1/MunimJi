package com.munimji.database

import com.munimji.ledger.Product
import com.munimji.ledger.Stop
import com.munimji.ledger.UnitBasis
import com.munimji.ledger.baseQuantity
import com.munimji.ledger.proportional
import java.io.ByteArrayOutputStream
import java.io.DataOutputStream

// Price basis is kg, litre or individual piece, including when quantity is in cartons.
data class Listing(
    val basis: UnitBasis,
    val sellPaise: Long,
    val packSize: Long? = null,
    val threshold: Long? = null,
)

data class Delivery(
    val productId: String,
    val quantity: String,
    val ratePaise: Long,
    val newListing: Listing? = null,
)

sealed interface StockRequest : Request {
    data class Purchase(
        val supplierId: String,
        val deliveries: List<Delivery>,
        val paidPaise: Long,
        val newSupplierName: String? = null,
    ) : StockRequest

    data class Pay(
        val supplierId: String,
        val paidPaise: Long,
    ) : StockRequest

    // Only assign an opening rate once. Later purchases update the weighted cost pool.
    data class Configure(
        val productId: String,
        val openingRatePaise: Long? = null,
        val threshold: Long? = null,
    ) : StockRequest
}

data class StockLine(
    val productId: String,
    val listing: Listing,
    val before: Long,
    val added: Long,
    val ratePaise: Long?,
    val linePaise: Long,
    val valueAfterPaise: Long,
    val revision: Long?,
)

data class StockDraft(
    val type: String,
    val lines: List<StockLine>,
    val supplierId: String? = null,
    val supplierName: String? = null,
    val supplierRevision: Long? = null,
    val billPaise: Long = 0,
    val paidPaise: Long = 0,
    val dueAfterPaise: Long = 0,
)

internal fun StockDraft.readback(): Readback.StockReady {
    val buffer = ByteArrayOutputStream()
    DataOutputStream(buffer).use { out ->
        out.writeUTF(type)
        out.writeUTF(supplierId.orEmpty())
        out.writeUTF(supplierName.orEmpty())
        out.writeLong(supplierRevision ?: -1)
        out.writeLong(billPaise)
        out.writeLong(paidPaise)
        out.writeLong(dueAfterPaise)
        for (line in lines) {
            out.writeUTF(line.productId)
            out.writeUTF(line.listing.basis.name)
            out.writeLong(line.listing.sellPaise)
            out.writeLong(line.listing.packSize ?: -1)
            out.writeLong(line.listing.threshold ?: -1)
            out.writeLong(line.before)
            out.writeLong(line.added)
            out.writeLong(line.ratePaise ?: -1)
            out.writeLong(line.linePaise)
            out.writeLong(line.valueAfterPaise)
            out.writeLong(line.revision ?: -1)
        }
    }
    return Readback.StockReady(Confirmation(newId(), digestOf(buffer)), this)
}

private fun Item.listing() = Listing(basis, pricePaise, packSize, threshold)

private suspend fun PostingDao.configure(request: StockRequest.Configure): Readback {
    val item = item(request.productId) ?: return Readback.Clarify(Stop.CHECK_PRODUCT)
    val opening = request.openingRatePaise
    if (request.threshold != null && request.threshold < 0) return Readback.Clarify(Stop.CHECK_THRESHOLD)
    if (opening == null && request.threshold == null) return Readback.Clarify(Stop.CHECK_THRESHOLD)
    val value =
        when {
            opening != null -> {
                if (opening <= 0 || item.valuePaise != null || item.stock <= 0) return Readback.Clarify(Stop.CHECK_COST)
                val total = proportional(opening, item.stock, item.basis.baseUnits)
                if (total == 0L) return Readback.Clarify(Stop.CHECK_COST)
                total
            }
            item.stock == 0L -> 0L
            else -> item.valuePaise ?: return Readback.Clarify(Stop.OPENING_COST_REQUIRED, item.id)
        }
    val listing = item.listing().copy(threshold = request.threshold ?: item.threshold)
    val line = StockLine(item.id, listing, item.stock, 0, opening, 0, value, item.revision)
    return StockDraft("ADJUSTMENT", listOf(line)).readback()
}

internal suspend fun PostingDao.stockQuote(request: StockRequest): Readback {
    try {
        return when (request) {
            is StockRequest.Configure -> configure(request)
            is StockRequest.Pay -> {
                val vendor = supplier(request.supplierId) ?: return Readback.Clarify(Stop.CHECK_SUPPLIER)
                if (request.paidPaise !in 1..vendor.duePaise) return Readback.Clarify(Stop.CHECK_PAYMENT)
                StockDraft(
                    "SUPPLIER_PAY",
                    emptyList(),
                    vendor.id,
                    vendor.name,
                    vendor.revision,
                    paidPaise = request.paidPaise,
                    dueAfterPaise = vendor.duePaise - request.paidPaise,
                ).readback()
            }
            is StockRequest.Purchase -> purchase(request)
        }
    } catch (_: ArithmeticException) {
        return Readback.Clarify(Stop.AMOUNT_TOO_LARGE)
    }
}

private suspend fun PostingDao.purchase(request: StockRequest.Purchase): Readback {
    val (id, deliveries, paid, newName) = request
    val vendor = supplier(id)
    val name = vendor?.name ?: newName?.trim()
    if (id.isBlank() || id.length > 128 || name.isNullOrBlank() || name.length > 128 || (vendor != null && newName != null)) {
        return Readback.Clarify(Stop.CHECK_SUPPLIER)
    }
    if (deliveries.isEmpty()) return Readback.Clarify(Stop.CHECK_QUANTITY)
    var total = 0L
    val seen = mutableSetOf<String>()
    val lines =
        deliveries.map { delivery ->
            val (sku, phrase, rate, fresh) = delivery
            val row = item(sku)
            if (sku.isBlank() || sku.length > 128 || !seen.add(sku) || (row != null && fresh != null)) {
                return Readback.Clarify(Stop.CHECK_PRODUCT)
            }
            val listing = row?.listing() ?: fresh ?: return Readback.Clarify(Stop.CHECK_PRODUCT)
            val (basis, price, pack, threshold) = listing
            if (price <= 0 || (pack != null && (pack <= 0 || basis != UnitBasis.PIECE))) return Readback.Clarify(Stop.CHECK_PRODUCT)
            if (threshold != null && threshold < 0) return Readback.Clarify(Stop.CHECK_THRESHOLD)
            val before = row?.stock ?: 0L
            if (before > 0 && row?.valuePaise == null) return Readback.Clarify(Stop.OPENING_COST_REQUIRED, sku)
            if (rate <= 0) return Readback.Clarify(Stop.CHECK_COST)
            val added = baseQuantity(phrase, Product(sku, basis, before, price, pack)) ?: return Readback.Clarify(Stop.CHECK_QUANTITY)
            Math.addExact(before, added)
            val cost = proportional(rate, added, basis.baseUnits)
            if (cost == 0L) return Readback.Clarify(Stop.CHECK_COST)
            total = Math.addExact(total, cost)
            StockLine(sku, listing, before, added, rate, cost, Math.addExact(row?.valuePaise ?: 0, cost), row?.revision)
        }
    if (paid !in 0..total) return Readback.Clarify(Stop.CHECK_PAYMENT)
    val due = Math.addExact(vendor?.duePaise ?: 0, total - paid)
    return StockDraft("PURCHASE", lines, id, name, vendor?.revision, total, paid, due).readback()
}
