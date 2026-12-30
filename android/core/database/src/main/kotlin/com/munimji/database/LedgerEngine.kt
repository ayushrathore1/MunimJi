package com.munimji.database

import com.munimji.ledger.Draft
import com.munimji.ledger.Stop
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.security.MessageDigest
import java.util.UUID

data class Selection(
    val productId: String,
    val quantity: String,
)

sealed interface Request {
    data class Sale(
        val items: List<Selection>,
        val cashPaise: Long,
        val pendingUpiPaise: Long = 0,
    ) : Request

    data class Repayment(
        val cashPaise: Long,
    ) : Request
}

data class Confirmation(
    val id: String,
    val contentHash: String,
)

sealed interface Readback {
    data class Ready(
        val confirmation: Confirmation,
        val draft: Draft,
    ) : Readback

    data class StockReady(
        val confirmation: Confirmation,
        val draft: StockDraft,
    ) : Readback

    data class Clarify(
        val reason: Stop,
        val productId: String? = null,
    ) : Readback
}

enum class Result { SAVED, ALREADY_SAVED, EXPIRED, NO_DRAFT, STALE }

internal data class Pending(
    val token: Confirmation,
    val request: Request,
    val customerId: String?,
    val issuedNanos: Long,
)

// Keep the draft in one counter session. Only confirmed IDs survive a process restart.
class LedgerEngine internal constructor(
    private val dao: PostingDao,
    private val elapsedNanos: () -> Long = System::nanoTime,
) {
    private val mutex = Mutex()
    private var active: Pending? = null

    suspend fun readBack(
        request: Request,
        customerMatches: List<String> = emptyList(),
    ): Readback =
        mutex.withLock {
            active = null
            if (customerMatches.size > 1) return@withLock Readback.Clarify(Stop.AMBIGUOUS_CUSTOMER)
            val id = customerMatches.singleOrNull()
            val frozen =
                when (request) {
                    is Request.Sale -> request.copy(items = request.items.toList())
                    is StockRequest.Purchase -> request.copy(deliveries = request.deliveries.toList())
                    is Request.Repayment, is StockRequest.Pay, is StockRequest.Configure -> request
                }
            val readback = dao.quote(frozen, id)
            val token =
                when (readback) {
                    is Readback.Ready -> readback.confirmation
                    is Readback.StockReady -> readback.confirmation
                    is Readback.Clarify -> return@withLock readback
                }
            active = Pending(token, frozen, id, elapsedNanos())
            readback
        }

    suspend fun cancel() = mutex.withLock { active = null }

    suspend fun confirm(token: Confirmation): Result =
        mutex.withLock {
            val pending = active
            if (pending == null || pending.token != token) {
                return@withLock if (dao.postedHash(token.id) == token.contentHash) Result.ALREADY_SAVED else Result.NO_DRAFT
            }
            val result = dao.post(pending, elapsedNanos)
            active = null
            result
        }
}

internal const val TTL_NANOS = 30_000_000_000L

internal fun newId(): String {
    val random = UUID.randomUUID()
    val high = (System.currentTimeMillis() shl 16) or 0x7000L or (random.mostSignificantBits and 0xfffL)
    return UUID(high, random.leastSignificantBits).toString()
}

// Length-prefixed values bind confirmation to the exact readback and the versions it used.
internal fun fingerprint(
    draft: Draft,
    customer: Account?,
    products: Map<String, Item>,
): String {
    val bytes = ByteArrayOutputStream()
    DataOutputStream(bytes).use { out ->
        out.writeUTF(customer?.id.orEmpty())
        out.writeLong(customer?.revision ?: 0)
        out.writeLong(customer?.balancePaise ?: 0)
        out.writeLong(customer?.pendingUpiPaise ?: 0)
        out.writeLong(draft.salesPaise)
        out.writeLong(draft.cashPaise)
        out.writeLong(draft.pendingUpiPaise)
        for (line in draft.items) {
            val product = products.getValue(line.productId)
            out.writeUTF(product.id)
            out.writeLong(product.revision)
            out.writeLong(product.stock)
            out.writeLong(product.valuePaise ?: -1L)
            out.writeLong(product.threshold ?: -1L)
            out.writeUTF(line.basis.name)
            out.writeLong(line.quantityBase)
            out.writeLong(line.pricePaise)
            out.writeLong(line.totalPaise)
        }
    }
    return digestOf(bytes)
}

internal fun digestOf(bytes: ByteArrayOutputStream): String {
    val digest = MessageDigest.getInstance("SHA-256").digest(bytes.toByteArray())
    return digest.joinToString("") { (it.toInt() and 255).toString(16).padStart(2, '0') }
}
