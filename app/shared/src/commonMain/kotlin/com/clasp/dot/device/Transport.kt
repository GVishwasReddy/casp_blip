package com.clasp.dot.device

import kotlinx.coroutines.flow.Flow

/** A way to reach a Dot. */
interface Transport {
    val name: String
    val ackMs: Long
    /** Returns when connected, or throws. */
    suspend fun open(): Pipe
}
interface Pipe {
    /** Ends, or throws, when the connection does. */
    val incoming: Flow<ByteArray>
    suspend fun write(bytes: ByteArray)
    suspend fun close()
}
