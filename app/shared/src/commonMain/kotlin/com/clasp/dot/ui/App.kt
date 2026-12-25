package com.clasp.dot.ui

import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.backhandler.BackHandler
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.clasp.dot.device.*

enum class Tab { Dot, Faces, Music, Settings }

/** How the screen is used. Decided from the window, not the phone model, so split screen and new shapes work too. */
enum class Shape { Cover, Stacked, Split, Tabletop }
fun shapeOf(w: Dp, h: Dp, fold: Fold?) = when {
    fold?.across == true && fold.half -> Shape.Tabletop // standing on a table, bent in the middle
    h < 500.dp && w < 560.dp -> Shape.Cover             // the outside of a flip phone
    w >= 600.dp || w > h -> Shape.Split                 // an open fold, a tablet, or any phone on its side
    else -> Shape.Stacked
}

@OptIn(ExperimentalComposeUiApi::class)
@Composable fun App(dot: DotController, startTab: Tab = Tab.Dot, maker: Maker = remember { Maker() }) {
    val s by dot.state.collectAsState()
    var tab by rememberSaveable { mutableStateOf(startTab) }
    Theme(s.options.light) {
        BackHandler(tab != Tab.Dot && s.connection != Connection.None) { tab = Tab.Dot }
        BoxWithConstraints(Modifier.fillMaxSize().background(colors.bg)) {
            val fold = LocalFold.current; val shape = shapeOf(maxWidth, maxHeight, fold); val all = maxHeight; val wide = maxWidth
            val pet = { if (s.on) dot.poke(Mood.Petted) }; val shake = { if (s.on) dot.poke(Mood.Dizzy, 3_500) }
            val stage: @Composable (Modifier) -> Unit = { Stage(maker.face?.takeIf { tab == Tab.Faces && s.connection != Connection.None }?.let(s::trying) ?: s, it, onPet = pet, onShake = shake) }
            val panel: @Composable (Modifier) -> Unit = { m -> if (s.connection == Connection.None) Connect(dot, m) else Panel(dot, s, tab, { tab = it }, maker, m) }
            val sides = WindowInsets.safeDrawing
            when (shape) {
                Shape.Cover -> Cover(dot, s, Modifier.windowInsetsPadding(sides))
                Shape.Tabletop -> Column(Modifier.fillMaxSize()) {
                    Column(Modifier.height(fold!!.start).windowInsetsPadding(sides.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal))) { Header(s); stage(Modifier.weight(1f).fillMaxWidth()) }
                    Spacer(Modifier.height(fold.end - fold.start))
                    panel(Modifier.weight(1f).windowInsetsPadding(sides.only(WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal)))
                }
                Shape.Split -> Row(Modifier.fillMaxSize()) {
                    val seam = fold?.takeIf { !it.across }
                    Column(Modifier.width(seam?.start ?: (wide * .46f)).windowInsetsPadding(sides.only(WindowInsetsSides.Vertical + WindowInsetsSides.Start))) { Header(s); stage(Modifier.weight(1f).fillMaxWidth()) }
                    Spacer(Modifier.width(if (seam != null) seam.end - seam.start else 0.dp))
                    panel(Modifier.weight(1f).fillMaxHeight().windowInsetsPadding(sides.only(WindowInsetsSides.Vertical + WindowInsetsSides.End)))
                }
                Shape.Stacked -> Column(Modifier.fillMaxSize().windowInsetsPadding(sides)) {
                    val typing = WindowInsets.ime.asPaddingValues().calculateBottomPadding() > 0.dp
                    Header(s)
                    val h by animateDpAsState(when { typing -> if (tab == Tab.Faces && maker.draft != null) all * .2f else 0.dp; s.connection == Connection.None || tab == Tab.Dot -> all * .46f; tab == Tab.Faces -> all * .30f; else -> 0.dp })
                    if (h > 1.dp) stage(Modifier.height(h).fillMaxWidth())
                    panel(Modifier.weight(1f))
                }
            }
            if (s.ringing) Ringing(Modifier.padding(top = if (shape == Shape.Tabletop) fold!!.end else 0.dp).windowInsetsPadding(sides)) { dot.foundPhone() }
        }
    }
}

