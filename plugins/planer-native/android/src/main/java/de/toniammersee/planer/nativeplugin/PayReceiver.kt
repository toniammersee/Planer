package de.toniammersee.planer.nativeplugin

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject
import java.security.SecureRandom

/**
 * Nimmt Zahlungsnachrichten an, die MacroDroid weiterreicht. Der Planer liest selbst keine Benachrichtigungen.
 * Jede App könnte so etwas schicken, deshalb zählt nur, was mit dem Code dieses Geräts beginnt.
 */
class PayReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent?) {
        if (intent?.action != ACTION) return
        try {
            val m = PayCheck.split(intent.getStringExtra(EXTRA) ?: return, code(ctx)) ?: return
            val at = System.currentTimeMillis(); val p = PayCheck.parse(m.title, m.text, m.app)
            synchronized(LOCK) { if (p != null) PayCheck.add(read(ctx), p, (m.title + m.text).hashCode().toString(36), m.app, at)?.let { write(ctx, it) } }
            prefs(ctx).edit().putString("last", JSONObject().put("at", at).put("ok", p != null).toString()).apply()
        } catch (e: Exception) { /* eine unlesbare Nachricht wird übergangen */ }
    }

    companion object {
        const val ACTION = "de.toniammersee.planer.ZAHLUNG"
        const val EXTRA = "zahlung"
        val LOCK = Any()
        private fun prefs(ctx: Context) = ctx.getSharedPreferences("planer_pay", Context.MODE_PRIVATE)
        fun code(ctx: Context): String = synchronized(LOCK) {
            prefs(ctx).getString("code", null) ?: SecureRandom().let { r -> (1..12).map { "abcdefghjkmnpqrstuvwxyz23456789"[r.nextInt(31)] }.joinToString("") }.also { prefs(ctx).edit().putString("code", it).commit() }
        }
        /** Wann zuletzt etwas ankam und ob eine Zahlung drin war */
        fun last(ctx: Context): JSONObject? = try { prefs(ctx).getString("last", null)?.let { JSONObject(it) } } catch (e: Exception) { null }
        /* Verschlüsselt mit dem Schlüssel des Geräts. Unlesbar (neues Handy) heißt: leer anfangen. */
        fun read(ctx: Context): JSONArray = try { prefs(ctx).getString("list", null)?.let { JSONArray(Vault.unseal(it)) } ?: JSONArray() } catch (e: Exception) { JSONArray() }
        fun write(ctx: Context, l: JSONArray) { prefs(ctx).edit().putString("list", Vault.seal(l.toString())).commit() }
    }
}
