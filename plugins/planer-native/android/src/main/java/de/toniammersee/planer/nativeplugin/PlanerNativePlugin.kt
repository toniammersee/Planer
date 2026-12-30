package de.toniammersee.planer.nativeplugin

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.speech.RecognizerIntent
import androidx.activity.result.ActivityResult
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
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
