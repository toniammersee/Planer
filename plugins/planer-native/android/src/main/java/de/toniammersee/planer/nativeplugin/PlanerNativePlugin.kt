package de.toniammersee.planer.nativeplugin

import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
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

/** Google-Anmeldung, QR-Scanner und verschlüsselte Ablage kurzer Texte. */
@CapacitorPlugin(name = "PlanerNative")
class PlanerNativePlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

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
