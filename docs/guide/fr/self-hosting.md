# Hébergement et développement

Un site statique (HTML, JavaScript, CSS, sans framework) sur Cloudflare, plus un Worker Cloudflare pour la connexion, les tableaux et la synchronisation.

## Déployer votre copie

1. Forker [le dépôt](https://github.com/Assembly-Point/blue-list).
2. Lancer `setup-bluelist.bat` (Windows) pour ajouter les secrets Cloudflare.
3. Chaque push sur `main` lance les tests et déploie.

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
