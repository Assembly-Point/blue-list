# API pour ChatGPT (et tout autre client)

Une API REST protégée par une clé secrète, sur les trois applications : `https://bluelist.io/app/api/v1`, `https://alderoberge.com/work/api/v1` et `https://alderoberge.com/life/api/v1`. Code : `workers/trello-sheet-sync/src/work/api-v1*.js`, tests : `test/work-api-v1.test.js`.

## Brancher un GPT

1. Connecté dans l’application, ouvrez `/<app>/api/v1/key` (par exemple https://bluelist.io/app/api/v1/key) et créez la clé. Elle s’affiche une seule fois ; en créer une nouvelle remplace l’ancienne.
2. ChatGPT : Explorer les GPT, Créer, Configurer, Créer une action, Importer depuis une URL : `/<app>/api/v1/openapi.json`.
3. Authentification : clé API, type Bearer, collez la clé.

## Brancher ChatGPT ou Claude (MCP)

Le même serveur parle MCP (Model Context Protocol, transport HTTP, réponses JSON sans session) : `POST https://bluelist.io/app/api/v1/mcp`. Code : `api-v1-mcp.js` (une couche mince sur les routes REST ci-dessous, même clé, mêmes règles), tests : `test/work-api-v1.test.js`.

- Outils : `getBoard`, `searchTasks`, `getTask`, `createTask`, `updateTask` (pas de suppression : `archived: true`).
- Clé : la même que pour l’API, créée sur `/<app>/api/v1/key` (la page affiche aussi l’adresse MCP). En-tête `Authorization: Bearer <clé>`. Pour un client qui ne peut pas envoyer d’en-tête : `.../mcp?key=<clé>` (la clé se retrouve alors dans les journaux d’adresses : à réserver à ce cas).
- Claude Code : `claude mcp add --transport http bluelist https://bluelist.io/app/api/v1/mcp --header "Authorization: Bearer <clé>"`.
- API Claude (connecteur MCP) et API Responses d’OpenAI : adresse du serveur et jeton d’autorisation = la clé.
- claude.ai et ChatGPT (écran « ajouter un connecteur ») : collez l’adresse MCP, sans clé. OAuth 2.1 (`oauth.js`, /app seulement) : connexion Google, page « Autoriser », code à usage unique avec PKCE, jeton d’accès d’une heure et jeton de renouvellement (90 jours, remplacé à chaque usage). Découverte : `/.well-known/oauth-protected-resource` et `/.well-known/oauth-authorization-server`, enregistrement dynamique sur `/app/oauth/register`. Le jeton n’ouvre que le serveur MCP. La page de la clé liste les applications connectées et les déconnecte. `/work` et `/life` gardent la clé seulement (les adresses `.well-known` sont à la racine d’un domaine).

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
