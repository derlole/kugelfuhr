# kugelfuhr
kugeln mit Rädern

## Docker

Das Image wird aus dem Repository-Root gebaut:

```bash
docker build -t kugelfuhr .
docker run --rm -p 3033:3033/tcp -v kugelfuhr-data:/data kugelfuhr
```

Ohne `--rm` startet der Container im Hintergrund mit:

```bash
docker run --detach -p 3033:3033/tcp -v kugelfuhr-data:/data kugelfuhr
```

Für die Admin-Löschung lokale Konfiguration aus `.env` anlegen:

```bash
copy .env.example .env
```

Danach `ADMIN_USERNAME` und `ADMIN_PASSWORD` in `.env` setzen. Beim Docker-Start die Datei mitgeben:

```bash
docker run --detach --env-file .env -p 3033:3033 -v kugelfuhr-data:/data kugelfuhr
```

Die Anwendung ist danach unter `http://localhost:3033` erreichbar. Der Host-Network-Modus wird von Docker Desktop nur unterstützt, wenn die Host-Netzwerk-Funktion aktiviert ist. Das benannte Volume `kugelfuhr-data` speichert laufende Spiele außerhalb des Containers unter `/data`.

Auf Docker Desktop ist alternativ ein direkter Port mit persistenter Speicherung möglich:

```bash
docker run --detach -p 3033:3033 -v kugelfuhr-data:/data kugelfuhr
```

Die GitHub Action führt bei Pushes und Pull Requests die Unit-Tests aus, baut anschließend das Docker-Image und prüft den Container über das Host-Netzwerk.

Neue Spiele können auf `/index` erstellt werden. Optional kann ein sechsstelliger Einladungscode aktiviert werden. Der erzeugte Einladungslink wählt das Spiel auf der Lobbyseite direkt vor und enthält den Code.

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
docker run --detach --network host -v kugelfuhr-data:/data ghcr.io/derlole/kugelfuhr:latest
```

Am Release wird außerdem eine `kugelfuhr-<release-tag>.tar.gz`-Datei angehängt. Sie kann ohne Registrierung geladen werden:

```bash
gunzip -c kugelfuhr-v1.0.0.tar.gz | docker load
```

Bei einem privaten Repository muss für den Zugriff auf GHCR vorher eine Anmeldung mit einem GitHub Personal Access Token und `read:packages` erfolgen:

```bash
echo "$GITHUB_TOKEN" | docker login ghcr.io -u DEIN_GITHUB_NAME --password-stdin
```

## Versionen und Releases

Die Version wird vor einem Release mit npm gesetzt. Dadurch aktualisiert npm sowohl `package.json` als auch `package-lock.json` konsistent:

```bash
npm version 1.2.3 --no-git-tag-version
git add package.json package-lock.json
git commit -m "chore: release 1.2.3"
```

Danach wird auf GitHub ein Release mit dem Tag `v1.2.3` veröffentlicht. Die Pipeline akzeptiert nur Release-Tags im Format `v<package.json-Version>` und bricht bei abweichenden Versionen ab.

Für die üblichen Versionssprünge können statt einer festen Version auch diese Befehle verwendet werden:

```bash
npm version patch --no-git-tag-version
npm version minor --no-git-tag-version
npm version major --no-git-tag-version
```
