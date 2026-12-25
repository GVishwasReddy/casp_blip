package com.clasp.dot.device

import androidx.compose.ui.graphics.ImageBitmap

enum class Connection { None, Connecting, On, Lost }
data class Battery(val percent: Int, val charging: Boolean) { val low get() = percent < 20 && !charging }

/** [positionMs] was right at [at] (phone clock, ms). */
data class Song(val title: String, val artist: String, val playing: Boolean, val positionMs: Long, val durationMs: Long, val at: Long, val cover: Cover? = null) {
    fun positionAt(now: Long) = (positionMs + if (playing) now - at else 0).coerceIn(0, if (durationMs > 0) durationMs else Long.MAX_VALUE)
}
/** An album cover: [image] for this app, [pixels] for Dot (100 x 100, 16-bit colour, low byte first). */
class Cover(val image: ImageBitmap, val pixels: ByteArray)

sealed interface Notice {
    data class Posted(val id: String, val app: String, val title: String, val body: String, val missedCall: Boolean = false) : Notice
    data class Removed(val id: String) : Notice
}
enum class Command { Play, Pause, Next, Prev }

data class DotState(
    val connection: Connection = Connection.None,
    val name: String = "CLASP Dot",
    val demo: Boolean = false,
    val battery: Battery? = null,
    val pinned: Face? = null,
    val reaction: Face? = null,
    val line: String? = null, // the reaction's own second line
    val finding: Boolean = false,
    val ringing: Boolean = false, // Dot is looking for this phone
    val song: Song? = null,
    val options: Options = Options(),
) {
    val on get() = connection == Connection.On
    /** What Dot is showing, by the same order of importance as the device. */
    val mood: Face get() = when {
        connection == Connection.Lost -> options.face(Moment.LeftBehind)
        connection != Connection.On -> Mood.Sleepy
        finding -> Mood.Wow
        ringing -> Mood.Alert
        reaction != null -> reaction
        battery?.charging == true -> options.face(Moment.Charging)
        battery?.low == true -> options.face(Moment.LowBattery)
        pinned != null -> pinned
        song?.playing == true -> options.face(Moment.Song)
        else -> Mood.Idle
    }
    val sub: String? get() = when {
        connection == Connection.Lost -> "> wait for me!"
        connection == Connection.Connecting -> "> looking for you"
        connection != Connection.On -> null
        finding -> "> here i am!!"
        ringing -> "> ringing it..."
        reaction != null -> line
        battery?.charging == true -> if (battery.percent >= 100) "> 100%, all full" else "> ${battery.percent}%"
        battery?.low == true -> "> ${battery.percent}% left"
        else -> null
    }
}

/** What the person chose. Kept on the phone and sent to Dot each time it connects. */
data class Options(
    val brightness: Int = 55,
    val sleepAfter: Int = 10,
    val quiet: Boolean = false,
    val favourite: String = "",
    val moments: Map<Moment, Face> = emptyMap(),
    val white: Boolean = false,
    val light: Boolean = false,
    val notices: Boolean = true,
    val focus: Int = 25, // minutes of quiet when Dot lies face down, 0 = off
    val own: List<OwnFace> = emptyList(),
) {
    fun face(m: Moment): Face = moments[m] ?: m.default
    fun find(id: String?): Face? = Mood.of(id) ?: own.firstOrNull { it.id == id }
}
