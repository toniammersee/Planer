package de.toniammersee.planer.nativeplugin

import java.time.LocalDate
import java.time.LocalDateTime
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UntisCheckTest {
    private val key = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
    private val now = LocalDateTime.of(2026, 3, 4, 7, 0)
    private val subs = JSONObject().put("1", "Mathematik").put("2", "Deutsch")
    private fun p(id: Int, day: String, a: String, b: String, state: String, sub: Int = 1) = JSONObject().put("id", id).put("startDateTime", day + "T" + a + "Z").put("endDateTime", day + "T" + b + "Z")
        .put("is", JSONArray().put(state)).put("elements", JSONArray().put(JSONObject().put("type", "SUBJECT").put("id", sub)))
    private fun res(vararg l: JSONObject) = JSONObject().put("timetable", JSONObject().put("periods", JSONArray(l.toList())))

    @Test fun einmalcode() { listOf(59L to 287082, 1111111109L to 81804, 1234567890L to 5924, 2000000000L to 279037).forEach { (t, c) -> assertEquals(c, UntisCheck.totp(key, t * 1000)) } }

    @Test fun anfrageOhneSchluessel() {
        val b = UntisCheck.body(JSONObject().put("user", "test").put("id", 5).put("type", "STUDENT").put("ts", 7L), key, 0, LocalDate.of(2026, 3, 4), LocalDate.of(2026, 3, 11))
        val q = JSONObject(b).getJSONArray("params").getJSONObject(0); assertEquals("2026-03-04", q.getString("startDate")); assertEquals(7, q.getInt("masterDataTimestamp")); assertFalse(b.contains(key))
    }

    @Test fun meldetNeuenEntfallNurEinmal() {
        val r = res(p(1, "2026-03-05", "08:00", "08:45", "CANCELLED"), p(2, "2026-03-05", "08:45", "09:30", "CANCELLED", 2), p(3, "2026-03-05", "09:50", "10:35", "REGULAR"))
        val d = UntisCheck.diff(r, subs, listOf("99"), now)
        assertEquals(listOf("Morgen: Mathematik und Deutsch fallen aus. Schule erst um 09:50 Uhr."), d.lines); assertTrue(d.seen.containsAll(listOf("1", "2", "99")))
        assertTrue(UntisCheck.diff(r, subs, d.seen, now).lines.isEmpty())
    }

    @Test fun findetDochStatt() { val d = UntisCheck.diff(res(p(1, "2026-03-06", "08:00", "08:45", "REGULAR")), subs, listOf("1"), now); assertEquals(listOf("Freitag: Mathematik findet doch statt."), d.lines); assertTrue(d.seen.isEmpty()) }

    @Test fun stilleFaelle() {
        assertTrue(UntisCheck.diff(res(p(1, "2026-03-04", "06:00", "06:45", "CANCELLED")), subs, listOf(), now).lines.isEmpty())
        assertTrue(UntisCheck.diff(res(p(1, "2026-03-05", "08:00", "08:45", "CANCELLED"), p(2, "2026-03-05", "08:00", "08:45", "IRREGULAR", 2)), subs, listOf(), now).lines.isEmpty())
        assertTrue(UntisCheck.diff(JSONObject(), subs, listOf(), now).lines.isEmpty())
    }

    @Test fun schlussUndGanzerTag() {
        assertEquals("Heute: Deutsch fällt aus. Schluss um 08:45 Uhr.", UntisCheck.diff(res(p(1, "2026-03-04", "08:00", "08:45", "REGULAR"), p(2, "2026-03-04", "09:00", "09:45", "CANCELLED", 2)), subs, listOf(), now).lines[0])
        assertEquals("Heute: Eine Stunde fällt aus. Kein Unterricht.", UntisCheck.diff(res(p(2, "2026-03-04", "09:00", "09:45", "CANCELLED", 9)), subs, listOf(), now).lines[0])
    }
}
