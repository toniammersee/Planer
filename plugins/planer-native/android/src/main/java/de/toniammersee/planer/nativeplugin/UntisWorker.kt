package de.toniammersee.planer.nativeplugin

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.time.LocalDateTime
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

/** Fragt etwa stündlich den Stundenplan ab und meldet neuen Entfall. */
class UntisWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val ctx = applicationContext; val prefs = prefs(ctx)
        val raw = prefs.getString("config", null) ?: return@withContext Result.success()
        val now = LocalDateTime.now()
        if (now.hour < 5 || now.hour >= 22 || !NotificationManagerCompat.from(ctx).areNotificationsEnabled()) return@withContext Result.success()
        try {
            val cfg = JSONObject(raw); val today = now.toLocalDate()
            val key = try { Vault.unseal(cfg.getString("key")) } catch (e: Exception) { set(ctx, ""); return@withContext Result.success() }
            val r = JSONObject(post(cfg, UntisCheck.body(cfg, key, System.currentTimeMillis(), today, today.plusDays(7))))
            r.optJSONObject("error")?.let {
                /* Zugang abgelehnt: nicht weiter versuchen, sonst sperrt Untis womöglich das Konto */
                if (it.optInt("code") in listOf(-8500, -8502, -8504)) set(ctx, "")
                return@withContext Result.success()
            }
            val known = cfg.optJSONArray("seen") ?: JSONArray()
            val d = UntisCheck.diff(r.optJSONObject("result") ?: return@withContext Result.success(), cfg.optJSONObject("subs") ?: JSONObject(), (0 until known.length()).map { known.optString(it) }, now)
            /* Hat die App inzwischen selbst aktualisiert, gilt ihr Stand */
            if (prefs.getString("config", null) != raw) return@withContext Result.success()
            prefs.edit().putString("config", cfg.put("seen", JSONArray(d.seen)).toString()).commit()
            if (d.lines.isNotEmpty()) notify(ctx, d.lines)
            Result.success()
        } catch (e: IOException) { Result.success() } catch (e: Exception) { Result.failure() }
    }

    private fun post(cfg: JSONObject, body: String): String {
        val url = URL("https://" + cfg.getString("host") + "/WebUntis/jsonrpc_intern.do?m=getTimetable2017&school=" + URLEncoder.encode(cfg.getString("school"), "UTF-8").replace("+", "%20") + "&v=i2.2")
        val c = url.openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"; c.connectTimeout = 15000; c.readTimeout = 20000; c.doOutput = true; c.setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            c.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            if (c.responseCode != 200) throw IOException("HTTP " + c.responseCode)
            return c.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        } finally { c.disconnect() }
    }

    private fun notify(ctx: Context, lines: List<String>) {
        ctx.getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("untis", "Entfall und Stundenplan", NotificationManager.IMPORTANCE_HIGH))
        val open = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let { PendingIntent.getActivity(ctx, 0, it, PendingIntent.FLAG_IMMUTABLE) }
        val n = NotificationCompat.Builder(ctx, "untis").setSmallIcon(R.drawable.pl_note).setContentTitle("Änderung im Stundenplan").setContentText(lines.first())
            .setStyle(NotificationCompat.BigTextStyle().bigText(lines.joinToString("\n"))).setContentIntent(open).setAutoCancel(true).build()
        try { NotificationManagerCompat.from(ctx).notify((System.currentTimeMillis() / 1000 % 100000).toInt() + 100000, n) } catch (e: SecurityException) { /* Erlaubnis entzogen */ }
    }

    companion object {
        private fun prefs(ctx: Context) = ctx.getSharedPreferences("planer_untis", Context.MODE_PRIVATE)
        fun set(ctx: Context, config: String) {
            val wm = WorkManager.getInstance(ctx)
            if (config.isBlank()) { prefs(ctx).edit().clear().commit(); wm.cancelUniqueWork("untis"); return }
            prefs(ctx).edit().putString("config", config).commit()
            val req = PeriodicWorkRequestBuilder<UntisWorker>(1, TimeUnit.HOURS).setInitialDelay(1, TimeUnit.HOURS)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build()
            wm.enqueueUniquePeriodicWork("untis", ExistingPeriodicWorkPolicy.KEEP, req)
        }
    }
}
