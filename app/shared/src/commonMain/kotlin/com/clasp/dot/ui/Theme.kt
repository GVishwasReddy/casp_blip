package com.clasp.dot.ui

import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.clasp.dot.res.Res
import com.clasp.dot.res.onest_light
import com.clasp.dot.res.onest_medium
import com.clasp.dot.res.onest_regular
import com.clasp.dot.res.onest_semibold
import org.jetbrains.compose.resources.Font

/** The website's tokens (website/src/styles/tokens.css): black, white and neutral grey. The one colour is Dot's screen. */
class Palette(
    val dark: Boolean, val bg: Color, val surface: Color, val fg: Color, val fg2: Color, val line: Color, val lineStrong: Color,
    val accent: Color, val onAccent: Color, val disc: Color, val disc2: Color, val word: Color, val word2: Color,
)
private fun g(v: Long) = Color(0xFF000000 or (v shl 16) or (v shl 8) or v)
val Night = Palette(true, g(0x07), g(0x12), g(0xE8), g(0xA6), g(0x24), g(0x74), g(0xE8), g(0x07), g(0x8C), g(0x2A), g(0xEC), g(0x8E))
val Day = Palette(false, g(0xF3), g(0xFA), g(0x14), g(0x52), g(0xD8), g(0x84), g(0x14), g(0xFA), g(0xC4), g(0xDE), g(0x1A), g(0x4A))

val LocalPalette = staticCompositionLocalOf { Night }
val LocalFont = staticCompositionLocalOf<FontFamily> { FontFamily.Default }
val colors: Palette @Composable get() = LocalPalette.current

@Composable fun Theme(light: Boolean, content: @Composable () -> Unit) {
    val onest = FontFamily(Font(Res.font.onest_light, FontWeight.Light), Font(Res.font.onest_regular, FontWeight.Normal), Font(Res.font.onest_medium, FontWeight.Medium), Font(Res.font.onest_semibold, FontWeight.SemiBold))
    CompositionLocalProvider(LocalPalette provides if (light) Day else Night, LocalFont provides onest, content = content)
}

enum class Type(val size: Int, val weight: FontWeight, val line: Float, val upper: Boolean = false) {
    Display(34, FontWeight.Normal, 1.1f, true), Title(24, FontWeight.Normal, 1.15f, true),
    Name(16, FontWeight.Medium, 1.3f), Body(15, FontWeight.Normal, 1.45f), Small(13, FontWeight.Normal, 1.4f), Figure(56, FontWeight.Light, 1f)
}
@Composable fun type(t: Type, color: Color = colors.fg) = TextStyle(
    color = color, fontFamily = LocalFont.current, fontSize = t.size.sp, fontWeight = t.weight, lineHeight = t.line.em,
    letterSpacing = if (t.upper || t == Type.Figure) (-.01).em else 0.em, fontFeatureSettings = if (t == Type.Figure) "tnum" else null,
)
@Composable fun Text(s: String, t: Type = Type.Body, modifier: Modifier = Modifier, color: Color = colors.fg, align: TextAlign = TextAlign.Start, lines: Int = Int.MAX_VALUE) =
    BasicText(if (t.upper) s.uppercase() else s, modifier, type(t, color).copy(textAlign = align), overflow = TextOverflow.Ellipsis, maxLines = lines)
