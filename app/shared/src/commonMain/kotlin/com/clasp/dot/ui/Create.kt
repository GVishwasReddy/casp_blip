package com.clasp.dot.ui

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.*
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.clasp.dot.device.*
import kotlin.time.Clock

enum class FacePart { Faces, Moments, Create }

/** A face being made. [at] is the version being worked on; [id] is null until it is saved. */
data class Draft(val id: String? = null, val name: String = "", val line: String = "", val versions: List<String> = listOf(Parts().toString()), val at: Int = 0) {
    val text get() = versions[at]
    fun with(face: String) = copy(versions = versions.mapIndexed { i, v -> if (i == at) face else v })
    private val sub get() = line.trim().let { if (it.isEmpty()) "" else "> $it" }
    /** For Dot's screen while it is made: starts at the version being worked on. */
    val preview get() = OwnFace("draft", name.ifBlank { "your face" }, sub, versions.drop(at) + versions.take(at))
    val ready get() = versions.any { it.isNotBlank() }
    fun finished(id: String) = OwnFace(id, name.trim().ifEmpty { "My face" }, sub, versions.filter { it.isNotBlank() })
}
/** Kept above the tabs, so looking at another one does not lose a half-made face. */
class Maker {
    var part by mutableStateOf(FacePart.Faces); var draft by mutableStateOf<Draft?>(null)
    val face get() = draft?.takeIf { part == FacePart.Create }?.preview
    fun edit(f: OwnFace) { draft = Draft(f.id, f.label, f.sub.removePrefix("> "), f.faces) }
}
/** The same Dot, trying on [f]. */
fun DotState.trying(f: Face) = copy(connection = Connection.On, finding = false, ringing = false, reaction = f, line = null)

@Composable fun FaceEditor(dot: DotController, s: DotState, maker: Maker, d: Draft) {
    val c = colors; val fonts = rememberKaoFonts(); val set = { n: Draft -> maker.draft = n }
    var refused by remember { mutableStateOf(false) }; var sure by remember { mutableStateOf(false) }
    val parts = remember(d.text) { Parts.of(d.text) }
    FlowRow(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(8.dp)) {
        d.versions.indices.forEach { i -> Pill("${i + 1}", Modifier.semantics { selected = i == d.at; contentDescription = "Version ${i + 1}" }, filled = i == d.at) { set(d.copy(at = i)) } }
        if (d.versions.size < OwnFace.VERSIONS) Pill("Add version") { set(d.copy(versions = d.versions + d.text, at = d.versions.size)) }
        if (d.versions.size > 1) Pill("Remove") { set(d.copy(versions = d.versions.filterIndexed { i, _ -> i != d.at }, at = maxOf(0, d.at - 1))) }
    }
    Text("Dot switches between versions, so a small change makes it move.", Type.Small, Modifier.padding(top = 8.dp, bottom = 8.dp), c.fg2)

    val now = parts ?: Parts()
    fun pick(p: Parts) { refused = false; set(d.with(p.toString())) }
    Pieces("Eyes", Parts.EYES.map { "${it.first} ${it.second}" }, parts?.eyes, fonts) { pick(now.copy(eyes = it)) }
    Pieces("Mouth", Parts.MOUTHS, parts?.mouth, fonts) { pick(now.copy(mouth = it)) }
    Pieces("Cheeks", Parts.CHEEKS.map { "${it.first} ${it.second}" }, parts?.cheeks, fonts) { pick(now.copy(cheeks = it)) }
    Pieces("Arms", Parts.ARMS.map { it.joinToString("").toList().joinToString(" ") }, parts?.arms, fonts) { pick(now.copy(arms = it)) }
    Pieces("Extra", Parts.EXTRAS, parts?.extra, fonts) { pick(now.copy(extra = it)) }

    Label("Or type it", when { refused -> "Dot cannot draw that character."; parts == null -> "Choosing a piece above starts over from a plain face."; else -> "Up to ${OwnFace.LENGTH} characters" })
    Field(d.text, "(・ω・)", "Face", { inOrder(fonts.spans(it.text), it.length) }, type(Type.Title).copy(fontFamily = fonts.mono), plain = true) { t -> refused = t.any { it !in OwnFace.CHARS }; set(d.with(OwnFace.face(t))) }
    Label("Line under it", "Up to ${OwnFace.LINE} characters, or leave it empty")
    Field(d.line, "yay!!", "Line under it") { set(d.copy(line = OwnFace.line(it))) }
    Label("Name", null)
    Field(d.name, "My face", "Name") { set(d.copy(name = it.filter { ch -> ch >= ' ' }.take(OwnFace.NAME))) }

    fun save(): OwnFace { val f = d.finished(d.id ?: "own-${Clock.System.now().toEpochMilliseconds().toString(36)}"); dot.saveFace(f); maker.draft = null; return f }
    FlowRow(Modifier.padding(top = 24.dp), Arrangement.spacedBy(10.dp), Arrangement.spacedBy(10.dp)) {
        Pill("Save", filled = true, enabled = d.ready) { save() }
        if (s.pinned == null || s.pinned.id != d.id) Pill("Save and keep on", enabled = d.ready) { dot.pin(save()) }
        Pill("Cancel") { maker.draft = null }
        if (d.id != null) Pill(if (sure) "Tap again to delete" else "Delete") { if (sure) { dot.deleteFace(d.id); maker.draft = null } else sure = true }
    }
}

