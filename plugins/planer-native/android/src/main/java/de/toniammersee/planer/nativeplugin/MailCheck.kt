package de.toniammersee.planer.nativeplugin

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.nio.charset.Charset
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.time.temporal.ChronoUnit
import java.util.Base64
import org.json.JSONArray
import org.json.JSONObject

/** Mails lesen und sortieren, ohne Android. Geholt werden nur Absender, Betreff und Zeit, nie der Inhalt. */
data class Mail(val id: String, val name: String, val addr: String, val subject: String, val at: Long, val seen: Boolean, val star: Boolean, val bulk: Boolean, val auto: Boolean, val important: Boolean)

class MailAuthException : Exception("Anmeldung abgelehnt")

/** Kleiner IMAP-Client, der nur lesen kann: EXAMINE öffnet das Postfach schreibgeschützt. */
class Imap(input: InputStream, private val out: OutputStream) {
    private class Resp(val text: String, val data: List<ByteArray>)
    private val ins = input.buffered(); private var n = 0

    init { if (!line().text.startsWith("* OK")) throw IOException("Keine Begrüßung") }

    private fun raw(): String {
        val b = ByteArrayOutputStream()
        while (true) { val c = ins.read(); if (c < 0) throw IOException("Verbindung beendet"); if (c == 10) break; if (c != 13) b.write(c); if (b.size() > 1_000_000) throw IOException("Zeile zu lang") }
        return b.toString("ISO-8859-1")
    }

    private fun line(): Resp {
        val s = StringBuilder(); val data = ArrayList<ByteArray>()
        while (true) {
            val l = raw(); s.append(l); val m = Regex("\\{(\\d{1,7})\\}$").find(l) ?: return Resp(s.toString(), data)
            val a = ByteArray(m.groupValues[1].toInt()); var i = 0
            while (i < a.size) { val k = ins.read(a, i, a.size - i); if (k < 0) throw IOException("Verbindung beendet"); i += k }
            data.add(a)
        }
    }

    private fun cmd(c: String): Pair<String, List<Resp>> {
        val tag = "p" + (++n); out.write("$tag $c\r\n".toByteArray(Charsets.UTF_8)); out.flush(); val l = ArrayList<Resp>()
        while (true) { val r = line(); if (r.text.startsWith("$tag ")) return r.text.substring(tag.length + 1) to l; l.add(r) }
    }
    private fun ok(c: String): List<Resp> { val (st, l) = cmd(c); if (!st.startsWith("OK", true)) throw IOException("Abgelehnt"); return l }

    fun login(user: String, pass: String) {
        require(listOf(user, pass).all { s -> s.none { it == '"' || it == '\\' || it < ' ' } })
        val st = cmd("LOGIN \"$user\" \"$pass\"").first; if (st.startsWith("OK", true)) return
        if (Regex("AUTHENTICATIONFAILED|Invalid credentials|password required", RegexOption.IGNORE_CASE).containsMatchIn(st)) throw MailAuthException()
        throw IOException("Anmeldung gerade nicht möglich")
    }

    private fun search(q: String): List<Long> = ok("UID SEARCH X-GM-RAW \"$q\"").filter { it.text.startsWith("* SEARCH", true) }.flatMap { it.text.substring(8).trim().split(' ') }.mapNotNull { it.toLongOrNull() }

