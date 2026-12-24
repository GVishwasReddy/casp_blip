package com.clasp.dot.device
actual fun utcOffsetMinutes() = java.util.TimeZone.getDefault().getOffset(System.currentTimeMillis()) / 60_000
