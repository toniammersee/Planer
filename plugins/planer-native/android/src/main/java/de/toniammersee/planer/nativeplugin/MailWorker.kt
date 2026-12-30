package de.toniammersee.planer.nativeplugin

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import java.io.IOException
import java.net.InetSocketAddress
import java.net.Socket
import java.time.LocalDateTime
import java.util.concurrent.TimeUnit
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

/** Zugang, Abruf und Zeitplan für wichtige Mails aus Gmail. Das App-Passwort liegt verschlüsselt nur hier. */
object MailBox {
    private const val HOST = "imap.gmail.com"
    fun prefs(ctx: Context) = ctx.getSharedPreferences("planer_mail", Context.MODE_PRIVATE)
    fun config(ctx: Context) = try { JSONObject(prefs(ctx).getString("config", "") ?: "") } catch (e: Exception) { JSONObject() }

    fun load(user: String, pass: String): List<Mail> {
        val plain = Socket(); var s: Socket = plain
        try {
            plain.connect(InetSocketAddress(HOST, 993), 15000)
            val ssl = (SSLSocketFactory.getDefault() as SSLSocketFactory).createSocket(plain, HOST, 993, true) as SSLSocket; s = ssl
            /* Ohne diese Zeile prüft Java nicht, ob das Zertifikat wirklich zu Gmail gehört */
            ssl.sslParameters = ssl.sslParameters.apply { endpointIdentificationAlgorithm = "HTTPS" }
            ssl.soTimeout = 20000; ssl.startHandshake()
            return Imap(ssl.inputStream, ssl.outputStream).run { login(user, pass); recent().also { logout() } }
        } finally { try { s.close() } catch (e: IOException) { /* egal */ } }
    }

    fun join(ctx: Context, user: String, pass: String, config: String): List<Mail> {
        val l = load(user, pass); val told = JSONArray(l.filter { it.seen }.map { it.id })
        prefs(ctx).edit().clear().putString("user", user).putString("pass", Vault.seal(pass)).putString("told", told.toString()).commit()
        set(ctx, config); return l
    }

    /** Gespeicherten Zugang benutzen; wird er abgelehnt, nicht weiter versuchen */
    fun fetch(ctx: Context): List<Mail> {
        val p = prefs(ctx); val user = p.getString("user", null); val sealed = p.getString("pass", null)
        if (user == null || sealed == null) throw MailAuthException()
        val pass = try { Vault.unseal(sealed) } catch (e: Exception) { p.edit().remove("pass").commit(); throw MailAuthException() }
        try { return load(user, pass) } catch (e: MailAuthException) { p.edit().remove("pass").commit(); throw e }
    }

    fun set(ctx: Context, config: String) {
        val old = config(ctx); prefs(ctx).edit().putString("config", config).commit(); val c = config(ctx)
        listOf("am", "pm").forEach { plan(ctx, it, c.optString(it), if (old.optString(it) == c.optString(it)) ExistingWorkPolicy.KEEP else ExistingWorkPolicy.REPLACE) }
    }

    fun plan(ctx: Context, slot: String, time: String, how: ExistingWorkPolicy) {
        val wm = WorkManager.getInstance(ctx); val min = MailCheck.wait(time, LocalDateTime.now())
        if (min == null) { wm.cancelUniqueWork("mail-$slot"); return }
        wm.enqueueUniqueWork("mail-$slot", how, OneTimeWorkRequestBuilder<MailWorker>().setInitialDelay(min, TimeUnit.MINUTES).setInputData(workDataOf("slot" to slot))
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build())
    }

    fun off(ctx: Context) { prefs(ctx).edit().clear().commit(); listOf("am", "pm").forEach { WorkManager.getInstance(ctx).cancelUniqueWork("mail-$it") } }

    fun notify(ctx: Context, title: String, text: String) {
        ctx.getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("mail", "Wichtige Mails", NotificationManager.IMPORTANCE_DEFAULT))
        val open = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let { PendingIntent.getActivity(ctx, 0, it, PendingIntent.FLAG_IMMUTABLE) }
        val b = NotificationCompat.Builder(ctx, "mail").setSmallIcon(R.drawable.pl_note).setContentTitle(title).setContentText(text.lineSequence().first()).setStyle(NotificationCompat.BigTextStyle().bigText(text)).setContentIntent(open).setAutoCancel(true).build()
        try { NotificationManagerCompat.from(ctx).notify(300000, b) } catch (e: SecurityException) { /* Erlaubnis entzogen */ }
    }
}

class MailWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val ctx = applicationContext; val slot = inputData.getString("slot") ?: "am"; val p = MailBox.prefs(ctx)
        if (!p.contains("pass")) return@withContext Result.success()
        try {
            val l = MailBox.fetch(ctx); val a = JSONArray(p.getString("told", "[]")); val told = (0 until a.length()).map { a.optString(it) }
            MailCheck.note(l, MailBox.config(ctx), told.toSet())?.let { n -> MailBox.notify(ctx, n.title, n.text); p.edit().putString("told", JSONArray((told + n.ids).takeLast(300)).toString()).commit() }
        } catch (e: MailAuthException) {
            MailBox.notify(ctx, "Gmail neu verbinden", "Das App-Passwort gilt nicht mehr. Öffne im Planer Profil → Mails."); return@withContext Result.success()
        } catch (e: IOException) { if (runAttemptCount < 4) return@withContext Result.retry() } catch (e: Exception) { /* morgen wieder */ }
        /* Den nächsten Tag an diese Arbeit anhängen; ersetzen würde sie selbst abbrechen */
        MailBox.plan(ctx, slot, MailBox.config(ctx).optString(slot), ExistingWorkPolicy.APPEND_OR_REPLACE)
        Result.success()
    }
}
