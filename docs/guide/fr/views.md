# Les vues

Toutes les vues montrent les mêmes tâches : un changement dans l’une apparaît dans les autres. Les éléments terminés sont masqués par défaut, et Ctrl+Z annule. Retour arrière ou Suppr archive les cartes choisies (le Gantt demande d’abord).

Dans le menu de gauche, survolez une ligne : la maison en fait votre page d’accueil et l’œil la masque. Glissez les lignes (ou Alt+flèches) pour les réordonner ; « Masqués » les fait réapparaître.

## Barre de progression et points

En haut, au milieu, la barre montre la tâche ouverte et son avancement. Terminez une étape dans n’importe quelle vue : la barre avance, et l’étoile à droite ajoute les points gagnés. Les points se calculent seuls, d’après l’estimation, la difficulté (facilité), la portée (impact) et l’urgence ; une tâche entière vaut plus que ses étapes. Annuler une complétion retire ses points. Cliquez l’étoile pour voir les derniers gains. Ouvrir une autre tâche la montre dans la barre.

## Partager l’avancement

Le bouton Partager (dans les outils en haut de chaque vue) crée un lien public : donnez-lui un titre et un mot, cochez les projets, tâches et sous-tâches à montrer, puis Publier et Copier le lien. La personne voit une liste façon note, un cercle de progression par tâche et, en haut au milieu, la barre globale avec le temps restant. Le lien se met à jour seul quand vous ouvrez Partager, et au plus toutes les 10 minutes quand une vue se charge. Seul ce navigateur peut modifier ou retirer le lien.

## Tableau de bord

Aujourd’hui, triage et orchestrateur : ce qui demande votre attention.

![Tableau de bord](../../img/dashboard.png)

## Tableau

Vos tâches comme dans un chiffrier, modifiables sur place.

![Tableau](../../img/table.png)

## Gantt

Les tâches sur une ligne de temps, avec dépendances et dates.

![Gantt](../../img/gantt.png)

## Kanban

Les listes en colonnes, avec glisser-déposer.

![Kanban](../../img/kanban.png)

## Mindmap

Vision, objectifs et projets, reliés aux tâches qui les servent.

![Mindmap](../../img/mindmap.png)

## Parcours

Ce qui bloque quoi, et quoi faire ensuite.

![Parcours](../../img/journey.png)

## Sur téléphone

La barre du bas mène aux vues et disparaît seulement quand le clavier est ouvert. Tirez une page vers le bas depuis le haut pour la recharger (pas dans Mindmap, où glisser déplace le canevas). Dans Documents, la petite icône d’information d’une page de journée explique comment elle suit vos tâches.

## Automatisations

Dans bluelist.io/app, une automatisation enchaîne des blocs : « Quand… » (message Telegram, heure, webhook), « Si… » (le message contient un mot), puis « Alors… » (créer ou terminer une carte, demander à l’assistant, envoyer un message, attendre). Cliquez un bloc dans la liste pour l’ajouter à la suite, branchez les points, puis « Tester ». L’onglet Connecteurs liste Telegram, Discord, Slack, le webhook et l’assistant, avec leur statut ; cliquez une ligne pour la configurer. Les jetons et les adresses sont chiffrés sur le serveur.

## Notifications

Dans bluelist.io/app, ouvrez Paramètres > Notifications. Activez les canaux voulus : cet appareil (notification push, même l’onglet fermé), courriel, Gmail, Telegram (un lien ouvre le bot Blue List, appuyez sur Démarrer) ou Signal (un code confirme votre numéro). Le bouton Essai envoie une notification d’essai sur un canal.

Sous « Quoi envoyer », cochez ce que chaque canal reçoit : échéances, minuteurs, automatisations et résumé du matin. Choisissez aussi le délai du rappel d’échéance, l’heure du résumé et les heures « Ne pas déranger ». La cloche en haut à droite garde les notifications non lues.
