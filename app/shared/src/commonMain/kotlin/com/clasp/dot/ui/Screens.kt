package com.clasp.dot.ui

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.clasp.dot.device.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.time.Clock

private val Edge = 20.dp
@Composable private fun Page(content: @Composable ColumnScope.() -> Unit) = Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = Edge).widthIn(max = 560.dp).padding(bottom = 24.dp), content = content)

// ---------------------------------------------------------------- connecting
@Composable fun Connect(dot: DotController, modifier: Modifier) {
    var searching by rememberSaveable { mutableStateOf(false) }; var note by rememberSaveable { mutableStateOf<String?>(null) }
    val found = remember { mutableStateListOf<Found>() }
    val search = rememberBluetoothAccess { ok -> if (ok) { note = null; searching = true } else note = "The app needs Bluetooth access to find your CLASP. You can allow it in your phone’s settings." }
    if (searching) LaunchedEffect(Unit) {
        found.clear()
        withTimeoutOrNull(20_000) {
            try { searchBluetooth().catch { note = "Bluetooth is off or not available. Turn it on and search again." }.collect { f -> if (found.none { it.id == f.id }) found += f } }
            catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (_: Exception) { note = "Bluetooth is off or not available. Turn it on and search again." }
        }
        if (found.isEmpty() && note == null) note = "No CLASP nearby. Keep it close to your phone and check that it is charged."
        searching = false
    }
    Column(modifier) { Page {
        Chapter("00", "Connect")
        Text("Connect your CLASP.", Type.Display, Modifier.padding(top = 4.dp, bottom = 12.dp))
        Text(note ?: if (searching) "Searching. Keep your CLASP close to your phone." else "Keep it close to your phone and turned on. No CLASP yet? Try the app with a demo Dot.", color = colors.fg2, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        Spacer(Modifier.height(16.dp))
        found.forEach { f -> Line(f.name, if (f.signal > -60) "Right here" else "Nearby") { Pill("Connect") { dot.connect(f.transport) } } }
        FlowRow(Modifier.padding(top = 12.dp), Arrangement.spacedBy(10.dp), Arrangement.spacedBy(10.dp)) {
            Pill(if (searching) "Searching" else "Search", filled = true, enabled = !searching) { search() }
            Pill("Try the demo") { dot.connect(dot.demo) }
        }
    } }
}

// ---------------------------------------------------------------- 01 Dot
@Composable fun DotScreen(dot: DotController, s: DotState) = Page {
    Chapter("01", "Dot")
    val b = s.battery
    if (!s.on) {
        Text(if (s.connection == Connection.Lost) "Dot is out of range." else "Looking for Dot.", Type.Title)
        Text(if (s.connection == Connection.Lost) "It reconnects by itself when it is close again." else "This takes a few seconds.", color = colors.fg2, modifier = Modifier.padding(top = 8.dp, bottom = 16.dp))
        Pill("Stop trying") { dot.disconnect() }
        return@Page
    }
    Row(Modifier.fillMaxWidth().semantics(true) { }, verticalAlignment = Alignment.Bottom) {
        Text(b?.let { "${it.percent}%" } ?: "–", Type.Figure, Modifier.weight(1f))
        Text(when { b == null -> "Battery"; b.charging && b.percent >= 100 -> "Fully charged"; b.charging -> "Charging"; b.low -> "Low, charge it soon"; else -> "Battery" }, Type.Body, Modifier.padding(bottom = 8.dp), colors.fg2)
    }
    Gauge((b?.percent ?: 0) / 100f, Modifier.padding(top = 10.dp, bottom = 20.dp))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Pill(if (s.finding) "Stop ringing" else "Find my CLASP", filled = true) { dot.find(!s.finding) }
        Pill("Say hi") { dot.poke(Mood.Wink) }
    }
    Spacer(Modifier.height(12.dp))
    SwitchLine("Do not disturb", "Messages are kept, without a buzz", s.options.quiet, dot::setQuiet)
    Line("Showing", if (s.pinned == null) "Dot decides for itself" else "You chose this face") { Text(s.mood.label, color = colors.fg2) }

    Spacer(Modifier.height(20.dp)); Chapter("02", "On your CLASP")
    Line("Focus", if (s.options.focus == 0) "Off. Choose a time in Settings" else "Put it face down for ${s.options.focus} quiet minutes. Only your favourite person comes through, as a buzz")
    Line("Ring this phone", "Press the side button until you see the clock, then hold it for 2 seconds")
    Line("Ask Dot", "Press on to the toys, think of a yes or no question and shake it")
    Line("Play catch", "On the toys, double tap, then lean it left and right. Hearts are 1 point, cookies are 2")
    Line("Become friends", "Pick it up each day, pet it and focus together. The hearts on the toys show how close you are")
}

