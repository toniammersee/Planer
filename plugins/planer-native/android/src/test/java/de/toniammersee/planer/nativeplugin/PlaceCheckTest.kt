package de.toniammersee.planer.nativeplugin

import org.junit.Assert.assertEquals
import org.junit.Test

class PlaceCheckTest {
    private val c = """{"places":[{"id":"ort:a","n":"Supermarkt","r":50,"pts":[{"lat":50.1,"lon":7.2},{"lat":50.2,"lon":7.3},{"lat":999,"lon":1},{}],"lines":["Milch","","Brot"]},{"id":"ort:b","n":"Schule","r":200,"pts":[{"lat":50.3,"lon":7.4}],"lines":[]}]}"""

    @Test fun kreise() {
        val f = PlaceCheck.fences(c); assertEquals(listOf("ort:a|0", "ort:a|1", "ort:b|0"), f.map { it.key }); assertEquals(100f, f[0].r)
        assertEquals(0, PlaceCheck.fences("").size); assertEquals(0, PlaceCheck.fences("kaputt").size)
    }

    @Test fun nachricht() {
        val n = PlaceCheck.notes(c, listOf("ort:a|1", "ort:b|0", "ort:weg|0"), 1_000_000_000L) { 0 }
        assertEquals(1, n.size); assertEquals("Du bist hier: Supermarkt", n[0].title); assertEquals(listOf("Milch", "Brot"), n[0].lines)
        assertEquals(0, PlaceCheck.notes(c, listOf("ort:a|0"), 1_000_000_000L) { 999_000_000L }.size)
    }
}
