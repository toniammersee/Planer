# Planer – Entwurf

## Worum es geht

Eine eigene Handy-App, die Kalender und Planung für alle Lebensbereiche verbindet: Schule, Gym, Freunde, Freundin, Arbeit, Volleyball, Familie, Sonstiges. Sie sieht aus wie Upcurve (Gym-App, Repo `toniammersee/Gym`). Der frühere Planer in Upcurve passte nicht in eine Gym-App und wurde dort entfernt; deshalb steht er jetzt für sich.

Zweck (Annahme): auf einen Blick sehen, was ansteht, wo noch Zeit frei ist und welcher Bereich zu kurz kommt.

## Ziele

- Der heutige Tag ist beim Öffnen sofort verständlich.
- Ein Termin ist in wenigen Sekunden eingetragen.
- Gym-Daten kommen automatisch aus Upcurve, ohne doppeltes Eintragen.
- Der Hamster aus Upcurve ist auch hier der Begleiter.

## Nicht dabei

Google Kalender, geteilte Kalender, Schreiben nach Upcurve, eigene Level oder Punkte, Widget, englische Version, Stundenplan-Import.

## Darf nicht passieren

- Der Planer verändert oder beschädigt Upcurve-Daten.
- Echte Termine, Namen oder Orte landen im (öffentlichen) Repository. Beispieldaten sind erfunden.
- Die App ist ohne Internet oder ohne Konto unbenutzbar.

## Ansätze für den Abgleich

| Ansatz | Abwägung |
|---|---|
| **A: Gleiches Konto, Upcurve-Daten nur lesen (gewählt)** | Fast alles automatisch, Trainingsdaten bleiben sicher. Trainingsplan wird weiter in Upcurve geändert. |
| B: In beide Richtungen | Plan auch im Planer änderbar, aber ein Fehler könnte Trainingsdaten beschädigen. |
| C: Gemeinsamer Browser-Speicher | Kein Konto nötig, funktioniert aber nicht zwischen Android-Apps. |

A wurde am 29.12.2026 ausgewählt. B kann später dazukommen.

## Aufbau der App

Leiste unten, in dieser Reihenfolge (vom Nutzer festgelegt: Heute in der Mitte, dazu Kalender, Aufgaben, Profil; fünfter Platz frei gewählt):

**Kalender · Aufgaben · HEUTE · Bilanz · Profil**

Ein „+“-Knopf schwebt auf jeder Seite über der Leiste. Die App startet immer auf Heute.

### Heute

```
PLANER                          ●  ⚙
Heute
Dienstag, 29. Dezember

 (Hamster)  „Um 19 Uhr Volleyball,
             davor 4 Stunden frei.“

Dein Tag
┌──────────────────────────────┐
│ 08:00 ▌🎒 Schule       –13:00│
│ 13:30 ▌🏋 Push  ✓      –15:00│
│  · · ·  frei bis 19:00  · · ·│
│ 19:00 ▌🏐 Volleyball   –21:00│
└──────────────────────────────┘
Zu erledigen              1 von 3
┌──────────────────────────────┐
│ ○ Mathe S. 42          heute │
└──────────────────────────────┘
Prüfungen
  Mathe-Klausur          in 6 Tagen
```

- Ganztägige Termine stehen oben. Der laufende Termin ist hervorgehoben, vergangene sind blasser.
- Freie Lücken ab 60 Minuten zwischen 7 und 22 Uhr werden angezeigt. Antippen öffnet das Eintragen mit dieser Zeit.
- „Zu erledigen“: heute fällige und überfällige Aufgaben. Prüfungen und Abgaben der nächsten 30 Tage mit Countdown.
- Sind heute keine Termine mehr übrig, erscheint eine kurze Vorschau auf morgen.

### Kalender

- Umschalter Woche/Monat. Woche: 7 Spalten mit Zeitraster. Monat: Punkte in Bereichsfarbe, darunter die Liste des gewählten Tages.
- Filter-Chips für die Bereiche. Wischen blättert, „Heute“ springt zurück.
- Überschneidungen stehen nebeneinander und sind markiert. Beim Speichern kommt ein Hinweis, blockiert wird nichts.

### Aufgaben

- Gruppen: Überfällig, Heute, Diese Woche, Später, Ohne Datum, Erledigt (eingeklappt).
- Felder: Titel, Bereich, Fälligkeit, Priorität (normal/wichtig), Notiz.

### Bilanz

