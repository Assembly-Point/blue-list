<div align="center">

<img src="assets/icon.svg" width="96" height="96" alt="" />

# Blue List

**Vos connaissances, vos outils : kanban, gantt, listes, notes, documents et wiki, avec l’aide d’un assistant.**

[Application](https://bluelist.io/app/) · [Démo](https://bluelist.io/demo/) · [Documentation](https://bluelist.io/docs/fr/) · [MIT](LICENSE)

[English](README.md) · **Français**

<img src="docs/img/dashboard.png" alt="Tableau de bord" />

</div>

| Gantt | Kanban |
|---|---|
| <img src="docs/img/gantt.png" alt="Gantt" /> | <img src="docs/img/kanban.png" alt="Kanban" /> |
| **Tableau** | **Documents** |
| <img src="docs/img/table.png" alt="Tableau" /> | <img src="docs/img/docs.png" alt="Documents" /> |
| **Mindmap** | **Parcours** |
| <img src="docs/img/mindmap.png" alt="Mindmap" /> | <img src="docs/img/journey.png" alt="Parcours" /> |

## Fonctionnalités

- **Priorités** selon l’urgence, l’impact et la facilité.
- **Les mêmes tâches, plusieurs vues** : tableau de bord, tableau, gantt, kanban, mindmap, parcours.
- **Documents et notes** liés aux tâches et aux personnes.
- **Assistant** qui connaît vos cartes (ChatGPT, Gemini ou OpenRouter).
- **Synchronisation facultative** avec Google Drive, Trello et Outlook. Aussi en Power-Up Trello.

## Commencer

Ouvrez [bluelist.io/app](https://bluelist.io/app/) et connectez-vous avec Google, ou essayez la [démo](https://bluelist.io/demo/) sans compte.

## Héberger votre copie

Blue List, c’est du HTML, du JavaScript et du CSS (sans framework, sans compilation pour développer) sur Cloudflare, avec un Worker pour la connexion, les tableaux et la synchronisation.

1. Forker ce dépôt.
2. Mettre votre nom, votre domaine et la clé de votre Power-Up Trello dans [`blue-list.config.json`](blue-list.config.json), puis lancer `npm run configure`.
3. Ajouter les secrets de dépôt `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID`, puis pousser sur `main`.

Le guide complet : [Hébergement et développement](https://bluelist.io/docs/fr/self-hosting).

## Développement

Node.js 18 ou plus.

```
npm run dev          serveur local
npm run check        structure des pages et taille des fichiers
npm run test:unit    tests unitaires
```

| Dossier | Contenu |
|---|---|
| `*.html` | Une page par vue (tableau de bord, tableau, gantt, kanban, mindmap...) |
| `components/` | Les vues et le code partagé, un dossier par fonction |
| `workers/trello-sheet-sync/` | Le Worker : connexion, tableaux, synchronisation, notifications |
| `worker/` | Le petit Worker devant le site statique |
| `docs/` | Notes d’architecture et guide d’utilisation (`docs/guide/`) |
| `scripts/` | Compilation, déploiement, installation et vérifications |
| `test/`, `e2e/` | Tests unitaires et tests dans le navigateur |

Lire [docs/architecture.md](docs/architecture.md) avant de modifier une vue, et [CONTRIBUTING.md](CONTRIBUTING.md) avant d’ouvrir une pull request.

## Licence

[MIT](LICENSE). Failles de sécurité : voir [SECURITY.md](SECURITY.md).
