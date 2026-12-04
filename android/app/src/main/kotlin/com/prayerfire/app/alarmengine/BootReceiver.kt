package com.prayerfire.app.alarmengine

import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Sets every stored prayer alarm again when Android may have dropped it or set it for the wrong moment:
 * after a restart (alarms never survive one), after an app update, after the clock or time zone changes,
 * and when the "Alarms & reminders" permission is switched on (so alarms set as inexact become exact).
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED,
            AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED -> Unit
            else -> return
        }
        try {
            AlarmStore.all(context).forEach { AlarmScheduler.schedule(context, it) }
        } catch (e: Exception) {
            // never crash a system broadcast: the app sets the alarms again the next time it opens
        }
    }
}
