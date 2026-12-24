package com.clasp.dot.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.min
import com.clasp.dot.device.DotState
import kotlinx.coroutines.launch
import kotlin.math.abs

// The device, in units of its own radius: ring on top, tab, round body, round screen.
private const val HEIGHT = 2.72f // ring top to body bottom
private const val SCREEN = .80f

/** The CLASP hanging from its ring. Drag to swing it (hard enough and Dot gets dizzy), tap the screen to pet Dot. */
@Composable fun Clasp(state: DotState, height: Dp, modifier: Modifier = Modifier, onPet: () -> Unit = {}, onShake: () -> Unit = {}) {
    val r = height / HEIGHT; val angle = remember { Animatable(0f) }; val scope = rememberCoroutineScope(); val look = remember { Look() }
    val white = state.options.white; val shake by rememberUpdatedState(onShake); val pet by rememberUpdatedState(onPet)
    Box(modifier.size(r * 2.1f, height).graphicsLayer { rotationZ = angle.value; transformOrigin = TransformOrigin(.5f, .1f) }
        .pointerInput(Unit) {
            var turns = 0; var way = 0f
            fun drop() { look.active = false; scope.launch { angle.animateTo(0f, spring(.18f, Spring.StiffnessLow)) } }
            detectDragGestures(onDragStart = { turns = 0; way = 0f; look.active = true }, onDragEnd = { drop() }, onDragCancel = { drop() }) { change, d ->
                change.consume()
                scope.launch { angle.snapTo((angle.value - d.x / size.width * 38).coerceIn(-32f, 32f)) }
                look.x = ((change.position.x / size.width) * 2 - 1).coerceIn(-1f, 1f); look.y = ((change.position.y / size.height) * 2 - 1).coerceIn(-1f, 1f)
                if (abs(d.x) > 6 && d.x * way <= 0) { if (way != 0f && ++turns == 4) { turns = 0; shake() }; way = d.x }
            }
        }) {
        Canvas(Modifier.fillMaxSize()) { drawClasp(white) }
        KaoScreen(state.mood, Modifier.align(Alignment.BottomCenter).padding(bottom = r * (1 - SCREEN)).size(r * 2 * SCREEN)
            .pointerInput(Unit) { detectTapGestures { pet() } }.semantics { onClick("Pet Dot") { pet(); true } }, state.sub, look = look)
    }
}

private fun DrawScope.drawClasp(white: Boolean) {
    val r = size.height / HEIGHT; val cx = size.width / 2; val cy = size.height - r
    fun grey(v: Int) = Color(v, v, v)
    val hi = if (white) grey(0xFA) else grey(0x4A); val mid = if (white) grey(0xDC) else grey(0x26); val lo = if (white) grey(0xA8) else grey(0x12)
    val metal = Brush.linearGradient(listOf(grey(0xF4), grey(0x8A), grey(0xD8), grey(0x6A)), Offset(cx - r * .3f, 0f), Offset(cx + r * .3f, r * .6f))
    // tab, then the ring through it
    val tab = Size(r * .5f, r * .5f); val tl = Offset(cx - tab.width / 2, cy - r * 1.24f)
    drawRoundRect(Brush.verticalGradient(listOf(mid, lo), tl.y, tl.y + tab.height), tl, tab, CornerRadius(r * .1f))
    drawRoundRect(if (white) grey(0xFF) else grey(0x60), tl, tab, CornerRadius(r * .1f), Stroke(r * .014f))
    drawRoundRect(if (white) grey(0x9A) else grey(0x05), Offset(cx - r * .09f, tl.y + r * .08f), Size(r * .18f, r * .09f), CornerRadius(r * .05f))
    drawCircle(metal, r * .245f, Offset(cx, r * .285f), style = Stroke(r * .07f))
    drawRoundRect(metal, Offset(cx - r * .03f, r * .46f), Size(r * .06f, r * .17f), CornerRadius(r * .03f)) // the link between them
    // body, its lit edge, and the step down to the glass
    drawCircle(Brush.radialGradient(0f to mid, .82f to mid, .93f to hi, 1f to lo, center = Offset(cx, cy), radius = r), r, Offset(cx, cy))
    drawCircle(Brush.linearGradient(listOf(Color.White.copy(if (white) .9f else .34f), Color.Transparent, Color.White.copy(if (white) .5f else .12f)), Offset(cx - r * .7f, cy - r * .7f), Offset(cx + r * .7f, cy + r * .7f)), r * .985f, Offset(cx, cy), style = Stroke(r * .018f))
    drawCircle(Brush.linearGradient(listOf(lo, hi), Offset(cx - r * .6f, cy - r * .6f), Offset(cx + r * .6f, cy + r * .6f)), r * (SCREEN + .035f), Offset(cx, cy))
    drawCircle(ScreenBg, r * (SCREEN + .012f), Offset(cx, cy))
}

/** The page behind the device, as on the website: a pale disc and the name, giant, running off both edges. */
@Composable fun Stage(state: DotState, modifier: Modifier = Modifier, word: Boolean = true, onPet: () -> Unit, onShake: () -> Unit) {
    val c = colors; val m = rememberTextMeasurer(); val font = LocalFont.current
    BoxWithConstraints(modifier.clipToBounds(), Alignment.Center) {
        val h = min(maxHeight * .92f, maxWidth * 1.12f)
        Box(Modifier.fillMaxSize().drawBehind {
            val d = h.toPx(); val mid = Offset(size.width / 2, size.height / 2)
            drawCircle(Brush.verticalGradient(listOf(c.disc.copy(if (c.dark) .55f else .7f), c.disc2.copy(.35f)), mid.y - d * .46f, mid.y + d * .46f), d * .46f, mid)
            if (word) {
                val px = 200f; val l = m.measure("CLASP", TextStyle(fontFamily = font, fontWeight = FontWeight.SemiBold, fontSize = (px / density / fontScale).sp1, letterSpacing = (-.03).em))
                val k = minOf(size.width * 1.1f / l.size.width, size.height * .42f / (px * .72f))
                with(drawContext.transform) { translate(mid.x - l.size.width * k / 2, mid.y - d * .47f - l.size.height * k * .1f); scale(k, k, Offset.Zero) }
                drawText(l, Brush.verticalGradient(listOf(c.word, c.word2.copy(.25f)), l.size.height * .2f, l.size.height * .85f))
                with(drawContext.transform) { scale(1 / k, 1 / k, Offset.Zero); translate(-(mid.x - l.size.width * k / 2), -(mid.y - d * .47f - l.size.height * k * .1f)) }
            }
        })
        Clasp(state, h, onPet = onPet, onShake = onShake)
    }
}
private val Float.sp1 get() = androidx.compose.ui.unit.TextUnit(this, androidx.compose.ui.unit.TextUnitType.Sp)