// ---------------------------------------------------------------- 03 Faces
@Composable fun FacesScreen(dot: DotController, s: DotState, maker: Maker) {
    var moment by rememberSaveable { mutableStateOf<Moment?>(null) } // the one whose face is being chosen
    val c = colors; val chosen = moment?.let { s.options.face(it) } ?: s.pinned; val part = maker.part
    val whole: LazyGridItemSpanScope.() -> GridItemSpan = { GridItemSpan(maxLineSpan) }
    val top: @Composable () -> Unit = {
        Chapter("03", "Faces")
        Row(Modifier.fillMaxWidth().padding(bottom = 14.dp).horizontalScroll(rememberScrollState()), Arrangement.spacedBy(16.dp)) {
            FacePart.entries.forEach { p -> Text(p.name, Type.Title, Modifier.clickable(role = Role.Tab) { maker.part = p; moment = null }.semantics { selected = p == part }.padding(vertical = 6.dp), if (p == part) c.fg else c.fg2.copy(.55f), lines = 1) }
        }
    }
    val draft = maker.draft
    if (part == FacePart.Create && draft != null) { Page { top(); FaceEditor(dot, s, maker, draft) }; return }
    LazyVerticalGrid(GridCells.Adaptive(104.dp), Modifier.fillMaxSize(), contentPadding = PaddingValues(start = Edge, end = Edge, bottom = 24.dp)) {
        item(span = whole) { Column {
            top()
            when {
                part == FacePart.Create -> {
                    Text(if (s.options.own.isEmpty()) "Make a face of your own, from ready pieces or what you type." else "Tap a face to change it. Yours are under Faces and Moments too.", color = c.fg2, modifier = Modifier.padding(bottom = 14.dp))
                    Pill("New face", filled = true) { maker.draft = Draft() }
                }
                moment != null -> Row(Modifier.fillMaxWidth().padding(bottom = 12.dp), verticalAlignment = Alignment.CenterVertically) { Text(moment!!.label, Type.Name, Modifier.weight(1f)); Pill("Done") { moment = null } }
                part == FacePart.Moments -> Text("Choose the face Dot makes when something happens.", color = c.fg2, modifier = Modifier.padding(bottom = 8.dp))
                else -> Line("Automatic", "Dot picks a face from what is going on", Modifier.selectable(s.pinned == null) { dot.pin(null) }.padding(bottom = 0.dp)) { Text(if (s.pinned == null) "On" else "Off", color = c.fg2) }
            }
            if (part != FacePart.Moments) Spacer(Modifier.height(16.dp))
        } }
        if (part == FacePart.Moments && moment == null) Moment.entries.forEach { m ->
            item(span = whole) { Line(m.label, s.options.face(m).label, Modifier.press { moment = m }) { KaoScreen(s.options.face(m), Modifier.size(56.dp), live = false, prompt = false) } }
        } else items(if (part == FacePart.Create) s.options.own else s.options.own + Mood.entries.drop(1)) { f ->
            val on = part != FacePart.Create && f == chosen
            val pick = { val m = moment; if (part == FacePart.Create) maker.edit(f as OwnFace) else if (m == null) dot.pin(f) else dot.setMoment(m, f) }
            Column(Modifier.border(if (on) 2.dp else .5.dp, if (on) c.fg else c.line).then(if (part == FacePart.Create) Modifier.press(onClick = pick) else Modifier.selectable(on, pick)).padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                KaoScreen(f, Modifier.fillMaxWidth(), live = on)
                Text(f.label, Type.Small, Modifier.padding(top = 8.dp), if (on) c.fg else c.fg2, lines = 1)
            }
        }
    }
}
private fun Modifier.selectable(on: Boolean, pick: () -> Unit) = clickable(role = Role.RadioButton, onClick = pick).semantics { selected = on }

