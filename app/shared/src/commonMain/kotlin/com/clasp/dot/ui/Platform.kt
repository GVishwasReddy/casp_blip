package com.clasp.dot.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.unit.Dp

/** Returns a function that makes sure Bluetooth may be used, asking the person if needed. */
@Composable expect fun rememberBluetoothAccess(result: (Boolean) -> Unit): () -> Unit

/** A crease in the screen, in window coordinates. [across]: it runs left to right, as on a flip phone. [half]: it is part-way folded. */
data class Fold(val across: Boolean, val half: Boolean, val start: Dp, val end: Dp)
val LocalFold = staticCompositionLocalOf<Fold?> { null }
