package com.clasp.dot.device

import com.clasp.dot.link.Link
import com.clasp.dot.link.Message
import com.russhwolf.settings.Settings
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.io.encoding.Base64
import kotlin.io.encoding.ExperimentalEncodingApi
import kotlin.time.Clock

/** Everything the app knows and does about one Dot. There is one for the whole app, so folding or turning the phone loses nothing. */
class DotController(private val scope: CoroutineScope, private val store: Settings, val phone: Phone = NoPhone) {
    private val _state = MutableStateFlow(load().let { DotState(options = it, pinned = it.find(store.getStringOrNull("pinned"))) })
    val state: StateFlow<DotState> = _state.asStateFlow()
    private val now get() = _state.value
    val demo = DemoDot(scope)

    private var link: Link? = null
    private var session: Job? = null
    private var reacting: Job? = null
    private var finding: Job? = null
    private var ringing: Job? = null
    private var art: Job? = null
    private var artFrom = 0
    private var sample = 0

    init {
        scope.launch { phone.song.collect { s -> if (s != null || !now.demo) play(s) } }
        scope.launch { phone.notices.collect { if (now.options.notices) notice(it) } }
        if (store.getBoolean("demo", false)) connect(demo)
        else store.getStringOrNull("dot.id")?.let { connect(BleTransport(it, store.getString("dot.name", "CLASP Dot"))) }
    }

    // ---- connecting
    fun connect(t: Transport) {
        store.putBoolean("demo", t === demo)
        if (t is BleTransport) { store.putString("dot.id", t.id); store.putString("dot.name", t.name) }
        val old = session
        session = scope.launch {
            old?.cancel(); old?.join()
            var wait = 1_000L
            var everOn = false
            while (true) {
                _state.update { it.copy(connection = if (everOn) Connection.Lost else Connection.Connecting, name = t.name, demo = t === demo) }
                try {
                    val pipe = t.open()
                    everOn = true; wait = 1_000
                    try { talk(pipe, t.ackMs) } finally { withContext(NonCancellable) { link = null; pipe.close() } }
                } catch (e: CancellationException) { throw e } catch (_: Exception) { }
                stopTimers()
                _state.update { it.copy(connection = if (everOn) Connection.Lost else Connection.Connecting, battery = null) }
                delay(wait); wait = minOf(wait * 2, 30_000)
            }
        }
    }
    fun disconnect() {
        store.putBoolean("demo", false); store.remove("dot.id"); store.remove("dot.name")
        session?.cancel(); session = null; stopTimers()
        _state.update { it.copy(connection = Connection.None, battery = null, demo = false, song = phone.song.value) }
    }
    private fun stopTimers() { hush(); reacting?.cancel(); finding?.cancel(); art?.cancel(); _state.update { it.copy(reaction = null, line = null, finding = false) } }

    private suspend fun talk(pipe: Pipe, ackMs: Long) = kotlinx.coroutines.coroutineScope {
        val l = Link(ackMs, pipe::write, ::receive)
        val sending = launch { l.run() }
        launch {
            link = l
            _state.update { it.copy(connection = Connection.On) }
            greet()
            while (true) { delay(3_600_000); time() } // clocks drift
        }.let { greeting -> pipe.incoming.collect { l.feed(it) }; greeting.cancel(); sending.cancel() }
    }
    private fun time() { link?.send("TIME", Clock.System.now().epochSeconds, utcOffsetMinutes()) }

    /** Tells Dot everything it needs, after connecting or when it has restarted. */
    private fun greet() {
        val l = link ?: return; val o = now.options
        l.send("HELLO", "app", 1); l.send("BLE", "connected"); time()
        l.send("CFG", "brightness", o.brightness); l.send("CFG", "timeout", o.sleepAfter)
        l.send("CFG", "favourite", o.favourite); l.send("CFG", "dnd", if (o.quiet) 1 else 0); l.send("CFG", "focus", o.focus)
        (o.moments.values + now.pinned).filterIsInstance<OwnFace>().distinct().forEach(::teach)
        o.moments.forEach { (m, f) -> l.send("MOMENT", m.id, f.id) }
        now.pinned?.let { l.send("FACE", it.id, 0) }
        if (now.demo && now.song == null) sampleSong(playing = false) else sendSong(now.song)
    }

    private suspend fun receive(m: Message) {
        when (m.type) {
            "HELLO" -> { hush(); greet() } // it has restarted, so it is not looking for the phone any more
            "BATT" -> {
                val b = Battery((m[0].toIntOrNull() ?: return).coerceIn(0, 100), m[1] == "1")
                val plugged = b.charging && now.battery?.charging == false
                _state.update { it.copy(battery = b) }
                if (plugged) react(now.options.face(Moment.Charging), 5_000, "> ${b.percent}%")
            }
            "MCMD" -> when (m[0]) { "play" -> command(Command.Play); "pause" -> command(Command.Pause); "next" -> command(Command.Next); "prev" -> command(Command.Prev) }
            "RING" -> if (m[0] == "start") ring() else hush()
            "ART" -> artFrom = ((m[0].toIntOrNull() ?: 0) / PIECE).coerceAtLeast(0) * PIECE // it missed a piece
        }
    }

