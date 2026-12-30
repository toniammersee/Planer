package de.toniammersee.planer.nativeplugin

import java.nio.ByteBuffer
import java.time.LocalDate
import java.time.LocalDateTime
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import org.json.JSONArray
import org.json.JSONObject

/** Rechenteil der Entfall-Prüfung, ohne Android. Anfrageformat wie in www/js/untis.js. */
object UntisCheck {
    class Result(val lines: List<String>, val seen: List<String>)
    private class Lesson(val id: String, val start: LocalDateTime, val end: LocalDateTime, val name: String, val off: Boolean)

    fun totp(key: String, ms: Long): Int {
        var n = 0; var bits = 0; val out = ArrayList<Byte>()
        for (c in key) {
            n = (n shl 5) or "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c); bits += 5
            if (bits >= 8) { bits -= 8; out.add((n shr bits).toByte()); n = n and ((1 shl bits) - 1) }
        }
        val mac = Mac.getInstance("HmacSHA1").apply { init(SecretKeySpec(out.toByteArray(), "HmacSHA1")) }
        val h = mac.doFinal(ByteBuffer.allocate(8).putLong(ms / 30000).array())
        return (ByteBuffer.wrap(h).getInt(h[19].toInt() and 15) and 0x7fffffff) % 1000000
    }

    fun body(cfg: JSONObject, key: String, ms: Long, from: LocalDate, to: LocalDate): String {
        val auth = JSONObject().put("user", cfg.getString("user")).put("otp", totp(key, ms)).put("clientTime", ms)
        val p = JSONObject().put("id", cfg.getInt("id")).put("type", cfg.getString("type")).put("startDate", "$from").put("endDate", "$to")
            .put("masterDataTimestamp", cfg.optLong("ts")).put("timetableTimestamp", 0).put("timetableTimestamps", JSONArray()).put("auth", auth)
        return JSONObject().put("id", "planer").put("jsonrpc", "2.0").put("method", "getTimetable2017").put("params", JSONArray().put(p)).toString()
    }

    private fun items(a: JSONArray?): List<JSONObject> = if (a == null) emptyList() else (0 until a.length()).mapNotNull { a.optJSONObject(it) }

    /** Vergleicht den Stundenplan mit den schon bekannten Entfällen. */
    fun diff(result: JSONObject, subs: JSONObject, known: Collection<String>, now: LocalDateTime): Result {
        val names = HashMap<String, String>()
        subs.keys().forEach { names[it] = subs.optString(it) }
        items(result.optJSONObject("masterData")?.optJSONArray("subjects")).forEach { names[it.optString("id")] = it.optString("longName").ifBlank { it.optString("name") } }
        val all = items(result.optJSONObject("timetable")?.optJSONArray("periods")).mapNotNull { p ->
            try {
                val st = p.optJSONArray("is"); val off = st != null && (0 until st.length()).any { st.optString(it) == "CANCELLED" }
                val sub = items(p.optJSONArray("elements")).firstOrNull { it.optString("type") == "SUBJECT" }
                Lesson(p.optString("id"), time(p.getString("startDateTime")), time(p.getString("endDateTime")), sub?.let { names[it.optString("id")] }?.ifBlank { null } ?: "Eine Stunde", off)
            } catch (e: Exception) { null }
        }.sortedBy { it.start }
        val seen = LinkedHashSet(known); val lines = ArrayList<String>()
        all.groupBy { it.start.toLocalDate() }.toSortedMap().forEach { (day, l) ->
            val on = l.filter { !it.off }
            val fresh = l.filter { x -> x.off && x.id !in seen && x.start > now && on.none { it.start < x.end && x.start < it.end } }
            val back = on.filter { it.id in seen && it.start > now }
            if (fresh.isNotEmpty()) {
                val n = fresh.map { it.name }.distinct()
                val s = when {
                    on.isEmpty() -> " Kein Unterricht."
                    fresh.any { it.end <= on.first().start } -> " Schule erst um ${hm(on.first().start)} Uhr."
                    fresh.any { it.start >= on.maxOf { o -> o.end } } -> " Schluss um ${hm(on.maxOf { it.end })} Uhr."
                    else -> ""
                }
                lines.add(label(day, now.toLocalDate()) + ": " + join(n) + (if (n.size == 1) " fällt aus." else " fallen aus.") + s)
            }
            if (back.isNotEmpty()) { val n = back.map { it.name }.distinct(); lines.add(label(day, now.toLocalDate()) + ": " + join(n) + (if (n.size == 1) " findet doch statt." else " finden doch statt.")) }
        }
        seen.removeAll(all.filter { !it.off }.map { it.id }.toSet()); seen.addAll(all.filter { it.off }.map { it.id })
        return Result(lines, seen.toList().takeLast(500))
    }

    /* Untis schreibt ein Z dahinter, meint aber Ortszeit */
    private fun time(s: String) = LocalDateTime.parse(s.take(16))
    private fun hm(t: LocalDateTime) = "%02d:%02d".format(t.hour, t.minute)
    private fun join(n: List<String>) = if (n.size < 2) n.joinToString() else n.dropLast(1).joinToString() + " und " + n.last()
    private fun label(d: LocalDate, today: LocalDate) = when (d) {
        today -> "Heute"
        today.plusDays(1) -> "Morgen"
        else -> listOf("Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag")[d.dayOfWeek.value - 1]
    }
}
