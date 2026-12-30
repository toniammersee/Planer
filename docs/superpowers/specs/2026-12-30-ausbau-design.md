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

## Entscheidungen zu 1.3 und 1.4
- Alle drei Stufen erscheinen auf Wunsch zusammen als 1.4.0.
- Sprache läuft über die Erkennung des Handys, geteilter Text über das Teilen-Menü. Beides füllt nur ein Formular, gespeichert wird erst nach dem Prüfen.
- Verdienst zählt alle Termine mit Uhrzeit im Bereich Arbeit, abzüglich der unbezahlten Pause.
- Gemeinsamer Kalender: ein Dokument je Person in `planer_share`, lesbar nur für die eingetragene andere Person. Erst wenn beide sich gegenseitig eintragen, sehen beide etwas. Notiz und Bereich werden nie geteilt.
- Verworfen: gemeinsame Termine, die beide ändern können (Konflikte, breitere Schreibrechte).

## 1.5: Rückmeldungen nach 1.4
- Verbindungscode wie in Upcurve (8 Zeichen, Verzeichnis `codes`), keine neue Regel nötig. Bestehende Verbindungen bleiben.
- Nur noch eine Arbeitszeit, direkt beim Eintragen der Schichten und gemerkt. Der Lohn hat ein eigenes Fenster, gilt ab dem gewählten Monat und läuft weiter, bis er geändert wird.
- Noten getrennt nach Klausur und sonstige Note. Gespeichert wird weiter `s`/`m`, alte Noten bleiben also erhalten.
- Gesamtschnitt ist der Mittelwert der Fachschnitte. Säulen: eine Farbe, beste zuerst, höher ist immer besser.

## 1.6: Noten-Werkzeuge, Einkaufen, Ausgaben, Abos, Morgengruß, Sperre
- Noten ausprobieren speichert nichts. Ziel je Fach liegt in `gz:<Fach>`, der Hamster erinnert daran.
- Abi-Rechner nach der bundesweiten Formel: Block I = Punkte : Halbjahre × 40, Block II = Prüfungen × 4 (bei vieren × 5), Note auf Zehntel abgeschnitten. Welche Halbjahre zählen, wählt man selbst, weil das je Bundesland anders ist.
- Einkaufsliste `ek:<id>`. Geteilt wird sie erst nach dem Einschalten, im selben Dokument wie die Termine, ohne neue Regel. Der neuere Zeitstempel gewinnt, Gelöschtes bleibt 31 Tage als Marke dabei.
- Ausgaben `ag:<id>`: keine Kontoverbindung, weil freie Schnittstellen dafür eine Zulassung oder einen Server brauchen. Stattdessen Benachrichtigungen der gewählten Bank-App.
- Abos `abo:<id>`: Eine Abbuchung zählt als Ausgabe, außer sie steht schon als solche da.
- Morgengruß wird 14 Tage im Voraus geplant und bei jedem Öffnen erneuert. App-Sperre nur auf dem Gerät gespeichert, mit PIN des Handys als Ausweg.

## 1.7: Geld
- Umsätze kommen aus CSV oder Screenshot, immer mit Prüfliste. `ag:c<hash>` und `ei:c<hash>` verhindern Doppeltes, auch nach dem Löschen. Von Hand Eingetragenes mit gleichem Betrag bis vier Tage Abstand ist abgewählt.
- Auszahlung `lo:<JJJJ-MM>` {amt, end}; der Übertrag wird immer neu gerechnet, nie gespeichert.
- Andere Einnahmen `ei:<id>`, Wochenbudget `bud`, Abendfrage `abf` (20 Uhr, Antwort direkt in der Benachrichtigung, entfällt, wenn heute schon etwas eingetragen ist).
- Fächer: Untis-Wochen in den Ferien sind fast leer. Einmal pro Woche werden deshalb die letzten zwölf Wochen nach Fächern durchgesehen; eigene und ausgeblendete liegen in `fach`.

## 1.8: Scannen, Notizen, Orte, doppelte Fächer
- Kassenzettel hängt als `kz` {s, d, i, g, p} an `ag:<id>` oder `sc:<id>`. Fotos liegen nur in IndexedDB (`planer`/`pics`), weil der Abgleich für Bilder zu klein ist; verwaiste werden beim Start gelöscht.
- Passt eine vorhandene Ausgabe (gleicher Betrag, bis vier Tage Abstand), kommt der Zettel dort dazu, statt doppelt zu zählen.
- Klausurplan: Liste und Tabelle der Stufe werden erkannt. Eigene Fächer sind vorgewählt, vorhandene Klausuren abgewählt.
- Doppelte Fächer `gd:<Fach>`; ohne eigene Wahl zählen die Leistungskurse aus dem Abi-Rechner doppelt.
- Notizen `no:<id>` {t, at}. Beim Umwandeln verschwindet die Notiz erst, wenn Aufgabe oder Termin gespeichert ist.
- Orte `ort:<id>` {n, r, pts, shop}, in Aufgaben `ort`. Geofencing mit Verweildauer, damit es beim Vorbeifahren still bleibt; nach einem Neustart des Handys wird neu angemeldet.

## 1.9: Wichtige Mails
- Gmail per IMAP mit App-Passwort statt Google-Freigabe: Die Freigabe zum Lesen von Mails verlangt eine Prüfung durch Google oder läuft im Testbetrieb nach sieben Tagen ab.
- Nur Kopfzeilen, feste Regeln, kein fremder Dienst. Eigene Einstufung je Absender geht immer vor.
- Lokal in `planer.mail`; Zugang nur im Android-Teil. Lehnt Google ab, wird der Zugang gelöscht und nicht weiter versucht.
- Zwei Zeiten (`am`, `pm`), jede plant nach dem Lauf den nächsten Tag. Gemeldet wird nur Ungelesenes und jede Mail einmal.
