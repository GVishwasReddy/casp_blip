package com.clasp.dot.device
import platform.Foundation.NSTimeZone
import platform.Foundation.localTimeZone
import platform.Foundation.secondsFromGMT
actual fun utcOffsetMinutes() = (NSTimeZone.localTimeZone.secondsFromGMT / 60).toInt()
