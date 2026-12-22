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
            ACTION_PREV_MONTH -> {
                WidgetStore.shiftCalendarMonthOffset(context, -1)
                updateAllWidgets(context)
            }
            ACTION_NEXT_MONTH -> {
                WidgetStore.shiftCalendarMonthOffset(context, 1)
                updateAllWidgets(context)
            }
            ACTION_TODAY -> {
                WidgetStore.resetCalendarMonthOffset(context)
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
        private const val ACTION_PREV_MONTH = "com.malish.purchases.CAL_PREV_MONTH"
        private const val ACTION_NEXT_MONTH = "com.malish.purchases.CAL_NEXT_MONTH"
        private const val ACTION_TODAY = "com.malish.purchases.CAL_TODAY"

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

        private val WEEK_IDS = intArrayOf(
            R.id.cal_week_0,
            R.id.cal_week_1,
            R.id.cal_week_2,
            R.id.cal_week_3,
            R.id.cal_week_4,
            R.id.cal_week_5
        )

        private val DAY_IDS = intArrayOf(
            R.id.cal_day_0, R.id.cal_day_1, R.id.cal_day_2, R.id.cal_day_3, R.id.cal_day_4, R.id.cal_day_5, R.id.cal_day_6,
            R.id.cal_day_7, R.id.cal_day_8, R.id.cal_day_9, R.id.cal_day_10, R.id.cal_day_11, R.id.cal_day_12, R.id.cal_day_13,
            R.id.cal_day_14, R.id.cal_day_15, R.id.cal_day_16, R.id.cal_day_17, R.id.cal_day_18, R.id.cal_day_19, R.id.cal_day_20,
            R.id.cal_day_21, R.id.cal_day_22, R.id.cal_day_23, R.id.cal_day_24, R.id.cal_day_25, R.id.cal_day_26, R.id.cal_day_27,
            R.id.cal_day_28, R.id.cal_day_29, R.id.cal_day_30, R.id.cal_day_31, R.id.cal_day_32, R.id.cal_day_33, R.id.cal_day_34,
            R.id.cal_day_35, R.id.cal_day_36, R.id.cal_day_37, R.id.cal_day_38, R.id.cal_day_39, R.id.cal_day_40, R.id.cal_day_41
        )

        private val EV_DOT_IDS = intArrayOf(
            R.id.cal_ev_dot_0, R.id.cal_ev_dot_1, R.id.cal_ev_dot_2, R.id.cal_ev_dot_3, R.id.cal_ev_dot_4, R.id.cal_ev_dot_5, R.id.cal_ev_dot_6,
            R.id.cal_ev_dot_7, R.id.cal_ev_dot_8, R.id.cal_ev_dot_9, R.id.cal_ev_dot_10, R.id.cal_ev_dot_11, R.id.cal_ev_dot_12, R.id.cal_ev_dot_13,
            R.id.cal_ev_dot_14, R.id.cal_ev_dot_15, R.id.cal_ev_dot_16, R.id.cal_ev_dot_17, R.id.cal_ev_dot_18, R.id.cal_ev_dot_19, R.id.cal_ev_dot_20,
            R.id.cal_ev_dot_21, R.id.cal_ev_dot_22, R.id.cal_ev_dot_23, R.id.cal_ev_dot_24, R.id.cal_ev_dot_25, R.id.cal_ev_dot_26, R.id.cal_ev_dot_27,
            R.id.cal_ev_dot_28, R.id.cal_ev_dot_29, R.id.cal_ev_dot_30, R.id.cal_ev_dot_31, R.id.cal_ev_dot_32, R.id.cal_ev_dot_33, R.id.cal_ev_dot_34,
            R.id.cal_ev_dot_35, R.id.cal_ev_dot_36, R.id.cal_ev_dot_37, R.id.cal_ev_dot_38, R.id.cal_ev_dot_39, R.id.cal_ev_dot_40, R.id.cal_ev_dot_41
        )

        private val ROW_IDS = intArrayOf(R.id.cal_row_1, R.id.cal_row_2)
        private val DOT_IDS = intArrayOf(R.id.cal_dot_1, R.id.cal_dot_2)
        private val DATE_IDS = intArrayOf(R.id.cal_date_1, R.id.cal_date_2)
        private val TITLE_IDS = intArrayOf(R.id.cal_title_1, R.id.cal_title_2)
        private val TIME_IDS = intArrayOf(R.id.cal_time_1, R.id.cal_time_2)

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
            val currentMonth = now.get(Calendar.MONTH).coerceIn(0, 11)
            val currentDay = now.get(Calendar.DAY_OF_MONTH)

            val monthOffset = WidgetStore.getCalendarMonthOffset(context)
            val firstOfMonth = Calendar.getInstance().apply {
                set(Calendar.DAY_OF_MONTH, 1)
                add(Calendar.MONTH, monthOffset)
            }
            val displayYear = firstOfMonth.get(Calendar.YEAR)
            val displayMonth = firstOfMonth.get(Calendar.MONTH).coerceIn(0, 11)

            views.setTextViewText(R.id.cal_month_year, "${MONTHS_RU[displayMonth]} $displayYear")
            views.setTextViewText(
                R.id.cal_today_pill,
                "Сегодня, $currentDay ${SHORT_MONTHS_RU[currentMonth]}"
            )

            val todayIso = WidgetStore.todayIso()
            val tomorrowIso = WidgetStore.tomorrowIso()
            val dayDots = WidgetStore.getCalendarDayDots(context)

            val startOffset = (firstOfMonth.get(Calendar.DAY_OF_WEEK) + 5) % 7
            val daysInMonth = firstOfMonth.getActualMaximum(Calendar.DAY_OF_MONTH)
            val weekCount = if (startOffset + daysInMonth > 35) 6 else 5

            val cellCal = (firstOfMonth.clone() as Calendar).apply {
                add(Calendar.DAY_OF_MONTH, -startOffset)
            }

            for (w in 0 until 6) {
                if (w >= weekCount) {
                    views.setViewVisibility(WEEK_IDS[w], View.GONE)
                    continue
                }
                views.setViewVisibility(WEEK_IDS[w], View.VISIBLE)

                for (c in 0 until 7) {
                    val idx = w * 7 + c
                    val cellIso = WidgetStore.formatIsoDate(cellCal)
                    val inMonth =
                        cellCal.get(Calendar.MONTH) == displayMonth &&
                            cellCal.get(Calendar.YEAR) == displayYear
                    val isToday = cellIso == todayIso
                    val isWeekend = c >= 5

                    views.setTextViewText(
                        DAY_IDS[idx],
                        cellCal.get(Calendar.DAY_OF_MONTH).toString()
                    )
                    views.setInt(
                        DAY_IDS[idx],
                        "setBackgroundResource",
                        if (isToday) R.drawable.widget_cal_today_bg else 0
                    )

                    val textColor = when {
                        isToday -> 0xFFFFFFFF.toInt()
                        inMonth && isWeekend -> 0xFFD4D8FF.toInt()
                        inMonth -> 0xFFF5F6FF.toInt()
                        else -> 0x52FFFFFF
                    }
                    views.setTextColor(DAY_IDS[idx], textColor)

                    val dots = dayDots[cellIso]
                    if (!dots.isNullOrEmpty()) {
                        views.setViewVisibility(EV_DOT_IDS[idx], View.VISIBLE)
                        views.setInt(EV_DOT_IDS[idx], "setColorFilter", parseColorSafe(dots[0]))
                    } else {
                        views.setViewVisibility(EV_DOT_IDS[idx], View.INVISIBLE)
                    }

                    cellCal.add(Calendar.DAY_OF_MONTH, 1)
                }
            }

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
                        if (item.time.isNotEmpty()) {
                            views.setViewVisibility(TIME_IDS[i], View.VISIBLE)
                            views.setTextViewText(TIME_IDS[i], item.time)
                        } else {
                            views.setViewVisibility(TIME_IDS[i], View.GONE)
                        }
                    } else {
                        views.setViewVisibility(ROW_IDS[i], View.GONE)
                    }
                }
            }

            val prevIntent = Intent(context, CalendarWidgetProvider::class.java).apply {
                action = ACTION_PREV_MONTH
            }
            val prevPending = PendingIntent.getBroadcast(
                context,
                2010,
                prevIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.cal_prev_month, prevPending)

            val nextIntent = Intent(context, CalendarWidgetProvider::class.java).apply {
                action = ACTION_NEXT_MONTH
            }
            val nextPending = PendingIntent.getBroadcast(
                context,
                2011,
                nextIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.cal_next_month, nextPending)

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

            if (monthOffset != 0) {
                val todayIntent = Intent(context, CalendarWidgetProvider::class.java).apply {
                    action = ACTION_TODAY
                }
                val todayPending = PendingIntent.getBroadcast(
                    context,
                    2012,
                    todayIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.cal_today_pill, todayPending)
            } else {
                views.setOnClickPendingIntent(R.id.cal_today_pill, openPendingIntent)
            }

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
