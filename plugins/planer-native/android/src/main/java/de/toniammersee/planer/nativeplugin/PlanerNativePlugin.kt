package de.toniammersee.planer.nativeplugin

import android.app.Activity
import android.app.KeyguardManager
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.speech.RecognizerIntent
import android.view.WindowManager
import androidx.activity.result.ActivityResult
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/** Google-Anmeldung, QR-Scanner, Sprache, Teilen und verschlüsselte Ablage kurzer Texte. */
@CapacitorPlugin(name = "PlanerNative")
class PlanerNativePlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    override fun load() { take(activity?.intent) }

    override fun handleOnNewIntent(intent: Intent?) {
        super.handleOnNewIntent(intent)
        take(intent)
    }

    /** Text, der aus einer anderen App geteilt wurde. Bleibt liegen, bis die Oberfläche zuhört. */
    private fun take(intent: Intent?) {
        if (intent?.action != Intent.ACTION_SEND || intent.type?.startsWith("text/") != true) return
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        val text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()?.take(4000)
        intent.removeExtra(Intent.EXTRA_TEXT)
        if (!text.isNullOrBlank()) notifyListeners("share", JSObject().put("text", text), true)
    }

    /** Spracheingabe über die Erkennung des Handys, braucht keine eigene Mikrofon-Berechtigung. */
    @PluginMethod
    fun speech(call: PluginCall) {
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "de-DE").putExtra(RecognizerIntent.EXTRA_PROMPT, "Was steht an?")
        try { startActivityForResult(call, i, "speechDone") } catch (e: ActivityNotFoundException) { call.reject("Keine Spracherkennung", "NONE") }
    }

    @ActivityCallback
    private fun speechDone(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val t = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
        when {
            result.resultCode == Activity.RESULT_OK && !t.isNullOrBlank() -> call.resolve(JSObject().put("text", t))
            result.resultCode == Activity.RESULT_OK || result.resultCode == Activity.RESULT_CANCELED -> call.reject("Abgebrochen", "CANCEL")
            else -> call.reject("Fehler " + result.resultCode, "ERR")
        }
    }

    override fun handleOnDestroy() {
        scope.cancel()
        super.handleOnDestroy()
    }

    /** QR-Code mit dem Google-Scanner lesen, braucht keine Kamera-Berechtigung. */
    @PluginMethod
    fun scanQr(call: PluginCall) {
        val act = activity ?: run { call.reject("Keine Activity"); return }
        val opt = GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build()
        GmsBarcodeScanning.getClient(act, opt).startScan()
            .addOnSuccessListener { call.resolve(JSObject().put("text", it.rawValue ?: "")) }
            .addOnCanceledListener { call.reject("Abgebrochen", "CANCEL") }
            .addOnFailureListener { call.reject(it.message ?: "Scanner nicht verfügbar", "ERR") }
    }

    @PluginMethod
    fun seal(call: PluginCall) {
        try { call.resolve(JSObject().put("data", Vault.seal(call.getString("text") ?: ""))) } catch (e: Exception) { call.reject("Verschlüsseln fehlgeschlagen", "ERR") }
    }

    @PluginMethod
    fun unseal(call: PluginCall) {
        try { call.resolve(JSObject().put("text", Vault.unseal(call.getString("data") ?: ""))) } catch (e: Exception) { call.reject("Entschlüsseln fehlgeschlagen", "ERR") }
    }

    /** Entfall im Hintergrund prüfen; leere config schaltet ab. */
    @PluginMethod
    fun untisWatch(call: PluginCall) {
        try { UntisWorker.set(context.applicationContext, call.getString("config") ?: ""); call.resolve() } catch (e: Exception) { call.reject(e.message ?: "Fehler", "ERR") }
    }

    /** Ausgaben aus Benachrichtigungen: ist der Zugriff erlaubt, und welche Apps gibt es? */
    @PluginMethod
    fun payState(call: PluginCall) {
        val ctx = context.applicationContext; val pm = ctx.packageManager; val on = PayListener.apps(ctx)
        val list = JSArray()
        try {
            pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0).filter { it.activityInfo.packageName != ctx.packageName }.distinctBy { it.activityInfo.packageName }
                .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }.sortedBy { it.second.lowercase() }
                .forEach { (id, name) -> list.put(JSObject().put("id", id).put("name", name).put("on", id in on)) }
        } catch (e: Exception) { /* dann bleibt die Liste leer */ }
        call.resolve(JSObject().put("access", NotificationManagerCompat.getEnabledListenerPackages(ctx).contains(ctx.packageName)).put("apps", list))
    }

    @PluginMethod
    fun paySet(call: PluginCall) {
        val l = call.getArray("apps")?.toList<String>() ?: emptyList()
        PayListener.setApps(context.applicationContext, l.toSet()); call.resolve()
    }

    /** Erkannte Zahlungen, die noch nicht abgeholt sind */
    @PluginMethod
    fun payTake(call: PluginCall) {
        val out = JSArray(); val l = synchronized(PayListener.LOCK) { PayListener.read(context.applicationContext) }
        for (i in 0 until l.length()) l.getJSONObject(i).let { if (!it.optBoolean("got")) out.put(JSObject().put("id", it.getString("id")).put("cents", it.getLong("c")).put("who", it.getString("who")).put("at", it.getLong("at"))) }
        val avail = try { context.packageManager.getServiceInfo(ComponentName(context, PayListener::class.java), 0); true } catch (e: Exception) { false }
        call.resolve(JSObject().put("list", out).put("avail", avail))
    }

    @PluginMethod
    fun payAck(call: PluginCall) {
        val ids = (call.getArray("ids")?.toList<String>() ?: emptyList()).toSet(); val ctx = context.applicationContext
        try { synchronized(PayListener.LOCK) { val l = PayListener.read(ctx); for (i in 0 until l.length()) l.getJSONObject(i).let { if (it.getString("id") in ids) it.put("got", true) }; PayListener.write(ctx, l) }; call.resolve() } catch (e: Exception) { call.reject("Speichern fehlgeschlagen", "ERR") }
    }

    /** Einstellungen öffnen: "access" = Benachrichtigungszugriff, sonst die App-Info des Planers */
    @PluginMethod
    fun openSettings(call: PluginCall) {
        val ctx = context; val info = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + ctx.packageName))
        val tries = if (call.getString("page") != "access") listOf(info) else listOfNotNull(
            if (Build.VERSION.SDK_INT >= 30) Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, ComponentName(ctx, PayListener::class.java).flattenToString()) else null,
            Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS), info)
        for (i in tries) try { ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); call.resolve(); return } catch (e: Exception) { /* nächste Seite versuchen */ }
        call.reject("Einstellungen lassen sich nicht öffnen", "ERR")
    }

    /** App-Sperre: Vorschau in der App-Übersicht verbergen */
    @PluginMethod
    fun hidePreview(call: PluginCall) {
        val on = call.getBoolean("on") ?: false; val act = activity ?: run { call.resolve(); return }
        act.runOnUiThread {
            if (Build.VERSION.SDK_INT >= 33) act.setRecentsScreenshotEnabled(!on)
            else if (on) act.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE) else act.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
            call.resolve()
        }
    }

    /** Fingerabdruck, Gesicht oder die Displaysperre des Handys */
    @PluginMethod
    fun unlock(call: PluginCall) {
        val act = activity ?: run { call.reject("Keine Activity", "ERR"); return }
        val kinds = BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL
        if (act.getSystemService(KeyguardManager::class.java)?.isDeviceSecure != true) { call.reject("Keine Displaysperre", "NONE"); return }
        act.runOnUiThread {
            try {
                BiometricPrompt(act, ContextCompat.getMainExecutor(act), object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) { call.resolve() }
                    override fun onAuthenticationError(code: Int, msg: CharSequence) { call.reject(msg.toString(), if (code in listOf(BiometricPrompt.ERROR_USER_CANCELED, BiometricPrompt.ERROR_NEGATIVE_BUTTON, BiometricPrompt.ERROR_CANCELED)) "CANCEL" else "ERR") }
                }).authenticate(BiometricPrompt.PromptInfo.Builder().setTitle("Planer entsperren").setAllowedAuthenticators(kinds).setConfirmationRequired(false).build())
            } catch (e: Exception) { call.reject(e.message ?: "Fehler", "ERR") }
        }
    }

    @PluginMethod
    fun googleSignIn(call: PluginCall) {
        val clientId = call.getString("clientId")
        if (clientId.isNullOrBlank()) { call.reject("clientId fehlt"); return }
        val act = activity ?: run { call.reject("Keine Activity"); return }
        scope.launch {
            try {
                val req = GetCredentialRequest.Builder().addCredentialOption(GetSignInWithGoogleOption.Builder(clientId).build()).build()
                val cred = CredentialManager.create(act).getCredential(act, req).credential
                if (cred is CustomCredential && cred.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                    call.resolve(JSObject().put("idToken", GoogleIdTokenCredential.createFrom(cred.data).idToken))
                } else call.reject("Unerwartete Antwort", "BAD")
            } catch (e: GetCredentialCancellationException) {
                call.reject("Abgebrochen", "CANCEL")
            } catch (e: NoCredentialException) {
                call.reject("Kein Google-Konto auf dem Handy", "NONE")
            } catch (e: Exception) {
                call.reject(e.javaClass.simpleName + ": " + (e.message ?: ""), "ERR")
            }
        }
    }
}