    // ---- faces
    /** Keeps a face on until another is chosen. Null: Dot decides for itself. */
    fun pin(m: Face?) {
        if (m == null) store.remove("pinned") else store.putString("pinned", m.id)
        reacting?.cancel()
        _state.update { it.copy(pinned = m, reaction = null, line = null) }
        teach(m)
        link?.send("FACE", m?.id ?: "auto", 0)
        if (m != null) react(m, 2_500) // seen at once, even while it charges
    }
    /** A short reaction, on Dot too. */
    fun poke(m: Face, ms: Int = 4_000) { react(m, ms.toLong()); teach(m); link?.send("FACE", m.id, ms / 1000) }
    private fun react(m: Face, ms: Long, line: String? = null) {
        reacting?.cancel()
        _state.update { it.copy(reaction = m, line = line) }
        reacting = scope.launch { delay(ms); _state.update { it.copy(reaction = null, line = null) } }
    }
    fun setMoment(m: Moment, f: Face) {
        change { it.copy(moments = if (f == m.default) it.moments - m else it.moments + (m to f)) }
        teach(f); link?.send("MOMENT", m.id, f.id)
        if (now.on) react(f, 2_500)
    }

    /** Tells Dot what a face the person made looks like, before it is asked to show it. */
    private fun teach(f: Face?) { if (f is OwnFace) link?.send("OWN", f.id, f.sub, *f.faces.toTypedArray()) }
    /** Adds a face, or changes the one with the same id wherever it is used. */
    fun saveFace(f: OwnFace) {
        change { o -> o.copy(own = if (o.own.any { it.id == f.id }) o.own.map { if (it.id == f.id) f else it } else o.own + f, moments = o.moments.mapValues { if (it.value.id == f.id) f else it.value }) }
        if (now.pinned?.id == f.id) _state.update { it.copy(pinned = f) }
        if (now.pinned == f || f in now.options.moments.values) teach(f)
        if (now.on) react(f, 2_500)
    }
    /** Where it was used, Dot goes back to its own faces. */
    fun deleteFace(id: String) {
        if (now.pinned?.id == id) pin(null)
        if (now.reaction?.id == id) { reacting?.cancel(); _state.update { it.copy(reaction = null, line = null) } }
        val used = now.options.moments.filterValues { it.id == id }.keys
        change { o -> o.copy(own = o.own.filter { it.id != id }, moments = o.moments - used) }
        used.forEach { link?.send("MOMENT", it.id, it.default.id) }
    }

    // ---- things to do
    fun find(on: Boolean) {
        if (!now.on && on) return
        finding?.cancel()
        link?.send("FIND", if (on) "start" else "stop")
        _state.update { it.copy(finding = on) }
        if (on) finding = scope.launch { delay(60_000); _state.update { it.copy(finding = false) } } // Dot stops by itself too
    }
    /** Dot is looking for this phone. It gives up after 30 s and says so; the limit here is for when that message is lost. */
    private fun ring() {
        if (now.ringing) return
        _state.update { it.copy(ringing = true) }
        phone.ring(::foundPhone)
        ringing = scope.launch { delay(32_000); hush() }
    }
    private fun hush() {
        if (!now.ringing) return
        ringing?.cancel(); phone.hush()
        _state.update { it.copy(ringing = false) }
    }
    fun foundPhone() {
        if (!now.ringing) return
        hush(); link?.send("RING", "stop"); react(Mood.Happy, 3_000, "> there it is!")
    }
    fun setQuiet(on: Boolean) {
        change { it.copy(quiet = on) }; link?.send("CFG", "dnd", if (on) 1 else 0)
        if (now.on) react(if (on) Mood.Cool else Mood.Wink, 3_000, if (on) "> do not disturb" else "> i'm back")
    }
    fun setBrightness(v: Int) { change { it.copy(brightness = v) }; link?.send("CFG", "brightness", v) }
    fun setSleepAfter(s: Int) { change { it.copy(sleepAfter = s) }; link?.send("CFG", "timeout", s) }
    fun setFocus(minutes: Int) { change { it.copy(focus = minutes) }; link?.send("CFG", "focus", minutes) }
    fun setFavourite(name: String) { change { it.copy(favourite = name.take(30)) }; link?.send("CFG", "favourite", now.options.favourite.trim()) }
    fun setWhite(on: Boolean) = change { it.copy(white = on) }
    fun setLight(on: Boolean) = change { it.copy(light = on) }
    fun setNotices(on: Boolean) = change { it.copy(notices = on) }

