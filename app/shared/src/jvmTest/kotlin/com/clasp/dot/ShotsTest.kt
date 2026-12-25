package com.clasp.dot

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import com.clasp.dot.device.*
import com.clasp.dot.ui.*
import com.russhwolf.settings.MapSettings
import kotlinx.coroutines.*
import org.jetbrains.skia.EncodedImageFormat
import java.io.File
import kotlin.test.*

/** Draws the app at the sizes of real phones. SHOTS=<folder> keeps the pictures; without it this only checks that nothing crashes. */
class ShotsTest {
    private class Case(val name: String, val w: Int, val h: Int, val tab: Tab = Tab.Dot, val fold: Fold? = null, val connected: Boolean = true, val scale: Float = 1f, val make: Maker.() -> Unit = {}, val setup: DotController.() -> Unit = {})
    private fun DotController.own() { saveFace(OwnFace("own-1", "Party", "> woo", listOf("٩(◕ᗜ◕)و✧"))); saveFace(OwnFace("own-2", "Sleepy cat", "", listOf("(=^－ω－^=)zzZ"))) }
    private val editing: Maker.() -> Unit = { part = FacePart.Create; draft = Draft("own-1", "Party", "woo hoo", listOf(Parts(2, 5, 1, 2, 5).toString(), Parts(4, 5, 1, 1, 5).toString())) }
    private val cases = listOf(
        Case("slab-connect", 411, 891, connected = false), Case("slab-dot", 411, 891), Case("slab-faces", 411, 891, Tab.Faces) { pin(Mood.Cool) },
        Case("slab-music", 411, 891, Tab.Music) { command(Command.Play) }, Case("slab-settings", 411, 891, Tab.Settings), Case("slab-dot-tall", 411, 1700), Case("slab-settings-tall", 411, 1900, Tab.Settings),
        Case("create-empty", 411, 891, Tab.Faces, make = { part = FacePart.Create }), Case("create-list", 411, 891, Tab.Faces, make = { part = FacePart.Create }) { own() }, Case("create-faces", 411, 891, Tab.Faces) { own() },
        Case("create-edit", 411, 891, Tab.Faces, make = editing), Case("create-edit-tall", 411, 1800, Tab.Faces, make = editing), Case("create-small", 360, 640, Tab.Faces, make = editing), Case("create-fold", 790, 850, Tab.Faces, Fold(false, false, 395.dp, 395.dp), make = editing),
        Case("create-half", 411, 960, Tab.Faces, Fold(true, true, 480.dp, 480.dp), make = editing), Case("create-bigtext", 360, 891, Tab.Faces, scale = 1.6f, make = editing), Case("create-light", 411, 891, Tab.Faces, make = editing) { setLight(true); setWhite(true) },
        Case("create-order", 411, 1800, Tab.Faces, make = { part = FacePart.Create; draft = Draft(versions = listOf("٩(^_^)و!!")) }),
        Case("slab-ringing", 411, 891) { demo.ringPhone() }, Case("flip-half-ringing", 411, 960, fold = Fold(true, true, 480.dp, 480.dp)) { demo.ringPhone() }, Case("flip-cover-ringing", 360, 374) { demo.ringPhone() },
        Case("slab-light", 411, 891) { setLight(true); setWhite(true); pin(Mood.Hearts) }, Case("slab-small", 360, 640), Case("slab-bigtext", 411, 891, scale = 1.6f), Case("slab-side", 891, 411, Tab.Faces) { pin(Mood.Happy) },
        Case("fold-open", 790, 850, Tab.Faces, Fold(false, false, 395.dp, 395.dp)) { pin(Mood.Petted) }, Case("fold-book", 790, 850, Tab.Dot, Fold(false, true, 385.dp, 405.dp)), Case("fold-outside", 360, 860),
        Case("flip-open", 411, 960, fold = Fold(true, false, 480.dp, 480.dp)), Case("flip-half", 411, 960, Tab.Music, Fold(true, true, 480.dp, 480.dp)) { command(Command.Play) },
        Case("flip-half-dot", 411, 960, fold = Fold(true, true, 480.dp, 480.dp)), Case("flip-cover", 411, 454) { pin(Mood.Happy) }, Case("flip-cover-small", 360, 374), Case("flip-cover-connect", 360, 374, connected = false),
    )
    @Test fun everyShapeDraws() {
        val out = System.getenv("SHOTS")?.let { File(it).apply { mkdirs() } }
        for (c in cases) runBlocking {
            val scope = CoroutineScope(coroutineContext + Job())
            val dot = DotController(scope, MapSettings())
            if (c.connected) { dot.connect(dot.demo); withTimeout(5_000) { while (dot.state.value.battery == null || dot.state.value.song == null) delay(20) }; c.setup(dot); delay(60) }
            ImageComposeScene(c.w * 2, c.h * 2, Density(2f, c.scale), coroutineContext = Dispatchers.Unconfined) { CompositionLocalProvider(LocalFold provides c.fold) { App(dot, c.tab, Maker().apply(c.make)) } }.let { scene ->
                var t = 0L; repeat(110) { scene.render(t); t += 16_666_667 }
                val png = scene.render(t).encodeToData(EncodedImageFormat.PNG)!!.bytes
                scene.close(); assertTrue(png.size > 5_000, c.name); out?.resolve("${c.name}.png")?.writeBytes(png)
            }
            scope.cancel()
        }
    }
}
