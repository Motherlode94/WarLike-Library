# Règles du dépôt — WarLike Library

## Ce dépôt

La bibliothèque créative de l'écosystème WarLike : un catalogue d'assets libres (modèles, sprites, sons, scripts), les imports de l'utilisateur gardés dans son navigateur (IndexedDB), le Prefab Studio, le Pack Builder et les transferts vers WarLike Engine et depuis la boutique d'assets. Site statique sans étape de build.

## Avant de proposer un changement

```sh
npm run check
npm test
```

## Interdit ici

- Ajouter au catalogue un asset dont la licence, l'auteur et la source exacte ne sont pas dans `assets/catalog.json` ; présenter comme authentique un asset reconstruit ou généré (WL-REPO-004, WL-HONEST-001). Les notices Kenney et Quaternius restent en place.
- Envoyer hors du navigateur un import, une collection ou un favori de l'utilisateur : pas de compte, pas de mesure d'audience (WL-LOCAL-001). La politique est `connect-src 'self' blob: data:`.
- Relever les limites de transfert (16 ressources, 32 Mo par lot, 256 Ko et 4096×4096 par sprite) ou accepter un fichier sans le valider (`import-validation.js`, `store-bundle.js`).
- Casser la relecture d'une sauvegarde de bibliothèque ou d'un bundle `warlike.library.bundle` existant sans migration (WL-DATA-001, WL-COMPAT-001).
- Élargir l'en-tête `Access-Control-Allow-Origin` de `assets/catalog.json` au-delà de la boutique WarLike.
- Lancer le workflow d'import d'assets (`import-real-assets.yml`) sans demande du propriétaire.
- Recharger une bibliothèque ou une police depuis un autre site : elle se range dans `vendor/`, avec sa licence et une ligne dans `THIRD_PARTY_NOTICES.md`.
- Un `onclick="…"` dans une page, `'unsafe-inline'` pour les scripts ou un script d'un autre site (WL-WEB-004). Un script écrit dans une page impose de mettre à jour son empreinte dans `_headers` : le test donne la valeur ; un nouveau script va de préférence dans un fichier de `js/`.

## Autorisations

- Travail sur branche dédiée ; cinq pull requests ouvertes au plus (WL-PR-005).
- Ouvrir une PR, fusionner, modifier `main`, déployer, appliquer une migration ou toucher à Cloudflare : autorisation explicite du propriétaire (WL-PR-006).

## Règles communes

Ce dépôt suit la bible de production WarLike (dépôt `WarLike-Bible-`). Quand les capacités changent, le README et la version changent dans la même PR (WL-WORK-004).