- Stunden pro Bereich für eine Woche als Balken, Vergleich zur Vorwoche, blättern möglich.
- Optionales Wochenziel in Stunden pro Bereich. Ein Satz benennt, was zu kurz kommt: Bereiche unter Ziel; ohne Ziele der Bereich mit dem größten Rückgang zur Vorwoche.
- Gym zählt an vergangenen Tagen die echte Trainingszeit aus Upcurve.

### Profil

Konto und Abgleich, Hamster, Bereiche (Farbe, Name, Wochenziel), Gym-Uhrzeiten pro Wochentag, Erinnerungen, Aussehen (dunkel/hell), Backup.

## Termine

- Felder: Titel, Bereich, Beginn, Ende oder ganztägig (auch mehrtägig), Ort, Notiz, Art (normal, Prüfung, Abgabe), Wiederholung, Erinnerung.
- Wiederholung: täglich, wöchentlich an gewählten Wochentagen, alle zwei Wochen; optional mit Enddatum.
- Beim Ändern oder Löschen einer Serie: „Nur dieser“, „Ab hier“, „Alle“.
- **Pause:** Eine Serie lässt sich von–bis aussetzen, zum Beispiel Schule in den Ferien.
- Termine über Mitternacht sind erlaubt. Zeiten sind Ortszeit; Zeitumstellung verschiebt nichts.
- Löschen ist über „Rückgängig“ umkehrbar.

### Schnell eintragen

Ein Textfeld, darunter sofort die Vorschau, die man bestätigt oder antippt, um einzelne Felder zu ändern. Beispiele:

| Eingabe | Ergebnis |
|---|---|
| `Volleyball Fr 18–20 jede Woche` | Volleyball, wöchentlich freitags, 18:00–20:00 |
| `Kino morgen 20 Uhr` | Sonstiges, morgen 20:00–21:00 |
| `Mathe Klausur 14.1.` | Schule, Prüfung, ganztägig |
| `Aufgabe Englisch Vokabeln bis Do` | Aufgabe, Schule, fällig Donnerstag |

Erkannt wird mit festen Regeln auf dem Gerät, ohne KI und ohne Internet. Ohne Ende gilt eine Stunde, ohne erkennbaren Bereich Sonstiges. Ein Wochentag meint den nächsten, heute eingeschlossen, solange die Uhrzeit nicht vorbei ist. Ein Datum ohne Jahr meint das nächste kommende.

## Hamster

- Gleiche Zeichnung wie in Upcurve (aus dem Gym-Repo übernommen). Name, Fell, Outfit und Stufe kommen aus Upcurve und werden dort geändert. Ohne Konto: Standard-Hamster, ausblendbar.
- Stimmung, die erste passende Regel gilt: erledigte Aufgabe oder alles geschafft → jubelt (kurz); überfällige Aufgaben → traurig; 22–6 Uhr → schläfrig; sonst fröhlich. Antippen: neuer Spruch.
- Sprüche beziehen sich auf echte Einträge: nächster Termin, freie Zeit, fällige Aufgaben, nahe Prüfungen, Gym heute, Streak.

## Abgleich mit Upcurve

Beide Apps nutzen das bestehende Firebase-Projekt von Upcurve. Anmeldung mit E-Mail/Passwort oder Google. Die Firestore-Regeln müssen nicht geändert werden.

**Gelesen** (nur GET) aus `users/{uid}/gt/` (`head`, `c_core`, `c_templates`, `c_pauses`, `c_workouts_JJJJ-MM`, für die Übernahme `c_events` und `c_tasks`) sowie `pub/{uid}`:

| Daten | Verwendung |
|---|---|
| `plan` + `templates` | geplantes Training pro Wochentag |
| `pauses` (`from`, `to`) | an diesen Tagen kein geplantes Training |
| `workouts` (`day`, `start`, `end`, `name`) | erledigte Trainings mit echter Zeit |
| `settings` (`hamName`, `hamFur`, `cos.ham`) | Aussehen des Hamsters |
| `pub.lv`, `pub.st`, `pub.ts` | Stufe des Hamsters, Streak mit Stand |
| `events`, `tasks` | einmalige Übernahme aus dem alten Planer, nur auf Knopfdruck mit Vorschau |

- Upcurve kennt keine Uhrzeit für geplante Trainings. Sie wird im Planer pro Wochentag festgelegt; bis dahin steht das Training ohne Uhrzeit oben.
- Ein erledigtes Training ersetzt am selben Tag das geplante. Einzelne Gym-Tage lassen sich im Planer verschieben oder ausblenden; das ändert nur die Anzeige im Planer.
- `pub/{uid}` gibt es erst, wenn der Freunde-Bereich in Upcurve einmal genutzt wurde. Fehlt es, zeigt der Planer keine Streak und die erste Hamster-Stufe, dazu im Profil einen Hinweis, wie man es einschaltet.

