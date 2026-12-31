# kugelfuhr
kugeln mit Rädern

## Docker

Das Image wird aus dem Repository-Root gebaut:

```bash
docker build -t kugelfuhr .
```

Für die Admin-Löschung lokale Konfiguration aus `.env` anlegen:

```bash
copy .env.example .env
```

Danach `ADMIN_USERNAME` und `ADMIN_PASSWORD` in `.env` setzen. Beim Docker-Start die Datei mitgeben:

```bash
docker run --detach --env-file .env -p 3033:3033 -v kugelfuhr-data:/data kugelfuhr
```

Die Anwendung ist danach unter `http://localhost:3033` erreichbar. Das benannte Volume `kugelfuhr-data` speichert laufende Spiele außerhalb des Containers unter `/data`.

Neue Spiele können auf `/index` erstellt werden. Optional kann ein sechsstelliger Einladungscode aktiviert werden. Der erzeugte Einladungslink wählt das Spiel auf der Lobbyseite direkt vor und enthält den Code.

Für Entwicklungstests kann beim Erstellen zusätzlich der Cheat-Modus aktiviert werden. Das markierte Spiel erhält in der Lobby einen `Cheat`-Button. Der Debug-Screen unter `/cheat?gameIndex=<id>` verlangt die Admin-Zugangsdaten aus `.env` und erlaubt das Setzen von Spieler, Status, Karten und Kugelpositionen.

Temporäre Gewinnvorschau:

```text
http://localhost:3033/win-preview
```

Spielname und Gewinner können für die Vorschau angepasst werden:

```text
http://localhost:3033/win-preview?gameName=Testspiel&winners=Alice,Bob
```

## Release-Image

Beim Veröffentlichen eines GitHub-Releases wird das getestete Image unter folgendem Namen nach GitHub Container Registry veröffentlicht:

```text
ghcr.io/derlole/kugelfuhr:<release-tag>
```

Normale Releases erhalten zusätzlich den Tag `latest`. Das Image kann mit `docker pull` heruntergeladen werden:

```bash
docker pull ghcr.io/derlole/kugelfuhr:latest
docker run --detach --env-file .env -p 3033:3033/tcp -v kugelfuhr-data:/data ghcr.io/derlole/kugelfuhr:latest
```
