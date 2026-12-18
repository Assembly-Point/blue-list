# API pour ChatGPT (et tout autre client)

Une API REST protégée par une clé secrète, sur les trois applications : `https://bluelist.io/app/api/v1`, `https://alderoberge.com/work/api/v1` et `https://alderoberge.com/life/api/v1`. Code : `workers/trello-sheet-sync/src/work/api-v1*.js`, tests : `test/work-api-v1.test.js`.

## Brancher un GPT

1. Connecté dans l’application, ouvrez `/<app>/api/v1/key` (par exemple https://bluelist.io/app/api/v1/key) et créez la clé. Elle s’affiche une seule fois ; en créer une nouvelle remplace l’ancienne.
2. ChatGPT : Explorer les GPT, Créer, Configurer, Créer une action, Importer depuis une URL : `/<app>/api/v1/openapi.json`.
3. Authentification : clé API, type Bearer, collez la clé.

## Routes

| Route | Rôle |
|---|---|
| `GET /board` | listes (statuts), étiquettes, membres |
| `GET /tasks?q=&list=&label=&done=&limit=` | tâches ouvertes, échéance la plus proche d’abord |
| `GET /tasks/{id}` | une tâche complète, avec ses données Blue List |
| `POST /tasks` | créer (`name` requis ; sans `list`, va dans Inbox) |
| `PATCH /tasks/{id}` | modifier : `name`, `description`, `appendNote`, `list`, `due`, `start`, `done`, `archived`, `labels`, `addLabels`, `removeLabels` |

Pas de suppression : `archived: true` archive (réversible dans l’application).

## Sécurité

- En-tête `Authorization: Bearer bl_<app>_<compte>_<secret>`. Seul le SHA-256 du secret est gardé, dans le stockage du compte (`apikey`, exclu des exports, effacé avec les données du compte).
- `/work` et `/life` revérifient `WORK_ALLOWED_EMAILS` à chaque appel.
- Créer ou révoquer une clé (`POST` ou `DELETE /key`) exige la session et l’origine du site.
