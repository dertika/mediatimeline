# mediatimeline

Öffentliche Foto-Timelines aus [Immich](https://immich.app)-Alben.

Auf einer Adminseite (geschützt durch Authelia) wählst du Immich-Alben aus und erzeugst pro Album einen teilbaren Link. Wer den Link öffnet, sieht:

1. den **Albumnamen** als Überschrift,
2. eine **Karte** mit den Aufnahmeorten (Leaflet/OpenStreetMap, Route in zeitlicher Reihenfolge),
3. alle **Fotos und Videos aufsteigend nach Aufnahmezeit**, nach Tagen gruppiert, mit der Immich-Beschreibung als Bildunterschrift.

**Startseite:** `/` zeigt Besuchern die Timelines, die sie auf diesem Gerät schon mit einem Link geöffnet haben (Vorschaubild, Titel, Zeitraum; abgelaufene Links ausgegraut, ✕ zum Entfernen). Die Liste liegt nur im Browser, höchstens 30 Einträge, ohne Abgleich zwischen Geräten; Safari löscht Webspeicher nach etwa einer Woche ohne Besuch, außer die Seite liegt als App auf dem Home-Bildschirm. Ohne bisher geöffnete Links steht dort nur der Hinweis auf den geteilten Link.

**Neue Fotos:** Kommen nach einem Besuch Fotos oder Videos dazu, auch mitten in der Timeline, zeigt die Seite beim nächsten Öffnen unten einen Hinweis wie „3 neue Fotos · Zum nächsten ↓“. Jedes Tippen springt zum nächsten neuen Foto, neue Fotos tragen ein „Neu“-Badge. Als gesehen gilt ein Foto, sobald es kurz im Bild war. Der Hinweis lässt sich mit ✕ ausblenden. Gemerkt wird das im Browser (localStorage), beim ersten Besuch gilt alles als gesehen. Gibt es neue Fotos mit Standort, startet „Neue Fotos als Tour“ unter „Tour starten“ eine kurze Tour nur über diese (Tageszählung wie in der ganzen Reise); gezeigte Fotos gelten danach als gesehen.

Fotos erscheinen zuerst als kleines, unscharfes Vorschaubild und werden durch die große Version ersetzt, sobald sie in die Nähe des Bildschirms kommen. Schnelles Scrollen und Sprünge laden so keine großen Bilder auf dem Weg.

**Einzelne Fotos teilen:** Unter jedem Foto (und in der Galerie) erzeugt das Teilen-Symbol einen Link auf genau dieses Foto (`/t/<token>?foto=<id>`) – auf dem Handy über das Teilen-Menü, am Computer wird er kopiert. Wer den Link öffnet, landet direkt bei dem Foto; die Linkvorschau in Messengern zeigt dieses Foto (bei passwortgeschützten Links nicht).

Ein Klick auf ein Bild öffnet eine **Vollbild-Galerie** (PhotoSwipe): Wischen, Pfeiltasten, Pinch-Zoom (ohne Zoom-Knopf); Tag, Ort und Bildunterschrift stehen klein in den Ecken. Die Karte passt sich dem Dark Mode an.

**Tour:** Über „▶ Tour starten“ läuft eine animierte Vollbild-Führung. Sie startet in der Kartenübersicht und fliegt zum ersten Ort. Dort bleibt die Karte kurz mit dem Ortsnamen stehen (so lange wie die Wartezeit pro Foto), dann kommen die Fotos und Videos dieses Orts chronologisch. Beginnt ein neuer Reisetag, erscheint vorher eine Karte „Tag 2“ mit Datum. Fällt der Tageswechsel mit einem neuen Ort zusammen, trägt die Ortskarte das Tag-Badge. Oben links steht immer „Tag · Ort · Foto“. Die Karte lässt sich während der Tour nicht verschieben. Während des Flugs zieht der Punkt die gestrichelte Route hinter sich her. Weite Strecken dauern länger als kurze (1,5–8 s). Die Kartenkacheln entlang der ganzen Flugbahn zum nächsten Ort werden schon vorab geladen. Danach geht es weiter zum nächsten Ort, wobei die Karte nur so weit herauszoomt, wie es die Entfernung erfordert. Bedienung:
- Knöpfe ⏮ ⏸ ⏭ ✕
- Tastatur: Leertaste, ←/→, Esc
- Wischen auf dem Handy

Nach dem letzten Ort zeigt die Karte noch einmal die ganze Route, dann schließt sich die Tour von selbst und die Seite steht wieder dort, wo die Tour gestartet wurde. Videos laufen in der Tour ohne eigene Bedienelemente. Während der Tour bleibt der Bildschirm an: über die Wake-Lock-API (Chrome, Edge, Firefox ab 126, Safari/iOS ab 16.4). Fehlt sie oder lehnt der Browser ab, und immer in Opera (auf Android unzuverlässig), läuft stattdessen ein unsichtbares, stummes Video in Endlosschleife; nicht in Safari/iOS. Wird das Handy trotzdem gesperrt, pausiert die Tour. „Tour starten“ beginnt immer von vorn. Wurde eine Tour abgebrochen, erscheint darunter zusätzlich „Tour fortsetzen“ mit der letzten Station und der ungefähren Restzeit („Ab Ort 4 von 6 · noch ca. 3 Min.“). Der Knopf verschwindet, wenn die Tour durchgelaufen ist, nach 6 Stunden oder über sein ✕. Pro Link einstellbar sind die Wartezeit pro Foto, die maximale Videolänge (0 = ganzes Video) und der Radius in Metern (frei einstellbar, 10 bis 50000), innerhalb dessen Fotos als ein Ort gelten, und ob beim Ortswechsel die Ortskarte mit Kartenpause erscheint (abschaltbar für eine kürzere Tour; der Ortsname am Foto, Tageskarten sowie Start und Ziel bleiben). Die Tour lädt die nächsten beiden Fotos oder Videos schon vor. Optional startet ein Klick auf ein Foto die Tour direkt bei diesem Foto (ohne Übersicht, Flug und Ortskarte davor); die Vollbild-Galerie öffnet dann der ⛶-Knopf am Foto. Wird eine so gestartete Tour verlassen, steht die Seite beim zuletzt gezeigten Foto, nach einem kompletten Durchlauf am Seitenanfang. **Highlights als Tour:** Fotos mit einem Like im geteilten Immich-Album oder mit Favoriten-Herz des Album-Besitzers bilden eine kurze eigene Tour. Die Karte erscheint ab einer Mindestzahl solcher Fotos (pro Link einstellbar, Standard 5, 0 = aus). Likes brauchen wie Kommentare die Berechtigung `activity.read` des API-Keys. Videos laufen mit Ton. Blockiert der Browser das, laufen sie stumm weiter und ein „🔊 Ton an“-Knopf erscheint.

Beim Teilen in Messengern (WhatsApp, Signal, Telegram …) zeigt die **Linkvorschau** Albumname, Zeitraum, Anzahl der Medien und das Albumcover. Bei passwortgeschützten Links nur den Namen. Dafür sollte `server.publicBaseUrl` gesetzt sein, weil Messenger absolute Bild-URLs brauchen.

Pro Link optional: **Passwortschutz**, **Ablaufdatum**, eigener Titel, deaktivieren/widerrufen sowie

- **Bildunterschrift**: Immich-Beschreibung · erster Immich-Kommentar · Beschreibung, sonst erster Kommentar · keine
- **Alle Kommentare anzeigen**: Kommentare aus Immich (mit Namen und Datum) unter jedem Bild, Kommentare zum Album unter der Überschrift
- **Akzentfarbe**: Farbe der geteilten Timeline aus einer kuratierten Liste (Waldgrün, Ozeanblau, Fjordtürkis, Terrakotta, Aubergine), jeweils mit eigener Variante für den Dunkelmodus und lesbarer Schrift (WCAG AA). Die Adminseite selbst bleibt grün.
- **Reiseroute**: Start und Ziel der Reise (z. B. Flughafen oder Zuhause), optional als Rundreise mit Ziel = Start. Sie erscheinen auf der Karte und in der Tour als eigene Stationen ohne Fotos. Die Ortssuche mit Autovervollständigung nutzt [Photon](https://photon.komoot.io) (OpenStreetMap, weltweit), einstellbar unter `geocoder.url`. Der öffentliche Dienst ist zeitweise langsam; das Backend wartet deshalb bis zu 15 Sekunden (`geocoder.timeoutSeconds`, 1 bis 60), und die Adminseite zeigt „Suche dauert länger …“. Für dauerhaft schnelle Antworten kann `geocoder.url` auf einen eigenen Photon-Server zeigen.
- **Echte Route aus GeoPulse** (optional): Ist [GeoPulse](https://github.com/tess1o/geopulse) angebunden (`geopulse` in der Konfiguration), zeigen Karte und Tour statt gerader Linien die aufgezeichnete Strecke zwischen erstem und letztem Foto, nach Verkehrsmittel eingefärbt (Auto, Zug, Schiff, Flug, zu Fuß …). In der Tour fährt der Punkt die Strecke ab. Nur Wege unterwegs werden gezeigt, nicht das Hin und Her an einem Ort. Mit den optionalen Feldern „Route ab“ (Hinreise) und „Route bis“ (Rückreise) pro Link kommen die Fahrten vom Start der Reise bzw. zum Ziel dazu, nur im eingestellten Zeitraum; die Tour fährt sie ab. Rund um Start und Ziel der Reise wird die Route abgeschnitten (`geopulse.privacyRadiusMeters`, Standard 1 km). Der API-Token bleibt im Backend. Mit mehreren Admin-Nutzern lässt sich GeoPulse auf bestimmte Nutzer beschränken (`geopulse.allowedUsers: [christian]`, Name wie `Remote-User`), denn der Token öffnet den Standortverlauf einer Person: Nur Links, die ein erlaubter Nutzer angelegt hat, zeigen die Route; die Einstellung fehlt für alle anderen, und bei bestehenden Links anderer Nutzer verschwindet die Route (die Einstellung am Link bleibt gespeichert, wird aber nicht verwendet). `[]` sperrt alle, ohne die Einstellung darf jeder Admin-Nutzer GeoPulse nutzen. **Eigene Tokens:** Jeder Nutzer kann in `admin.users` einen eigenen `geopulseApiKey` (oder `geopulseApiKeyFile`) bekommen, auch zusammen mit `useSharedKey: true`; seine Links zeigen dann seine eigene Route. Die Route eines Links kommt immer mit dem Token seines **Erstellers**, nie mit dem des Nutzers, der sie einschaltet. `allowedUsers` schränkt nur den gemeinsamen Token (`geopulse.apiKey`) ein; wer einen eigenen Token hat, darf für seine Links immer. `geopulse.apiKey` darf fehlen, wenn jeder GeoPulse-Nutzer einen eigenen Token hat. Funktioniert mit GeoPulse 1.x (Pfade wie in v1.39) und der kommenden v2; die passende Schnittstelle wird automatisch erkannt.

```
Browser ──> nginx ──(auth_request /admin, /api/admin)──> Authelia
              └──> mediatimeline (Fastify :8080) ──x-api-key──> Immich
```

Der Immich-API-Key verlässt nie das Backend: alle Bilder und Videos werden über mediatimeline ausgeliefert, und zwar nur Assets, die zu einem freigegebenen Album gehören.

## Schnellstart (Podman)

```sh
# 1. Image holen (wird von GitHub Actions gebaut, siehe unten)
podman pull ghcr.io/dertika/mediatimeline:latest
#    oder lokal bauen:
#    podman build -f deploy/Dockerfile -t mediatimeline:latest .

# 2. Konfiguration anlegen
mkdir -p ~/.config/mediatimeline
cp config.example.yaml ~/.config/mediatimeline/config.yaml
$EDITOR ~/.config/mediatimeline/config.yaml   # immich.url, immich.apiKey, publicBaseUrl, trustedProxies

# 3a. Als systemd-Dienst (Quadlet)
cp deploy/mediatimeline.container ~/.config/containers/systemd/
systemctl --user daemon-reload
systemctl --user start mediatimeline

# 3b. oder direkt
podman run -d --name mediatimeline -p 127.0.0.1:8080:8080 \
  -v ~/.config/mediatimeline/config.yaml:/config/config.yaml:ro,Z \
  -v mediatimeline-data:/data:U,Z \
  ghcr.io/dertika/mediatimeline:latest
```

Alternativ: `podman-compose -f deploy/compose.yaml up -d` (erwartet `config.yaml` im Repo-Root).

### Feste Version verwenden

Jeder Push auf `main` baut ein Image mit diesen Tags (die Nummer kommt aus der `package.json`, es braucht keinen Git-Tag):

| Tag | Bedeutung |
| --- | --- |
| `latest` | der jeweils neueste Stand |
| `1.0.1` | genau diese Version |
| `1.0` | die neueste Korrektur-Version von 1.0 (neue Funktionen kommen erst mit `1.1`) |
| `sha-…` | ein bestimmter Commit |

Nach einem fehlerhaften Update zurück auf eine feste Version, als Quadlet-Dienst (die Zeile `Image=` in `~/.config/containers/systemd/mediatimeline.container` ändern, zum Beispiel auf `Image=ghcr.io/dertika/mediatimeline:1.0.1`; Versionstags gibt es erst ab 1.0.1, frühere Stände nur als `sha-…`):

```sh
podman pull ghcr.io/dertika/mediatimeline:1.0.1
systemctl --user daemon-reload
systemctl --user restart mediatimeline
```

Mit `AutoUpdate=registry` folgt `podman auto-update` danach dem gewählten Tag: bei `1.0.1` bleibt alles stehen, bei `1.0` kommen nur Korrekturen. Die Version steht außerdem im Image-Label `org.opencontainers.image.version` (`podman inspect ghcr.io/dertika/mediatimeline:1.0 --format '{{ index .Config.Labels "org.opencontainers.image.version" }}'`).

### Docker und Bind Mounts: Rechte für `/data`

Der Container läuft als Nutzer `node` mit **uid/gid 1000** und muss in `/data` schreiben dürfen (SQLite-Datenbank, `session-secret`). Podman regelt das mit der Volume-Option `:U` selbst. **Docker kennt `:U` nicht.** Ein Bind Mount auf einen Ordner, der root gehört (z. B. mit `sudo mkdir` angelegt), ist dann nicht beschreibbar. Der Dienst bricht beim Start ab und nennt im Log die uid und beide Lösungen:

**A – Ordner dem Container-Nutzer geben (empfohlen):**

```sh
sudo mkdir -p /srv/mediatimeline/data
sudo chown -R 1000:1000 /srv/mediatimeline/data
```

```yaml
    volumes:
      - ./config.yaml:/config/config.yaml:ro
      - /srv/mediatimeline/data:/data
```

**B – Container als Besitzer des Ordners starten:** `user:` auf uid und gid des Ordners setzen (`stat -c '%u:%g' /srv/mediatimeline/data` zeigt sie). Das geht auch mit `"0:0"`, also root. Dann läuft der Dienst im Container aber mit Root-Rechten, deshalb lieber A oder einen eigenen Nutzer.

```yaml
    user: "1001:1001"   # uid:gid des Datenordners, notfalls "0:0" (root)
```

Ein Docker-managed Volume (wie in `deploy/compose.yaml`) braucht nichts davon: Docker übernimmt beim ersten Start den Besitzer aus dem Image.

Die Quadlet-Unit setzt `AutoUpdate=registry`; mit `podman auto-update` (oder dem Timer `podman-auto-update.timer`) wird ein neues `latest`-Image automatisch geholt und der Dienst neu gestartet.

### Container-Image (GitHub Actions)

`.github/workflows/container.yml` testet und baut das Image (linux/amd64) und veröffentlicht es in der GitHub Container Registry:

| Ereignis | Image-Tags |
| --- | --- |
| Push auf `main` | `latest`, `sha-<commit>` |
| Git-Tag `v1.2.3` | `1.2.3`, `1.2`, `sha-<commit>` |
| Pull Request | nur Test + Build, kein Push |

Release erstellen: `git tag v0.1.0 && git push origin v0.1.0`.

Neue GHCR-Pakete sind zunächst **privat**. Entweder unter *GitHub → Packages → mediatimeline → Package settings* auf „Public“ stellen oder auf dem Server einloggen: `podman login ghcr.io` (Benutzername + Personal Access Token mit Scope `read:packages`).

### Projektseite (GitHub Pages)

`.github/workflows/pages.yml` baut bei jedem Push auf `main` die Projektseite unter `https://<owner>.github.io/mediatimeline/`:

- Werbeseite aus `site/index.html` und `site/style.css`.
- Live-Demo unter `/demo/`: die echte Timeline-Oberfläche, gebaut mit `VITE_DEMO=1`, mit statischen Daten statt Immich.
- Die Demo-Reise steht in `site/trip.json`. `site/scripts/demo-data.mjs` sucht dazu freie Fotos und ein Video von Wikimedia Commons, die an den jeweiligen Orten aufgenommen wurden. Einzelne Dateien lassen sich dort mit `"file": "File:…"` festlegen.
- Tour-Videos für Desktop und Handy nimmt `site/scripts/record-tour.mjs` mit Playwright auf.

Einmalig nötig: unter *Settings → Pages → Build and deployment* als Quelle „GitHub Actions“ wählen.

Lokal bauen: `site/build.sh` (braucht ffmpeg und Playwright). `DEMO_OFFLINE=1` nimmt Platzhalterbilder statt Commons-Fotos.

### Versionen

Änderungen stehen im [CHANGELOG](CHANGELOG.md). Die Versionsnummer steht in den drei `package.json` (Wurzel, `backend/`, `frontend/`) und erscheint in der Fußzeile der Adminseite und der geteilten Timelines. Ein Test prüft, dass alle drei übereinstimmen und das Changelog mit derselben Version beginnt.

Neue Version veröffentlichen: Version in den `package.json` und im Changelog erhöhen, `npm install --package-lock-only` ausführen, nach dem Merge `git tag v0.7.0 && git push origin v0.7.0` (baut die Image-Tags `0.7.0` und `0.7`).

### Immich-API-Key

In Immich unter *Kontoeinstellungen → API-Schlüssel* einen Key mit den Rechten `album.read`, `asset.read` und `asset.view` anlegen. Für Kommentare zusätzlich `activity.read` – fehlt es, funktioniert die Timeline weiterhin, nur ohne Kommentare (Warnung im Log). Statt in `config.yaml` kann der Key auch als Podman-Secret übergeben werden (siehe Kommentare in `deploy/mediatimeline.container`).

### Mehrere Nutzer mit eigenem Immich-Key (optional)

Standardmäßig arbeiten alle Admin-Nutzer mit dem einen Key aus `immich.apiKey` und sehen dieselben Alben und Links. Mit `admin.users` bekommt ein Nutzer einen **eigenen** Immich-Key: Er sieht in der Adminseite nur die Alben, die dieser Key sehen kann (Immich liefert zu einem Key nur die Alben seines Immich-Nutzers), und nur seine eigenen Links. Auch seine geteilten Timelines laden die Fotos mit seinem Key, nie mit dem eines anderen.

```yaml
admin:
  users:
    - name: bob                       # genau wie Remote-User (Authelia) bzw. der Name aus OpenID Connect
      immichApiKey: "…"               # oder: immichApiKeyFile: /run/secrets/bob-immich
```

Die Keys brauchen dieselben Rechte wie der gemeinsame Key (siehe oben). Nach Änderungen den Dienst neu starten.

**Rückfall abschalten.** Mit `admin.fallbackToGlobalKey: false` bekommt ein Admin-Nutzer **nur** dann Zugang zu Immich, wenn er in `admin.users` steht. Jeder andere angemeldete Nutzer sieht in der Adminseite „Für dein Konto ist kein Immich-Zugang eingerichtet“ (die Admin-API antwortet 403 `no_immich_access`). Wer die alten Links des gemeinsamen Topfs weiter verwalten soll, steht mit `useSharedKey: true` statt eines Keys in der Liste; er arbeitet dann mit `immich.apiKey`:

```yaml
admin:
  fallbackToGlobalKey: false
  users:
    - name: alice
      useSharedKey: true          # verwaltet den gemeinsamen Topf (alle Links von vor admin.users)
    - name: bob
      immichApiKey: "…"           # eigener Key
```

Pro Eintrag gilt genau eines von `immichApiKey`/`immichApiKeyFile` oder `useSharedKey: true`. Das ist bewusst ausdrücklich: Ein Tippfehler im Schlüsselnamen führt zu einer Fehlermeldung beim Start und gibt nicht still den gemeinsamen Key aus. Steht niemand mit `useSharedKey` in der Liste, bleiben die alten Links öffentlich erreichbar, aber niemand kann sie ändern oder widerrufen; beim Start steht dazu eine Warnung im Log.

- **Wer nicht in `admin.users` steht**, arbeitet wie bisher mit dem gemeinsamen Key `immich.apiKey` und sieht den **gemeinsamen Topf**: alle Links, die vor dieser Funktion oder von solchen Nutzern angelegt wurden. Ein neuer Admin-Nutzer **ohne** Eintrag sieht deshalb alles, was der gemeinsame Key sieht. Wer die Trennung durchsetzen will, schaltet den Rückfall ab (siehe unten) oder trägt jeden Nutzer mit eigenem Key ein.
- Bestehende Links bleiben im gemeinsamen Topf. Bekommt jemand später einen eigenen Key, sieht er sie nicht mehr als seine.
- Links anderer Nutzer sind für einen Nutzer nicht vorhanden: Ändern oder Widerrufen antwortet wie bei einer unbekannten Nummer (404).
- „Cache leeren“ leert nur den Zwischenspeicher des eigenen Zugangs.
- **Namen müssen genau stimmen:** `admin.users[].name` und `geopulse.allowedUsers` vergleichen mit dem Namen aus `Remote-User` (Authelia) bzw. aus dem OIDC-Token (`admin.oidc.usernameClaim`, sonst E-Mail oder Subject) und achten auf Groß- und Kleinschreibung. Weicht der OIDC-Name ab, passt der Eintrag nicht: Der Nutzer arbeitet dann mit dem gemeinsamen Key, und GeoPulse fehlt für seine Links (der sichere Fehlschlag).
- **Nutzer entfernen:** Streichst du einen Nutzer aus `admin.users` (oder gibst ihm `useSharedKey`), gehören seine bisherigen Links zum gemeinsamen Topf. Öffentlich laden sie mit dem gemeinsamen Key (ob der das Album sieht, entscheidet Immich), und wer den gemeinsamen Topf verwaltet, kann sie ändern oder widerrufen.
- Alben, die jemand **mit** dem Immich-Nutzer teilt, erscheinen in dessen Liste (das entscheidet Immich, nicht mediatimeline).

## Authelia & nginx

`deploy/nginx/mediatimeline.conf` (plus Snippet `mediatimeline-proxy.conf`) enthält eine vollständige Beispielkonfiguration:

- `/admin` und `/api/admin/` laufen über `auth_request` gegen Authelia (`/api/authz/auth-request`); nginx reicht `Remote-User`/`Remote-Groups` an mediatimeline weiter.
- Läuft die Sitzung ab, lädt die Adminseite sich selbst neu und landet so beim Authelia-Login. Das klappt, ob `/api/admin/` mit einer Weiterleitung zum Login oder mit einem schlichten 401 antwortet.
- Für alle anderen Pfade werden diese Header geleert, damit niemand sie fälschen kann.
- In den beiden Admin-Locations schickt nginx zusätzlich das gemeinsame Geheimnis `X-Proxy-Auth` mit (siehe unten).
- Die Authelia-Regeln stehen als Kommentar am Ende der Datei (`/admin*` → `two_factor`, Rest → `bypass`).
- Optional: ein Cache für Vorschaubilder (`proxy_cache_path` oben in der Datei, Verzeichnis `/var/cache/nginx/mediatimeline` anlegen). Er hält Thumbnails und Previews öffentlicher Links 10 Minuten und entlastet Immich, wenn viele Leute dieselbe Reise ansehen. Passwortgeschützte Links werden nie gecacht. Wird ein Link widerrufen oder bekommt er ein Passwort, sind bereits gecachte Bilder noch bis zu 10 Minuten abrufbar. Wer das nicht möchte, lässt den Block weg. Ob es greift, zeigt der Header `X-Cache-Status`.

Zusätzlich akzeptiert das Backend `Remote-User` nur von Adressen in `server.trustedProxies`. Welche Adresse der Container für nginx sieht, hängt vom Podman-Netzwerk ab (rootless mit pasta/slirp4netns oft `10.0.2.2` bzw. die Host-IP). Bei einem 401 auf der Adminseite steht die tatsächliche Adresse im Log (`podman logs mediatimeline`, Feld `remoteAddress`) und gehört dann in `trustedProxies`. Mit `admin.allowedGroups` lässt sich der Zugriff auf Authelia-Gruppen einschränken.

### Gemeinsames Geheimnis zwischen nginx und mediatimeline (empfohlen)

Bei rootless Podman kommt jede Verbindung über `rootlessport` bzw. pasta an. Der Container sieht dann jeden Client mit einer Adresse aus dem Podman-Netz, egal ob die Anfrage von nginx stammt oder von einem anderen Gerät, das den veröffentlichten Port erreicht. `trustedProxies` kann nginx dann nicht von einem Handy im WLAN unterscheiden, und wer `Remote-User` selbst setzt, wäre Admin. Deshalb gibt es `admin.proxySecret`: Ist es gesetzt, gelten die Header nur, wenn nginx zusätzlich genau diesen Wert in `X-Proxy-Auth` mitschickt (Name änderbar über `admin.proxySecretHeader`).

1. Geheimnis als Podman-Secret anlegen und in `mediatimeline.container` einbinden (die Zeilen stehen dort als Kommentar):
   ```sh
   openssl rand -hex 32 | tr -d '\n' | podman secret create mediatimeline_proxy_secret -
   ```
   ```ini
   Secret=mediatimeline_proxy_secret,type=mount,target=/run/secrets/mediatimeline_proxy_secret
   Environment=MEDIATIMELINE_PROXY_SECRET_FILE=/run/secrets/mediatimeline_proxy_secret
   ```
   Alternativ `admin.proxySecret` direkt in die `config.yaml` (mindestens 32 Zeichen).
2. Denselben Wert in nginx in `location /admin` und `location /api/admin/` setzen und in allen anderen Locations leeren, wie in `deploy/nginx/mediatimeline.conf`:
   ```nginx
   proxy_set_header X-Proxy-Auth "der-gleiche-wert";
   ```
3. `systemctl --user daemon-reload && systemctl --user restart mediatimeline`, dann `sudo nginx -t && sudo systemctl reload nginx`.

`trustedProxies` bleibt dabei, wie es ist: Die Adresse wird weiterhin zusätzlich geprüft. Auf `["loopback"]` zu verkleinern sperrt bei rootless Podman in der Regel auch nginx aus. Ohne `proxySecret` ändert sich nichts, beim Start steht dann eine Warnung im Log. Kommt `Remote-User` mit fehlendem oder falschem Geheimnis an, steht das ebenfalls im Log (ohne den Wert).

### OpenID Connect (optional)

Neben den Authelia-Headern kann die Adminseite eine Anmeldung über OpenID Connect anbieten, zum Beispiel für Umgebungen ohne nginx-Forward-Auth. Standardmäßig ist sie aus, der Header-Weg bleibt unverändert.

```yaml
server:
  publicBaseUrl: https://timeline.example.com   # Pflicht, daraus entsteht die Rücksprungadresse
admin:
  allowedGroups: ["admins"]                     # wie beim Header-Weg; leer = jeder, den der Anbieter anmeldet
  oidc:
    issuer: https://id.example.com
    clientId: mediatimeline
    clientSecret: …                             # oder MEDIATIMELINE_OIDC_CLIENT_SECRET(_FILE)
```

- Beim Anbieter einen Client mit dem Ablauf „Authorization Code“ anlegen. Rücksprungadresse: `https://timeline.example.com/api/auth/callback`.
- Die Gruppen kommen aus dem Claim `groups` (einstellbar mit `groupsClaim`), aus dem ID-Token oder, falls dort nicht enthalten, vom Userinfo-Endpunkt. Der Benutzername kommt aus `preferred_username`, sonst aus der E-Mail-Adresse.
- Ohne `oidc` ändert sich nichts. Mit `oidc` zeigt die Adminseite ohne Anmeldung den Knopf „Mit OpenID Connect anmelden“. Kommen Header von einem vertrauten Proxy an (mit `admin.proxySecret` auch mit dem passenden Geheimnis), gelten sie weiterhin zuerst.
- nginx darf für `/admin` und `/api/admin/` dann **kein** `auth_request` erzwingen und muss die Header `Remote-User`/`Remote-Groups` leeren, sonst blockiert nginx die Seite, bevor sie den OIDC-Knopf zeigen kann.
- Die Sitzung ist ein signiertes Cookie (`sessionHours`, Standard 12). Änderungen der Gruppen beim Anbieter gelten erst nach einer neuen Anmeldung. Wer alle Sitzungen sofort beenden will, ändert `server.sessionSecret` (oder löscht `session-secret` im Datenverzeichnis); dabei verfallen auch die Passwort-Freischaltungen der Links.
- Der Anbieter wird erst beim ersten Login abgefragt: Ein falscher `issuer` verhindert den Start nicht, sondern zeigt auf der Adminseite „Die Anmeldung hat nicht geklappt“ (Details im Log). `issuer` muss `https` nutzen, `http` geht nur für `localhost`.

## Endpunkte

| Pfad | Zweck |
| --- | --- |
| `/admin` | Adminseite (Authelia oder OpenID Connect) |
| `/t/<token>` | öffentliche Timeline |
| `/api/admin/*` | Admin-API (Alben, Freigaben, Cache leeren) |
| `/api/public/timeline/<token>` | Timeline-Daten; `/unlock` für Passwort; `/assets/<id>/{thumbnail,preview,video}` Medien-Proxy |
| `/healthz`, `/readyz` | Liveness bzw. Immich-Erreichbarkeit |

Statuscodes der öffentlichen API: `404` = unbekannt/deaktiviert, `410` = abgelaufen, `401` = Passwort nötig, `429` = zu viele Passwortversuche (10 pro 15 min).

## Stabilität

Ab Version 1.0.0 bleiben die `config.yaml`, die Datenbank (Migrationen werden nur angehängt) und bereits verschickte Links (`/t/<token>`) kompatibel: Ein Update bricht keine bestehende Einrichtung. Eine Änderung, die das doch täte, kommt nur mit Ankündigung im [CHANGELOG](CHANGELOG.md) und einer neuen Hauptversion (2.0). Die Versionsnummern folgen [Semantic Versioning](https://semver.org/lang/de/): neue Funktion → zweite Stelle, Korrektur → dritte Stelle.

## iOS-App

Unter [`ios/`](ios/README.md) liegt eine native iPhone-App (SwiftUI, iOS 17+) zum Ansehen geteilter Links: Timeline nach Tagen, Karte mit MapKit, Vollbild-Galerie, Passwort-Links und Hinweis auf neue Fotos. Eine Tour hat sie noch nicht. Installiert wird sie über Xcode auf dem eigenen iPhone, die Anleitung steht in [ios/README.md](ios/README.md).

## Entwicklung

Voraussetzung: Node.js ≥ 22.13 (nutzt das eingebaute `node:sqlite`).

```sh
npm install
cp config.example.yaml config.yaml          # anpassen
MEDIATIMELINE_CONFIG=config.yaml MEDIATIMELINE_DATA_DIR=./data npm run dev:backend
npm run dev:frontend                        # Vite auf :5173, /api wird an :8080 weitergeleitet
```

Lokal ohne nginx die Adminseite nutzen: `trustedProxies: ["loopback"]` und den Header z. B. per Browser-Extension oder `curl -H 'Remote-User: ich'` setzen.

```sh
npm test        # Backend-Tests (Vitest, inkl. Immich-Mock)
npm run check   # TypeScript + svelte-check
npm run build   # Frontend + Backend bauen
```

### Aufbau

```
backend/   Fastify-Server (TypeScript)
  src/config.ts           YAML-Konfiguration + ENV-Overrides (zod)
  src/immich/             Immich-API-Client, Album-Cache
  src/store/db.ts         SQLite (Freigaben)
  src/auth/               Admin-Guard (Remote-User), Passwort/Cookie
  src/routes/             Admin-API, öffentliche API, Medien-Proxy
frontend/  SvelteKit (statisch, SPA)
  src/routes/admin/       Adminseite
  src/routes/t/[token]/   öffentliche Timeline
deploy/    Dockerfile, Quadlet, Compose, nginx
```

Daten liegen in `/data/mediatimeline.db` (SQLite) und `/data/session-secret`. `/data` muss für den Container-Nutzer (uid 1000) beschreibbar sein, siehe „Docker und Bind Mounts“.
