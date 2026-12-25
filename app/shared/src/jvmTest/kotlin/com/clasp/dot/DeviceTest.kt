package com.clasp.dot

import com.clasp.dot.device.*
import com.russhwolf.settings.MapSettings
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlin.test.*

/** The app against Dot's real code. Build it with tools/dotcore/build.sh and pass its path in DOT_CORE; skipped without it. */
class DeviceTest {
    @Test fun talksToTheRealDeviceCode() {
        val path = System.getenv("DOT_CORE") ?: return println("DOT_CORE is not set: skipped")
        val p = ProcessBuilder(path).start(); var said = emptyList<String>()
        kotlin.concurrent.thread(isDaemon = true) { p.errorStream.bufferedReader().forEachLine { said = it.split("|") } }
        val t = object : Transport {
            override val name = "Real"; override val ackMs = 200L
            override suspend fun open() = object : Pipe {
                override val incoming = flow { val b = ByteArray(256); while (true) { val n = p.inputStream.read(b); if (n < 0) break; emit(b.copyOf(n)) } }.flowOn(Dispatchers.IO)
                override suspend fun write(bytes: ByteArray) { p.outputStream.write(bytes); p.outputStream.flush() }
                override suspend fun close() { p.destroy() }
            }
        }
        try { runBlocking {
            val work = CoroutineScope(coroutineContext + Job()); val dot = DotController(work, MapSettings())
            suspend fun until(what: String, ok: () -> Boolean) { withTimeoutOrNull(4_000) { while (!ok()) delay(20) } ?: fail("$what. Dot says $said") }
            dot.connect(t)
            until("battery") { dot.state.value.battery == Battery(64, false) }; until("connected") { said.getOrNull(4) == "1" }
            dot.testNotice(); until("a message") { said[1] == "1" && said[0] == "alert" }
            dot.notice(Notice.Removed("test")); until("the message is gone") { said[1] == "0" }
            dot.setQuiet(true); until("do not disturb") { said[2] == "1" }
            dot.find(true); until("finding") { said[3] == "1" && said[0] == "wow" }; dot.find(false); until("found") { said[3] == "0" }
            dot.pin(Mood.Cool); dot.setMoment(Moment.Shake, Mood.Wow); dot.pin(OwnFace("own-1", "Mine", "> hi", listOf("(◕ᴗ◕)", "(-.-)"))); delay(500) // it does not know these yet: they must do no harm
            dot.setQuiet(false); until("still listening") { said[2] == "0" }; assertEquals("0", said[5])
            fun hand(what: Int) { p.outputStream.write(what); p.outputStream.flush() } // see main.cpp
            withTimeoutOrNull(20_000) { while (said[6] != "1") { hand(1); delay(400) } } ?: fail("no clock. Dot says $said")
            hand(2); until("Dot rings the phone") { dot.state.value.ringing && said[7] == "1" }
            dot.foundPhone(); until("Dot knows it was found") { said[7] == "0" && said[0] == "happy" }; delay(3_200)
            withTimeoutOrNull(20_000) { while (said[6] != "1") { hand(1); delay(400) } } ?: fail("no clock again. Dot says $said")
            hand(2); until("ringing again") { dot.state.value.ringing }; delay(600) /* the hold lets go */; hand(1); until("stopped on Dot") { !dot.state.value.ringing }
            dot.setFocus(50); hand(3); until("focus") { said[8] == "50" }
            work.cancel()
        } } finally { p.destroyForcibly() }
    }
}
