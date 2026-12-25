package com.clasp.dot.device

import com.clasp.dot.link.Link
import com.clasp.dot.link.Message
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.job
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/** A pretend Dot, so the app can be used without one. It talks over the same link, byte for byte, as a real one. */
class DemoDot(private val scope: CoroutineScope) : Transport {
    override val name = "Demo Dot"
    override val ackMs = 300L
    var battery = Battery(80, false); private set
    val heard = mutableListOf<Message>() // the newest messages from the app, for tests
    private var link: Link? = null
    private var givingUp: Job? = null

    fun setBattery(b: Battery) { battery = b; tell() }
    /** As if someone used Dot's own buttons. */
    fun press(command: String) { link?.send("MCMD", command) }
    /** As if someone held its button on the clock, to find the phone. It gives up after 30 s, like the real one. */
    fun ringPhone() {
        val l = link ?: return
        l.send("RING", "start"); givingUp?.cancel(); givingUp = scope.launch { delay(30_000); l.send("RING", "stop") }
    }
    private fun tell() { link?.send("BATT", battery.percent, if (battery.charging) 1 else 0) }

    override suspend fun open(): Pipe {
        delay(900) // long enough to see it connect
        val toApp = Channel<ByteArray>(Channel.UNLIMITED)
        val run = CoroutineScope(scope.coroutineContext + Job(scope.coroutineContext.job))
        val l = Link(ackMs, { toApp.send(it) }) { m ->
            heard += m; if (heard.size > 200) heard.removeAt(0)
            if (m.type == "HELLO") tell()
            if (m.type == "RING") givingUp?.cancel()
        }
        link = l
        run.launch { l.run() }
        run.launch {
            while (true) {
                delay(if (battery.charging) 6_000 else 240_000)
                val p = (battery.percent + if (battery.charging) 1 else -1).coerceIn(1, 100)
                if (p != battery.percent) setBattery(battery.copy(percent = p))
            }
        }
        return object : Pipe {
            override val incoming: Flow<ByteArray> = toApp.receiveAsFlow()
            override suspend fun write(bytes: ByteArray) { delay(8); l.feed(bytes) }
            override suspend fun close() { link = null; givingUp?.cancel(); run.cancel(); toApp.close() }
        }
    }
}
