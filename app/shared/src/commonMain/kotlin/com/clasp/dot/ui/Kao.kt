package com.clasp.dot.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.*
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.sp
import com.clasp.dot.device.Face
import com.clasp.dot.device.Mood
import com.clasp.dot.res.*
import org.jetbrains.compose.resources.Font
import kotlin.math.*
import kotlin.random.Random

/**
 * Dot's face, ported from website/src/lib/kao.js: same sizes, colours, glow, scanlines and timing. This is the only place
 * a face is drawn. Everything is worked out in a 360 x 360 space, of which the circle inside is seen.
 */
private const val S = 360f
private const val SAFE = 166f
private val Coral = Color(0xFFFF6B57)
val Phosphor = Color(0xFFFF8A72)
val ScreenBg = Color(0xFF0B0706)
private val Hop = setOf<Face>(Mood.Happy, Mood.Music)
private val Love = setOf<Face>(Mood.Petted, Mood.Hearts)
private const val LEFT = "(・ω・  )"; private const val RIGHT = "(  ・ω・)"; private const val UP = "(˙ω˙)"; private const val BLINK = "(－ω－)"
private val Looks = setOf(LEFT, RIGHT, UP, BLINK)

/** Where Dot is looking, -1..1 each way, down is positive. */
class Look { var x by mutableFloatStateOf(0f); var y by mutableFloatStateOf(0f); var active by mutableStateOf(false) }

private class Typing {
    var text = ""; var sub = ""; var goal = ""; var subGoal = ""
    private var shown: Face? = null; private var vi = 0; private var vt = 0f; private var tick = 0f; private var blinkIn = 2f
    var lookX = 0f; private var lookY = 0f

    fun settle(m: Face, line: String?) { text = m.faces[0]; sub = line ?: m.sub; goal = text; subGoal = sub; shown = m; vi = 0; vt = 0f }
    private fun blink(dt: Float): Float {
        blinkIn -= dt; if (blinkIn > 0) return 1f
        val p = -blinkIn / .15f; if (p >= 1) blinkIn = 2.4f + Random.nextFloat() * 3
        return 1 - sin(min(1f, p) * PI.toFloat())
    }
    fun step(dt: Float, m: Face, line: String?, look: Look) {
        val k = 1 - exp(-dt * 6); lookX += ((if (look.active) look.x else 0f) - lookX) * k; lookY += ((if (look.active) look.y else 0f) - lookY) * k
        val blink = if (m == Mood.Sleepy) 1f else blink(dt)
        if (shown != m) { shown = m; vi = 0; vt = 0f }
        vt += dt; if (vt > 2.6f) { vt = 0f; vi++ }
        var face = m.faces[vi % m.faces.size]
        if (m == Mood.Idle) face = when { blink < .4f -> BLINK; look.active && lookX < -.35f -> LEFT; look.active && lookX > .35f -> RIGHT; look.active && lookY < -.45f -> UP; else -> face }
        val subT = line ?: m.sub
        if (m == Mood.Idle && (face in Looks || text in Looks)) text = face // glances and blinks are instant
        tick += dt
        while (tick > .045f) {
            tick -= .045f
            if (!face.startsWith(text)) text = text.dropLast(1) else if (text.length < face.length) text = face.take(text.length + 1)
            if (!subT.startsWith(sub)) sub = sub.dropLast(1) else if (sub.length < subT.length && text.length == face.length) sub = subT.take(sub.length + 1)
        }
        if (face.startsWith(text)) goal = face // while the old line is deleted the size stays, so it never jumps
        if (subT.startsWith(sub)) subGoal = subT
    }
}

/** Splits a line over the fonts that have its characters, so faces look the same on every phone. */
class KaoFonts(val mono: FontFamily, private val cjk: FontFamily, private val thai: FontFamily) {
    /** Two of the arms are Arabic letters, which would turn the text around them right to left. Dot draws one character after another, so this starts with a mark that keeps that order. */
    fun spans(s: String) = buildAnnotatedString {
        if (s.any { it == '\u0669' || it == '\u0648' }) append('\u202d')
        for (c in s) { val f = when (c) { in CJK_CHARS -> cjk; in THAI_CHARS -> thai; else -> null }; if (f == null) append(c) else withStyle(SpanStyle(fontFamily = f)) { append(c) } }
    }
}
@Composable fun rememberKaoFonts(): KaoFonts {
    val mono = FontFamily(Font(Res.font.dot_mono)); val cjk = FontFamily(Font(Res.font.dot_cjk)); val thai = FontFamily(Font(Res.font.dot_thai))
    return remember(mono, cjk, thai) { KaoFonts(mono, cjk, thai) }
}

