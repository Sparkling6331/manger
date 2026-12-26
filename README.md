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

Chaque autre langue a sa base, `public/products-<langue>.txt` : les produits vendus dans les pays où on la parle, avec leur nom dans cette langue. L'app ne télécharge que celle de la langue affichée. Pour les reconstruire (environ 4 minutes ; en cas d'erreur 429, télécharger le fichier d'abord et donner son chemin dans `SOURCE`) :

```sh
pip install duckdb
python3 scripts/export-products.py en es de it pt
node --experimental-strip-types scripts/build-products.mjs es products-export/es.csv.gz
```

## Recettes de l'app Recettes

L'app [Recettes](https://github.com/Sparkling6331/Recettes) copie une recette avec **Copier pour Manger**. Ici, **Recettes → Coller une recette** lit ce texte (`src/recipeImport.ts`) et remplit le formulaire, à vérifier avant d'enregistrer. Les deux apps n'échangent rien d'autre. Changer le format, c'est changer les deux dépôts (`src/mangerExport.ts` là-bas).

## Langues

Français, anglais, espagnol, allemand, italien et portugais du Brésil. L'app suit la langue de l'appareil, l'anglais si elle n'y est pas ; **Profil → Langue** permet d'en choisir une autre.

- Dans le code, le texte français sert de clé : `T('Étape {0} sur {1}', 1, 3)`. Les traductions sont dans `src/lang/<langue>.json`, et un texte sans traduction reste en français.
- `src/lang/foods.json` traduit les noms des aliments fournis avec l'app. La base garde le nom français ; `foodName()` traduit à l'affichage. Les noms saisis par la personne ne sont jamais traduits.
- Les pages publiques (présentation, confidentialité, conditions) sont dans `public/` en français et dans `public/<langue>/` pour les autres. Modifier une page, c'est modifier les six, date comprise. Les adresses françaises sont déclarées chez Google : ne pas les changer.
- `/manger/?lang=de` ouvre l'app dans cette langue et la garde ; les pages publiques s'en servent.
- `npm test` échoue s'il manque une traduction ou s'il en reste une inutilisée.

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
