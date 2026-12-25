package com.clasp.dot.device

/** A face the person made. Only from characters Dot can draw, so a real one can show it too. */
data class OwnFace(override val id: String, override val label: String, override val sub: String, override val faces: List<String>) : Face {
    companion object {
        const val VERSIONS = 3; const val LENGTH = 18; const val LINE = 20; const val NAME = 20
        /** What is in Dot's face font: the characters of simulator/core/faces.h. FaceCharsTest compares them. */
        val CHARS: Set<Char> = Mood.entries.flatMap { m -> (m.faces + m.sub + m.id).flatMap { it.toList() } }.toSet() + " \u2661\u266a\u02d9\uff0d\u03c9".toSet()
        private val LINE_CHARS = (' '..'~').toSet() + "\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20b9\u20ac\u2661\u266a".toSet()
        fun face(s: String) = s.filter { it in CHARS }.take(LENGTH)
        fun line(s: String) = s.filter { it in LINE_CHARS }.take(LINE)

        // kept as text: no part can hold the characters between them
        private const val NEXT = '\u001e'; private const val PART = '\u001f'
        fun write(all: List<OwnFace>) = all.joinToString("$NEXT") { (listOf(it.id, it.label.filter { c -> c >= ' ' }, it.sub) + it.faces).joinToString("$PART") }
        fun read(s: String) = s.split(NEXT).mapNotNull { l -> l.split(PART).takeIf { it.size > 3 }?.let { OwnFace(it[0], it[1], it[2], it.drop(3)) } }
    }
}

/** A face put together from ready pieces: places in the lists below. */
data class Parts(val eyes: Int = 0, val mouth: Int = 0, val cheeks: Int = 0, val arms: Int = 0, val extra: Int = 0) {
    override fun toString(): String {
        val (l, r) = EYES[eyes]; val (cl, cr) = CHEEKS[cheeks]; val a = ARMS[arms]
        return a[0] + "(" + a[1] + cl + l + MOUTHS[mouth] + r + cr + a[2] + ")" + a[3] + EXTRAS[extra]
    }
    companion object {
        val EYES = listOf("・" to "・", "°" to "°", "◕" to "◕", "•" to "•", "^" to "^", "ᵔ" to "ᵔ", "˘" to "˘", "・" to "<", "♡" to "♡", "⊙" to "⊙", "◉" to "◉", "ʘ" to "ʘ", "⌐■" to "■", "－" to "－", "╥" to "╥", ";" to ";", "•́" to "•̀", "@" to "@", "×" to "×")
        val MOUTHS = listOf("ω", "ᴗ", "‿", "_", "▽", "ᗜ", "ヮ", "o", "ロ", "ᗝ", "△", "︿", "-", ".")
        val CHEEKS = listOf("" to "", "˶" to "˶", "｡" to "｡", "=" to "=", "=^" to "^=", "*" to "*")
        /** Outside left, inside left, inside right, outside right. */
        val ARMS = listOf(listOf("", "", "", ""), listOf("\\", "", "", "/"), listOf("٩", "", "", "و"), listOf("ﾉ", "", "", "ﾉ"), listOf("", "っ", "ς", ""), listOf("", "ฅ", "ฅ", ""), listOf("~", "", "", "~"), listOf("♪", "", "", "♪"))
        val EXTRAS = listOf("", "!!", "?", "♡", "♪", "✧", "~*", "*:･ﾟ✧", "zzZ", "…", "+")
        /** The pieces a face is made of, or null if it was typed. */
        fun of(face: String): Parts? {
            for (a in ARMS.indices) for (x in EXTRAS.indices) for (c in CHEEKS.indices) for (e in EYES.indices) {
                if (!face.endsWith(EXTRAS[x])) break
                for (m in MOUTHS.indices) Parts(e, m, c, a, x).let { if (it.toString() == face) return it }
            }
            return null
        }
    }
}