    /** Die neuesten Mails der letzten Woche aus dem Posteingang */
    fun recent(max: Int = 100): List<Mail> {
        ok("EXAMINE INBOX"); val base = "in:inbox newer_than:7d"; val uids = search(base).sorted().takeLast(max); if (uids.isEmpty()) return emptyList()
        val bulk = search("$base {category:promotions category:social category:forums}").toSet(); val imp = search("$base is:important").toSet()
        return ok("UID FETCH " + uids.joinToString(",") + " (UID FLAGS X-GM-MSGID INTERNALDATE BODY.PEEK[HEADER.FIELDS (FROM SUBJECT LIST-UNSUBSCRIBE PRECEDENCE AUTO-SUBMITTED)])").mapNotNull { r ->
            if (r.data.isEmpty()) return@mapNotNull null
            fun g(p: String) = Regex(p, RegexOption.IGNORE_CASE).find(r.text)?.groupValues?.get(1)
            val uid = g("\\bUID (\\d+)")?.toLongOrNull() ?: return@mapNotNull null; val flags = g("\\bFLAGS \\(([^)]*)\\)") ?: ""
            MailCheck.mail(g("X-GM-MSGID (\\d+)") ?: return@mapNotNull null, r.data.last(), MailCheck.date(g("INTERNALDATE \"([^\"]+)\"") ?: ""), flags.contains("\\Seen", true), flags.contains("\\Flagged", true), uid in bulk, uid in imp)
        }.sortedByDescending { it.at }
    }

    fun logout() { try { cmd("LOGOUT") } catch (e: IOException) { /* egal */ } }
}

object MailCheck {
    private val MON = listOf("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec")
    fun date(s: String): Long {
        val m = Regex("(\\d{1,2})-(\\w{3})-(\\d{4}) (\\d\\d):(\\d\\d):(\\d\\d) ([+-]\\d{4})").find(s) ?: return 0
        val (d, mo, y, h, mi, se, z) = m.destructured; val i = MON.indexOf(mo.lowercase()); if (i < 0) return 0
        return try { OffsetDateTime.of(y.toInt(), i + 1, d.toInt(), h.toInt(), mi.toInt(), se.toInt(), 0, ZoneOffset.of(z)).toInstant().toEpochMilli() } catch (e: Exception) { 0 }
    }

    /** =?utf-8?B?…?= und =?iso-8859-1?Q?…?= lesbar machen; ein Zeichen kann über zwei Stücke gehen */
    fun decode(s: String): String {
        val rx = Regex("=\\?([^?*]+)(?:\\*[^?]*)?\\?([bBqQ])\\?([^?]*)\\?="); val out = StringBuilder(); var pos = 0; val buf = ByteArrayOutputStream(); var cs = ""
        fun flush() { if (buf.size() > 0) { out.append(String(buf.toByteArray(), try { Charset.forName(cs) } catch (e: Exception) { Charsets.UTF_8 })); buf.reset() } }
        for (m in rx.findAll(s)) {
            val gap = s.substring(pos, m.range.first); val c = m.groupValues[1].lowercase()
            if (pos == 0 || gap.isNotBlank() || c != cs) { flush(); if (pos == 0 || gap.isNotBlank()) out.append(gap) }
            cs = c; val t = m.groupValues[3]
            if (m.groupValues[2].equals("b", true)) buf.write(try { Base64.getMimeDecoder().decode(t) } catch (e: IllegalArgumentException) { ByteArray(0) }) else {
                var i = 0
                while (i < t.length) { val h = if (t[i] == '=' && i + 2 < t.length) t.substring(i + 1, i + 3).toIntOrNull(16) else null; if (h != null) { buf.write(h); i += 3 } else { buf.write(if (t[i] == '_') 32 else t[i].code); i++ } }
            }
            pos = m.range.last + 1
        }
        flush(); return out.append(s.substring(pos)).toString()
    }

    private fun clean(s: String, n: Int) = s.replace(Regex("[\\p{Cntrl}\\p{Cf}]+"), " ").replace(Regex("\\s+"), " ").trim().take(n)

