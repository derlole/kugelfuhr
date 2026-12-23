# kugelfuhr
kugeln mit Rädern

## Docker

Das Image wird aus dem Repository-Root gebaut:

```bash
docker build -t kugelfuhr .
docker run --rm --network host kugelfuhr
```

Ohne `--rm` startet der Container im Hintergrund mit:

```bash
docker run --detach --network host kugelfuhr
```

Die Anwendung ist danach unter `http://localhost:3033` erreichbar. Der Host-Network-Modus wird von Docker Desktop nur unterstützt, wenn die Host-Netzwerk-Funktion aktiviert ist.

Die GitHub Action führt bei Pushes und Pull Requests die Unit-Tests aus, baut anschließend das Docker-Image und prüft den Container über das Host-Netzwerk.

## Release-Image

Beim Veröffentlichen eines GitHub-Releases wird das getestete Image unter folgendem Namen nach GitHub Container Registry veröffentlicht:

```text
ghcr.io/derlole/kugelfuhr:<release-tag>
```

Normale Releases erhalten zusätzlich den Tag `latest`. Das Image kann mit `docker pull` heruntergeladen werden:

```bash
docker pull ghcr.io/derlole/kugelfuhr:latest
docker run --detach --network host ghcr.io/derlole/kugelfuhr:latest
```

Am Release wird außerdem eine `kugelfuhr-<release-tag>.tar.gz`-Datei angehängt. Sie kann ohne Registrierung geladen werden:

```bash
gunzip -c kugelfuhr-v1.0.0.tar.gz | docker load
```

Bei einem privaten Repository muss für den Zugriff auf GHCR vorher eine Anmeldung mit einem GitHub Personal Access Token und `read:packages` erfolgen:

```bash
echo "$GITHUB_TOKEN" | docker login ghcr.io -u DEIN_GITHUB_NAME --password-stdin
```
