# Changelog

Alle nennenswerten Änderungen an mediatimeline. Das Format folgt [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), die Versionsnummern [Semantic Versioning](https://semver.org/lang/de/). Die Versionen bis 0.6.0 wurden nachträglich aus den Pull Requests zusammengestellt.

## [1.2.0] – 2026-11-01

### Neu
- **Mehrere Nutzer in der Adminseite, jeder mit eigenem Immich-Key (optional).** In `admin.users` bekommt ein Nutzer (Name wie `Remote-User` bzw. aus OpenID Connect) einen eigenen Immich-API-Key, auch per Datei (`immichApiKeyFile`). Er sieht dann nur die Alben, die dieser Key sehen kann, und nur seine eigenen Links; Änderungen an Links anderer Nutzer antworten wie bei einer unbekannten Nummer (404). Die öffentlichen Timelines (Fotos, Videos, Kommentare, Linkvorschau, Startseite) laden mit dem Key des Link-Besitzers. Oben steht „eigener“ bzw. „gemeinsamer Immich-Zugang“.
- Mit `admin.fallbackToGlobalKey: false` hat nur Zugang zu Immich, wer in `admin.users` steht; alle anderen sehen in der Adminseite „Für dein Konto ist kein Immich-Zugang eingerichtet“ (Admin-API: 403 `no_immich_access`). Wer die bisherigen Links des gemeinsamen Topfs verwalten soll, steht mit `useSharedKey: true` statt eines Keys in der Liste. Beim Start warnt das Log, wenn niemand den gemeinsamen Topf verwalten kann.
- **GeoPulse nur für ausgewählte Nutzer:** Mit `geopulse.allowedUsers: [christian]` (Name wie `Remote-User`) nutzen nur Links, die ein erlaubter Nutzer angelegt hat, die GeoPulse-Route; für alle anderen fehlt die Einstellung in der Adminseite (die Admin-API antwortet beim Einschalten mit 403 `geopulse_not_allowed`), und bei bestehenden Links anderer Nutzer verschwindet die Route, ohne dass GeoPulse angefragt wird. Ohne die Einstellung ändert sich nichts.
- **Eigener GeoPulse-Token je Nutzer:** In `admin.users` kann ein Eintrag zusätzlich `geopulseApiKey` (oder `geopulseApiKeyFile`) haben. Die Route eines Links kommt dann mit dem Token seines Erstellers, nie mit dem eines anderen. `geopulse.allowedUsers` schränkt nur noch den gemeinsamen Token ein; wer einen eigenen hat, darf für seine Links immer. `geopulse.apiKey` ist jetzt optional, wenn jeder GeoPulse-Nutzer einen eigenen Token hat.
- Links eines Nutzers, der aus `admin.users` entfernt wurde (oder jetzt `useSharedKey` nutzt), gehören zum gemeinsamen Topf und lassen sich dort widerrufen; öffentlich laden sie mit dem gemeinsamen Key.
- Wer nicht eingetragen ist, arbeitet mit `immich.apiKey` und sieht den gemeinsamen Topf, in dem alle bisherigen Links bleiben (neue Spalte `owner`, Migration 11). Ohne `admin.users` ändert sich nichts. Siehe README, „Mehrere Nutzer mit eigenem Immich-Key“.

### Entwicklung
- Zwei Claude-Code-Agenten im Repository (`.claude/agents/`): **reviewer** (liest die Änderung gegen `main` und prüft sie nach den Regeln aus `CLAUDE.md`, ohne etwas zu ändern) und **tester** (führt `check`, `test`, `build` und bei Oberflächen- oder API-Änderungen einen Browser-Test mit Screenshots gegen Attrappen aus und berichtet ehrlich, was nur gegen Attrappen lief). Die Anwendung ist davon nicht betroffen.
- Der iOS-Test in der CI ist abgeschaltet (Workflow `ios.yml` entfernt): Die macOS-Aufträge wurden ohne Runner abgebrochen und machten jeden Pull Request rot, der `backend/src/**` berührt. Die iOS-App und ihre Tests sind unverändert; die Tests laufen nur noch von Hand auf einem Mac (siehe `ios/README.md`).

## [1.1.1] – 2026-11-01

### Geändert
- Dependabot schlägt neue Versionen erst nach einer Wartezeit vor (`cooldown` in `.github/dependabot.yml`, für npm, GitHub Actions und das Basis-Image): 7 Tage, Patch-Versionen 3 Tage, Major-Versionen 21 Tage. So erreichen uns Versionen nicht mehr, die in den ersten Tagen zurückgezogen werden. Sicherheitsupdates sind ausgenommen und kommen weiter sofort. Die Anwendung selbst ist unverändert.

### Behoben
- Der Bau der Projektseite brach ab, wenn die Wikimedia-Commons-API „Search is currently too busy“ meldete: Das Demo-Skript (`site/scripts/demo-data.mjs`) wiederholte zwar HTTP-Fehler, aber nicht diese Meldung, die als normale Antwort mit `error`-Feld kommt. Es versucht jetzt bis zu fünfmal mit wachsender Wartezeit (2, 4, 8, 16 Sekunden).

## [1.1.0] – 2026-10-19

### Sicherheit
- **Admin-Header nur noch mit Geheimnis von nginx (empfohlen):** Neue Einstellung `admin.proxySecret` (oder `MEDIATIMELINE_PROXY_SECRET` bzw. `MEDIATIMELINE_PROXY_SECRET_FILE` für ein Podman-Secret). Ist sie gesetzt, gelten `Remote-User`/`Remote-Groups` nur, wenn nginx zusätzlich denselben Wert im Header `X-Proxy-Auth` mitschickt. Hintergrund: Bei rootless Podman sieht der Container jeden Client mit einer Adresse aus dem Podman-Netz. Wer den veröffentlichten Port direkt erreichte (etwa aus dem Heimnetz), konnte die Header selbst setzen und war Admin, weil `trustedProxies` nginx nicht von anderen Clients unterscheiden konnte. Einrichtung siehe README, „Gemeinsames Geheimnis zwischen nginx und mediatimeline“; das nginx-Beispiel und die Quadlet-Datei enthalten die nötigen Zeilen.
- Ohne `proxySecret` verhält sich alles wie bisher, beim Start steht dann eine Warnung im Log. `trustedProxies` bitte **nicht** auf `["loopback"]` verkleinern: Bei rootless Podman sperrt das auch nginx aus.
- Falls der Port bisher aus dem Netz erreichbar war: In der Adminseite unter „nur freigegebene“ prüfen, ob unbekannte Links existieren.

## [1.0.1] – 2026-10-18

### Geändert
- Die Container-Images tragen jetzt Versionstags: Jeder Push auf `main` baut zusätzlich `X.Y.Z` (z. B. `1.0.1`) und `X.Y` (z. B. `1.0`), abgeleitet aus der `package.json`, dazu das Label `org.opencontainers.image.version`. Bisher gab es nur `latest` und `sha-…`, die Versionstags hätten einen Git-Tag gebraucht. So lässt sich nach einem fehlerhaften Update gezielt auf eine feste Version zurückgehen. Siehe README, „Feste Version verwenden“. Die Tags gibt es ab dieser Version; die früheren Stände (bis 1.0.0) bleiben nur über `sha-…` erreichbar. Die Anwendung selbst ist unverändert.

## [1.0.0] – 2026-10-18

### Neu
- **Erste stabile Version.** Keine neue Funktion, sondern eine Zusage: `config.yaml`, Datenbank (Migrationen werden nur angehängt) und verschickte Links (`/t/<token>`) bleiben ab jetzt kompatibel. Brüche gibt es nur mit Ankündigung hier im CHANGELOG und einer neuen Hauptversion. Siehe README, Abschnitt „Stabilität“.
- Der Stand der Tests ist nachgetragen: Die GeoPulse-Anbindung (auch Hin- und Rückreise) und die Anmeldung über OpenID Connect laufen in echten Umgebungen; die automatischen Tests nutzen weiter Attrappen.

## [0.20.0] – 2026-10-18

### Neu
- **Startseite mit den eigenen Timelines:** `reise.dertika.de/` zeigt jetzt die Timelines, die auf diesem Gerät schon mit einem Link geöffnet wurden, als Karten mit Vorschaubild (erstes Foto), Titel, Zeitraum und „zuletzt geöffnet vor …“, die zuletzt geöffnete zuerst. Ein Tipp öffnet die Timeline, das ✕ entfernt sie aus der Liste. Abgelaufene oder widerrufene Links erscheinen ausgegraut als „nicht mehr verfügbar“; passwortgeschützte mit Schloss statt Bild. Wer noch nichts geöffnet hat, sieht wie bisher den Hinweis auf den geteilten Link.
- Die Liste liegt nur im Browser (höchstens 30 Einträge) und enthält nur Timelines, die nach diesem Update geöffnet wurden. Sie wird nicht zwischen Geräten abgeglichen. Safari löscht Webspeicher nach etwa einer Woche ohne Besuch, wenn die Seite nicht als App auf dem Home-Bildschirm liegt.
- Neuer leichter Endpunkt `GET /api/public/timeline/:token/status` (Gültigkeit, Titel, Zeitraum, Vorschaubild). Bei einem Passwort-Link ohne Entsperren gibt er nie ein Foto preis.

## [0.19.1] – 2026-10-18

### Behoben
- Adminseite auf dem iPhone: Bei schmalen Displays wurde der Albumtitel von den Knöpfen daneben auf eine Spalte mit einem Buchstaben je Zeile gequetscht. Die Knöpfe („N Links“ und „Weiteren Link erstellen“) rutschen jetzt unter den Titel, wenn der Platz nicht reicht.

## [0.19.0] – 2026-10-18

### Neu
- Adminseite: Alben mit Links starten zugeklappt. Neben „Weiteren Link erstellen“ zeigt ein Knopf „▸ 2 Links“, dass es schon Links gibt, und klappt sie auf und wieder zu. Ein neu erstellter Link klappt das Album auf. Alben ohne Link bleiben wie bisher.

## [0.18.1] – 2026-10-18

### Behoben
- Läuft die Authelia-Sitzung ab, zeigt die Adminseite nicht mehr „Alben konnten nicht geladen werden“ mit einem „Erneut versuchen“, das nie hilft. Stattdessen lädt sie die Seite neu, der Browser landet beim Authelia-Login und kommt danach zur Verwaltung zurück. Das gilt auch, wenn die Sitzung mitten in der Bearbeitung abläuft (Einstellungen speichern, Ortssuche, Cache leeren). Ist stattdessen die Verbindung weg, bleibt es bei der Fehlermeldung, ohne Neuladen; höchstens ein automatisches Neuladen alle 15 Sekunden.

## [0.18.0] – 2026-10-15

### Neu
- GeoPulse-Route mit **Hin- und Rückreise**: Pro Link gibt es die optionalen Felder „Route ab“ und „Route bis“ (nur sichtbar, wenn die GeoPulse-Route eingeschaltet ist). Nur in diesem Zeitraum holt GeoPulse die Fahrten, damit nicht der ganze Weg davor oder danach erscheint. Leer bleibt alles wie bisher (erstes bis letztes Foto). Die Zeiten können den Bereich nur erweitern, nie die Fotos abschneiden; die Uhrzeit ist die des Browsers.
- Die Tour fährt die Hinreise vom Start der Reise zum ersten Ort und die Rückreise zum Ziel entlang der aufgezeichneten Strecke ab (bisher geradlinig). Auf der Karte erscheinen sie in den Farben der Verkehrsmittel; Start und Ziel bleiben datenschutzhalber abgeschnitten.

## [0.17.1] – 2026-10-15

### Geändert
- Die Ortssuche der Adminseite wartet jetzt bis zu 15 Sekunden auf Photon (vorher fest 5). Der öffentliche Dienst `photon.komoot.io` antwortet zeitweise erst nach 7 bis 13 Sekunden, dann kam immer „Die Ortssuche ist gerade nicht erreichbar.“ Das Limit ist in der `config.yaml` einstellbar (`geocoder.timeoutSeconds`, 1 bis 60).
- Dauert eine Suche länger als zwei Sekunden, steht unter dem Feld „Suche dauert länger …“. Die Fehlermeldung sagt jetzt, dass die Suche zu langsam oder nicht erreichbar ist.

## [0.17.0] – 2026-10-14

### Neu
- Pro Link lässt sich die **Ortskarte** der Tour abschalten („Ortskarte beim Ortswechsel anzeigen“, Standard an, bestehende Links ändern sich nicht). Aus: Beim Ortswechsel fliegt die Karte weiter, aber es gibt keine Ortskarte und keine Kartenpause, das erste Foto blendet direkt ein. Das verkürzt die Tour, besonders bei kleinem Radius. Der Ortsname am Foto bleibt, ebenso die Tageskarte bei einem neuen Tag sowie Start und Ziel der Reise. Die Dauer auf dem Startknopf rechnet das mit.

### Geändert
- Der Radius für „das ist ein Ort“ ist in der Adminseite jetzt ein Zahlenfeld in Metern (10 bis 50000) statt einer Auswahl. Bestehende Einstellungen bleiben unverändert und erscheinen mit ihrem Wert.

### Performance
- Die Tour lädt die nächsten zwei Fotos oder Videos schon vor, bevor sie dran sind: Bilder werden geladen und dekodiert, bei Videos das Vorschaubild und der Anfang des Videos. Das Laden beginnt früh, schon während der Ortskarte, der Tageskarte und des Flugs. Ein Foto blendet erst ein, wenn es bereit ist (höchstens 2,5 Sekunden Wartezeit), damit kein leerer Rahmen erscheint.

## [0.16.0] – 2026-10-13

### Neu
- Anmeldung über OpenID Connect als zweiter Weg zur Adminseite (optional, standardmäßig aus). Mit `admin.oidc` in der Konfiguration zeigt die Adminseite ohne Anmeldung den Knopf „Mit OpenID Connect anmelden“, danach steht oben „Angemeldet als …“ mit „Abmelden“. Zugriff wie beim Authelia-Weg über `admin.allowedGroups` (Gruppen aus dem Token). Der Authelia-Header-Weg bleibt unverändert und hat Vorrang. Siehe README, Abschnitt „OpenID Connect“.

## [0.15.1] – 2026-10-10

### Geändert
- Ist das Datenverzeichnis `/data` nicht beschreibbar, bricht der Dienst mit einer verständlichen Meldung ab: Er nennt die uid, unter der er läuft, und die beiden Lösungen (Ordner per `chown` übergeben oder den Container mit `user:` als Besitzer des Ordners starten). Bisher kam nur „unable to open database file“ von SQLite.

### Dokumentation
- README: Abschnitt „Docker und Bind Mounts“. Der Container läuft als uid 1000; die Volume-Option `:U` gibt es nur bei Podman. Beschrieben sind beide Wege, `chown` auf 1000 oder `user:` auf den Besitzer des Ordners (auch root). Dazu ein Hinweis in `deploy/compose.yaml`.

## [0.15.0] – 2026-10-08

### Neu
- iPhone-App (SwiftUI, iOS 17+) unter `ios/` zum Ansehen geteilter Links: Link einfügen oder aus einer Nachricht übernehmen, zuletzt geöffnete Timelines mit Cover, Timeline nach Tagen mit Bildunterschriften und Kommentaren, Karte mit MapKit (Orte mit Foto, Start/Ziel, GeoPulse-Route mit Legende), Vollbild-Galerie mit Zoom und Videos, Foto-Links teilen und öffnen, Passwort-Links, Hinweis auf neue Fotos, Akzentfarbe und Dunkelmodus, dazu die Demo der Projektseite. Die Tour fehlt noch. Installation über Xcode, siehe `ios/README.md`.
- GitHub Actions baut die App auf macOS und testet sie im Simulator gegen das echte Backend (mit Immich-Mock), inklusive Screenshots.

## [0.14.0] – 2026-10-06

### Neu
- Highlights als Tour: Fotos, die im geteilten Immich-Album geliked oder vom Besitzer als Favorit markiert wurden, lassen sich als kurze eigene Tour abspielen (mit Start und Ziel der Reise). Die Karte „Highlights als Tour“ erscheint erst ab einer Mindestzahl solcher Fotos, pro Link in der Adminseite einstellbar (Standard 5, 0 = aus).

## [0.13.1] – 2026-10-05

### Geändert
- Tour ab Foto: Beim Verlassen steht die Seite beim Foto, das die Tour zuletzt gezeigt hat. Ist die Tour ganz durchgelaufen, geht es an den Seitenanfang.

## [0.13.0] – 2026-10-05

### Neu
- Tour ab Foto (pro Link in der Adminseite einschaltbar): Ein Klick auf ein Foto der Timeline startet die Tour direkt bei diesem Foto statt der Vollbild-Galerie, danach läuft sie normal weiter. Die Galerie bleibt über ⛶ am Foto erreichbar.

## [0.12.0] – 2026-10-04

### Neu
- Akzentfarbe pro Link: In der Adminseite lässt sich für jede geteilte Timeline eine Farbe aus einer kuratierten Liste wählen (Waldgrün, Ozeanblau, Fjordtürkis, Terrakotta, Aubergine). Sie färbt Knöpfe, Karte, Route und Tour, jeweils mit passender Variante für den Dunkelmodus. Standard bleibt Waldgrün.

## [0.11.0] – 2026-10-04

### Neu
- „Neue Fotos als Tour“: Gibt es seit dem letzten Besuch neue Fotos mit Standort, fährt eine eigene Karte unter „Tour starten“ die Tour nur über diese ab – ohne Start und Ziel der Reise, mit der Tageszählung der ganzen Reise. In der Tour gezeigte Fotos gelten als gesehen; die normale „Tour fortsetzen“-Position bleibt unberührt.

## [0.10.0] – 2026-10-04

### Neu
- Einzelne Fotos teilen: Ein Teilen-Symbol unter jedem Foto und in der Vollbild-Galerie erzeugt einen Link auf genau dieses Foto (Teilen-Menü auf dem Handy, sonst in die Zwischenablage). Der Link öffnet die Timeline direkt bei dem Foto, die Linkvorschau in Messengern zeigt das Foto mit Bildunterschrift, Datum und Ort.

## [0.9.1] – 2026-10-04

### Behoben
- GeoPulse: Die Route blieb mit der veröffentlichten GeoPulse-Version 1.x leer (404), weil nur die Pfade der kommenden v2 abgefragt wurden. Jetzt werden beide Schnittstellen unterstützt und automatisch erkannt. Hat GeoPulse für den Zeitraum keine Daten, steht das im Log.

## [0.9.0] – 2026-10-03

### Neu
- Echte Route aus GeoPulse: Mit einem GeoPulse-API-Token in der Konfiguration lässt sich pro Link einschalten, dass Karte und Tour die aufgezeichnete Strecke zwischen erstem und letztem Foto zeigen, eingefärbt nach Verkehrsmittel, mit Legende. In der Tour folgt der Punkt beim Überflug der Strecke. Rund um Start und Ziel der Reise wird die Route abgeschnitten.

## [0.8.1] – 2026-10-03

### Geändert
- Beim Springen zu einem Foto (neue Fotos, Kartenpunkte, Galerie schließen) erscheint kein grüner Rahmen mehr.

## [0.8.0] – 2026-10-03

### Geändert
- Fotos laden zuerst als kleines, unscharfes Vorschaubild aus Immich und werden durch die große Version ersetzt, sobald sie in die Nähe des Bildschirms kommen. Schnelles Scrollen lädt keine großen Bilder mehr auf dem Weg.
- Sprünge über weite Strecken („Zum nächsten“ bei neuen Fotos, Kartenpunkte) springen erst nah ans Ziel und gleiten dann das letzte Stück, das Zielbild wird sofort geladen. Vorher kamen die Fotos am Ende sehr spät.

### Performance (#5)
- Videos laden erst beim Abspielen (`preload="none"`), das Poster ebenfalls zuerst als Thumbnail.
- JSON-Antworten werden komprimiert (Brotli/gzip).
- Album-Cache mit Stale-while-revalidate: Nach Ablauf wird der alte Stand sofort ausgeliefert und im Hintergrund aus Immich neu geladen.
- nginx-Beispiel mit optionalem Cache für Vorschaubilder öffentlicher Links.
- Karte: Marker werden in Etappen hinzugefügt (`chunkedLoading`).

## [0.7.0] – 2026-10-03

### Neu
- Hinweis auf neue Fotos: Kommen nach einem Besuch Fotos oder Videos dazu, auch mitten in der Timeline, zeigt die Seite unten „3 neue Fotos · Zum nächsten ↓“. Jedes Tippen springt zum nächsten neuen Foto, neue Fotos tragen ein „Neu“-Badge (#25).
- Versionsnummer in der Fußzeile der Adminseite und der geteilten Timelines, verlinkt auf dieses Changelog.

## [0.6.0] – 2026-10-03

### Neu
- Tour: Der Bildschirm bleibt während der Tour an (Wake Lock). Wird das Handy gesperrt, pausiert die Tour (#21).
- Tour fortsetzen: Nach einem Abbruch erscheint unter „Tour starten“ eine eigene Karte „Tour fortsetzen“ mit der letzten Station und der Restzeit. Sie verschwindet nach einem kompletten Durchlauf, nach 6 Stunden oder über ✕ (#21, #22, #24).

### Behoben
- Opera auf Android schaltete den Bildschirm trotz Wake Lock ab. Dort und in Browsern ohne Wake Lock hält ihn jetzt ein unsichtbares, stummes Video an, in Safari/iOS nicht nötig (#23, #24).

## [0.5.0] – 2026-10-03

### Neu
- Reiseroute: Start und Ziel der Reise pro Link, mit Ortssuche (Photon) in der Adminseite, optional als Rundreise. Sie erscheinen auf der Karte und in der Tour als eigene Stationen (#20).
- Tour starten als große Karte über die ganze Breite, mit Anzahl der Orte, Tage und geschätzter Dauer (#19).

### Geändert
- Tour: Die Tageskarte erscheint erst, wenn das Foto ausgeblendet ist, und verschwindet vor dem nächsten (#17).
- Tour: Hinter der Ortskarte wird die Karte abgedunkelt, keine Überblendungen mehr mit Fotos (#18).

## [0.4.0] – 2026-10-03

### Neu
- Projektseite auf GitHub Pages mit Live-Demo, freien Demo-Fotos von Wikimedia Commons und aufgenommenen Tour-Videos (#12, #13, #14, #16).

### Geändert
- Tour: Punkt und Route bleiben während des Flugs sichtbar, Kartenkacheln entlang der ganzen Flugbahn werden vorgeladen, die Flugdauer hängt von der Entfernung ab (#15).

## [0.3.0] – 2026-10-02

### Neu
- Animierte Vollbild-Tour durch alle Orte eines Albums: Kartenpause mit Ortsname, dann die Fotos und Videos des Orts, Tageswechsel, Steuerung per Knopf, Tastatur und Wischen (#7, #8, #9, #10).

### Behoben
- Die Startseite „/“ lieferte 403 Forbidden (#11).
- Graue Karte während des Flugs auf dem iPhone (#9).

## [0.2.0] – 2026-10-02

### Neu
- Immich-Beschreibungen und -Kommentare als Bildunterschriften, auf Wunsch alle Kommentare (#3).
- Vollbild-Galerie mit Wischen und Pinch-Zoom, Karte im Dark Mode (#3).
- Nach dem Schließen der Galerie steht die Seite beim zuletzt angesehenen Foto (#4).
- Linkvorschau mit Albumname, Zeitraum und Cover für Messenger (#6).

## [0.1.0] – 2026-10-01

### Neu
- Öffentliche Foto-Timelines aus Immich-Alben: Adminseite hinter Authelia, teilbare Links mit optionalem Passwort und Ablaufdatum, Karte der Aufnahmeorte, Fotos und Videos nach Tagen (#1).
- Container-Image auf der GitHub Container Registry, gebaut von GitHub Actions (#2).

[1.2.0]: https://github.com/dertika/mediatimeline/pull/77
[1.1.1]: https://github.com/dertika/mediatimeline/pull/72
[1.1.0]: https://github.com/dertika/mediatimeline/pull/69
[1.0.1]: https://github.com/dertika/mediatimeline/pull/68
[1.0.0]: https://github.com/dertika/mediatimeline/pull/67
[0.20.0]: https://github.com/dertika/mediatimeline/pull/66
[0.19.1]: https://github.com/dertika/mediatimeline/pull/65
[0.19.0]: https://github.com/dertika/mediatimeline/pull/64
[0.18.1]: https://github.com/dertika/mediatimeline/pull/63
[0.18.0]: https://github.com/dertika/mediatimeline/pull/62
[0.17.1]: https://github.com/dertika/mediatimeline/pull/61
[0.17.0]: https://github.com/dertika/mediatimeline/pull/58
[0.16.0]: https://github.com/dertika/mediatimeline/pull/57
[0.15.1]: https://github.com/dertika/mediatimeline/pull/56
[0.15.0]: https://github.com/dertika/mediatimeline/pull/49
[0.14.0]: https://github.com/dertika/mediatimeline/pull/37
[0.13.1]: https://github.com/dertika/mediatimeline/pull/36
[0.13.0]: https://github.com/dertika/mediatimeline/pull/35
[0.12.0]: https://github.com/dertika/mediatimeline/pull/34
[0.11.0]: https://github.com/dertika/mediatimeline/pull/33
[0.10.0]: https://github.com/dertika/mediatimeline/pull/31
[0.9.1]: https://github.com/dertika/mediatimeline/pull/30
[0.9.0]: https://github.com/dertika/mediatimeline/pull/29
[0.8.1]: https://github.com/dertika/mediatimeline/pull/28
[0.8.0]: https://github.com/dertika/mediatimeline/pull/27
[0.7.0]: https://github.com/dertika/mediatimeline/pull/26
[0.6.0]: https://github.com/dertika/mediatimeline/pull/24
[0.5.0]: https://github.com/dertika/mediatimeline/pull/20
[0.4.0]: https://github.com/dertika/mediatimeline/pull/16
[0.3.0]: https://github.com/dertika/mediatimeline/pull/11
[0.2.0]: https://github.com/dertika/mediatimeline/pull/6
[0.1.0]: https://github.com/dertika/mediatimeline/pull/2
