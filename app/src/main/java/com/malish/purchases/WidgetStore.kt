package com.malish.purchases

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

data class WidgetAgendaItem(
    val date: String,
    val time: String,
    val title: String,
    val colorHex: String,
    val isDeadline: Boolean
)

data class KicksWidgetSnapshot(
    val todayCount: Int,
    val latestTodayTs: Long
)

object WidgetStore {
    private const val PREFS_NAME = "malish_widget_prefs"
    private const val KEY_KICKS_BASE_DATE = "kicks_base_date"
    private const val KEY_KICKS_BASE_COUNT = "kicks_base_count"
    private const val KEY_KICKS_BASE_LATEST_TS = "kicks_base_latest_ts"
    private const val KEY_KICKS_PENDING_JSON = "kicks_pending_json"
    private const val KEY_CALENDAR_AGENDA_JSON = "calendar_agenda_json"

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun formatIsoDate(ts: Long): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        return sdf.format(Date(ts))
    }

    fun todayIso(): String = formatIsoDate(System.currentTimeMillis())

    fun tomorrowIso(): String {
        val cal = Calendar.getInstance()
        cal.add(Calendar.DAY_OF_YEAR, 1)
        val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        return sdf.format(cal.time)
    }

    fun formatTime(ts: Long): String {
        val sdf = SimpleDateFormat("HH:mm", Locale.getDefault())
        return sdf.format(Date(ts))
    }

    @Synchronized
    fun syncKicksFromWeb(
        context: Context,
        todayIsoStr: String,
        todayCount: Int,
        latestTodayTs: Long
    ) {
        prefs(context).edit()
            .putString(KEY_KICKS_BASE_DATE, todayIsoStr)
            .putInt(KEY_KICKS_BASE_COUNT, todayCount.coerceAtLeast(0))
            .putLong(KEY_KICKS_BASE_LATEST_TS, latestTodayTs.coerceAtLeast(0L))
            .apply()
    }

    @Synchronized
    fun addWidgetKick(context: Context, nowMs: Long) {
        val p = prefs(context)
        val raw = p.getString(KEY_KICKS_PENDING_JSON, "[]") ?: "[]"
        val arr = try {
            JSONArray(raw)
        } catch (_: Exception) {
            JSONArray()
        }
        arr.put(nowMs)
        p.edit().putString(KEY_KICKS_PENDING_JSON, arr.toString()).apply()
    }

    @Synchronized
    fun consumePendingKicks(context: Context): String {
        val p = prefs(context)
        val raw = p.getString(KEY_KICKS_PENDING_JSON, "[]") ?: "[]"
        if (raw != "[]") {
            p.edit().putString(KEY_KICKS_PENDING_JSON, "[]").apply()
        }
        return raw
    }

    @Synchronized
    fun getTodayKicksSnapshot(context: Context): KicksWidgetSnapshot {
        val p = prefs(context)
        val today = todayIso()
        val baseDate = p.getString(KEY_KICKS_BASE_DATE, "") ?: ""
        var count = if (baseDate == today) p.getInt(KEY_KICKS_BASE_COUNT, 0).coerceAtLeast(0) else 0
        var latestTs = if (baseDate == today) p.getLong(KEY_KICKS_BASE_LATEST_TS, 0L).coerceAtLeast(0L) else 0L

        val raw = p.getString(KEY_KICKS_PENDING_JSON, "[]") ?: "[]"
        try {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val ts = arr.optLong(i, 0L)
                if (ts > 0L && formatIsoDate(ts) == today) {
                    count += 1
                    if (ts > latestTs) {
                        latestTs = ts
                    }
                }
            }
        } catch (_: Exception) {
        }

        return KicksWidgetSnapshot(todayCount = count, latestTodayTs = latestTs)
    }

    @Synchronized
    fun syncCalendarAgenda(context: Context, agendaJson: String) {
        prefs(context).edit()
            .putString(KEY_CALENDAR_AGENDA_JSON, agendaJson)
            .apply()
    }

    @Synchronized
    fun getUpcomingCalendarEvents(context: Context, limit: Int): List<WidgetAgendaItem> {
        val p = prefs(context)
        val raw = p.getString(KEY_CALENDAR_AGENDA_JSON, "[]") ?: "[]"
        val today = todayIso()
        val list = mutableListOf<WidgetAgendaItem>()

        try {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val obj: JSONObject = arr.optJSONObject(i) ?: continue
                val date = obj.optString("date", "").trim()
                val title = obj.optString("title", "").trim()
                if (date.isEmpty() || title.isEmpty() || date < today) continue

                list.add(
                    WidgetAgendaItem(
                        date = date,
                        time = obj.optString("time", "").trim(),
                        title = title,
                        colorHex = obj.optString("colorHex", "#838BCC").trim().ifEmpty { "#838BCC" },
                        isDeadline = obj.optBoolean("isDeadline", false)
                    )
                )
                if (list.size >= limit) break
            }
        } catch (_: Exception) {
        }

        return list
    }
}
