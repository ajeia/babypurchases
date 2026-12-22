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
    val latestTodayTs: Long,
    val activeCount: Int,
    val moderateCount: Int,
    val singleCount: Int,
    val selectedIntensity: String
)

object WidgetStore {
    private const val PREFS_NAME = "malish_widget_prefs"
    private const val KEY_KICKS_BASE_DATE = "kicks_base_date"
    private const val KEY_KICKS_BASE_COUNT = "kicks_base_count"
    private const val KEY_KICKS_BASE_LATEST_TS = "kicks_base_latest_ts"
    private const val KEY_KICKS_BASE_ACTIVE = "kicks_base_active"
    private const val KEY_KICKS_BASE_MODERATE = "kicks_base_moderate"
    private const val KEY_KICKS_BASE_SINGLE = "kicks_base_single"
    private const val KEY_KICKS_SELECTED_INTENSITY = "kicks_selected_intensity"
    private const val KEY_KICKS_PENDING_JSON = "kicks_pending_json"
    private const val KEY_CALENDAR_PAYLOAD_JSON = "calendar_agenda_json"
    private const val KEY_CALENDAR_MONTH_OFFSET = "calendar_month_offset"
    private const val KEY_CALENDAR_OFFSET_BASE_MONTH = "calendar_offset_base_month"

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun formatIsoDate(ts: Long): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        return sdf.format(Date(ts))
    }

    fun formatIsoDate(cal: Calendar): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        return sdf.format(cal.time)
    }

    fun todayIso(): String = formatIsoDate(System.currentTimeMillis())

    fun tomorrowIso(): String {
        val cal = Calendar.getInstance()
        cal.add(Calendar.DAY_OF_YEAR, 1)
        return formatIsoDate(cal)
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
        latestTodayTs: Long,
        activeCount: Int,
        moderateCount: Int,
        singleCount: Int
    ) {
        prefs(context).edit()
            .putString(KEY_KICKS_BASE_DATE, todayIsoStr)
            .putInt(KEY_KICKS_BASE_COUNT, todayCount.coerceAtLeast(0))
            .putLong(KEY_KICKS_BASE_LATEST_TS, latestTodayTs.coerceAtLeast(0L))
            .putInt(KEY_KICKS_BASE_ACTIVE, activeCount.coerceAtLeast(0))
            .putInt(KEY_KICKS_BASE_MODERATE, moderateCount.coerceAtLeast(0))
            .putInt(KEY_KICKS_BASE_SINGLE, singleCount.coerceAtLeast(0))
            .apply()
    }

    @Synchronized
    fun toggleSelectedKickIntensity(context: Context, intensity: String) {
        val p = prefs(context)
        val current = p.getString(KEY_KICKS_SELECTED_INTENSITY, "") ?: ""
        val next = if (current == intensity) "" else intensity
        p.edit().putString(KEY_KICKS_SELECTED_INTENSITY, next).apply()
    }

    @Synchronized
    fun addWidgetKick(context: Context, nowMs: Long) {
        val p = prefs(context)
        val selected = (p.getString(KEY_KICKS_SELECTED_INTENSITY, "") ?: "").trim()
        val raw = p.getString(KEY_KICKS_PENDING_JSON, "[]") ?: "[]"
        val arr = try {
            JSONArray(raw)
        } catch (_: Exception) {
            JSONArray()
        }
        val item = JSONObject().apply {
            put("ts", nowMs)
            if (selected == "active" || selected == "moderate" || selected == "single") {
                put("intensity", selected)
            }
        }
        arr.put(item)
        p.edit()
            .putString(KEY_KICKS_PENDING_JSON, arr.toString())
            .putString(KEY_KICKS_SELECTED_INTENSITY, "")
            .apply()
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
        val isSameDay = (p.getString(KEY_KICKS_BASE_DATE, "") ?: "") == today

        var count = if (isSameDay) p.getInt(KEY_KICKS_BASE_COUNT, 0).coerceAtLeast(0) else 0
        var latestTs = if (isSameDay) p.getLong(KEY_KICKS_BASE_LATEST_TS, 0L).coerceAtLeast(0L) else 0L
        var active = if (isSameDay) p.getInt(KEY_KICKS_BASE_ACTIVE, 0).coerceAtLeast(0) else 0
        var moderate = if (isSameDay) p.getInt(KEY_KICKS_BASE_MODERATE, 0).coerceAtLeast(0) else 0
        var single = if (isSameDay) p.getInt(KEY_KICKS_BASE_SINGLE, 0).coerceAtLeast(0) else 0
        val selected = (p.getString(KEY_KICKS_SELECTED_INTENSITY, "") ?: "").trim()

        val raw = p.getString(KEY_KICKS_PENDING_JSON, "[]") ?: "[]"
        try {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val elem = arr.opt(i)
                var ts = 0L
                var intensity = ""
                if (elem is JSONObject) {
                    ts = elem.optLong("ts", elem.optLong("measuredAt", 0L))
                    intensity = elem.optString("intensity", "")
                } else if (elem is Number) {
                    ts = elem.toLong()
                }
                if (ts > 0L && formatIsoDate(ts) == today) {
                    count += 1
                    if (ts > latestTs) {
                        latestTs = ts
                    }
                    when (intensity) {
                        "active" -> active += 1
                        "moderate" -> moderate += 1
                        "single" -> single += 1
                    }
                }
            }
        } catch (_: Exception) {
        }

        return KicksWidgetSnapshot(
            todayCount = count,
            latestTodayTs = latestTs,
            activeCount = active,
            moderateCount = moderate,
            singleCount = single,
            selectedIntensity = selected
        )
    }

    @Synchronized
    fun syncCalendarAgenda(context: Context, payloadJson: String) {
        prefs(context).edit()
            .putString(KEY_CALENDAR_PAYLOAD_JSON, payloadJson)
            .apply()
    }

    @Synchronized
    fun getCalendarDayDots(context: Context): Map<String, List<String>> {
        val raw = prefs(context).getString(KEY_CALENDAR_PAYLOAD_JSON, "{}") ?: "{}"
        val result = mutableMapOf<String, MutableList<String>>()
        try {
            if (raw.trim().startsWith("{")) {
                val root = JSONObject(raw)
                val dotsObj = root.optJSONObject("dayDots")
                if (dotsObj != null) {
                    val keys = dotsObj.keys()
                    while (keys.hasNext()) {
                        val dateKey = keys.next()
                        val arr = dotsObj.optJSONArray(dateKey) ?: continue
                        val colors = mutableListOf<String>()
                        for (i in 0 until arr.length()) {
                            val hex = arr.optString(i, "").trim()
                            if (hex.isNotEmpty()) colors.add(hex)
                        }
                        if (colors.isNotEmpty()) {
                            result[dateKey] = colors
                        }
                    }
                }
            }
        } catch (_: Exception) {
        }
        return result
    }

    @Synchronized
    fun getUpcomingCalendarEvents(context: Context, limit: Int): List<WidgetAgendaItem> {
        val raw = prefs(context).getString(KEY_CALENDAR_PAYLOAD_JSON, "{}") ?: "{}"
        val today = todayIso()
        val list = mutableListOf<WidgetAgendaItem>()

        try {
            val arr = if (raw.trim().startsWith("{")) {
                JSONObject(raw).optJSONArray("upcoming") ?: JSONArray()
            } else {
                JSONArray(raw)
            }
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

    private fun currentYearMonthKey(): String {
        val sdf = SimpleDateFormat("yyyy-MM", Locale.US)
        return sdf.format(Date(System.currentTimeMillis()))
    }

    @Synchronized
    fun getCalendarMonthOffset(context: Context): Int {
        val p = prefs(context)
        val currentMonthKey = currentYearMonthKey()
        val storedMonthKey = p.getString(KEY_CALENDAR_OFFSET_BASE_MONTH, "") ?: ""
        if (storedMonthKey != currentMonthKey) {
            p.edit()
                .putString(KEY_CALENDAR_OFFSET_BASE_MONTH, currentMonthKey)
                .putInt(KEY_CALENDAR_MONTH_OFFSET, 0)
                .apply()
            return 0
        }
        return p.getInt(KEY_CALENDAR_MONTH_OFFSET, 0).coerceIn(-24, 36)
    }

    @Synchronized
    fun shiftCalendarMonthOffset(context: Context, delta: Int): Int {
        val current = getCalendarMonthOffset(context)
        val next = (current + delta).coerceIn(-24, 36)
        prefs(context).edit()
            .putString(KEY_CALENDAR_OFFSET_BASE_MONTH, currentYearMonthKey())
            .putInt(KEY_CALENDAR_MONTH_OFFSET, next)
            .apply()
        return next
    }

    @Synchronized
    fun resetCalendarMonthOffset(context: Context) {
        prefs(context).edit()
            .putString(KEY_CALENDAR_OFFSET_BASE_MONTH, currentYearMonthKey())
            .putInt(KEY_CALENDAR_MONTH_OFFSET, 0)
            .apply()
    }
}
