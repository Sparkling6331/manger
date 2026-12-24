# Manger

Suivi des repas, des macros et du poids. Application web installable, hébergée sur GitHub Pages, sans serveur.

## Synchronisation Google Drive

Les données vivent dans le navigateur (IndexedDB) et l'app reste utilisable hors ligne. Une fois connecté dans **Profil → Google Drive**, l'app tient à jour un fichier `manger-data.json` dans le Drive.

- **Identifiant client** : intégré dans `src/sync/drive.ts`. Il est public et n'est accepté par Google que depuis les adresses déclarées dans le projet Google Cloud « Manger ». Jusqu'à la version 2.8, l'app utilisait celui de Scores. `drive.file` ne montrant que les fichiers d'un même projet, chaque appareil recrée ou complète le nouveau fichier avec ses données locales, et l'ancien `manger-data.json` reste dans le Drive sans être mis à jour.
- **Autorisation** : `drive.file`, qui ne donne accès qu'aux fichiers créés par l'app.
- **Rythme** : après chaque modification, au retour dans l'app, et toutes les 20 secondes tant qu'elle est à l'écran.
- **Conflits** : la fusion se fait ligne par ligne, et la modification la plus récente gagne. Les suppressions sont enregistrées dans le fichier pour ne pas réapparaître.
- **Connexion** : Google limite un accès sans serveur à une heure. Ensuite, l'app redemande l'accès toute seule, comme Scores. Si le navigateur bloque la fenêtre Google, elle affiche « Reconnecter ».

Le code est dans `src/sync/` : `merge.ts` (fusion), `identity.ts` (identifiants), `drive.ts` (Google), `engine.ts` (déclenchement).

## Produits du commerce

`public/products.txt` contient les produits Open Food Facts les plus scannés en France (données sous licence ODbL). L'app ne contacte jamais Open Food Facts : tout est cherché sur l'appareil. La base est reconstruite et publiée chaque mois par `.github/workflows/products.yml`, et l'app la récupère en tâche de fond. Si le résultat est anormal, l'ancienne base est conservée et la tâche échoue. Pour la reconstruire à la main (1,4 Go lus en flux) :

```sh
node --experimental-strip-types scripts/build-products.mjs
```

## Versions et mises à jour

L'app compare sa version à `version.json` sur le site : à l'ouverture, au retour dans l'app, puis chaque minute. Si une version plus récente est en ligne, un bandeau propose « Mettre à jour ».

**À chaque publication, augmenter `version` dans `package.json`** (`npm version patch --no-git-tag-version`), sinon le bandeau ne s'affiche pas.

## Premiers pas et aide

- L'accueil d'une nouvelle personne montre trois étapes qui se cochent seules. « Me guider » indique à chaque écran quoi faire et entoure le bouton à toucher.
- Une étape se déduit des données (`src/guide.ts`), jamais d'un compteur. Pour montrer un nouveau bouton : lui donner `data-guide`, et l'ajouter à la règle `[data-coach]` de `src/index.css`.
- **Profil → Aide** (`src/pages/Help.tsx`) répond aux questions courantes. « Me montrer » et « Visite complète » lancent un parcours décrit dans `src/tours.ts` ; il avance quand l'app appelle `signal()`. La mettre à jour quand un écran change.

## Développement

```sh
npm ci
npm run dev
npm test        # Node 22.6 ou plus
npm run build
```

## Ouverture à d'autres personnes

- Tant que le profil est celui d'exemple (`updatedAt` à 0), l'accueil propose les premiers pas et l'écran Profil part de cases vides.
- Les données d'un appareil sont liées au premier compte Google connecté. Avec un autre compte, rien n'est envoyé avant un choix explicite (`checkAccount` dans `src/sync/drive.ts`).
- Les pages demandées par Google sont dans `public/` : `presentation.html`, `confidentialite.html`, `conditions.html`. Les mettre à jour si l'app utilise d'autres données.
