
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
