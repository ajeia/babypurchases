package com.malish.purchases

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

class KicksWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId)
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        when (intent.action) {
            ACTION_ADD_KICK -> {
                WidgetStore.addWidgetKick(context, System.currentTimeMillis())
                updateAllWidgets(context)
            }
            Intent.ACTION_DATE_CHANGED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED -> {
                updateAllWidgets(context)
            }
        }
    }

    companion object {
        const val ACTION_ADD_KICK = "com.malish.purchases.ACTION_ADD_WIDGET_KICK"

        fun updateAllWidgets(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val component = ComponentName(context, KicksWidgetProvider::class.java)
            val ids = manager.getAppWidgetIds(component)
            if (ids.isNotEmpty()) {
                for (id in ids) {
                    updateWidget(context, manager, id)
                }
            }
        }

        private fun formatKickCountText(count: Int): String {
            return "$count сегодня"
        }

        private fun updateWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val snapshot = WidgetStore.getTodayKicksSnapshot(context)
            val views = RemoteViews(context.packageName, R.layout.widget_kicks)

            views.setTextViewText(
                R.id.kicks_widget_count,
                formatKickCountText(snapshot.todayCount)
            )
            val subText = if (snapshot.latestTodayTs > 0L) {
                "посл. ${WidgetStore.formatTime(snapshot.latestTodayTs)}"
            } else {
                context.getString(R.string.widget_kicks_tap_hint)
            }
            views.setTextViewText(R.id.kicks_widget_sub, subText)

            val openIntent = Intent(context, MainActivity::class.java).apply {
                putExtra(MainActivity.EXTRA_OPEN_TAB, "kicks")
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            }
            val openPendingIntent = PendingIntent.getActivity(
                context,
                1001,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_kicks_root, openPendingIntent)

            val addIntent = Intent(context, KicksWidgetProvider::class.java).apply {
                action = ACTION_ADD_KICK
            }
            val addPendingIntent = PendingIntent.getBroadcast(
                context,
                1002,
                addIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.kicks_widget_add_btn, addPendingIntent)

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
