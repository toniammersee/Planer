# Planer

Kalender und Planer fürs Handy: Schule, Gym, Freunde, Freundin, Arbeit, Volleyball, Familie und Sonstiges in einer App. Aussehen und Hamster wie in [Upcurve](https://github.com/toniammersee/Gym), Trainings kommen von dort automatisch.

- **Heute**: Tagesablauf mit freien Lücken, fällige Aufgaben, Prüfungen mit Countdown, Hamster
- **Kalender**: Woche und Monat, nach Bereichen filterbar, Überschneidungen markiert
- **Aufgaben**: nach Fälligkeit sortiert, mit Unteraufgaben; nach links wischen verschiebt auf morgen
- **Noten**: Punkte 0–15, Noten 1–6 oder eigene Skala, getrennt nach Klausuren und sonstigen Noten, mit Säulen je Fach, Gesamtschnitt, Ziel je Fach, „Was brauche ich noch?“, Noten ausprobieren, Abi-Rechner, doppelt zählende Fächer und Tipps vom Hamster
- **Klausurplan einlesen**: Foto vom Plan machen, prüfen, im Kalender haben (nur Android-App)
- **Kassenzettel** scannen und als digitalen Beleg bei Ausgaben oder Schulden aufheben
- **Schnellnotizen**, aus denen später eine Aufgabe oder ein Termin wird
- **Wichtige Mails** aus Gmail auf „Heute“ und als Nachricht morgens oder abends (nur Android-App)
- **Aufgaben am Ort**: „Erinnere mich, wenn ich beim Supermarkt bin“ (nur Android-App)
- **Tagesziele** und Ferien-Countdown auf „Heute“
- **Bilanz**: Stunden pro Bereich, Wochenziele, Vergleich zur Vorwoche
- **Geld**: Schichten, Verdienst mit Stundenlohn je Monat, Ausgaben, andere Einnahmen, Wochenbudget, Abos mit Kündigungsfrist, Jahresübersicht und Schulden
- **Einkaufsliste**, auf Wunsch gemeinsam mit der verbundenen Person
- **App-Sperre** und **Guten-Morgen-Nachricht** vom Hamster (nur Android-App)
- **Geburtstage**, **Vorlagen**, **Suche** und **Wetter** für einen selbst gewählten Ort
- **Gemeinsamer Kalender**: zwei Personen sehen gegenseitig nur einzeln freigegebene Termine
- **Untis**: Stundenplan mit Entfall (auch als Nachricht), Vertretung, Raumwechsel, Fehlzeiten, Notizen und Hausaufgaben pro Stunde (nur Android-App, Profil → Untis)
- **Schnell eintragen**: „Volleyball Fr 18–20 jede Woche“, „Mathe Klausur 14.1.“, „Aufgabe Vokabeln bis Do“, getippt oder gesprochen; Nachrichten aus anderen Apps über Teilen → Planer

## Einmal einrichten

### Web-App
1. Im Repository **Settings → Pages → Source: GitHub Actions** wählen.
2. Unter **Actions → Web-App veröffentlichen → Run workflow** einmal starten, danach geht es bei jeder Änderung auf `main` von selbst. Adresse: https://toniammersee.github.io/Planer/. Am iPhone: Safari → Teilen → „Zum Home-Bildschirm“.

### Android-App
Android nimmt Updates nur an, wenn jede APK gleich signiert ist. Dafür einmal einen Schlüssel erzeugen:

```
keytool -genkeypair -keystore planer.keystore -storetype PKCS12 -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 12000 -dname "CN=Planer"
base64 -w0 planer.keystore
```

Den ausgegebenen Text unter **Settings → Secrets and variables → Actions** als `ANDROID_KEYSTORE_BASE64` speichern und die Datei sicher aufbewahren. Danach entsteht bei jeder neuen Version auf `main` ein Release mit APK. Ohne das Secret wird nur eine Test-APK gebaut und kein Release angelegt.

### Google-Anmeldung in der Android-App (optional)
Mit E-Mail und Passwort nicht nötig. Sonst in Firebase, Projekt von Upcurve: **Projekteinstellungen → App hinzufügen → Android**, Paketname `de.toniammersee.planer`, SHA-1 aus `keytool -list -v -keystore planer.keystore -storepass android`.

### Gemeinsamer Kalender (optional)
Braucht einmalig eine zusätzliche Regel in der Datenbank, sonst bleibt nur diese Funktion aus:

1. [Firebase-Konsole](https://console.firebase.google.com/) → Projekt von Upcurve → **Firestore Database → Regeln**.
2. Den Inhalt von [`docs/firestore-gemeinsam.rules`](docs/firestore-gemeinsam.rules) ganz unten vor den letzten beiden schließenden Klammern `}` einfügen, sonst nichts ändern, dann **Veröffentlichen**.
3. Denselben Block in die Datei `firestore.rules` von Upcurve übernehmen, damit er dort beim nächsten Veröffentlichen nicht verloren geht.

Danach tauschen beide unter Profil → Gemeinsamer Kalender ihre Codes aus.

## Abgleich

Der Planer meldet sich mit dem Upcurve-Konto an. Er **liest** Trainingsplan, Trainings, Pausen, Hamster, Level und Streak und **schreibt nur** in `c_planer_core`, `c_planer_events` und `c_planer_tasks`. `guardWrites()` in `www/js/sync.js` verhindert jedes andere Ziel. Einzige Ausnahme ist der gemeinsame Kalender: Er schreibt das eigene Dokument in `planer_share`, mit Titel, Zeit und Ort der freigegebenen Termine. Als Code dient der Freunde-Code aus Upcurve; wer noch keinen hat, bekommt beim ersten Öffnen einen neuen in `codes`, der nur aufs eigene Konto zeigt. Das Wetter kommt von [Open-Meteo](https://open-meteo.com/), dorthin geht nur der Ort. Ohne Anmeldung bleibt alles auf dem Gerät.

## Untis

Verbunden wird mit dem QR-Code für Untis Mobile (WebUntis im Browser → Profil → „Freigaben“ oder „Datenzugriff“). `www/js/untis.js` nutzt dieselbe Schnittstelle wie die Untis-App und ruft nur drei Lesebefehle auf. Den Entfall prüft im Hintergrund `UntisWorker.kt` etwa stündlich zwischen 5 und 22 Uhr. Die Schnittstelle ist von Untis nicht öffentlich beschrieben und kann sich ändern. Der Schlüssel liegt mit dem Android-Keystore verschlüsselt auf dem Gerät und kommt weder ins Konto noch ins Backup.

## Umsätze einlesen

Geld → Einlesen, zwei Wege, beide ohne Bankzugang:

- **CSV-Datei** (App und Web, `www/js/bank.js`): Die Spalten werden an der Überschrift erkannt, geprüft mit dem Aufbau von comdirect. Jede Buchung bekommt eine feste Kennung, deshalb wird dieselbe Datei nie doppelt übernommen.
- **Screenshot** (nur Android): auswählen oder aus der Bank-App teilen. ML Kit erkennt den Text auf dem Gerät, das Bild wird nicht gespeichert.

Vor dem Speichern zeigt der Planer alle Buchungen zum Prüfen. Benachrichtigungen liest er nicht: 1.6.0 mit diesem Recht ließ sich nicht installieren.

**Übertrag beim Lohn:** Fehlt bei einer Auszahlung etwas, wandert der Rest in den nächsten Monat (`wageBook` in `www/js/money.js`). Ein Monat ohne Eintrag gilt als bezahlt.

## Kassenzettel und Klausurplan

Aufgenommen wird mit dem Dokumentenscanner von Google, der keine Kamera-Berechtigung braucht. ML Kit erkennt den Text auf dem Gerät, `www/js/receipt.js` und `www/js/examplan.js` machen daraus Laden, Artikel und Summe beziehungsweise Fach, Tag und Uhrzeit. Vor dem Speichern wird immer geprüft. Laden, Datum, Artikel und Summe kommen mit in den Abgleich. **Das Foto bleibt auf dem Gerät** und steckt nicht im Backup. Im Browser geht der Kassenzettel nur mit Foto und Eintippen.

## Aufgaben am Ort

Unter Profil → Orte legt man Adressen an und erlaubt den Standort „Immer“. Android überwacht die Orte selbst (Geofencing) und weckt den Planer nach etwa einer Minute vor Ort, frühestens alle zwei Stunden je Ort. Der Planer verfolgt keinen Standort. Die angelegten Adressen liegen wie alle Einträge im eigenen Konto. Überwacht werden nur Orte, an denen gerade etwas offen ist. Code: `Places.kt`, `PlaceCheck.kt`, `www/js/places.js`.

## Wichtige Mails

Profil → Mails verbindet Gmail mit einem [App-Passwort](https://myaccount.google.com/apppasswords); dafür muss bei Google die Bestätigung in zwei Schritten an sein. Alles andere als ein App-Passwort lehnt der Planer ab. Gelesen wird per IMAP mit `EXAMINE`, also schreibgeschützt, und nur Absender, Betreff, Zeit und Werbe-Kennzeichen der letzten sieben Tage, nie der Inhalt. Das App-Passwort liegt mit dem Android-Keystore verschlüsselt auf dem Gerät. Mails und Regeln kommen weder ins Konto noch ins Backup.

Sortiert wird auf dem Handy (`MailCheck.kt`): eigene Absender, dann Gmail-Stern, Werbung und Newsletter raus, Wörter im Betreff, persönlich geschriebene Mails, zuletzt Gmails eigene Markierung „wichtig“. `MailWorker.kt` meldet Neues zur eingestellten Zeit.

## Entwickeln

```
npm start        # http://localhost:8770
npm test         # Logik
npm run e2e      # im Browser durchklicken (braucht Playwright)
```

Kein Build-Schritt, alles liegt in `www/`. Neue Version: Nummer in `package.json`, `package-lock.json`, `www/js/ctx.js` und den Cache-Namen in `www/sw.js` anheben. Entwurf und Bauplan: `docs/superpowers/`.
