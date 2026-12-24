package com.clasp.dot.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import kotlin.math.roundToInt

/** "01  Dot ———", the ruled line that opens each part, as on the website. */
@Composable fun Chapter(n: String, name: String, modifier: Modifier = Modifier) = Row(modifier.fillMaxWidth().padding(vertical = 12.dp).semantics(true) { heading() }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
    Text(n, Type.Small, color = colors.fg2); Text(name, Type.Small)
    Box(Modifier.weight(1f).height(1.dp).background(colors.line))
}

@Composable fun Pill(label: String, modifier: Modifier = Modifier, filled: Boolean = false, enabled: Boolean = true, onClick: () -> Unit) {
    val c = colors; val i = remember { MutableInteractionSource() }; val down by i.collectIsPressedAsState()
    val a by animateFloatAsState(if (!enabled) .4f else if (down) .7f else 1f)
    Box(modifier.alpha(a).heightIn(min = 48.dp).clip(CircleShape).then(if (filled) Modifier.background(c.accent) else Modifier.border(1.dp, c.lineStrong, CircleShape))
        .clickable(i, null, enabled, role = Role.Button, onClick = onClick).padding(horizontal = 20.dp, vertical = 12.dp), Alignment.Center) {
        Text(label, Type.Name, color = if (filled) c.onAccent else c.fg, lines = 1)
    }
}

/** A line of a list: name, an explanation if it needs one, and something at the end. */
@Composable fun Line(name: String, note: String? = null, modifier: Modifier = Modifier, end: @Composable () -> Unit = {}) {
    val line = colors.line
    Row(modifier.fillMaxWidth().drawBehind { drawRect(line, Offset(0f, size.height - 1.dp.toPx()), Size(size.width, 1.dp.toPx())) }.heightIn(min = 60.dp).padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        Column(Modifier.weight(1f)) { Text(name, Type.Name); if (note != null) Text(note, Type.Small, color = colors.fg2) }
        end()
    }
}
@Composable fun SwitchLine(name: String, note: String? = null, on: Boolean, set: (Boolean) -> Unit) = Line(name, note, Modifier.toggleable(on, set)) {
    val c = colors; val x by animateFloatAsState(if (on) 1f else 0f)
    Canvas(Modifier.size(46.dp, 26.dp)) {
        val r = size.height / 2
        drawRoundRect(if (on) c.accent else c.line, cornerRadius = androidx.compose.ui.geometry.CornerRadius(r))
        drawCircle(if (on) c.onAccent else c.fg2, r - 4.dp.toPx(), Offset(r + (size.width - 2 * r) * x, r))
    }
}
private fun Modifier.toggleable(on: Boolean, set: (Boolean) -> Unit) = clickable(role = Role.Switch) { set(!on) }.semantics { toggleableState = androidx.compose.ui.state.ToggleableState(on) }

/** Only tells Dot when you let go. */
@Composable fun SliderLine(name: String, value: Int, range: IntRange, unit: String, set: (Int) -> Unit) {
    var held by remember { mutableStateOf<Int?>(null) }; val v = held ?: value; val c = colors; val done by rememberUpdatedState(set)
    Column(Modifier.fillMaxWidth().padding(vertical = 12.dp)) {
        Row { Text(name, Type.Name, Modifier.weight(1f)); Text("$v$unit", Type.Name, color = c.fg2) }
        Canvas(Modifier.fillMaxWidth().height(44.dp)
            .semantics { contentDescription = name; progressBarRangeInfo = ProgressBarRangeInfo(v.toFloat(), range.first.toFloat()..range.last.toFloat()); setProgress { done(it.roundToInt().coerceIn(range)); true } }
            .pointerInput(range) {
                fun at(x: Float) = (range.first + (x / size.width).coerceIn(0f, 1f) * (range.last - range.first)).roundToInt()
                detectHorizontalDragGestures(onDragEnd = { held?.let { done(it) }; held = null }, onDragCancel = { held = null }) { p, _ -> p.consume(); held = at(p.position.x) }
            }
            .pointerInput(range) { detectTapGestures { done((range.first + (it.x / size.width).coerceIn(0f, 1f) * (range.last - range.first)).roundToInt()) } }) {
            val r = 9.dp.toPx(); val y = size.height / 2; val x = r + (size.width - 2 * r) * (v - range.first) / (range.last - range.first)
            drawLine(c.line, Offset(0f, y), Offset(size.width, y), 2.dp.toPx()); drawLine(c.fg, Offset(0f, y), Offset(x, y), 2.dp.toPx()); drawCircle(c.accent, r, Offset(x, y))
        }
    }
}

@Composable fun NameField(value: String, hint: String, label: String, set: (String) -> Unit) {
    var s by remember { mutableStateOf(value) }; val focus = LocalFocusManager.current; val c = colors
    Box(Modifier.fillMaxWidth().border(1.dp, c.line).padding(16.dp)) {
        if (s.isEmpty()) Text(hint, color = c.fg2)
        BasicTextField(s, { s = it.take(30); set(s) }, Modifier.fillMaxWidth().semantics { contentDescription = label }, textStyle = type(Type.Body), cursorBrush = SolidColor(c.fg), singleLine = true,
            keyboardOptions = KeyboardOptions(KeyboardCapitalization.Words, imeAction = ImeAction.Done), keyboardActions = KeyboardActions { focus.clearFocus() })
    }
}

/** Battery as the website would draw it: a hairline that fills. */
@Composable fun Gauge(part: Float, modifier: Modifier = Modifier) {
    val c = colors; val p by animateFloatAsState(part)
    Canvas(modifier.fillMaxWidth().height(4.dp)) { drawRect(c.line); drawRect(c.fg, size = Size(size.width * p, size.height)) }
}
fun Modifier.press(enabled: Boolean = true, onClick: () -> Unit) = clickable(enabled = enabled, role = Role.Button, onClick = onClick)
val Clear = Color.Transparent
