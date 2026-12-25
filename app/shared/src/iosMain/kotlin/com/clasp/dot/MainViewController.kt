package com.clasp.dot

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.window.ComposeUIViewController
import com.clasp.dot.device.DotController
import com.clasp.dot.ui.App
import com.clasp.dot.ui.LocalCalm
import com.russhwolf.settings.Settings
import kotlinx.coroutines.MainScope
import platform.UIKit.UIAccessibilityIsReduceMotionEnabled

private val dot by lazy { MainScope().let { DotController(it, Settings(), IosPhone(it)) } }

/** Called from iosApp. */
fun MainViewController() = ComposeUIViewController { CompositionLocalProvider(LocalCalm provides UIAccessibilityIsReduceMotionEnabled()) { App(dot) } }
