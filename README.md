# Planer

Kalender und Planer fürs Handy: Schule, Gym, Freunde, Freundin, Arbeit, Volleyball, Familie und Sonstiges in einer App. Aussehen und Hamster wie in [Upcurve](https://github.com/toniammersee/Gym), Trainings kommen von dort automatisch.

- **Heute**: Tagesablauf mit freien Lücken, fällige Aufgaben, Prüfungen mit Countdown, Hamster
- **Kalender**: Woche und Monat, nach Bereichen filterbar, Überschneidungen markiert
- **Aufgaben**: nach Fälligkeit sortiert
- **Bilanz**: Stunden pro Bereich, Wochenziele, Vergleich zur Vorwoche
- **Untis**: Stundenplan mit Entfall, Vertretung und Raumwechsel (nur Android-App, Profil → Untis)
- **Schnell eintragen**: „Volleyball Fr 18–20 jede Woche“, „Mathe Klausur 14.1.“, „Aufgabe Vokabeln bis Do“

## Einmal einrichten

### Web-App (optional, zurzeit aus)
1. Im Repository **Settings → Pages → Source: GitHub Actions** wählen.
2. Unter **Actions → Web-App veröffentlichen → Run workflow** starten. Danach läuft die App unter https://toniammersee.github.io/Planer/. Am iPhone: Safari → Teilen → „Zum Home-Bildschirm“.

### Android-App
Android nimmt Updates nur an, wenn jede APK gleich signiert ist. Dafür einmal einen Schlüssel erzeugen:

```
keytool -genkeypair -keystore planer.keystore -storetype PKCS12 -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 12000 -dname "CN=Planer"
base64 -w0 planer.keystore
```

Den ausgegebenen Text unter **Settings → Secrets and variables → Actions** als `ANDROID_KEYSTORE_BASE64` speichern und die Datei sicher aufbewahren. Danach entsteht bei jeder neuen Version auf `main` ein Release mit APK. Ohne das Secret wird nur eine Test-APK gebaut und kein Release angelegt.

### Google-Anmeldung in der Android-App (optional)
Mit E-Mail und Passwort nicht nötig. Sonst in Firebase, Projekt von Upcurve: **Projekteinstellungen → App hinzufügen → Android**, Paketname `de.toniammersee.planer`, SHA-1 aus `keytool -list -v -keystore planer.keystore -storepass android`.

## Abgleich

Der Planer meldet sich mit dem Upcurve-Konto an. Er **liest** Trainingsplan, Trainings, Pausen, Hamster, Level und Streak und **schreibt nur** in `c_planer_core`, `c_planer_events` und `c_planer_tasks`. `guardWrites()` in `www/js/sync.js` verhindert jedes andere Ziel. Ohne Anmeldung bleibt alles auf dem Gerät.

## Untis

Verbunden wird mit dem QR-Code für Untis Mobile (WebUntis im Browser → Profil → „Freigaben“ oder „Datenzugriff“). `www/js/untis.js` nutzt dieselbe Schnittstelle wie die Untis-App und ruft nur zwei Lesebefehle auf. Sie ist von Untis nicht öffentlich beschrieben und kann sich ändern. Der Schlüssel liegt mit dem Android-Keystore verschlüsselt auf dem Gerät und kommt weder ins Konto noch ins Backup.

## Entwickeln

```
npm start        # http://localhost:8770
npm test         # Logik
npm run e2e      # im Browser durchklicken (braucht Playwright)
```

Kein Build-Schritt, alles liegt in `www/`. Neue Version: Nummer in `package.json`, `package-lock.json`, `www/js/ctx.js` und den Cache-Namen in `www/sw.js` anheben. Entwurf und Bauplan: `docs/superpowers/`.
