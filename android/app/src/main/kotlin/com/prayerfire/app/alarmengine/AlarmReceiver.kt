package com.prayerfire.app.alarmengine

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat

/**
 * Fires when AlarmManager wakes the device for a prayer time. Re-arms
 * tomorrow's exact alarm first (AlarmManager has no "repeat daily" mode that
 * stays exact), then starts the foreground ringing service — all of this
 * runs even if the app/JS layer was killed.
 */
class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getStringExtra(AlarmScheduler.EXTRA_ID) ?: return
        val label = intent.getStringExtra(AlarmScheduler.EXTRA_LABEL) ?: "Prayer Time"
        val tone = intent.getStringExtra(AlarmScheduler.EXTRA_TONE) ?: "classic"

        val kind = intent.getStringExtra(AlarmScheduler.EXTRA_KIND) ?: ScheduledAlarm.KIND_PERSONAL
        val callUrl = intent.getStringExtra(AlarmScheduler.EXTRA_CALL_URL) ?: ""
        val isSnooze = intent.getBooleanExtra(AlarmScheduler.EXTRA_SNOOZE, false)

        // A snoozed ring is a one-off: tomorrow's daily alarm is already armed, so do not touch it.
        if (!isSnooze) {
            val stored = AlarmStore.all(context).find { it.id == id }
            if (stored != null) {
                AlarmScheduler.schedule(context, stored)
            }
        }

        val serviceIntent = Intent(context, AlarmRingService::class.java).apply {
            putExtra(AlarmScheduler.EXTRA_ID, id)
            putExtra(AlarmScheduler.EXTRA_LABEL, label)
            putExtra(AlarmScheduler.EXTRA_TONE, tone)
            putExtra(AlarmScheduler.EXTRA_KIND, kind)
            putExtra(AlarmScheduler.EXTRA_CALL_URL, callUrl)
        }
        try {
            ContextCompat.startForegroundService(context, serviceIntent)
        } catch (e: Exception) {
            // Android 12+ refuses to start the ringing service when this alarm was not an exact one (the
            // "Alarms & reminders" permission is off, so it was set as an ordinary alarm) or when the phone limits the
            // app in the background. That used to close the app ("Prayer Fire keeps stopping") and nothing rang.
            // Show the prayer-time notification with the phone's alarm sound instead.
            AlarmRingService.showFallbackNotification(
                context,
                ScheduledAlarm(id, 0, 0, label, tone, kind, callUrl)
            )
        }
    }
}
