package de.toniammersee.planer.nativeplugin

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.KeyguardManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.location.Geocoder
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.speech.RecognizerIntent
import android.util.Base64
import android.view.WindowManager
import androidx.activity.result.ActivityResult
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.getcapacitor.JSArray
import com.getcapacitor.PermissionState
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.mlkit.common.MlKitException
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.util.Locale

/** Google-Anmeldung, QR-Scanner, Belegscanner, Orte, Sprache, Texterkennung, Teilen und verschlüsselte Ablage kurzer Texte. */
@CapacitorPlugin(name = "PlanerNative", permissions = [
    Permission(alias = "loc", strings = [Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION]),
    Permission(alias = "bg", strings = [Manifest.permission.ACCESS_BACKGROUND_LOCATION])
])
class PlanerNativePlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    private var scanner: ActivityResultLauncher<IntentSenderRequest>? = null
    private var scanCall: PluginCall? = null

    override fun load() {
        scanner = bridge.registerForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { scanned(it) }
        take(activity?.intent)
    }

    override fun handleOnNewIntent(intent: Intent?) {
        super.handleOnNewIntent(intent)
        take(intent)
    }

    /** Text, der aus einer anderen App geteilt wurde. Bleibt liegen, bis die Oberfläche zuhört. */
    private fun take(intent: Intent?) {
        if (intent?.action != Intent.ACTION_SEND || intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        if (intent.type?.startsWith("image/") == true) { takeImage(intent); return }
        if (intent.type?.startsWith("text/") != true) return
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

    /* ---------- Wichtige Mails ---------- */
    private fun mails(call: PluginCall, work: () -> List<Mail>) {
        val ctx = context.applicationContext
        scope.launch {
            try { val l = withContext(Dispatchers.IO) { work() }; call.resolve(JSObject().put("l", MailCheck.json(l, MailBox.config(ctx)))) }
            catch (e: MailAuthException) { call.reject("Zugang abgelehnt", "AUTH") }
            catch (e: IOException) { call.reject("Keine Verbindung", "NET") }
            catch (e: Exception) { call.reject("Fehler", "ERR") }
        }
    }

    @PluginMethod
    fun mailJoin(call: PluginCall) { mails(call) { MailBox.join(context.applicationContext, call.getString("user") ?: "", call.getString("pass") ?: "", call.getString("config") ?: "{}") } }

    /** Regeln und Uhrzeiten merken; fetch = auch gleich neue Mails holen */
    @PluginMethod
    fun mailSync(call: PluginCall) { mails(call) { val ctx = context.applicationContext; MailBox.set(ctx, call.getString("config") ?: "{}"); if (call.getBoolean("fetch") == true) MailBox.fetch(ctx) else emptyList() } }

    @PluginMethod
    fun mailOff(call: PluginCall) { try { MailBox.off(context.applicationContext); call.resolve() } catch (e: Exception) { call.reject("Fehler", "ERR") } }

    /** Gmail öffnen, sonst das eingestellte Mailprogramm */
    @PluginMethod
    fun mailOpen(call: PluginCall) {
        val l = listOf(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage("com.google.android.gm"), Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_EMAIL))
        for (i in l) try { activity.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); call.resolve(); return } catch (e: Exception) { /* nächster Weg */ }
        call.reject("Kein Mailprogramm", "NONE")
    }

    /** Text in einem Screenshot erkennen. Das Bild bleibt auf dem Gerät. */
    @PluginMethod
    fun ocr(call: PluginCall) {
        val bmp = try { Base64.decode(call.getString("data") ?: "", Base64.DEFAULT).let { BitmapFactory.decodeByteArray(it, 0, it.size) } } catch (e: Exception) { null }
        if (bmp == null) { call.reject("Bild nicht lesbar", "IMG"); return }
        read(InputImage.fromBitmap(bmp, 0), { call.resolve(JSObject().put("lines", it)) }, { call.reject("Texterkennung nicht verfügbar", it) })
    }

    /** Kassenzettel oder Aushang mit dem Google-Dokumentenscanner aufnehmen. Braucht keine Kamera-Berechtigung. */
    @PluginMethod
    fun scanDoc(call: PluginCall) {
        val act = activity ?: run { call.reject("Keine Activity", "ERR"); return }
        val opt = GmsDocumentScannerOptions.Builder().setGalleryImportAllowed(true).setPageLimit(3).setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG).setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL).build()
        GmsDocumentScanning.getClient(opt).getStartScanIntent(act)
            .addOnSuccessListener { s ->
                scanCall?.reject("Abgebrochen", "CANCEL"); scanCall = call
                try { scanner?.launch(IntentSenderRequest.Builder(s).build()) ?: throw IllegalStateException() } catch (e: Exception) { scanCall = null; call.reject("Scanner nicht verfügbar", "NONE") }
            }
            .addOnFailureListener { call.reject(it.message ?: "Scanner nicht verfügbar", "NONE") }
    }

    private fun scanned(r: ActivityResult) {
        val call = scanCall ?: return; scanCall = null
        val uris = if (r.resultCode == Activity.RESULT_OK) GmsDocumentScanningResult.fromActivityResultIntent(r.data)?.pages?.map { it.imageUri } ?: emptyList() else emptyList()
        if (uris.isEmpty()) { call.reject("Abgebrochen", "CANCEL"); return }
        val out = JSArray()
        fun next(i: Int) {
            if (i == uris.size) { call.resolve(JSObject().put("pages", out)); return }
            scope.launch {
                val img = withContext(Dispatchers.IO) { try { InputImage.fromFilePath(context, uris[i]) } catch (e: Exception) { null } }
                val small = withContext(Dispatchers.IO) { try { shrink(uris[i]) } catch (e: Exception) { "" } }
                if (img == null) { call.reject("Bild nicht lesbar", "IMG"); return@launch }
                read(img, { out.put(JSObject().put("lines", it).put("data", small)); next(i + 1) }, { call.reject("Texterkennung nicht verfügbar", it) })
            }
        }
        next(0)
    }

    /** Kleine Kopie zum Aufheben, längste Seite höchstens 1600 Punkte */
    private fun shrink(uri: Uri): String {
        val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, o) }
        val long = maxOf(o.outWidth, o.outHeight); var n = 1; while (long / (n * 2) >= 1600) n *= 2
        val b = context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = n }) } ?: return ""
        val f = 1600f / maxOf(b.width, b.height)
        val s = if (f < 1f) Bitmap.createScaledBitmap(b, maxOf(1, (b.width * f).toInt()), maxOf(1, (b.height * f).toInt()), true) else b
        return ByteArrayOutputStream().use { s.compress(Bitmap.CompressFormat.JPEG, 70, it); Base64.encodeToString(it.toByteArray(), Base64.NO_WRAP) }
    }

    /** Orte mit offenen Aufgaben überwachen lassen */
    @PluginMethod
    fun placesSet(call: PluginCall) {
        try { Places.set(context.applicationContext, call.getString("config") ?: "", call.getBoolean("force") ?: false) { call.resolve(JSObject().put("st", it)) } } catch (e: Exception) { call.reject(e.message ?: "Fehler", "ERR") }
    }

    private fun placeState() = JSObject().put("loc", getPermissionState("loc") == PermissionState.GRANTED).put("bg", Places.allowed(context))

    @PluginMethod
    fun placesState(call: PluginCall) { call.resolve(placeState()) }

    /** Erst den Standort erlauben lassen, danach „Immer“. Android will das getrennt gefragt haben. */
    @PluginMethod
    fun placesAsk(call: PluginCall) { if (getPermissionState("loc") == PermissionState.GRANTED) locDone(call) else requestPermissionForAlias("loc", call, "locDone") }

    @PermissionCallback
    private fun locDone(call: PluginCall) {
        if (call.getBoolean("always") == true && getPermissionState("loc") == PermissionState.GRANTED && !Places.allowed(context)) requestPermissionForAlias("bg", call, "bgDone") else call.resolve(placeState())
    }

    @PermissionCallback
    private fun bgDone(call: PluginCall) { call.resolve(placeState()) }

    /** Einstellungen dieser App öffnen, falls Android nicht mehr fragt */
    @PluginMethod
    fun appSettings(call: PluginCall) {
        try { activity.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))); call.resolve() } catch (e: Exception) { call.reject("Fehler", "ERR") }
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    fun here(call: PluginCall) {
        if (getPermissionState("loc") != PermissionState.GRANTED) { call.reject("Keine Erlaubnis", "PERM"); return }
        LocationServices.getFusedLocationProviderClient(context).getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, CancellationTokenSource().token)
            .addOnSuccessListener { l -> if (l == null) call.reject("Kein Standort", "OFF") else call.resolve(JSObject().put("lat", l.latitude).put("lon", l.longitude).put("acc", l.accuracy.toDouble())) }
            .addOnFailureListener { call.reject("Kein Standort", "OFF") }
    }

    /** Adresse über den Dienst des Handys (Google) finden */
    @PluginMethod
    fun geocode(call: PluginCall) {
        val q = call.getString("q")?.take(200) ?: ""
        scope.launch {
            val l = withContext(Dispatchers.IO) { try { @Suppress("DEPRECATION") Geocoder(context, Locale.GERMANY).getFromLocationName(q, 5) ?: emptyList() } catch (e: Exception) { null } }
            if (l == null) { call.reject("Suche nicht möglich", "ERR"); return@launch }
            val out = JSArray(); l.forEach { a -> out.put(JSObject().put("t", a.getAddressLine(0) ?: a.featureName ?: q).put("lat", a.latitude).put("lon", a.longitude)) }
            call.resolve(JSObject().put("l", out))
        }
    }

    private fun read(img: InputImage, ok: (JSArray) -> Unit, no: (String) -> Unit) {
        TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).process(img)
            .addOnSuccessListener { r ->
                val out = JSArray()
                r.textBlocks.flatMap { it.lines }.forEach { l -> l.boundingBox?.let { b -> out.put(JSObject().put("t", l.text).put("x", b.left).put("y", b.top).put("w", b.width()).put("h", b.height()).put("a", l.angle.toDouble())) } }
                ok(out)
            }
            /* Beim ersten Mal lädt Google die Texterkennung noch nach */
            .addOnFailureListener { no(if ((it as? MlKitException)?.errorCode == MlKitException.UNAVAILABLE) "LOAD" else "ERR") }
    }

    /** Ein Screenshot, der aus einer anderen App geteilt wurde */
    private fun takeImage(intent: Intent) {
        @Suppress("DEPRECATION") val uri = intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM) ?: return
        intent.removeExtra(Intent.EXTRA_STREAM)
        val img = try { InputImage.fromFilePath(context, uri) } catch (e: Exception) { notifyListeners("shot", JSObject().put("err", "IMG"), true); return }
        read(img, { notifyListeners("shot", JSObject().put("lines", it), true) }, { notifyListeners("shot", JSObject().put("err", it), true) })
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