    fun mail(id: String, head: ByteArray, at: Long, seen: Boolean, star: Boolean, promo: Boolean, important: Boolean): Mail {
        val utf = String(head, Charsets.UTF_8); val t = if (utf.contains('\uFFFD')) String(head, Charsets.ISO_8859_1) else utf
        val h = HashMap<String, String>()
        t.replace(Regex("\r?\n[ \t]+"), " ").split(Regex("\r?\n")).forEach { l -> val i = l.indexOf(':'); if (i > 0) h.putIfAbsent(l.substring(0, i).trim().lowercase(), l.substring(i + 1).trim()) }
        val f = h["from"] ?: ""; val m = Regex("<([^<>\\s]+@[^<>\\s]+)>\\s*$").find(f); val addr = clean((m?.groupValues?.get(1) ?: Regex("[^\\s<>\"(),]+@[^\\s<>\"(),]+").find(f)?.value ?: "").lowercase(), 200)
        val name = clean(decode((if (m != null) f.substring(0, m.range.first) else "").trim().removeSurrounding("\"").replace("\\\"", "\"")), 80)
        val auto = Regex("no-?_?\\.?reply|do-?not-?reply|notification|mailer-daemon|newsletter").containsMatchIn(addr) || (h["auto-submitted"] ?: "no").lowercase() != "no"
        val list = h.containsKey("list-unsubscribe") || Regex("bulk|list|junk", RegexOption.IGNORE_CASE).containsMatchIn(h["precedence"] ?: "")
        return Mail(id, name.ifEmpty { addr.ifEmpty { "Unbekannt" } }, addr, clean(decode(h["subject"] ?: ""), 200).ifEmpty { "(kein Betreff)" }, at, seen, star, promo || list, auto, important)
    }

    private fun strings(a: JSONArray?) = (0 until (a?.length() ?: 0)).map { a!!.optString(it).trim().lowercase() }.filter { it.length > 1 }

    /** Grund, warum eine Mail wichtig ist, oder "" */
    fun why(m: Mail, cfg: JSONObject): String {
        when (cfg.optJSONObject("from")?.optInt(m.addr) ?: 0) { 1 -> return "Absender von dir gewählt"; -1 -> return "" }
        if (strings(cfg.optJSONArray("vip")).any { m.addr.contains(it) || m.name.lowercase().contains(it) }) return "Absender von dir gewählt"
        if (m.star) return "In Gmail markiert"
        if (m.bulk) return ""
        val s = m.subject.lowercase()
        strings(cfg.optJSONArray("words")).firstOrNull { w -> if (w.length > 5) s.contains(w) else Regex("(?<![\\p{L}\\p{N}])" + Regex.escape(w)).containsMatchIn(s) }?.let { return "Betreff: „$it“" }
        if (!m.auto) return "Persönlich geschrieben"
        return if (m.important) "Laut Gmail wichtig" else ""
    }

    fun json(l: List<Mail>, cfg: JSONObject) = JSONArray(l.map { m -> val w = why(m, cfg); JSONObject().put("id", m.id).put("n", m.name).put("a", m.addr).put("s", m.subject).put("at", m.at).put("seen", m.seen).put("imp", w.isNotEmpty()).put("why", w) })

    data class Note(val title: String, val text: String, val ids: List<String>)
    /** Nur Ungelesenes, das noch nicht gemeldet und in der App nicht abgehakt wurde */
    fun note(l: List<Mail>, cfg: JSONObject, told: Set<String>): Note? {
        val done = strings(cfg.optJSONArray("done")).toSet(); val n = l.filter { !it.seen && it.id !in told && it.id !in done && why(it, cfg).isNotEmpty() }; if (n.isEmpty()) return null
        return Note(if (n.size == 1) "Eine wichtige Mail" else "${n.size} wichtige Mails", n.take(6).joinToString("\n") { it.name + ": " + it.subject } + (if (n.size > 6) "\nund ${n.size - 6} weitere" else ""), n.map { it.id })
    }

    /** Minuten bis zur nächsten eingestellten Uhrzeit, null = aus */
    fun wait(time: String, now: LocalDateTime): Long? {
        val t = try { LocalTime.parse(time) } catch (e: Exception) { return null }; var a = now.toLocalDate().atTime(t); if (!a.isAfter(now)) a = a.plusDays(1)
        return ChronoUnit.MINUTES.between(now, a).coerceAtLeast(1)
    }
}