    fun notice(n: Notice) {
        when (n) {
            is Notice.Removed -> link?.send("NCLR", n.id)
            is Notice.Posted -> {
                link?.send("NOTIF", n.id, if (n.missedCall) "Missed call" else n.app, n.title, n.body) ?: return
                if (now.options.quiet || now.finding) return
                val o = now.options; val fav = o.favourite.trim()
                val which = when { n.missedCall -> Moment.MissedCall; fav.isNotEmpty() && n.title.equals(fav, true) -> Moment.Favourite; else -> Moment.Message }
                react(o.face(which), 3_500, "> ${n.title}")
            }
        }
    }
    fun testNotice() = notice(Notice.Posted("test", "Messages", now.options.favourite.trim().ifEmpty { "Mom" }, "are you home?"))

    // ---- music
    fun command(c: Command) {
        val s = now.song
        if (phone.song.value != null) { phone.command(c); return }
        if (!now.demo || s == null) return
        val t = Clock.System.now().toEpochMilliseconds()
        when (c) {
            Command.Play -> play(s.copy(playing = true, positionMs = s.positionAt(t), at = t))
            Command.Pause -> play(s.copy(playing = false, positionMs = s.positionAt(t), at = t))
            Command.Next -> { sample = (sample + 1) % SAMPLES.size; sampleSong(true) }
            Command.Prev -> { sample = (sample + SAMPLES.size - 1) % SAMPLES.size; sampleSong(true) }
        }
    }
    private fun sampleSong(playing: Boolean) { val (t, a, s) = SAMPLES[sample]; play(Song(t, a, playing, 0, s * 1000L, Clock.System.now().toEpochMilliseconds())) }
    private fun play(s: Song?) {
        val before = now.song
        _state.update { it.copy(song = s) }
        if (s?.playing == true && (before?.playing != true || before.title != s.title) && now.on && now.reaction == null) react(now.options.face(Moment.Song), 2_500, "> ${s.title}")
        sendSong(s, newCover = s?.cover !== before?.cover || s?.title != before?.title)
    }
    @OptIn(ExperimentalEncodingApi::class)
    private fun sendSong(s: Song?, newCover: Boolean = true) {
        val l = link ?: return
        val sent = l.send("MUSIC", if (s?.playing == true) "play" else "pause", s?.title ?: "", s?.artist ?: "", (s?.positionAt(Clock.System.now().toEpochMilliseconds()) ?: 0) / 1000, (s?.durationMs ?: 0) / 1000)
        if (!newCover) return
        art?.cancel()
        val px = s?.cover?.pixels ?: return
        art = scope.launch { // a piece at a time, so other messages get in between. A last empty piece says it is over.
            if (!sent.await()) return@launch
            artFrom = 0
            while (artFrom <= px.size) {
                val at = artFrom; artFrom = if (at == px.size) px.size + 1 else minOf(at + PIECE, px.size)
                if (!l.send("ART", at, Base64.encode(px.copyOfRange(at, minOf(at + PIECE, px.size)))).await()) return@launch
            }
        }
    }

    // ---- keeping choices
    private fun change(f: (Options) -> Options) {
        _state.update { it.copy(options = f(it.options)) }
        val o = now.options
        store.putInt("brightness", o.brightness); store.putInt("sleep", o.sleepAfter); store.putBoolean("quiet", o.quiet); store.putString("favourite", o.favourite)
        store.putBoolean("white", o.white); store.putBoolean("light", o.light); store.putBoolean("notices", o.notices); store.putInt("focus", o.focus); store.putString("faces", OwnFace.write(o.own))
        Moment.entries.forEach { m -> o.moments[m]?.let { store.putString("moment.${m.id}", it.id) } ?: store.remove("moment.${m.id}") }
    }
    private fun load() = Options(own = OwnFace.read(store.getString("faces", ""))).let { d ->
        Options(
            store.getInt("brightness", d.brightness).coerceIn(5, 100), store.getInt("sleep", d.sleepAfter).coerceIn(4, 60), store.getBoolean("quiet", false), store.getString("favourite", ""),
            Moment.entries.mapNotNull { m -> d.find(store.getStringOrNull("moment.${m.id}"))?.let { m to it } }.toMap(),
            store.getBoolean("white", false), store.getBoolean("light", false), store.getBoolean("notices", true), store.getInt("focus", d.focus).coerceIn(0, 180), d.own,
        )
    }

    companion object {
        private const val PIECE = 216
        private val SAMPLES = listOf(Triple("Paper Lanterns", "The Slow Hours", 214), Triple("Night Bus Home", "Mira Vale", 187), Triple("Small Orbit", "Kettle & Moon", 243), Triple("Static Bloom", "Odd Harbor", 201))
    }
}
