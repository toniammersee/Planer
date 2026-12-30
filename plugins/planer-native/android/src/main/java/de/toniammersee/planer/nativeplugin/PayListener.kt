package de.toniammersee.planer.nativeplugin

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray

/** Liest Benachrichtigungen, aber nur die der ausgewählten Apps, und merkt sich davon nur Betrag, Händler und Zeit. */
class PayListener : NotificationListenerService() {
    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null || sbn.packageName !in apps(this) || sbn.isOngoing || sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
        try {
            val x = sbn.notification.extras; val pm = packageManager
            val title = x.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
            val text = (x.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: x.getCharSequence(Notification.EXTRA_TEXT))?.toString() ?: ""
            val app = try { pm.getApplicationLabel(pm.getApplicationInfo(sbn.packageName, 0)).toString() } catch (e: Exception) { "" }
            val p = PayCheck.parse(title.take(300), text.take(1000), app) ?: return
            synchronized(LOCK) { PayCheck.add(read(this), p, sbn.key, sbn.packageName, sbn.postTime)?.let { write(this, it) } }
        } catch (e: Exception) { /* eine unlesbare Nachricht darf den Dienst nicht beenden */ }
    }

    companion object {
        val LOCK = Any()
        private fun prefs(ctx: Context) = ctx.getSharedPreferences("planer_pay", Context.MODE_PRIVATE)
        fun apps(ctx: Context): Set<String> = prefs(ctx).getStringSet("apps", emptySet()) ?: emptySet()
        fun setApps(ctx: Context, l: Set<String>) { prefs(ctx).edit().putStringSet("apps", l).commit() }
        /* Verschlüsselt mit dem Schlüssel des Geräts. Unlesbar (neues Handy) heißt: leer anfangen. */
        fun read(ctx: Context): JSONArray = try { prefs(ctx).getString("list", null)?.let { JSONArray(Vault.unseal(it)) } ?: JSONArray() } catch (e: Exception) { JSONArray() }
        fun write(ctx: Context, l: JSONArray) { prefs(ctx).edit().putString("list", Vault.seal(l.toString())).commit() }
    }
}
