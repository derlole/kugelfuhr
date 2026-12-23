# kugelfuhr
kugeln mit Rädern

## Docker

Das Image wird aus dem Repository-Root gebaut:

```bash
docker build -t kugelfuhr .
docker run --rm --network host -p 3033:3033/tcp kugelfuhr
```

Ohne `--rm` startet der Container im Hintergrund mit:

```bash
docker run --detach --network host -p 3033:3033/tcp kugelfuhr
```

Die Anwendung ist danach unter `http://localhost:3033` erreichbar. Der Host-Network-Modus wird von Docker Desktop nur unterstützt, wenn die Host-Netzwerk-Funktion aktiviert ist.

Die GitHub Action führt bei Pushes und Pull Requests die Unit-Tests aus, baut anschließend das Docker-Image und prüft den Container über das Host-Netzwerk.