/** Over everything while Dot looks for this phone. A tap anywhere stops it. */
@Composable private fun Ringing(modifier: Modifier, found: () -> Unit) = Box(Modifier.fillMaxSize().background(colors.bg).press(onClick = found)) {
    Column(modifier.fillMaxSize().padding(24.dp), Arrangement.spacedBy(16.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
        Text("Dot is looking for your phone.", Type.Title, align = TextAlign.Center)
        Pill("Here it is", filled = true, onClick = found)
    }
}

@Composable private fun Header(s: DotState) = Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 12.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
    Text("CLASP", Type.Name); Text(status(s), Type.Small, color = colors.fg2)
}
internal fun status(s: DotState) = when (s.connection) {
    Connection.None -> "Not connected"; Connection.Connecting -> "Connecting"; Connection.Lost -> "Out of range"; Connection.On -> if (s.demo) "Demo Dot" else "Connected"
}

@Composable private fun Panel(dot: DotController, s: DotState, tab: Tab, go: (Tab) -> Unit, maker: Maker, modifier: Modifier) = Column(modifier) {
    Crossfade(tab, Modifier.weight(1f)) { t ->
        when (t) { Tab.Dot -> DotScreen(dot, s); Tab.Faces -> FacesScreen(dot, s, maker); Tab.Music -> MusicScreen(dot, s); Tab.Settings -> SettingsScreen(dot, s) }
    }
    val c = colors
    Row(Modifier.fillMaxWidth()) { // the website's rail, laid on its side: the ruled line is heavier over where you are
        Tab.entries.forEach { t ->
            val on = t == tab
            Column(Modifier.weight(1f).clickable(role = Role.Tab) { go(t) }.semantics { selected = on }, horizontalAlignment = Alignment.CenterHorizontally) {
                Box(Modifier.fillMaxWidth().height(2.dp)) { Box(Modifier.fillMaxWidth().height(if (on) 2.dp else 1.dp).background(if (on) c.fg else c.line)) }
                Text(t.name, Type.Small, Modifier.padding(vertical = 17.dp), if (on) c.fg else c.fg2, lines = 1)
            }
        }
    }
}

/** The outside of a flip phone: just Dot. Swipe to change its face. */
@Composable private fun Cover(dot: DotController, s: DotState, modifier: Modifier) = BoxWithConstraints(modifier.fillMaxSize().padding(12.dp), Alignment.Center) {
    if (s.connection == Connection.None) { Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text("Connect your CLASP", Type.Title, align = TextAlign.Center); Text("Open your phone to search, or try the demo Dot here.", Type.Small, color = colors.fg2, align = TextAlign.Center)
        Pill("Try the demo", filled = true) { dot.connect(dot.demo) }
    }; return@BoxWithConstraints }
    val choices = remember(s.options.own) { listOf<Face?>(null) + s.options.own + Mood.entries.drop(1) }
    val pages = rememberPagerState(choices.indexOf(s.pinned).coerceAtLeast(0)) { choices.size }
    LaunchedEffect(pages, choices) { var first = true; snapshotFlow { pages.settledPage }.collect { if (!first && choices[it] != dot.state.value.pinned) dot.pin(choices[it]); first = false } }
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) { Text(status(s), Type.Small, color = colors.fg2); Text(s.battery?.let { "${it.percent}%" + if (it.charging) " charging" else "" } ?: "", Type.Small) }
        HorizontalPager(pages, Modifier.weight(1f).fillMaxWidth(), beyondViewportPageCount = 0) { i ->
            Box(Modifier.fillMaxSize(), Alignment.Center) {
                val here = i == pages.settledPage
                KaoScreen(if (here) s.mood else choices[i] ?: Mood.Idle, Modifier.fillMaxHeight().aspectRatio(1f).border(1.dp, colors.line, CircleShape).clip(CircleShape).press { if (s.on) dot.poke(Mood.Petted) }, if (here) s.sub else null, live = here)
            }
        }
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Text(choices[pages.currentPage]?.label ?: "Automatic", Type.Name)
            Text(if (s.finding) "Stop" else "Find", Type.Name, Modifier.press(s.on) { dot.find(!s.finding) }.padding(12.dp), if (s.on) colors.fg else colors.fg2)
        }
    }
}
