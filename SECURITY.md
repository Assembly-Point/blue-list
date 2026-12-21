# Security

## Reporting a problem

Please do not open a public issue. Report it privately through [GitHub security advisories](https://github.com/Assembly-Point/blue-list/security/advisories/new). You get an answer within a few days, and credit in the fix if you want it.

Useful in a report: what an attacker can do, the steps or a proof of concept, and the page or endpoint involved.

## Scope

- The site and the open app at https://bluelist.io, and the Trello Power-Up.
- The Workers in `worker/` and `workers/trello-sheet-sync/`.

A self-hosted copy is run by whoever deployed it; report problems in the code here, and configuration problems to them.

## For self-hosters

Secrets (Trello token, Google client secret, session secret, API keys) live only in Cloudflare Worker secrets and GitHub repository secrets, never in the repository. The Trello key in `blue-list.config.json` is the public Power-Up key, not a secret.

---

# Sécurité

Merci de ne pas ouvrir d’issue publique : signalez le problème en privé par les [avis de sécurité GitHub](https://github.com/Assembly-Point/blue-list/security/advisories/new). Réponse en quelques jours, et mention dans le correctif si vous le souhaitez.
