package com.clasp.dot.android

import android.app.Application
import android.graphics.Color
import android.os.Bundle
import android.provider.Settings.Global
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalDensity
import androidx.window.layout.FoldingFeature
import androidx.window.layout.WindowInfoTracker
import com.clasp.dot.device.DotController
import com.clasp.dot.ui.App
import com.clasp.dot.ui.Fold
import com.clasp.dot.ui.LocalCalm
import com.clasp.dot.ui.LocalFold
import com.russhwolf.settings.Settings
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.flow.map

class DotApp : Application() {
    lateinit var phone: AndroidPhone private set
    lateinit var dot: DotController private set
    override fun onCreate() { super.onCreate(); phone = AndroidPhone(this); dot = DotController(MainScope(), Settings(), phone) }
}

class MainActivity : ComponentActivity() {
    private val app get() = application as DotApp
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val folds = WindowInfoTracker.getOrCreate(this).windowLayoutInfo(this).map { it.displayFeatures.filterIsInstance<FoldingFeature>().firstOrNull() }
        val calm = Global.getFloat(contentResolver, Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
        setContent {
            val light = app.dot.state.collectAsState().value.options.light
            LaunchedEffect(light) { val bars = if (light) SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT) else SystemBarStyle.dark(Color.TRANSPARENT); enableEdgeToEdge(bars, bars) }
            val crease by folds.collectAsState(null)
            val fold = with(LocalDensity.current) { crease?.let { f ->
                val across = f.orientation == FoldingFeature.Orientation.HORIZONTAL
                Fold(across, f.state == FoldingFeature.State.HALF_OPENED, (if (across) f.bounds.top else f.bounds.left).toDp(), (if (across) f.bounds.bottom else f.bounds.right).toDp())
            } }
            CompositionLocalProvider(LocalFold provides fold, LocalCalm provides calm) { App(app.dot) }
        }
    }
    override fun onResume() { super.onResume(); app.phone.check() } // back from the system's settings
}
