package com.clasp.dot.link

/** One message to or from Dot. The format is the one in simulator/core/link.h: `seq:TYPE|field|field*CRC8\n`. */
data class Message(val type: String, val fields: List<String> = emptyList()) {
    constructor(type: String, vararg fields: Any) : this(type, fields.map { it.toString() })
    operator fun get(i: Int): String = fields.getOrElse(i) { "" }
}

object Wire {
    /** Longest line Dot can hold, less the room its own sender leaves for the checksum. */
    const val MAX_BODY = 311

    fun crc8(b: ByteArray, n: Int = b.size): Int {
        var c = 0
        for (i in 0 until n) {
            c = c xor (b[i].toInt() and 0xff)
            repeat(8) { c = (if (c and 0x80 != 0) (c shl 1) xor 7 else c shl 1) and 0xff }
        }
        return c
    }

    /** Too-long text is cut at a whole character. [seq] is null for lines that need no answer. */
    fun encode(seq: Int?, m: Message): ByteArray {
        val out = ArrayList<Byte>(64)
        fun add(s: String): Boolean {
            val b = s.encodeToByteArray()
            if (out.size + b.size > MAX_BODY) return false
            b.forEach(out::add); return true
        }
        add(if (seq == null) m.type else "$seq:${m.type}")
        fields@ for (f in m.fields) {
            if (!add("|")) break
            var i = 0
            while (i < f.length) {
                val pair = f[i].isHighSurrogate() && i + 1 < f.length && f[i + 1].isLowSurrogate()
                val ch = f.substring(i, i + if (pair) 2 else 1); i += ch.length
                val ok = when (ch) { "\r" -> true; "\n" -> add("\\n"); "|", "\\" -> add("\\$ch"); else -> add(ch) }
                if (!ok) break@fields
            }
        }
        val body = out.toByteArray()
        return body + "*${crc8(body).toString(16).uppercase().padStart(2, '0')}\n".encodeToByteArray()
    }

    class Line(val seq: Int?, val message: Message)

    /** Null if the line is damaged. [line] has no new line at the end. */
    fun decode(line: ByteArray): Line? {
        val n = line.size - 3
        if (n < 1 || line[n] != '*'.code.toByte()) return null
        val crc = line.decodeToString(n + 1, n + 3).toIntOrNull(16) ?: return null
        if (crc != crc8(line, n)) return null
        var s = line.decodeToString(0, n)
        var seq: Int? = null
        if (s[0].isDigit()) {
            val colon = s.indexOf(':')
            seq = s.substring(0, maxOf(colon, 0)).toIntOrNull() ?: return null
            s = s.substring(colon + 1)
        }
        val parts = mutableListOf(StringBuilder())
        var i = 0
        while (i < s.length) {
            val c = s[i]
            when {
                c == '\\' && i + 1 < s.length -> { i++; parts.last().append(if (s[i] == 'n') '\n' else s[i]) }
                c == '|' -> parts += StringBuilder()
                else -> parts.last().append(c)
            }
            i++
        }
        return Line(seq, Message(parts[0].toString(), parts.drop(1).map { it.toString() }))
    }
}
