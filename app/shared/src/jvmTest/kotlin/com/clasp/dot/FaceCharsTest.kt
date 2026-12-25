package com.clasp.dot

import com.clasp.dot.device.OwnFace
import java.io.File
import kotlin.test.*

class FaceCharsTest {
    /** The editor offers exactly what Dot's face font has: tools/bake_fonts.py makes it from the texts in faces.h, a space, a heart and a note. */
    @Test fun sameCharactersAsTheDevice() {
        val h = generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, "simulator/core/faces.h") }.first { it.exists() }.readText()
        val texts = Regex("\"((?:[^\"\\\\]|\\\\.)*)\"").findAll(h).joinToString("") { it.groupValues[1].replace("\\\\", "\\") }
        assertEquals((texts + " ♡♪").toSet().sorted(), OwnFace.CHARS.sorted())
    }
}