// ---------------------------------------------------------------- 04 Music
@Composable fun MusicScreen(dot: DotController, s: DotState) = BoxWithConstraints { val short = maxHeight < 520.dp; Page {
    Chapter("04", "Music")
    val song = s.song?.takeIf { it.title.isNotEmpty() }
    var now by remember { mutableLongStateOf(Clock.System.now().toEpochMilliseconds()) }
    LaunchedEffect(song) { now = Clock.System.now().toEpochMilliseconds(); while (song?.playing == true) { delay(500); now = Clock.System.now().toEpochMilliseconds() } }
    if (song == null) {
        Text("Nothing playing.", Type.Display); Spacer(Modifier.height(12.dp))
        Text(when { !dot.phone.canRead -> "Start a song on your phone and it shows on Dot."; dot.phone.allowed.collectAsState().value -> "Start a song in any music app and it shows here and on Dot."; else -> "Let the app see what is playing, and it shows here and on Dot." }, color = colors.fg2)
        if (dot.phone.canRead && !dot.phone.allowed.collectAsState().value) { Spacer(Modifier.height(16.dp)); Pill("Allow", filled = true) { dot.phone.askToRead() } }
        return@Page
    }
    val part = if (song.durationMs > 0) song.positionAt(now).toFloat() / song.durationMs else 0f
    if (short) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) { // half-folded, or a phone on its side: the buttons stay in view
        Record(song, part, Modifier.size(96.dp)); Column { Text(song.title, Type.Title, lines = 2); Text(song.artist, color = colors.fg2, lines = 1) }
    } else {
        Record(song, part, Modifier.align(Alignment.CenterHorizontally).widthIn(max = 300.dp).fillMaxWidth(.82f).padding(vertical = 12.dp))
        Text(song.title, Type.Title, Modifier.padding(top = 12.dp), lines = 2); Text(song.artist, color = colors.fg2, lines = 1)
    }
    Gauge(part, Modifier.padding(top = 16.dp, bottom = 6.dp))
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) { Text(clock(song.positionAt(now)), Type.Small, color = colors.fg2); Text(clock(song.durationMs), Type.Small, color = colors.fg2) }
    Row(Modifier.fillMaxWidth().padding(top = 16.dp), Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally)) {
        Pill("Back") { dot.command(Command.Prev) }
        Pill(if (song.playing) "Pause" else "Play", Modifier.widthIn(min = 104.dp), filled = true) { dot.command(if (song.playing) Command.Pause else Command.Play) }
        Pill("Next") { dot.command(Command.Next) }
    }
    if (s.demo && dot.phone.song.collectAsState().value == null) Text("Sample songs, for the demo.", Type.Small, Modifier.padding(top = 20.dp).align(Alignment.CenterHorizontally), colors.fg2)
} }
private fun clock(ms: Long) = "${ms / 60_000}:${(ms / 1000 % 60).toString().padStart(2, '0')}"

/** The record as Dot's own screen draws it: it speeds up, and coasts to a stop. */
@Composable private fun Record(song: Song, part: Float, modifier: Modifier) {
    var turn by remember { mutableFloatStateOf(0f) }; val playing by rememberUpdatedState(song.playing); val calm = LocalCalm.current
    if (!calm) LaunchedEffect(Unit) { var last = 0L; var speed = 0f; while (true) withFrameNanos { n -> val dt = if (last == 0L) 0f else minOf(.05f, (n - last) / 1e9f); last = n; speed += ((if (playing) 60f else 0f) - speed) * dt * 2; if (speed > .5f) turn = (turn + speed * dt) % 360 } }
    Canvas(modifier.aspectRatio(1f).semantics { contentDescription = "Record, ${song.title}" }) {
        val r = size.minDimension / 2; val mid = center
        drawCircle(ScreenBg, r)
        val dim = Phosphor.copy(.04f); val lit = Phosphor.copy(.22f)
        val shine = Brush.sweepGradient(listOf(dim, lit, dim, dim, lit, dim, dim), mid)
        drawCircle(shine, r * .95f)
        for (i in 0..13) drawCircle(ScreenBg.copy(.75f), r * (.48f + i * .035f), style = Stroke(r * .008f))
        drawArc(Phosphor.copy(.16f), 0f, 360f, false, Offset(r * .02f, r * .02f), Size(r * 1.96f, r * 1.96f), style = Stroke(r * .022f))
        drawArc(Phosphor, -90f, 360 * part, false, Offset(r * .02f, r * .02f), Size(r * 1.96f, r * 1.96f), style = Stroke(r * .022f, cap = StrokeCap.Round))
        rotate(turn, mid) {
            val l = r * .42f; val label = Path().apply { addOval(Rect(mid, l)) }
            clipPath(label) {
                val img = song.cover?.image
                if (img != null) drawImage(img, dstOffset = IntOffset((mid.x - l).toInt(), (mid.y - l).toInt()), dstSize = IntSize((2 * l).toInt(), (2 * l).toInt()))
                else { drawCircle(Phosphor, l); val h = song.title.hashCode(); for (i in 0..2) drawCircle(ScreenBg.copy(.8f), l * (.16f + (h shr i * 4 and 7) * .03f), mid + Offset(l * ((h shr i * 5 and 15) / 10f - .75f), l * ((h shr i * 3 + 9 and 15) / 10f - .75f))) }
            }
            drawCircle(ScreenBg, r * .035f)
        }
    }
}

