package de.toniammersee.planer.nativeplugin

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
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
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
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

    /** Schlüssel aus dem Android-Keystore: verlässt das Gerät nie, auch nicht im Android-Backup. */
    private fun aesKey(create: Boolean): SecretKey? {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey("planer", null) as? SecretKey)?.let { return it }
        if (!create) return null
        val spec = KeyGenParameterSpec.Builder("planer", KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build()
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply { init(spec) }.generateKey()
    }

    @PluginMethod
    fun seal(call: PluginCall) {
        try {
            val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, aesKey(true)) }
            val out = c.iv + c.doFinal((call.getString("text") ?: "").toByteArray(Charsets.UTF_8))
            call.resolve(JSObject().put("data", Base64.encodeToString(out, Base64.NO_WRAP)))
        } catch (e: Exception) {
            call.reject("Verschlüsseln fehlgeschlagen", "ERR")
        }
    }

    @PluginMethod
    fun unseal(call: PluginCall) {
        try {
            val key = aesKey(false) ?: run { call.reject("Kein Schlüssel", "ERR"); return }
            val raw = Base64.decode(call.getString("data") ?: "", Base64.NO_WRAP)
            val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, raw, 0, 12)) }
            call.resolve(JSObject().put("text", String(c.doFinal(raw, 12, raw.size - 12), Charsets.UTF_8)))
        } catch (e: Exception) {
            call.reject("Entschlüsseln fehlgeschlagen", "ERR")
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
