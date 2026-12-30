# Ausbau 1.2 bis 1.4

Vom Nutzer aus 50 Ideen gewählt und als Plan freigegeben. Die untere Leiste bleibt, Neues kommt in vorhandene Ansichten.

**1.2 Schule:** Entfall-Nachricht im Hintergrund, Noten (Skala einstellbar: 0–15, 1–6, eigene), Stundennotizen, Hausaufgabe aus einer Stunde, Ferien-Countdown, Fehlzeiten, Tagesziele. Web-App wird veröffentlicht.
**1.3 Schneller planen:** Spracheingabe, geteilte Nachrichten, Vorlagen, Unteraufgaben, Suche, Wischen auf morgen, Wetter (nur der Ort geht an den Wetterdienst).
**1.4 Arbeit und Leute:** Verdienst, Schichten, Schulden, Geburtstage, gemeinsamer Kalender (nur einzeln geteilte Termine, Verbindung per Code, braucht eine neue Firestore-Regel).

## Entscheidungen zu 1.2
- Noten, Notizen und Tagesziele sind `core`-Datensätze (`gr:`, `ln:`, `dz:`). So laufen sie über den vorhandenen Abgleich, ohne neue Regeln.
- Fehlzeiten bleiben nur auf dem Gerät.
- Entfall prüft ein WorkManager-Auftrag etwa stündlich zwischen 5 und 22 Uhr. Die Logik (`UntisCheck.kt`) ist ohne Android testbar. Was die App schon gezeigt hat, wird nicht noch einmal gemeldet. Nach abgelehntem Zugang stoppt der Auftrag.
- Verworfen: Prüfung über einen Server (der Untis-Schlüssel müsste das Handy verlassen).
