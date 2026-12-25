package com.clasp.dot.android

import android.app.Notification
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Rect
import android.media.AudioAttributes
import android.media.MediaMetadata
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.compose.ui.graphics.asImageBitmap
import com.clasp.dot.device.Command
import com.clasp.dot.device.Cover
import com.clasp.dot.device.Notice
import com.clasp.dot.device.Phone
import com.clasp.dot.device.Song
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** The phone's notifications and music. Android gives both to an app the person has allowed under "Notification access". Nothing is stored or sent anywhere but to Dot. */
class AndroidPhone(private val context: Context) : Phone {
    override val canRead = true
    override val allowed = MutableStateFlow(false)
    override val song = MutableStateFlow<Song?>(null)
    override val notices = MutableSharedFlow<Notice>(extraBufferCapacity = 32)
    private val listener = ComponentName(context, DotListener::class.java)
    private val sessions = context.getSystemService(MediaSessionManager::class.java)
    private var watching = false
    private var player: MediaController? = null
    private var art: Pair<Bitmap, Cover>? = null

    private val onSessions = MediaSessionManager.OnActiveSessionsChangedListener { choose(it) } // one object, so it can be removed again

    fun check() {
        allowed.value = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners").orEmpty().split(':').any { ComponentName.unflattenFromString(it) == listener }
        if (allowed.value && !watching) try {
            sessions.addOnActiveSessionsChangedListener(onSessions, listener); watching = true
            choose(sessions.getActiveSessions(listener))
        } catch (_: SecurityException) { } // access was taken away a moment ago
        if (!allowed.value && watching) { sessions.removeOnActiveSessionsChangedListener(onSessions); watching = false; choose(null) }
    }
    override fun askToRead() = context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

    private val changes = object : MediaController.Callback() {
        override fun onPlaybackStateChanged(state: PlaybackState?) = read()
        override fun onMetadataChanged(metadata: MediaMetadata?) = read()
        override fun onSessionDestroyed() = choose(null)
    }
    private fun choose(all: List<MediaController>?) {
        val next = all?.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING } ?: all?.firstOrNull()
        player?.unregisterCallback(changes); player = next; next?.registerCallback(changes); read()
    }
    private fun read() {
        val m = player?.metadata; val p = player?.playbackState
        val title = m?.getString(MediaMetadata.METADATA_KEY_TITLE)
        if (title.isNullOrEmpty()) { song.value = null; return }
        val since = if (p?.state == PlaybackState.STATE_PLAYING) SystemClock.elapsedRealtime() - p.lastPositionUpdateTime else 0
        song.value = Song(title, m.getString(MediaMetadata.METADATA_KEY_ARTIST).orEmpty(), p?.state == PlaybackState.STATE_PLAYING, ((p?.position ?: 0) + since).coerceAtLeast(0), m.getLong(MediaMetadata.METADATA_KEY_DURATION).coerceAtLeast(0), System.currentTimeMillis(),
            (m.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART) ?: m.getBitmap(MediaMetadata.METADATA_KEY_ART))?.let(::cover))
    }
    private fun cover(b: Bitmap): Cover {
        art?.let { (from, c) -> if (from === b || from.sameAs(b)) return c }
        val soft = if (b.config == Bitmap.Config.HARDWARE) b.copy(Bitmap.Config.ARGB_8888, false) else b
        val side = minOf(soft.width, soft.height); val x = (soft.width - side) / 2; val y = (soft.height - side) / 2
        fun square(px: Int, c: Bitmap.Config) = Bitmap.createBitmap(px, px, c).also { Canvas(it).drawBitmap(soft, Rect(x, y, x + side, y + side), Rect(0, 0, px, px), android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG)) }
        val bytes = ByteBuffer.allocate(100 * 100 * 2).order(ByteOrder.LITTLE_ENDIAN); square(100, Bitmap.Config.RGB_565).copyPixelsToBuffer(bytes)
        return Cover(square(320, Bitmap.Config.ARGB_8888).asImageBitmap(), bytes.array()).also { art = b to it }
    }
    override fun command(c: Command) { player?.transportControls?.run { when (c) { Command.Play -> play(); Command.Pause -> pause(); Command.Next -> skipToNext(); Command.Prev -> skipToPrevious() } } }

    // ---- Dot is looking for this phone
    private var sound: MediaPlayer? = null
    private var unlocked: BroadcastReceiver? = null
    private val vibrator = context.getSystemService(Vibrator::class.java)
    /** Rings as an alarm, so it is heard on silent too. Unlocking the phone means it was found. */
    override fun ring(found: () -> Unit) {
        hush()
        val alarm = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
        for (type in listOf(RingtoneManager.TYPE_ALARM, RingtoneManager.TYPE_RINGTONE)) { // either can be set to none
            val uri = RingtoneManager.getDefaultUri(type) ?: continue; val p = MediaPlayer()
            try { p.setAudioAttributes(alarm); p.setDataSource(context, uri); p.isLooping = true; p.prepare(); p.start(); sound = p; break } catch (_: Exception) { p.release() }
        }
        @Suppress("DEPRECATION") vibrator?.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 500, 300), 0), alarm)
        unlocked = object : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) = found() }.also { context.registerReceiver(it, IntentFilter(Intent.ACTION_USER_PRESENT)) }
    }
    override fun hush() {
        sound?.release(); sound = null; vibrator?.cancel()
        unlocked?.let(context::unregisterReceiver); unlocked = null
    }

    init { check() }

    fun posted(n: StatusBarNotification) {
        val x = n.notification; val e = x.extras
        val quiet = n.isOngoing || x.flags and Notification.FLAG_GROUP_SUMMARY != 0 || x.category in listOf(Notification.CATEGORY_TRANSPORT, Notification.CATEGORY_PROGRESS, Notification.CATEGORY_SERVICE) || n.packageName == context.packageName
        val title = e.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty(); val body = e.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()
        if (quiet || title.isEmpty() && body.isEmpty()) return
        val app = runCatching { context.packageManager.run { getApplicationLabel(getApplicationInfo(n.packageName, 0)).toString() } }.getOrDefault("App")
        notices.tryEmit(Notice.Posted(n.key, app, title.ifEmpty { app }, body, x.category == Notification.CATEGORY_MISSED_CALL))
    }
    fun removed(n: StatusBarNotification) { notices.tryEmit(Notice.Removed(n.key)) }
}

class DotListener : NotificationListenerService() {
    private val phone get() = (application as DotApp).phone
    override fun onListenerConnected() { Handler(Looper.getMainLooper()).post { phone.check() } }
    override fun onNotificationPosted(n: StatusBarNotification) = phone.posted(n)
    override fun onNotificationRemoved(n: StatusBarNotification) = phone.removed(n)
}
