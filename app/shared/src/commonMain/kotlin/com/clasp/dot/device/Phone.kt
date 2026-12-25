package com.clasp.dot.device

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.emptyFlow

/** What this phone lets the app see: its notifications and the song that is playing. */
interface Phone {
    /** False on iPhone, where the system hands these to accessories itself instead of to apps. */
    val canRead: Boolean
    val allowed: StateFlow<Boolean>
    fun askToRead()
    val song: StateFlow<Song?>
    val notices: Flow<Notice>
    fun command(c: Command)
    /** Makes the phone easy to find, until [hush]. [found] is called if the phone can tell that someone has it in hand. */
    fun ring(found: () -> Unit)
    fun hush()
}
object NoPhone : Phone {
    override val canRead = false
    override val allowed = MutableStateFlow(false)
    override fun askToRead() {}
    override val song = MutableStateFlow<Song?>(null)
    override val notices = emptyFlow<Notice>()
    override fun command(c: Command) {}
    override fun ring(found: () -> Unit) {}
    override fun hush() {}
}
expect fun utcOffsetMinutes(): Int
