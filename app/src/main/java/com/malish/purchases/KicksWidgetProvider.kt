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
            ACTION_SELECT_INTENSITY -> {
                val intensity = intent.getStringExtra(EXTRA_INTENSITY) ?: ""
                if (intensity == "active" || intensity == "moderate" || intensity == "single") {
                    WidgetStore.toggleSelectedKickIntensity(context, intensity)
                    updateAllWidgets(context)
                }
            }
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
        const val ACTION_SELECT_INTENSITY = "com.malish.purchases.ACTION_SELECT_WIDGET_INTENSITY"
        const val EXTRA_INTENSITY = "intensity"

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

        private fun applyChipStyle(
            views: RemoteViews,
            viewId: Int,
            selected: Boolean
        ) {
            views.setInt(
                viewId,
                "setBackgroundResource",
                if (selected) R.drawable.widget_chip_selected_bg else R.drawable.widget_chip_bg
            )
            views.setTextColor(
                viewId,
                if (selected) 0xFFFFFFFF.toInt() else 0xDEFFFFFF.toInt()
            )
        }

        private fun makeIntensityPendingIntent(
            context: Context,
            requestCode: Int,
            intensity: String
        ): PendingIntent {
            val intent = Intent(context, KicksWidgetProvider::class.java).apply {
                action = ACTION_SELECT_INTENSITY
                putExtra(EXTRA_INTENSITY, intensity)
            }
            return PendingIntent.getBroadcast(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        private fun buildSubtitle(context: Context, snapshot: KicksWidgetSnapshot): String {
            val parts = mutableListOf<String>()
            if (snapshot.latestTodayTs > 0L) {
                parts.add("посл. ${WidgetStore.formatTime(snapshot.latestTodayTs)}")
            }
            if (snapshot.activeCount > 0) parts.add("акт ${snapshot.activeCount}")
            if (snapshot.moderateCount > 0) parts.add("ср ${snapshot.moderateCount}")
            if (snapshot.singleCount > 0) parts.add("раз ${snapshot.singleCount}")

            return if (parts.isNotEmpty()) {
                parts.joinToString(" · ")
            } else {
                context.getString(R.string.widget_kicks_tap_hint)
            }
        }

        private fun updateWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val snapshot = WidgetStore.getTodayKicksSnapshot(context)
            val views = RemoteViews(context.packageName, R.layout.widget_kicks)

            views.setTextViewText(R.id.kicks_widget_count, "${snapshot.todayCount} сегодня")
            views.setTextViewText(R.id.kicks_widget_sub, buildSubtitle(context, snapshot))

            applyChipStyle(views, R.id.kicks_chip_active, snapshot.selectedIntensity == "active")
            applyChipStyle(views, R.id.kicks_chip_moderate, snapshot.selectedIntensity == "moderate")
            applyChipStyle(views, R.id.kicks_chip_single, snapshot.selectedIntensity == "single")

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
            views.setOnClickPendingIntent(R.id.widget_kicks_open_area, openPendingIntent)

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

            views.setOnClickPendingIntent(
                R.id.kicks_chip_active,
                makeIntensityPendingIntent(context, 1003, "active")
            )
            views.setOnClickPendingIntent(
                R.id.kicks_chip_moderate,
                makeIntensityPendingIntent(context, 1004, "moderate")
            )
            views.setOnClickPendingIntent(
                R.id.kicks_chip_single,
                makeIntensityPendingIntent(context, 1005, "single")
            )

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
