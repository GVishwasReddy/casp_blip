package com.clasp.dot.device

import com.juul.kable.Peripheral
import com.juul.kable.Scanner
import com.juul.kable.State
import com.juul.kable.WriteType
import com.juul.kable.characteristicOf
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.flow.transformWhile
import kotlin.uuid.ExperimentalUuidApi
import kotlin.uuid.Uuid

/**
 * Dot over Bluetooth. The device has no Bluetooth service of its own yet, so this uses the common "serial port" service
 * (Nordic UART) to carry the link's lines. If the device ends up with other ids, these three are all there is to change.
 */
@OptIn(ExperimentalUuidApi::class)
object DotService {
    val service = Uuid.parse("6e400001-b5a3-f393-e0a9-e50e24dcca9e")
    val toDot = characteristicOf(service, Uuid.parse("6e400002-b5a3-f393-e0a9-e50e24dcca9e"))
    val fromDot = characteristicOf(service, Uuid.parse("6e400003-b5a3-f393-e0a9-e50e24dcca9e"))
}

class Found(val id: String, val name: String, val signal: Int, val transport: Transport)

@OptIn(ExperimentalUuidApi::class)
fun searchBluetooth(): Flow<Found> = Scanner { filters { match { services = listOf(DotService.service) } } }
    .advertisements.map { Found(it.identifier.toString(), it.name ?: "CLASP Dot", it.rssi, BleTransport(it.identifier.toString(), it.name ?: "CLASP Dot")) }

/** Looks for the Dot with this [id] and connects, so it also works after a restart or when Dot comes back in range. */
@OptIn(ExperimentalUuidApi::class)
class BleTransport(val id: String, override val name: String) : Transport {
    override val ackMs = 600L
    override suspend fun open(): Pipe {
        val p = Peripheral(Scanner { filters { match { services = listOf(DotService.service) } } }.advertisements.first { it.identifier.toString() == id })
        try { p.connect() } catch (e: Throwable) { p.close(); throw e }
        return object : Pipe {
            private val gone = flow<ByteArray?> { p.state.first { it is State.Disconnected }; emit(null) }
            override val incoming: Flow<ByteArray> = merge(p.observe(DotService.fromDot), gone).transformWhile { if (it != null) emit(it); it != null }
            override suspend fun write(bytes: ByteArray) {
                val size = p.maximumWriteValueLengthForType(WriteType.WithoutResponse).coerceAtLeast(20)
                for (i in bytes.indices step size) p.write(DotService.toDot, bytes.copyOfRange(i, minOf(i + size, bytes.size)), WriteType.WithoutResponse)
            }
            override suspend fun close() {
                try { p.disconnect() } catch (e: CancellationException) { throw e } catch (_: Exception) { }
                p.close()
            }
        }
    }
}
