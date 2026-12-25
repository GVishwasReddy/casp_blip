package com.clasp.dot

import com.clasp.dot.device.NoPhone
import com.clasp.dot.device.Phone
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import platform.AudioToolbox.AudioServicesPlayAlertSound

/** iPhone keeps notifications and music to itself, but it can ring when Dot looks for it. On silent it only vibrates. */
class IosPhone(private val scope: CoroutineScope) : Phone by NoPhone {
    private var ringing: Job? = null
    @OptIn(ExperimentalForeignApi::class)
    override fun ring(found: () -> Unit) { hush(); ringing = scope.launch { while (true) { AudioServicesPlayAlertSound(1005u); delay(1_500) } } }
    override fun hush() { ringing?.cancel(); ringing = null }
}