/** @param live false draws the settled face once: for tiles, and when the person has asked for less motion. */
@Composable fun KaoScreen(mood: Face, modifier: Modifier = Modifier, line: String? = null, live: Boolean = true, look: Look = remember { Look() }, prompt: Boolean = true) {
    val fonts = rememberKaoFonts(); val measurer = rememberTextMeasurer(48); val typing = remember { Typing() }
    val calm = !live || LocalCalm.current
    var time by remember { mutableFloatStateOf(0f) }
    val now by rememberUpdatedState(mood); val said by rememberUpdatedState(line)
    if (!calm) LaunchedEffect(Unit) {
        var last = 0L
        while (true) withFrameNanos { n -> val dt = if (last == 0L) 0f else min(.033f, (n - last) / 1e9f); last = n; typing.step(dt, now, said, look); time += dt }
    }
    Canvas(modifier.aspectRatio(1f).clip(androidx.compose.foundation.shape.CircleShape).semantics { contentDescription = "Dot, ${mood.label.lowercase()}" }) {
        val t = time
        if (calm) typing.settle(mood, line)
        val k = size.width / S
        withTransform({ scale(k, k, Offset.Zero) }) { drawKao(typing, mood, if (calm) 0f else t, calm, measurer, fonts, k, prompt) }
    }
}
/** Set when the phone asks for less motion. */
val LocalCalm = staticCompositionLocalOf { false }

private fun fit(w: Float, y: Float, h: Float) = min(1f, 2 * sqrt(max(0f, SAFE * SAFE - (abs(y - S / 2) + h / 2).pow(2))) / max(w, 1f))

private fun DrawScope.drawKao(s: Typing, mood: Face, t: Float, calm: Boolean, m: TextMeasurer, fonts: KaoFonts, scale: Float, prompt: Boolean) {
    drawRect(ScreenBg, size = Size(S, S))
    val unit = Density(1f, 1f) // sizes below are in the 360 space, not in the phone's
    fun lay(str: String, px: Float) = m.measure(fonts.spans(str), TextStyle(fontFamily = fonts.mono, fontSize = px.sp), softWrap = false, maxLines = 1, density = unit)
    fun put(l: TextLayoutResult, x: Float, mid: Float, c: Color, a: Float = 1f, glow: Float = 0f) =
        drawText(l, c, Offset(x, mid - l.size.height / 2f), a, if (glow > 0) Shadow(Coral, blurRadius = glow) else null)
    if (prompt) lay("dot@clasp:~$", 14f).let { put(it, S / 2 - it.size.width / 2, 55f, Phosphor, .45f) }

    val y0 = S / 2 - if (s.sub.isNotEmpty()) 14 else 0
    // room for the glance and, on a face without a second line, the cursor
    val f = fit(lay(s.goal, 46f).size.width + if (s.subGoal.isNotEmpty()) 20f else 68f, S / 2 - if (s.subGoal.isNotEmpty()) 14 else 0, 46f)
    val face = lay(s.text, 46f * f); val w = if (s.text.isEmpty()) 0f else face.size.width.toFloat(); val x0 = S / 2 - w / 2 + s.lookX * 10
    val hop = if (mood in Hop) sin(t * 8) * 3 else 0f
    if (w > 0) {
        put(face, x0 - 1.5f, y0, Color(0xFF3FD0FF), .55f); put(face, x0 + 1.5f, y0, Color(0xFFFF3B6B), .55f)
        if (mood == Mood.Dizzy) s.text.forEachIndexed { i, _ -> // each character bobs by itself
            val b = face.getBoundingBox(i)
            withTransform({ translate(0f, if (calm) 0f else sin(t * 10 + i) * 6); clipRect(x0 + b.left, -S, x0 + b.right, 2 * S) }) { put(face, x0, y0, Phosphor, glow = 18f) }
        } else put(face, x0, y0 + hop, Phosphor, glow = 18f)
    }
    val cursor = floor(t * 2).toInt() % 2 == 0
    if (cursor && s.sub.isEmpty()) drawRect(Phosphor, Offset(x0 + w + 6 * f, y0 - 20 * f), Size(18 * f, 40 * f))
    if (s.sub.isNotEmpty()) {
        val f2 = fit(lay(s.subGoal, 18f).size.width + 28f, S / 2 + 38, 20f); val l = lay(s.sub, 18 * f2)
        put(l, S / 2 - l.size.width / 2, y0 + 52, Phosphor, glow = 8f)
        if (cursor) drawRect(Phosphor, Offset(S / 2 + l.size.width / 2 + 4, y0 + 42), Size(10f, 20f))
    }
    if (mood in Love && !calm) lay("♡", 20f).let { h -> for (i in 0..3) { val p = (t * .6f + i / 4f) % 1; put(h, 99f + i * 50, S - 50 - p * 40, Phosphor, sin(p * PI.toFloat()).coerceIn(0f, 1f)) } }
    if (scale > .45f) drawRect(Lines, size = Size(S, S)) // scanlines; on a small tile they would only be a moire pattern
    drawRect(Phosphor, size = Size(S, S), alpha = .015f + if (calm) .0075f else Random.nextFloat() * .015f)
}
private val Lines = Brush.verticalGradient(0f to Color(0x38000000), 1 / 3f to Color(0x38000000), 1 / 3f to Color.Transparent, 1f to Color.Transparent, startY = 0f, endY = 3f, tileMode = TileMode.Repeated)
