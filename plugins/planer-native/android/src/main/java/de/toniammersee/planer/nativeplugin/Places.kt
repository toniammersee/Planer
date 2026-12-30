package de.toniammersee.planer.nativeplugin

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.android.gms.location.Geofence
import com.google.android.gms.location.GeofencingEvent
import com.google.android.gms.location.GeofencingRequest
import com.google.android.gms.location.LocationServices

/** Aufgaben am Ort: Android meldet das Ankommen selbst, der Planer verfolgt keinen Standort. */
object Places {
    private fun prefs(ctx: Context) = ctx.getSharedPreferences("planer_orte", Context.MODE_PRIVATE)
    private fun has(ctx: Context, p: String) = ContextCompat.checkSelfPermission(ctx, p) == PackageManager.PERMISSION_GRANTED
    fun allowed(ctx: Context) = has(ctx, Manifest.permission.ACCESS_FINE_LOCATION) && (Build.VERSION.SDK_INT < 29 || has(ctx, Manifest.permission.ACCESS_BACKGROUND_LOCATION))
    private fun pending(ctx: Context): PendingIntent = PendingIntent.getBroadcast(ctx, 71, Intent(ctx, PlaceReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0))

    /** Texte sofort merken, die Kreise nur neu anmelden, wenn sie sich geändert haben. done: ok | perm | err */
    fun set(ctx: Context, config: String, force: Boolean, done: (String) -> Unit) {
        val sig = PlaceCheck.fences(config).toString(); val same = prefs(ctx).getString("sig", null) == sig
        prefs(ctx).edit().putString("config", config).commit()
        if (same && !force) done("ok") else register(ctx, done)
    }

    @SuppressLint("MissingPermission")
    fun register(ctx: Context, done: (String) -> Unit) {
        val l = PlaceCheck.fences(prefs(ctx).getString("config", "") ?: ""); val sig = l.toString()
        val client = LocationServices.getGeofencingClient(ctx)
        prefs(ctx).edit().remove("sig").commit()
        client.removeGeofences(pending(ctx)).addOnCompleteListener {
            if (l.isEmpty()) { prefs(ctx).edit().putString("sig", sig).commit(); done("ok"); return@addOnCompleteListener }
            if (!allowed(ctx)) { done("perm"); return@addOnCompleteListener }
            /* Erst nach einer Minute am Ort melden, sonst klingelt es schon beim Vorbeifahren */
            val f = l.map { Geofence.Builder().setRequestId(it.key).setCircularRegion(it.lat, it.lon, it.r).setExpirationDuration(Geofence.NEVER_EXPIRE).setTransitionTypes(Geofence.GEOFENCE_TRANSITION_DWELL).setLoiteringDelay(60_000).setNotificationResponsiveness(60_000).build() }
            try {
                client.addGeofences(GeofencingRequest.Builder().setInitialTrigger(0).addGeofences(f).build(), pending(ctx))
                    .addOnSuccessListener { prefs(ctx).edit().putString("sig", sig).commit(); done("ok") }.addOnFailureListener { done("err") }
            } catch (e: Exception) { done("err") }
        }
    }

    fun arrived(ctx: Context, keys: List<String>) {
        val p = prefs(ctx); val now = System.currentTimeMillis()
        PlaceCheck.notes(p.getString("config", "") ?: "", keys, now) { p.getLong("last:$it", 0) }.forEach { n ->
            ctx.getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("orte", "Aufgaben am Ort", NotificationManager.IMPORTANCE_HIGH))
            val open = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let { PendingIntent.getActivity(ctx, 0, it, PendingIntent.FLAG_IMMUTABLE) }
            val b = NotificationCompat.Builder(ctx, "orte").setSmallIcon(R.drawable.pl_note).setContentTitle(n.title).setContentText(n.lines.joinToString(", "))
                .setStyle(NotificationCompat.BigTextStyle().bigText(n.lines.joinToString("\n"))).setContentIntent(open).setAutoCancel(true).build()
            try { NotificationManagerCompat.from(ctx).notify(200000 + (n.id.hashCode() and 0xffff), b); p.edit().putLong("last:" + n.id, now).commit() } catch (e: SecurityException) { /* Erlaubnis entzogen */ }
        }
    }

    /** Android hat die Kreise verworfen, zum Beispiel weil der Standort aus war. Beim nächsten Öffnen neu anmelden. */
    fun lost(ctx: Context) { prefs(ctx).edit().remove("sig").commit() }
}

class PlaceReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val e = GeofencingEvent.fromIntent(intent) ?: return
        if (e.hasError()) { Places.lost(ctx); return }
        if (e.geofenceTransition == Geofence.GEOFENCE_TRANSITION_DWELL) Places.arrived(ctx, e.triggeringGeofences?.map { it.requestId } ?: emptyList())
    }
}

/** Nach einem Neustart des Handys sind die Kreise weg */
class PlaceBootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED && intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        val r = goAsync(); try { Places.register(ctx.applicationContext) { r.finish() } } catch (e: Exception) { r.finish() }
    }
}