/** The cursor's place when [shown] has the ordering mark in front of the [length] characters typed. */
private fun inOrder(shown: androidx.compose.ui.text.AnnotatedString, length: Int) = TransformedText(shown, (shown.length - length).let { extra -> object : OffsetMapping {
    override fun originalToTransformed(offset: Int) = offset + extra
    override fun transformedToOriginal(offset: Int) = (offset - extra).coerceAtLeast(0)
} })

@Composable private fun Label(name: String, note: String?) = Column(Modifier.padding(top = 18.dp, bottom = 8.dp).semantics(true) { liveRegion = LiveRegionMode.Polite }) { Text(name, Type.Name); if (note != null) Text(note, Type.Small, color = colors.fg2) }

/** One row of pieces. [on] is null when the face was typed. */
@Composable private fun Pieces(name: String, all: List<String>, on: Int?, fonts: KaoFonts, pick: (Int) -> Unit) {
    val c = colors
    Text(name, Type.Name, Modifier.padding(top = 10.dp, bottom = 6.dp))
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState())) {
        all.forEachIndexed { i, p ->
            Box(Modifier.height(48.dp).widthIn(min = 52.dp).border(if (i == on) 2.dp else .5.dp, if (i == on) c.fg else c.line).clickable(role = Role.RadioButton) { pick(i) }
                .clearAndSetSemantics { contentDescription = "$name ${i + 1} of ${all.size}"; selected = i == on; role = Role.RadioButton; onClick { pick(i); true } }.padding(horizontal = 10.dp), Alignment.Center) {
                if (p.isBlank()) Text("None", Type.Small, color = c.fg2) else BasicText(fonts.spans(p), style = TextStyle(color = c.fg, fontFamily = fonts.mono, fontSize = 17.sp), maxLines = 1)
            }
        }
    }
}

@Composable private fun Field(value: String, hint: String, label: String, look: VisualTransformation = VisualTransformation.None, style: TextStyle = type(Type.Body), plain: Boolean = false, set: (String) -> Unit) {
    val c = colors; val focus = LocalFocusManager.current
    Box(Modifier.fillMaxWidth().border(1.dp, c.line).padding(16.dp)) {
        if (value.isEmpty()) BasicText(look.filter(androidx.compose.ui.text.AnnotatedString(hint)).text, style = style.copy(color = c.fg2))
        BasicTextField(value, set, Modifier.fillMaxWidth().semantics { contentDescription = label }, textStyle = style, cursorBrush = SolidColor(c.fg), singleLine = true, visualTransformation = look,
            keyboardOptions = KeyboardOptions(if (label == "Name") KeyboardCapitalization.Sentences else KeyboardCapitalization.None, autoCorrectEnabled = !plain, imeAction = ImeAction.Done), keyboardActions = KeyboardActions { focus.clearFocus() })
    }
}
