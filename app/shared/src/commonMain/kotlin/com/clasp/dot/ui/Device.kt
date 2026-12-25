package com.clasp.dot.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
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
import com.clasp.dot.res.*
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.painterResource
import kotlin.math.abs

// The device is the website's model in the website's light, as pictures made by tools/device/render.mjs, which also prints these.
// Dot's face is drawn live between the device and the reflections in its glass. Parts of the picture's width and height:
private const val ASPECT = .7279f
private const val LEFT = .0787f; private const val RIGHT = .8712f; private const val TOP = .3337f; private const val BOTTOM = .9378f // the screen: an oval, as the device is turned a little
private const val GLASS = 1.05f // the glass reaches a little past it

/** The CLASP hanging from its ring. Drag to swing it (hard enough and Dot gets dizzy), tap the screen to pet Dot. */
@Composable fun Clasp(state: DotState, height: Dp, modifier: Modifier = Modifier, onPet: () -> Unit = {}, onShake: () -> Unit = {}) {
    val angle = remember { Animatable(0f) }; val scope = rememberCoroutineScope(); val look = remember { Look() }
    val white = state.options.white; val shake by rememberUpdatedState(onShake); val pet by rememberUpdatedState(onPet)
    Box(modifier.size(height * ASPECT, height).graphicsLayer { rotationZ = angle.value; transformOrigin = TransformOrigin(.5f, .03f) }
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
        Image(painterResource(if (white) Res.drawable.device_white else Res.drawable.device_black), null, Modifier.fillMaxSize())
        val across = height * (BOTTOM - TOP); val wide = height * ASPECT * (RIGHT - LEFT)
        KaoScreen(state.mood, Modifier.offset(height * ASPECT * LEFT - (across - wide) / 2, height * TOP).size(across).graphicsLayer { scaleX = wide / across }
            .pointerInput(Unit) { detectTapGestures { pet() } }.semantics { onClick("Pet Dot") { pet(); true } }, state.sub, look = look)
        val glass = painterResource(Res.drawable.device_glass)
        Canvas(Modifier.fillMaxSize()) {
            val half = Size(size.width * (RIGHT - LEFT), size.height * (BOTTOM - TOP)) * (GLASS / 2); val mid = Offset(size.width * (LEFT + RIGHT) / 2, size.height * (TOP + BOTTOM) / 2)
            clipPath(Path().apply { addOval(Rect(mid.x - half.width, mid.y - half.height, mid.x + half.width, mid.y + half.height)) }) {
                drawIntoCanvas { it.saveLayer(Rect(Offset.Zero, size), Paint().apply { blendMode = BlendMode.Screen }) } // light on top of light
                with(glass) { draw(size) }
                drawIntoCanvas { it.restore() }
            }
        }
    }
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
