package de.toniammersee.planer.nativeplugin

import kotlin.math.abs
import org.json.JSONArray
import org.json.JSONObject

/** Erkennt eine Zahlung in der Benachrichtigung einer Bank-App. Ohne Android, damit es sich testen lässt. */
object PayCheck {
    data class Pay(val cents: Long, val who: String)
    data class Msg(val app: String, val title: String, val text: String)

    /** Code//App//Titel//Text, so wie MacroDroid es schickt. Ohne den richtigen Code: null. */
    fun split(s: String, code: String): Msg? {
        val x = s.take(1500).split("//", limit = 4); if (x.size < 4 || code.isEmpty() || x[0].trim() != code) return null
        return Msg(x[1].trim(), x[2].trim(), x[3].trim())
    }

    private const val NUM = "(\\d{1,3}(?:\\.\\d{3})+,\\d{2}|\\d{1,3}(?:,\\d{3})+\\.\\d{2}|\\d{1,6}[.,]\\d{2})"
    private val amount = Regex("(?<![\\d.,])([+\\-−–]?)\\s?(?:(?:€|EUR)\\s?$NUM|$NUM\\s?(?:€|EUR|Euro))(?![\\d])", RegexOption.IGNORE_CASE)
    /* Freigaben, Codes, Werbung und abgelehnte Zahlungen sind keine Ausgaben */
    private val never = Regex("abgelehnt|fehlgeschlagen|nicht möglich|declined|failed|storn|\\bTAN\\b|freigeben|freigabe|bestätige|\\bcode\\b|passwort|gutschein|cashback|rabatt|angebot|gewinn|bonus|\\bspar(e|en|st)\\b|jetzt sichern|limit", RegexOption.IGNORE_CASE)
    private val incoming = Regex("erhalten|bekommen|eingang|eingegangen|gutschrift|gutgeschrieben|erstatt|refund|received|gehalt|hat dir|sent you|geldeingang", RegexOption.IGNORE_CASE)
    private val merchant = Regex("(?:\\bbei|\\ban|\\bat|\\bto)\\s+(?:der\\s+|die\\s+|den\\s+)?(\\S.{0,60}?)(?=\\s+(?:bezahlt|gezahlt|ausgegeben|abgebucht|überwiesen|gesendet|mit|am|um|über|in\\s+höhe|wurde|wurden|with|was)\\b|\\s*[,!;:\\n(]|\\.(?:\\s|$)|\\s+[+\\-−–]?\\d+[.,]\\d{2}|$)", RegexOption.IGNORE_CASE)
    private val dull = Regex("zahlung|umsatz|transaktion|wallet|google pay|paypal|sparkasse|bank|konto|karte|abbuchung|lastschrift|überweisung|payment|ausgabe|bezahlt", RegexOption.IGNORE_CASE)

    fun parse(title: String, text: String, app: String): Pay? {
        val all = "$title\n$text"; if (never.containsMatchIn(all) || incoming.containsMatchIn(all)) return null
        val m = amount.findAll(all).firstOrNull { !Regex("(kontostand|saldo|guthaben|verfügbar|balance)\\W*(?:beträgt|ist|von|jetzt|nun|:)?\\W*$", RegexOption.IGNORE_CASE).containsMatchIn(all.substring(0, it.range.first)) } ?: return null
        if (m.groupValues[1] == "+") return null
        val cents = cents(m.groupValues[2].ifEmpty { m.groupValues[3] }); if (cents <= 0 || cents > 1_000_000) return null
        val t = title.trim()
        val who = merchant.find(text)?.groupValues?.get(1) ?: merchant.find(t)?.groupValues?.get(1)
            ?: t.takeIf { it.isNotEmpty() && !it.equals(app, true) && !dull.containsMatchIn(it) && !amount.containsMatchIn(it) }
        return Pay(cents, who?.replace(Regex("\\s+"), " ")?.trim()?.take(60)?.ifEmpty { null } ?: "Kartenzahlung")
    }

    private fun cents(s: String): Long = (s.dropLast(3).filter { it.isDigit() } + s.takeLast(2)).toLong()

    /** Dieselbe Zahlung: die Nachricht wurde nur aktualisiert, oder eine zweite App meldet denselben Betrag kurz danach. */
    fun isDup(list: JSONArray, cents: Long, key: String, app: String, at: Long): Boolean = (0 until list.length()).map { list.getJSONObject(it) }.any {
        it.getLong("c") == cents && (if (it.getString("app") == app) it.getString("k") == key && abs(at - it.getLong("at")) < 2 * 6e4 else abs(at - it.getLong("at")) < 10 * 6e4)
    }

    /** Neue Zahlung anhängen. Abgeholte bleiben noch einen Tag stehen, damit Doppelte auffallen. */
    fun add(list: JSONArray, p: Pay, key: String, app: String, at: Long): JSONArray? {
        if (isDup(list, p.cents, key, app, at)) return null
        val out = JSONArray(); val keep = (0 until list.length()).map { list.getJSONObject(it) }.filter { !it.optBoolean("got") || at - it.getLong("at") < 864e5 }.takeLast(499)
        keep.forEach { out.put(it) }
        return out.put(JSONObject().put("id", at.toString(36) + p.cents.toString(36)).put("c", p.cents).put("who", p.who).put("k", key).put("app", app).put("at", at))
    }
}
