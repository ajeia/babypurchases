package com.malish.purchases

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.view.View
import android.widget.RemoteViews
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

class CalendarWidgetProvider : AppWidgetProvider() {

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
            Intent.ACTION_DATE_CHANGED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED -> {
                updateAllWidgets(context)
            }
        }
    }

    companion object {
        private val MONTHS_RU = arrayOf(
            "Январь",
            "Февраль",
            "Март",
            "Апрель",
            "Май",
            "Июнь",
            "Июль",
            "Август",
            "Сентябрь",
            "Октябрь",
            "Ноябрь",
            "Декабрь"
        )

        private val SHORT_MONTHS_RU = arrayOf(
            "янв",
            "фев",
            "мар",
            "апр",
            "май",
            "июн",
            "июл",
            "авг",
            "сен",
            "окт",
            "ноя",
            "дек"
        )

        private val ROW_IDS = intArrayOf(
            R.id.cal_row_1,
            R.id.cal_row_2,
            R.id.cal_row_3,
            R.id.cal_row_4
        )
        private val DOT_IDS = intArrayOf(
            R.id.cal_dot_1,
            R.id.cal_dot_2,
            R.id.cal_dot_3,
            R.id.cal_dot_4
        )
        private val DATE_IDS = intArrayOf(
            R.id.cal_date_1,
            R.id.cal_date_2,
            R.id.cal_date_3,
            R.id.cal_date_4
        )
        private val TITLE_IDS = intArrayOf(
            R.id.cal_title_1,
            R.id.cal_title_2,
            R.id.cal_title_3,
            R.id.cal_title_4
        )
        private val TIME_IDS = intArrayOf(
            R.id.cal_time_1,
            R.id.cal_time_2,
            R.id.cal_time_3,
            R.id.cal_time_4
        )

        fun updateAllWidgets(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val component = ComponentName(context, CalendarWidgetProvider::class.java)
            val ids = manager.getAppWidgetIds(component)
            if (ids.isNotEmpty()) {
                for (id in ids) {
                    updateWidget(context, manager, id)
                }
            }
        }

        private fun getRussianShortWeekday(dayOfWeek: Int): String {
            return when (dayOfWeek) {
                Calendar.MONDAY -> "ПН"
                Calendar.TUESDAY -> "ВТ"
                Calendar.WEDNESDAY -> "СР"
                Calendar.THURSDAY -> "ЧТ"
                Calendar.FRIDAY -> "ПТ"
                Calendar.SATURDAY -> "СБ"
                Calendar.SUNDAY -> "ВС"
                else -> ""
            }
        }

        private fun formatShortAgendaDate(
            isoDate: String,
            todayIso: String,
            tomorrowIso: String
        ): String {
            if (isoDate == todayIso) return "Сегодня"
            if (isoDate == tomorrowIso) return "Завтра"
            return try {
                val parser = SimpleDateFormat("yyyy-MM-dd", Locale.US)
                val parsed = parser.parse(isoDate) ?: return isoDate
                val cal = Calendar.getInstance().apply { time = parsed }
                val day = cal.get(Calendar.DAY_OF_MONTH)
                val monthIdx = cal.get(Calendar.MONTH).coerceIn(0, 11)
                "$day ${SHORT_MONTHS_RU[monthIdx]}"
            } catch (_: Exception) {
                isoDate
            }
        }

        private fun parseColorSafe(hex: String): Int {
            return try {
                Color.parseColor(hex)
            } catch (_: Exception) {
                0xFF838BCC.toInt()
            }
        }

        private fun updateWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val views = RemoteViews(context.packageName, R.layout.widget_calendar)
            val now = Calendar.getInstance()
            val monthIdx = now.get(Calendar.MONTH).coerceIn(0, 11)
            val year = now.get(Calendar.YEAR)

            views.setTextViewText(R.id.cal_today_dow, getRussianShortWeekday(now.get(Calendar.DAY_OF_WEEK)))
            views.setTextViewText(R.id.cal_today_num, now.get(Calendar.DAY_OF_MONTH).toString())
            views.setTextViewText(R.id.cal_month_year, "${MONTHS_RU[monthIdx]} $year")

            val todayIso = WidgetStore.todayIso()
            val tomorrowIso = WidgetStore.tomorrowIso()
            val upcoming = WidgetStore.getUpcomingCalendarEvents(context, ROW_IDS.size)

            if (upcoming.isEmpty()) {
                views.setViewVisibility(R.id.cal_empty_view, View.VISIBLE)
                for (rowId in ROW_IDS) {
                    views.setViewVisibility(rowId, View.GONE)
                }
            } else {
                views.setViewVisibility(R.id.cal_empty_view, View.GONE)
                for (i in ROW_IDS.indices) {
                    if (i < upcoming.size) {
                        val item = upcoming[i]
                        views.setViewVisibility(ROW_IDS[i], View.VISIBLE)
                        views.setInt(DOT_IDS[i], "setColorFilter", parseColorSafe(item.colorHex))
                        views.setTextViewText(
                            DATE_IDS[i],
                            formatShortAgendaDate(item.date, todayIso, tomorrowIso)
                        )
                        views.setTextViewText(TITLE_IDS[i], item.title)
                        views.setTextViewText(
                            TIME_IDS[i],
                            if (item.time.isNotEmpty()) item.time else if (item.isDeadline) "дело" else ""
                        )
                    } else {
                        views.setViewVisibility(ROW_IDS[i], View.GONE)
                    }
                }
            }

            val openIntent = Intent(context, MainActivity::class.java).apply {
                putExtra(MainActivity.EXTRA_OPEN_TAB, "calendar")
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            }
            val openPendingIntent = PendingIntent.getActivity(
                context,
                2001,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_calendar_root, openPendingIntent)

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