// ---------------------------------------------------------------- 05 Settings
@Composable fun SettingsScreen(dot: DotController, s: DotState) = Page {
    val o = s.options; val allowed = dot.phone.allowed.collectAsState().value
    Chapter("05", "Messages")
    if (dot.phone.canRead && !allowed) Line("Show messages on Dot", "The app needs to see your notifications for this") { Pill("Allow") { dot.phone.askToRead() } }
    else if (dot.phone.canRead) SwitchLine("Show messages on Dot", "Sender and text go to your CLASP, nowhere else", o.notices, dot::setNotices)
    Line("Send a test message") { Pill("Send", enabled = s.on) { dot.testNotice() } }
    Text("Favourite person", Type.Name, Modifier.padding(top = 16.dp)); Text("Their messages get the ${o.face(Moment.Favourite).label.lowercase()} face and a longer buzz.", Type.Small, Modifier.padding(top = 2.dp, bottom = 10.dp), colors.fg2)
    NameField(o.favourite, "Name, as in your contacts", "Favourite person", dot::setFavourite)

    Spacer(Modifier.height(20.dp)); Chapter("06", "Focus")
    Text("Quiet time, face down", Type.Name); Text("Put your CLASP face down and messages wait until you pick it up. A new time counts from the next focus.", Type.Small, Modifier.padding(top = 2.dp, bottom = 10.dp), colors.fg2)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf(0, 15, 25, 50, 90).forEach { m -> Pill(if (m == 0) "Off" else "$m min", Modifier.semantics { selected = o.focus == m }, filled = o.focus == m) { dot.setFocus(m) } }
    }

    Spacer(Modifier.height(20.dp)); Chapter("07", "Screen")
    SliderLine("Brightness", o.brightness, 5..100, "%", dot::setBrightness)
    SliderLine("Sleep after", o.sleepAfter, 4..60, " s", dot::setSleepAfter)

    Spacer(Modifier.height(20.dp)); Chapter("08", "Look")
    Line("Your CLASP") { Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { listOf("Black" to false, "White" to true).forEach { (n, w) ->
        Box(Modifier.size(48.dp).clip(CircleShape).selectable(o.white == w) { dot.setWhite(w) }.semantics { contentDescription = n }.padding(8.dp).then(if (o.white == w) Modifier.border(1.5.dp, colors.fg, CircleShape) else Modifier).padding(5.dp).background(if (w) Color(0xFFF1F1F1) else Color(0xFF1C1C1C), CircleShape).border(1.dp, colors.lineStrong, CircleShape))
    } } }
    SwitchLine("Light theme", on = o.light, set = dot::setLight)

    if (s.demo) {
        Spacer(Modifier.height(20.dp)); Chapter("09", "Demo Dot")
        SliderLine("Battery", s.battery?.percent ?: 80, 1..100, "%") { dot.demo.setBattery(dot.demo.battery.copy(percent = it)) }
        SwitchLine("Plugged in", on = s.battery?.charging == true) { dot.demo.setBattery(dot.demo.battery.copy(charging = it)) }
        Line("Ring this phone", "As if you held the button on Dot’s clock") { Pill("Ring", enabled = s.on) { dot.demo.ringPhone() } }
    }
    Spacer(Modifier.height(24.dp))
    Pill(if (s.demo) "Leave the demo" else "Disconnect ${s.name}") { dot.disconnect() }
}
