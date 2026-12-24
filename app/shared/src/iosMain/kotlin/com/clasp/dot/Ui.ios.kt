package com.clasp.dot.ui
import androidx.compose.runtime.Composable
@Composable actual fun rememberBluetoothAccess(result: (Boolean) -> Unit): () -> Unit = { result(true) } // iOS asks by itself on first use
