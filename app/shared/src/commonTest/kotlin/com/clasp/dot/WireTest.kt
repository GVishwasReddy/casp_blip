package com.clasp.dot

import com.clasp.dot.device.*
import com.clasp.dot.link.*
import com.russhwolf.settings.MapSettings
import kotlinx.coroutines.*
import kotlinx.coroutines.test.*
import kotlin.test.*

@OptIn(ExperimentalCoroutinesApi::class)
class WireTest {
    private fun line(seq: Int?, m: Message) = Wire.encode(seq, m).decodeToString()

    @Test fun matchesTheSimulatorsOwnLines() { // copied from the simulator's message log
        assertEquals("ACK|12*CF\n", line(null, Message("ACK", 12)))
        assertEquals("13:NOTIF|5|Calendar|Asha K|see you at 7*B2\n", line(13, Message("NOTIF", 5, "Calendar", "Asha K", "see you at 7")))
        assertEquals("15:MUSIC|play|Paper Lanterns|The Slow Hours|0|214*84\n", line(15, Message("MUSIC", "play", "Paper Lanterns", "The Slow Hours", 0, 214)))
    }
    @Test fun awkwardTextSurvives() {
        val m = Message("NOTIF", "a|b", "back\\slash", "two\nlines", "नमस्ते 🙂")
        assertEquals(m, Wire.decode(Wire.encode(7, m).dropLast(1).toByteArray())!!.message)
    }
    @Test fun damageIsNoticed() {
        val b = Wire.encode(7, Message("BATT", 80, 0)).dropLast(1).toByteArray(); b[4] = (b[4] + 1).toByte()
        assertNull(Wire.decode(b)); assertNull(Wire.decode(byteArrayOf())); assertNull(Wire.decode("*00".encodeToByteArray()))
    }
    @Test fun longTextIsCutAtAWholeCharacter() {
        val b = Wire.encode(1, Message("NOTIF", 1, "App", "Title", "🙂".repeat(200)))
        assertTrue(b.size <= 319); assertFalse('\uFFFD' in Wire.decode(b.dropLast(1).toByteArray())!!.message[3])
    }

    @Test fun messagesAreSentAgainWhenLost() = runTest {
        val got = mutableListOf<Message>(); var n = 0
        lateinit var a: Link; lateinit var b: Link
        a = Link(100, { if (n++ % 3 != 0) b.feed(it) }) {}   // every third line from a is lost
        b = Link(100, { if (n++ % 4 != 0) a.feed(it) }) { got += it }
        val j = launch { a.run() }
        assertTrue((1..30).map { a.send("T", it) }.awaitAll().all { it })
        assertEquals((1..30).map { "$it" }, got.map { it[0] }); j.cancel()
    }

    private fun TestScope.app(store: MapSettings = MapSettings()) = DotController(backgroundScope, store)

