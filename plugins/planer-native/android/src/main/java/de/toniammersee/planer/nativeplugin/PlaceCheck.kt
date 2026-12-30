package de.toniammersee.planer.nativeplugin

import org.json.JSONObject

/** Orte mit Aufgaben, ohne Android. config = {"places":[{"id","n","r","pts":[{"lat","lon"}],"lines":["…"]}]} */
object PlaceCheck {
    const val PAUSE = 2 * 60 * 60 * 1000L
    data class Fence(val key: String, val lat: Double, val lon: Double, val r: Float)
    data class Note(val id: String, val title: String, val lines: List<String>)

    private fun places(config: String): List<JSONObject> = try { JSONObject(config).optJSONArray("places")?.let { a -> (0 until a.length()).mapNotNull { a.optJSONObject(it) } } ?: emptyList() } catch (e: Exception) { emptyList() }

    /** Android erlaubt höchstens 100 überwachte Kreise je App */
    fun fences(config: String): List<Fence> = places(config).flatMap { p ->
        val a = p.optJSONArray("pts")
        (0 until (a?.length() ?: 0)).mapNotNull { i ->
            val o = a!!.optJSONObject(i) ?: return@mapNotNull null
            val lat = o.optDouble("lat"); val lon = o.optDouble("lon")
            if (lat.isNaN() || lon.isNaN() || lat < -90 || lat > 90 || lon < -180 || lon > 180) null
            else Fence(p.optString("id") + "|" + i, lat, lon, p.optDouble("r", 150.0).toFloat().coerceIn(100f, 1000f))
        }
    }.take(100)

    /** Was ist beim Ankommen zu melden? last(id) = Zeitpunkt der letzten Nachricht zu diesem Ort */
    fun notes(config: String, keys: List<String>, now: Long, last: (String) -> Long): List<Note> {
        val ids = keys.map { it.substringBeforeLast("|") }.toSet()
        return places(config).filter { it.optString("id") in ids }.mapNotNull { p ->
            val a = p.optJSONArray("lines"); val l = (0 until (a?.length() ?: 0)).map { a!!.optString(it) }.filter { it.isNotBlank() }
            if (l.isEmpty() || now - last(p.optString("id")) in 0 until PAUSE) null else Note(p.optString("id"), "Du bist hier: " + p.optString("n"), l)
        }
    }
}