**Geschrieben** wird ausschließlich in eigene Dokumente `c_planer_core`, `c_planer_events`, `c_planer_tasks` im selben Ordner. Sie haben das von den Regeln verlangte Format (`r`, `rev`) und werden **nicht** in `head` eingetragen. Upcurve lädt nur Teile aus `head` und sieht sie daher nicht.

Schutz: Alle Schreibzugriffe laufen durch eine einzige Funktion, die jeden Pfad außer diesen drei Dokumenten ablehnt. Dafür gibt es einen Test.

**Zusammenführen:** pro Eintrag; bei gleichzeitiger Änderung gewinnt die spätere. Gelöschtes wird als gelöscht markiert, damit es nicht zurückkommt. Abgleich beim Öffnen, nach Änderungen und jede Minute, solange die App offen ist.

**Datenschutz:** Ohne Anmeldung bleibt alles auf dem Gerät. Mit Anmeldung liegen Termine und Aufgaben im eigenen Konto, nur dieses Konto kann sie lesen.

## Fehlerfälle

- Offline: alles bedienbar, Abgleich wird nachgeholt. Der Statuspunkt oben zeigt den Zustand.
- Anmeldung abgelaufen: Hinweis im Profil, lokale Daten bleiben.
- Unbekannte oder kaputte Upcurve-Daten: der Teil wird übersprungen, der Rest funktioniert.
- Abmelden löscht keine lokalen Termine. Meldet sich ein anderes Konto an, wird vor dem Zusammenführen gefragt.
- Speicher voll oder defekt: Meldung statt stillem Verlust.

## Erinnerungen

Nur in der Android-App. Standard: Termine 30 Minuten vorher, Aufgaben am Fälligkeitstag um 8 Uhr, Prüfungen am Vortag um 17 Uhr, pro Bereich abschaltbar. Gym ist aus, weil Upcurve selbst erinnert. Geplant werden jeweils die nächsten 14 Tage, höchstens 200 Hinweise; aufgefrischt bei jedem Öffnen.

## Aussehen

Farben, Schriften (Barlow Condensed, Inter), Karten, Abstände, Leiste und Bottom-Sheets wie in Upcurve; dunkel ist Standard. Schriften liegen in der App, damit sie offline stimmen.

Bereiche (Farbe immer zusammen mit Icon, nie Farbe allein):

| Bereich | Farbe (dunkel) | Icon |
|---|---|---|
| Schule | `#8DB4FF` | Rucksack |
| Gym | `#B7A1F7` | Hantel |
| Freunde | `#5EE0D8` | Gruppe |
| Freundin | `#F58CB8` | Herz |
| Arbeit | `#F2C94C` | Aktentasche |
| Volleyball | `#FF9A5C` | Ball |
| Familie | `#6FD6A3` | Haus |
| Sonstiges | `#9C99B3` | Punkte |

## Technik

- Wie Upcurve: HTML, CSS und JavaScript ohne Framework und ohne Build-Schritt, Capacitor 6 für Android, dazu Web-App über GitHub Pages.
- Anders als Upcurve in mehrere kleine Dateien geteilt: Speicher, Terminlogik, Schnelleingabe, Abgleich, Hamster, Ansichten. Die Logik läuft ohne Browser und ist so testbar.
- App-ID `de.toniammersee.planer`, eigene Speicher-Schlüssel und Cache-Namen mit `planer`. Nötig, weil beide Web-Apps unter derselben Adresse `toniammersee.github.io` laufen.
- Backup: Export und Import als JSON-Datei.
- Tests: `node --test` für die Logik (Wiederholungen, Pausen, Zeitumstellung, Lücken, Schnelleingabe, Zusammenführen, Schreibschutz), Playwright für die Abläufe bei 390×844.

## Einmalige Schritte des Nutzers

1. GitHub Pages im Planer-Repo einschalten (Quelle: GitHub Actions).
2. Signaturschlüssel als Secret `ANDROID_KEYSTORE_BASE64` im Planer-Repo anlegen.
3. Nur für Google-Anmeldung auf Android: App-ID und SHA-1 in Firebase eintragen.

## Dem Umsetzer überlassen

Genaue Abstände, Texte der Hamster-Sprüche, Animationen (reduzierte Bewegung beachten), Aufteilung der Dateien im Detail, App-Icon passend zu Upcurve.