    @Test fun demoConnectsAndReportsItsBattery() = runTest {
        val c = app(); c.connect(c.demo); advanceTimeBy(3_000)
        assertEquals(Connection.On, c.state.value.connection); assertEquals(Battery(80, false), c.state.value.battery)
        c.demo.setBattery(Battery(12, false)); advanceTimeBy(500)
        assertEquals(Mood.Sleepy, c.state.value.mood); assertEquals("> 12% left", c.state.value.sub)
    }
    @Test fun aChosenFaceReachesDotAndIsKept() = runTest {
        val store = MapSettings(); val c = app(store); c.connect(c.demo); advanceTimeBy(3_000)
        c.pin(Mood.Cool); advanceTimeBy(500)
        assertEquals(Message("FACE", "cool", 0), c.demo.heard.last { it.type == "FACE" }); assertEquals(Mood.Cool, c.state.value.mood)
        c.setMoment(Moment.Message, Mood.Wow); advanceTimeBy(500)
        val again = app(store)
        assertEquals(Mood.Cool, again.state.value.pinned); assertEquals(Mood.Wow, again.state.value.options.face(Moment.Message))
        c.testNotice(); advanceTimeBy(500); assertEquals(Mood.Wow, c.state.value.mood)
        advanceTimeBy(5_000); assertEquals(Mood.Cool, c.state.value.mood)
    }
    @Test fun aLostDotIsFoundAgain() = runTest {
        val c = app(); var opens = 0
        val flaky = object : Transport {
            override val name = "x"; override val ackMs = 100L
            override suspend fun open(): Pipe { opens++; val real = c.demo.open(); return object : Pipe by real {
                override val incoming = kotlinx.coroutines.flow.flow { withTimeoutOrNull(2_000) { real.incoming.collect { emit(it) } }; if (opens > 1) awaitCancellation() } } }
        }
        c.connect(flaky); advanceTimeBy(1_500); assertEquals(Connection.On, c.state.value.connection)
        advanceTimeBy(2_000); assertEquals(Connection.Lost, c.state.value.connection); assertNull(c.state.value.battery)
        advanceTimeBy(2_000); assertEquals(Connection.On, c.state.value.connection)
        c.disconnect(); advanceTimeBy(100); assertEquals(Connection.None, c.state.value.connection)
    }
    private class Ringer : Phone by NoPhone { var on = false; var found: (() -> Unit)? = null
        override fun ring(found: () -> Unit) { on = true; this.found = found }
        override fun hush() { on = false } }
    @Test fun dotCanRingThePhone() = runTest {
        val phone = Ringer(); val c = DotController(backgroundScope, MapSettings(), phone); c.connect(c.demo); advanceTimeBy(3_000)
        c.demo.ringPhone(); advanceTimeBy(500); assertTrue(phone.on && c.state.value.ringing); assertEquals(Mood.Alert, c.state.value.mood)
        phone.found!!(); advanceTimeBy(500); assertFalse(phone.on || c.state.value.ringing)
        assertEquals(Message("RING", "stop"), c.demo.heard.last()); assertEquals("> there it is!", c.state.value.sub)
        c.demo.ringPhone(); advanceTimeBy(29_000); assertTrue(phone.on); advanceTimeBy(2_000); assertFalse(phone.on) // Dot gives up
        c.demo.ringPhone(); advanceTimeBy(500); assertTrue(phone.on); c.disconnect(); assertFalse(phone.on || c.state.value.ringing)
    }
    @Test fun focusTimeReachesDotAndIsKept() = runTest {
        val store = MapSettings(); val c = app(store); c.connect(c.demo); advanceTimeBy(3_000)
        assertTrue(Message("CFG", "focus", 25) in c.demo.heard)
        c.setFocus(50); advanceTimeBy(500); assertEquals(Message("CFG", "focus", 50), c.demo.heard.last()); assertEquals(50, app(store).state.value.options.focus)
    }
    @Test fun aFaceOfYourOwnIsKeptUsedAndDeleted() = runTest {
        val store = MapSettings(); val c = app(store); c.connect(c.demo); advanceTimeBy(3_000)
        val f = OwnFace("own-1", "Party", "> woo", listOf("\\(^o^)/", "٩(^o^)و")); c.saveFace(f); c.pin(f); c.setMoment(Moment.Shake, f); advanceTimeBy(500)
        val sent = c.demo.heard.toList(); val taught = sent.indexOf(Message("OWN", "own-1", "> woo", "\\(^o^)/", "٩(^o^)و"))
        assertTrue(taught >= 0 && taught < sent.indexOf(Message("FACE", "own-1", 0)) && Message("MOMENT", "shake", "own-1") in sent)
        app(store).state.value.let { assertEquals(listOf(f), it.options.own); assertEquals<Face?>(f, it.pinned); assertEquals<Face>(f, it.options.face(Moment.Shake)) }
        val g = f.copy(faces = listOf("(-.-)")); c.saveFace(g); assertEquals<Face?>(g, c.state.value.pinned); assertEquals<Face>(g, c.state.value.options.face(Moment.Shake)); assertEquals(1, c.state.value.options.own.size)
        c.deleteFace("own-1"); advanceTimeBy(500); assertNull(c.state.value.pinned); assertEquals<Face>(Mood.Dizzy, c.state.value.options.face(Moment.Shake)); assertEquals<Face>(Mood.Idle, c.state.value.mood)
        assertEquals(Message("MOMENT", "shake", "dizzy"), c.demo.heard.last { it.type == "MOMENT" })
        app(store).state.value.let { assertTrue(it.options.own.isEmpty()); assertNull(it.pinned) }
    }
    @Test fun everyPieceCanBeDrawnAndFits() {
        fun check(p: Parts) { val s = p.toString(); assertEquals(s, OwnFace.face(s), "$p"); assertEquals(s, Parts.of(s).toString()) }
        for (i in Parts.EYES.indices) check(Parts(eyes = i)); for (i in Parts.MOUTHS.indices) check(Parts(mouth = i)); for (i in Parts.CHEEKS.indices) check(Parts(cheeks = i))
        for (i in Parts.ARMS.indices) check(Parts(arms = i)); for (i in Parts.EXTRAS.indices) check(Parts(extra = i))
        for (e in Parts.EYES.indices) for (k in Parts.CHEEKS.indices) for (a in Parts.ARMS.indices) for (x in Parts.EXTRAS.indices) assertTrue("${Parts(e, 0, k, a, x)}".length <= OwnFace.LENGTH, "${Parts(e, 0, k, a, x)}")
        assertNull(Parts.of("hello")); assertEquals("()", OwnFace.face("(🙂)"))
        val long = OwnFace("own-zzzzzzzzz", "x", "> " + "♡".repeat(OwnFace.LINE), List(OwnFace.VERSIONS) { "◕".repeat(OwnFace.LENGTH) })
        val m = Message("OWN", long.id, long.sub, *long.faces.toTypedArray()); assertEquals(m, Wire.decode(Wire.encode(255, m).dropLast(1).toByteArray())!!.message)
    }
    @Test fun musicFollowsDotsButtons() = runTest {
        val c = app(); c.connect(c.demo); advanceTimeBy(3_000)
        c.demo.press("play"); advanceTimeBy(500); assertTrue(c.state.value.song!!.playing)
        val first = c.state.value.song!!.title; c.demo.press("next"); advanceTimeBy(500); assertNotEquals(first, c.state.value.song!!.title)
    }
}
