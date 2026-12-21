# Hébergement et développement

Un site statique (HTML, JavaScript, CSS, sans framework) sur Cloudflare, plus un Worker Cloudflare pour la connexion, les tableaux et la synchronisation. Le forfait gratuit de Cloudflare suffit pour commencer.

## Votre propre copie

Tout ce qui nomme votre copie de Blue List tient dans un seul fichier, `blue-list.config.json` :

| Réglage | Rôle |
|---|---|
| `appName`, `appAuthor` | Nom affiché dans l’application, le Power-Up et l’écran d’autorisation de Trello |
| `repository` | Votre dépôt GitHub `propriétaire/nom`, pour les liens vers le code |
| `siteDomain` | Adresse du site, par exemple `taches.exemple.org` |
| `redirectDomains` | Autres domaines à vous qui redirigent vers `siteDomain` (peut être `[]`) |
| `trelloAppKey` | Clé publique de votre Power-Up Trello, sur trello.com/power-ups/admin (`""` désactive les fonctions Trello) |
| `timezone` | Fuseau horaire des tâches planifiées, par exemple `America/Toronto` |
| `trelloBoardApps` | Applications facultatives `/work` et `/life`, chacune sur un tableau Trello ; `null` pour ne pas les avoir |

Après l’avoir modifié, appliquez-le et faites un commit :

```
npm run configure
```

La commande réécrit les parties générées de `wrangler.jsonc`, `workers/trello-sheet-sync/wrangler.jsonc` et `components/shared/brand.js`. Les tests échouent si un fichier ne correspond plus à la configuration : impossible de diverger.

## Déployer votre copie

1. Forker [le dépôt](https://github.com/Assembly-Point/blue-list) et modifier `blue-list.config.json` comme ci-dessus.
2. Ajouter votre domaine à un compte Cloudflare.
3. Ajouter deux secrets au dépôt GitHub : `CLOUDFLARE_API_TOKEN` (un jeton qui peut modifier les Workers et la zone) et `CLOUDFLARE_ACCOUNT_ID`. Sous Windows, `setup-bluelist.bat` s’en charge, ainsi que le DNS et les redirections.
4. Pousser sur `main` : les tests roulent, puis les deux Workers se déploient. Sans les secrets, le déploiement est sauté, pas en échec.
5. Pour la connexion Google sur `/app` : créer un client OAuth Google et lancer `npm run setup:work`, qui range ses secrets dans le Worker.

Les secrets facultatifs (recherche de l’assistant, notifications, sauvegardes Drive) sont listés dans `workers/trello-sheet-sync/wrangler.jsonc`, chacun avec la commande qui le règle. Aucun secret n’est jamais gardé dans le dépôt.

## En local

Node.js 18 ou plus.

```
npm run dev            serveur local
npm run check          vérification de la structure
npm run test:unit      tests unitaires
node scripts/build-demo.js --serve     site, démo et docs sur http://localhost:4174
```

## Captures d’écran

```
node scripts/build-site.js
node scripts/screenshots.js
```

## Contribuer

Voir [CONTRIBUTING.md](https://github.com/Assembly-Point/blue-list/blob/main/CONTRIBUTING.md). Licence : MIT.
