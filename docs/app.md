# /app : Blue List ouvert à tout compte Google

`https://bluelist.io/app/` ouvre Blue List sans Trello. On se connecte avec Google (qui demande aussi, une seule fois, la permission d’enregistrer dans Drive) et on travaille tout de suite : chaque compte a son propre tableau (une boîte Inbox, À faire, En cours, Terminé et une carte de bienvenue). La sauvegarde dans Google Drive est active par défaut (on peut la refuser) ; la feuille Google Sheets et la synchronisation Trello sont facultatives.

## Comment ça marche

```
navigateur ──▶ bluelist.io/app/*  (Worker « bluelist », seul /app passe par le script)
                 └─ liaison de service DATA ──▶ Worker trello-sheet-sync  (src/work/)
                       ├─ pages et scripts : lus sur bluelist.io, la page remplace power-up.min.js par /app/sdk.js
                       ├─ /app/api/rpc, /data    données du Power-Up (Durable Object, un par compte Google)
                       ├─ /app/api/trello/1/*    les appels REST de Trello, répondus par le tableau du compte (native.js)
                       └─ /app/api/google/*      sauvegardes dans le Drive de la personne (google.js, app.js)
```

- Les vues sont les mêmes que dans `/work` : `components/work/work-sdk.js` joue le rôle de `TrelloPowerUp.iframe()`. La différence est derrière : `src/work/native.js` tient les listes, cartes, étiquettes et champs personnalisés (mêmes routes et mêmes formes que `e2e/fake-trello/model.js`), au lieu de Trello.
- Le compte est identifié par le `sub` de Google (stable). Le cookie `app_session` est limité à `/app`, HttpOnly, 60 jours. Pas de liste d'adresses autorisées : tout compte Google dont le courriel est vérifié entre.
- Limites par compte (`LIMITS` dans `native.js`) : 5 000 cartes, 60 listes, 200 étiquettes, 16 384 caractères par description.

## Sauvegardes Google (facultatives)

La page `/app/backup` (menu du rond de compte en bas à gauche) propose :

- **Copie dans Google Drive** : `Blue List.json`, tout le tableau et les réglages, relisible avec « Restaurer depuis Drive ».
- **Feuille Google Sheets** : `Blue List`, une ligne par carte (titre, liste, dates, étiquettes, impact, facilité, avancement, description).
- **Sauvegarde automatique** : 30 secondes après le dernier changement (alarme du Durable Object), 5 essais espacés de 5 minutes en cas d'échec.
- **Exporter (JSON)** : le même fichier, téléchargé, sans Google.

Une seule permission est demandée, `drive.file` : l'application ne voit que les fichiers qu'elle a créés. Cette permission n'est pas « sensible » pour Google (pas de vérification de l'application). Pour la même raison la feuille est écrite en CSV que Drive convertit, sans passer par l'API Sheets (permission `spreadsheets`, sensible). Le jeton de rafraîchissement reste dans le Durable Object du compte et ne va jamais au navigateur. « Déconnecter » le révoque chez Google.

## Importer des dossiers Drive (page Drive)
Permission séparée `drive.readonly`, demandée seulement depuis la page Drive (`/app/api/auth/google/import`), routes `/app/api/drive-import/*` (`src/work/drive-import.js`), copie vers les documents dans `components/drive/`. C’est une portée **restreinte** : sans vérification Google, l’écran « application non validée » s’affiche et l’application est limitée à 100 utilisateurs. À faire une fois : activer l’API Drive et ajouter la portée à l’écran de consentement.

## Synchronisation Trello (facultative)
Réglages, « Synchronisation Trello » : on autorise Trello (le jeton reste dans le Durable Object du compte), puis on choisit un tableau.

- Dans les deux sens : listes (nom, archivage), cartes (titre, description, dates, terminé, archivage, liste, étiquettes). Si les deux côtés ont changé, la carte la plus récente gagne.
- Rien n’est supprimé : une carte supprimée d’un côté est archivée de l’autre. Restaurer une sauvegarde oublie les liens et les refait par nom.
- Les priorités (données de Power-Up, que l’API Trello ne peut pas écrire) sont seulement copiées depuis Trello, à l’arrivée d’une carte.
- Passage toutes les 5 minutes, et 10 secondes après un changement dans Blue List. Au plus 30 écritures Trello par passage, le reste suit.
- Code : `src/work/trello-sync.js` (fusion), `trello-routes.js`, `components/work/trello-link-ui.js`. Tests : `test/trello-sync.test.js`.
- À faire une fois : dans trello.com/power-ups/admin, ajouter `https://bluelist.io` aux origines autorisées de la clé.

## Mise en place (une fois)

1. Le client OAuth Google de `/work` sert aussi ici (`npm run setup:work` l'a déjà créé). Ajoutez l'URI de redirection `https://bluelist.io/app/api/auth/google/callback`. Une seule suffit : la connexion et la connexion à Drive utilisent le même retour.2. Écran de consentement OAuth : ajoutez la portée `https://www.googleapis.com/auth/drive.file` (non sensible) et publiez l'application (« En production »), sinon seuls les utilisateurs de test peuvent se connecter.
2. Écran de consentement OAuth : ajoutez la portée `https://www.googleapis.com/auth/drive.file` (non sensible) et publiez l'application (« En production »), sinon seuls les utilisateurs de test peuvent se connecter.
3. Un push sur `main` déploie le Worker de données (`workers/trello-sheet-sync`) puis le site (`.github/workflows/deploy.yml`). Les secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` et `SESSION_SECRET` existent déjà ; `WORK_ALLOWED_EMAILS` ne sert pas à `/app`.

## Plusieurs comptes
Le cookie `app_session` est le compte actif; `app_accounts` garde une session par compte (5 au plus, `src/work/accounts.js`). Le menu (`components/work/work-account.js`) ajoute, change et déconnecte. Chaque appel porte `x-account` : un onglet resté sur l’ancien compte reçoit 409 et se recharge, son journal hors ligne intact.

## Essayer en local

```powershell
cd "C:\Users\demersa\Documents\GitHub\trello-priority-powerup"; python -m http.server 4311
```

Dans un 2e terminal, depuis `workers\trello-sheet-sync` :

```powershell
npx wrangler dev --local --port 8787 --local-upstream localhost:8787 --var WORK_DEV_USER:dev@local.test --var SESSION_SECRET:dev --var GOOGLE_CLIENT_ID:x --var GOOGLE_CLIENT_SECRET:y --var WORK_ASSETS_ORIGIN:http://127.0.0.1:4311
```

Puis http://localhost:8787/app/. `WORK_DEV_USER` remplace Google, et seulement quand la requête vient de `localhost`. `--local-upstream` est nécessaire : sans lui wrangler remplace l'hôte par celui de la route et la connexion de développement ne se déclenche pas.

## Tests

`test/app-native.test.js` : le tableau (routes REST, limites, lignes à écrire), la connexion ouverte, la connexion à Drive liée au compte, le CSV, la sauvegarde et la restauration, puis le routeur complet contre un magasin en mémoire.
