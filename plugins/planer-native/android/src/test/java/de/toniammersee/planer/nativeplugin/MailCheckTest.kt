package de.toniammersee.planer.nativeplugin

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.time.LocalDateTime
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class MailCheckTest {
    private val cfg = JSONObject("""{"words":["rechnung","frist"],"vip":["zahnarzt"],"from":{"immer@example.com":1,"nie@example.com":-1},"done":["99"]}""")
    private fun m(from: String, sub: String, more: String = "", promo: Boolean = false, imp: Boolean = false, seen: Boolean = false, id: String = "1", star: Boolean = false) = MailCheck.mail(id, "From: $from\r\nSubject: $sub\r\n$more\r\n".toByteArray(), 0, seen, star, promo, imp)

    @Test fun kopfzeilen() {
        val a = m("=?UTF-8?Q?J=C3=B6rg_M=C3=BCller?= <JM@Example.com>", "=?utf-8?B?R3LDvMOf?=\r\n =?utf-8?B?ZSBhdXM=?= Ulm"); assertEquals("Jörg Müller", a.name); assertEquals("jm@example.com", a.addr); assertEquals("Grüße aus Ulm", a.subject)
        assertEquals("Muster, Max", m("\"Muster, Max\" <a@b.de>", "x").name); assertEquals("a@b.de", m("a@b.de", "").name); assertEquals("(kein Betreff)", m("a@b.de", "").subject)
        assertEquals("ü", MailCheck.decode("=?utf-8?Q?=C3?= =?utf-8?Q?=BC?=")); assertEquals("a =?x", MailCheck.decode("a =?x")); assertEquals("Größe", MailCheck.decode("=?iso-8859-1?q?Gr=F6=DFe?="))
        assertEquals("Grüße", MailCheck.mail("1", "Subject: Grüße\r\n".toByteArray(Charsets.ISO_8859_1), 0, false, false, false, false).subject)
        assertEquals(1753432465000L, MailCheck.date("25-Jul-2025 10:34:25 +0200")); assertEquals(0L, MailCheck.date("quatsch"))
    }

    @Test fun wichtig() {
        fun w(x: Mail) = MailCheck.why(x, cfg)
        assertEquals("Persönlich geschrieben", w(m("Max <max@example.com>", "Hallo"))); assertEquals("", w(m("Shop <info@shop.de>", "Kauf auf Rechnung", "List-Unsubscribe: <x>\r\n"))); assertEquals("", w(m("Shop <info@shop.de>", "Rechnung", promo = true)))
        assertEquals("Betreff: „rechnung“", w(m("X <noreply@x.de>", "Deine Handyrechnung"))); assertEquals("", w(m("X <noreply@x.de>", "Kurzfristig günstig"))); assertEquals("Betreff: „frist“", w(m("X <noreply@x.de>", "Frist endet")))
        assertEquals("", w(m("X <no-reply@x.de>", "Hallo"))); assertEquals("Laut Gmail wichtig", w(m("X <no-reply@x.de>", "Hallo", imp = true)))
        assertEquals("", w(m("X <nie@example.com>", "Rechnung"))); assertTrue(w(m("X <immer@example.com>", "Angebot", promo = true)).isNotEmpty()); assertTrue(w(m("Zahnarzt Dr. Test <noreply@y.de>", "Hi", promo = true)).isNotEmpty()); assertEquals("In Gmail markiert", w(m("X <a@b.de>", "Hi", promo = true, star = true)))
    }

    @Test fun nachricht() {
        val l = listOf(m("Max <max@example.com>", "Hallo", id = "1"), m("Eva <eva@example.com>", "Na", id = "2"), m("Kim <kim@example.com>", "Alt", id = "3", seen = true), m("Leo <leo@example.com>", "Weg", id = "99"))
        val n = MailCheck.note(l, cfg, emptySet())!!; assertEquals("2 wichtige Mails", n.title); assertEquals("Max: Hallo\nEva: Na", n.text); assertEquals("Eine wichtige Mail", MailCheck.note(l, cfg, setOf("1"))!!.title); assertNull(MailCheck.note(l, cfg, setOf("1", "2")))
        val t = LocalDateTime.of(2026, 3, 4, 7, 0); assertEquals(1440L, MailCheck.wait("07:00", t)); assertEquals(30L, MailCheck.wait("07:30", t)); assertEquals(1380L, MailCheck.wait("06:00", t)); assertNull(MailCheck.wait("", t))
    }

    private val head = "From: Max <max@example.com>\r\nSubject: Hallo) {5}\r\n\r\n"
    @Test fun abruf() {
        val s = "* OK Gimap\r\n* CAPABILITY X\r\np1 OK ok\r\n* 5 EXISTS\r\np2 OK [READ-ONLY]\r\n* SEARCH 11 12\r\np3 OK\r\n* SEARCH 12\r\np4 OK\r\n* SEARCH\r\np5 OK\r\n" +
            "* 1 FETCH (X-GM-MSGID 170 UID 11 FLAGS (\\Seen) INTERNALDATE \"25-Jul-2025 10:34:25 +0200\" BODY[HEADER.FIELDS (FROM SUBJECT)] {${head.length}}\r\n$head)\r\n" +
            "* 2 FETCH (X-GM-MSGID 171 UID 12 FLAGS () INTERNALDATE \"26-Jul-2025 10:34:25 +0200\" BODY[HEADER.FIELDS (FROM SUBJECT)] {${head.length}}\r\n$head)\r\np6 OK\r\n"
        val out = ByteArrayOutputStream(); val i = Imap(ByteArrayInputStream(s.toByteArray()), out); i.login("a@example.com", "abcd"); val l = i.recent()
        assertEquals(listOf("171", "170"), l.map { it.id }); assertEquals(listOf(true, false), l.map { it.bulk }); assertEquals(listOf(false, true), l.map { it.seen }); assertEquals("Hallo) {5}", l[0].subject)
        assertTrue(out.toString().contains("EXAMINE INBOX")); assertTrue(!Regex("SELECT|STORE|EXPUNGE|BODY\\[").containsMatchIn(out.toString()))
    }

    @Test fun abgelehnt() {
        fun t(a: String) = Imap(ByteArrayInputStream("* OK\r\np1 NO $a\r\n".toByteArray()), ByteArrayOutputStream())
        assertThrows(MailAuthException::class.java) { t("[AUTHENTICATIONFAILED] Invalid credentials (Failure)").login("a@b.de", "x") }; assertThrows(MailAuthException::class.java) { t("[ALERT] Application-specific password required").login("a@b.de", "x") }
        assertThrows(java.io.IOException::class.java) { t("[ALERT] Too many simultaneous connections").login("a@b.de", "x") }; assertThrows(IllegalArgumentException::class.java) { t("").login("a\"b", "x") }
    }
}
