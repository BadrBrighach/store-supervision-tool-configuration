# Contrat et mapping backoffice

## État

**En attente de documentation et d’exemples JSON.** Aucun endpoint ou nom de champ externe n’est actuellement appelé ou supposé. L’adaptateur renvoie uniquement des fixtures en mode démo; `USE_MOCK=false` retourne une erreur explicite tant que le contrat n’est pas implémenté.

| Fonction de l’outil | Endpoint backoffice réel | Champs source/mapping | Statut |
| --- | --- | --- | --- |
| Liste des magasins | À fournir | À déterminer à partir du JSON réel | Bloqué par contrat manquant |
| Statut du magasin et motif de fermeture | À fournir | À déterminer; les statuts métier attendus sont `open`, `closed`, `temp_closed` | Bloqué par contrat manquant |
| Capacités et réservations des six créneaux | À fournir | À déterminer; créneaux attendus : 10-12, 12-14, 14-16, 16-18, 18-20, 20-22 | Bloqué par contrat manquant |
| Coordonnées ou polygones de couverture | À fournir | À déterminer; les polygones, s’ils existent, sont prioritaires | Bloqué par contrat manquant |
| Détail d’une commande | À fournir | Numéro, client/id, téléphone, e-mail, adresse, magasin, créneau, statut, total, code promo et articles — noms/types réels à confirmer | Bloqué par contrat manquant |
| Commandes par code promo | À fournir | Code promo, compte client, adresse, statut et téléphone — noms/types réels à confirmer | Bloqué par contrat manquant |

Les routes `/api/*` répertoriées dans le README sont les endpoints **internes** Next.js de cet outil; elles ne sont pas les endpoints backoffice.

## Fichiers de l’adaptateur

- `lib/backoffice/client.ts` : opérations de lecture et bascule mock/live.
- `lib/backoffice/mappers.ts` : validation Zod générique de la réponse avant d’ajouter des mappers fondés sur la documentation.
- `lib/backoffice/types.ts` : erreurs de configuration/contrat manquant.
- `lib/backoffice/mock.ts` : données fictives isolées.
- `lib/types.ts` : modèle interne consommé par l’interface; il ne constitue pas le contrat externe.

À réception de la documentation, ajouter une validation Zod explicite de chaque réponse réelle et les conversions dans `lib/backoffice/mappers.ts`. Ne pas modifier les composants pour refléter la forme brute de l’API.

## Données Redash utilisées par le tableau de bord actuel

Le flux « Vue d’ensemble », « Magasins », « Créneaux », « Commandes » et « Alertes » réutilise le résultat CSV Redash déjà consommé dans `lib/backoffice/redash.ts`. Ce n’est pas un endpoint backoffice documenté. Le mapping existant est :

| Colonne Redash | Champ interne | Utilisation |
| --- | --- | --- |
| `Order Date` | `orderDate`, `orderTimestamp` | Date de commande et heure du graphique (affichée au fuseau `Africa/Casablanca`) |
| `Order Number` | `orderNumber` | Identifiant et ouverture du panneau de détail |
| `Customer id` | `customerId` | Identifiant client disponible et affichable dans le panneau de détail |
| `Store` | `store` | Regroupement et filtres par magasin |
| `Status` | `status` | Répartition des statuts et règles d’alerte |
| `Initial Amount` | `initialAmount` | Valeur initiale et panier moyen |
| `Total Amount Paid` | `totalPaid` | Montant encaissé |
| `Day Of Delivery` | `deliveryDay` | Date de livraison |
| `Debut De Creneau`, `Fin De Creneau` | `deliveryStart`, `deliveryEnd` | Affectation aux six créneaux configurés |
| `Number Of Products` | `productCount` | Nombre d’articles uniquement |
| `Delivery Type` | `deliveryType` | Type de livraison affiché |
| `Organization` | `organization` | Métadonnée optionnelle |
| `Cancel_reason` | `cancelReason` | Motif d’annulation lorsqu’il est fourni |
| `Date d'acceptation prep`, `Order Preparation End` | valeurs brutes Redash | Durée moyenne de préparation par magasin/créneau |
| `Date d'assignation`, `Date de cloture` | valeurs brutes Redash | Durée moyenne de livraison par magasin/créneau |

Le flux overview ne fournit pas les noms d’articles, l’adresse, les coordonnées client, le code promo ni les coordonnées de contact; son panneau indique explicitement ces limites. Les formats de magasins utilisés uniquement pour filtrer/étiqueter l’interface sont des exemples illustratifs, à remplacer dès que la source magasins fournit un champ fiable. Les vues calculent des agrégations côté client à partir de `/api/overview` et `/api/capacity`, sans modifier le contrat Redash ou backoffice.

## Informations à transmettre pour débloquer le mode réel

1. URL de base, méthode d’authentification et règles de pagination/limite de débit.
2. Exemples JSON authentiques de magasins, créneaux, commandes et recherches par code promo.
3. Sémantique des statuts, fuseau horaire et devises.
4. Coordonnées de magasins et format des zones (polygone, rayon ou autre) si disponibles.
5. Identifiant client stable et disponibilité des champs nécessaires aux signalements (adresse, téléphone, e-mail, appareil si autorisé).

Aucune donnée personnelle réelle n’est incluse dans les fixtures. Les signalements promo sont des indices et doivent rester soumis à une vérification humaine.
