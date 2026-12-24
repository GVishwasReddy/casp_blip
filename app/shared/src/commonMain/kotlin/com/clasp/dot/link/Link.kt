package com.clasp.dot.link

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Sends messages one at a time, each again up to three times until it is acknowledged, and answers the ones that arrive.
 * Both ends of the conversation use it: the app, and the demo Dot. Call everything from one thread.
 */
class Link(private val ackMs: Long, private val write: suspend (ByteArray) -> Unit, private val receive: suspend (Message) -> Unit) {
    private class Outgoing(val message: Message, val done: CompletableDeferred<Boolean>)

    private val outbox = Channel<Outgoing>(Channel.UNLIMITED)
    private val oneLine = Mutex()
    private var next = 1
    private var last = -1
    private var waitingFor = -1
    private var acked: CompletableDeferred<Unit>? = null
    private val line = ArrayList<Byte>(128)
    private var tooLong = false

    /** The result is true once Dot has it, false if it was given up on. */
    fun send(m: Message): Deferred<Boolean> = CompletableDeferred<Boolean>().also { outbox.trySend(Outgoing(m, it)) }
    fun send(type: String, vararg fields: Any) = send(Message(type, *fields))

    /** Delivers what is sent. Runs until it is cancelled. */
    suspend fun run() { for (o in outbox) o.done.complete(deliver(o.message)) }

    private suspend fun deliver(m: Message): Boolean {
        // HELLO is number 0: always listened to, and restarts the numbering at the other end
        val seq = if (m.type == "HELLO") { next = 1; 0 } else next.also { next = if (it == 255) 1 else it + 1 }
        val bytes = Wire.encode(seq, m)
        val ack = CompletableDeferred<Unit>()
        waitingFor = seq; acked = ack
        repeat(1 + RETRIES) {
            put(bytes)
            if (withTimeoutOrNull(ackMs) { ack.await() } != null) return true
        }
        waitingFor = -1
        return false
    }
    private suspend fun put(b: ByteArray) = oneLine.withLock { write(b) }

    /** Bytes from the other end, in pieces of any size. */
    suspend fun feed(bytes: ByteArray) {
        for (b in bytes) {
            if (b != NEW_LINE) { if (line.size < MAX_LINE) line += b else tooLong = true; continue }
            val whole = line.toByteArray(); line.clear()
            if (tooLong) tooLong = false else if (whole.isNotEmpty()) handle(whole)
        }
    }
    private suspend fun handle(raw: ByteArray) {
        val l = Wire.decode(raw) ?: return
        if (l.message.type == "ACK") { if (l.message[0].toIntOrNull() == waitingFor) { waitingFor = -1; acked?.complete(Unit) }; return }
        if (l.seq != null) {
            put(Wire.encode(null, Message("ACK", l.seq)))
            if (l.seq != 0 && l.seq == last) return // our answer was lost and it was sent again
            last = l.seq
        }
        receive(l.message)
    }

    private companion object { const val RETRIES = 3; const val MAX_LINE = 1024; const val NEW_LINE = '\n'.code.toByte() }
}
