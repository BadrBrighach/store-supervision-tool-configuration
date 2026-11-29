# Carrefour Hyper Ops — Maroc

Outil interne responsive pour superviser les magasins et créneaux, vérifier une adresse de livraison, retrouver une commande et examiner les usages répétés d’un code promo.

## État de l’intégration

L’API backoffice et ses exemples JSON n’ont pas encore été fournis. Le dépôt ne devine donc ni ses endpoints, ni les noms/types de champs : `lib/backoffice/client.ts` garde les opérations derrière une frontière unique et retourne des données synthétiques en mode démo. Le mode démo est actif par défaut en développement et se contrôle avec `USE_MOCK=true`; en production, ne l’activer que pour une démonstration. Si `USE_MOCK=false`, les appels backoffice renvoient une erreur explicite tant que le contrat n’est pas ajouté.

Les jeux synthétiques sont exclusivement dans `lib/backoffice/mock.ts` et portent des identifiants `DEMO-*` / adresses `example.test`. Les magasins ont un répertoire local de coordonnées utilisé pour afficher les points et fournir un résultat de zone indicatif lorsque le backoffice n’est pas configuré. Les statuts, créneaux, commandes et coordonnées de couverture ne remplacent pas une validation opérationnelle du backoffice; les résultats locaux sont signalés comme indicatifs.

## Fonctionnalités

- Vue magasins avec 13 fiches de démonstration, six créneaux fixes, statuts, capacité/réservations, indicateurs et occupation par créneau.
- Recherche de commandes par numéro, e-mail ou téléphone; fiche de commande détaillée en mode démo.
- Détection d’adresses partagées par plusieurs comptes ayant le même code promo. Les résultats sont des signalements à examiner, pas une décision de fraude.
- Carte Google Maps, autocomplétion Places limitée au Maroc, saisie de coordonnées/liens Maps, géocodage serveur, géolocalisation et sélection sur la carte.
- Calcul d’itinéraire Google Routes côté serveur avec cache mémoire de 15 minutes. La vérification de zone préfère un polygone backoffice s’il est fourni; sinon elle présélectionne les magasins à 21 km à vol d’oiseau puis applique le seuil demandé par la route ou le cercle.
- Authentification e-mail/mot de passe via Better Auth et Neon. Les préférences sont enregistrées par utilisateur; toutes les routes opérationnelles valident la session côté serveur.

## Installation et lancement local

1. Connecter Neon au projet et fournir `DATABASE_URL` et `BETTER_AUTH_SECRET` dans l’environnement. Le schéma Neon utilisé comprend `user`, `session`, `account`, `verification` et `ops_preferences`.
2. Copier `.env.example` vers `.env.local` et renseigner les valeurs requises. Garder `GOOGLE_MAPS_SERVER_KEY`, `BACKOFFICE_TOKEN`, la connexion Neon et `BETTER_AUTH_SECRET` exclusivement côté serveur.
3. Restreindre la clé navigateur par les référents HTTP de l’application et aux APIs Maps JavaScript/Places nécessaires. Restreindre la clé serveur à Geocoding/Routes et, si possible, aux IPs d’exécution.
4. Définir `OPS_ALLOWED_EMAIL_DOMAINS` avec les domaines exacts de l’équipe, séparés par des virgules. Tant que cette liste est vide, l’inscription est désactivée; les domaines ne sont jamais devinés.
5. Installer et lancer :

```bash
pnpm install
pnpm dev
```

6. Lancer les tests :

```bash
pnpm test
```

Le déploiement cible Next.js/Vercel. Configurer les mêmes variables côté serveur. Les clés du navigateur sont publiques par nature; elles doivent donc être limitées par référent et par API, et les appels Geocoding/Routes utilisent exclusivement la clé serveur.

## Variables d’environnement

| Variable | Utilisation |
| --- | --- |
| `DATABASE_URL` | PostgreSQL Neon pour Better Auth et préférences |
| `BETTER_AUTH_SECRET` | Signature des sessions Better Auth |
| `OPS_ALLOWED_EMAIL_DOMAINS` | Domaines autorisés à créer un compte; vide = inscription fermée |
| `USE_MOCK` | `true` utilise les fixtures; `false` désactive le mode démo |
| `BACKOFFICE_URL` | URL de base backoffice; aucune requête réelle avant réception de sa documentation |
| `BACKOFFICE_TOKEN` | Jeton backoffice, serveur uniquement |
| `GOOGLE_MAPS_BROWSER_KEY` | Carte et Places dans le navigateur, clé restreinte par référent |
| `GOOGLE_MAPS_SERVER_KEY` | Geocoding et Routes, jamais renvoyée au navigateur |

## API interne Next.js

Le dashboard et ses mutations sont réservés aux utilisateurs Better Auth. En développement sans session, certaines routes de lecture ne renvoient que des fixtures fictives; elles n’exposent pas les données réelles. Le tableau décrit des routes internes à l’application et non l’API du backoffice.

| Méthode | Route | Usage |
| --- | --- | --- |
| `GET` | `/api/stores` | Liste de magasins via l’adaptateur |
| `GET` | `/api/stores/:id/slots` | Créneaux d’un magasin |
| `GET` | `/api/overview?date=AAAA-MM-JJ` | Indicateurs, comparaison J−7, alertes, timings et commandes Redash pour la journée |
| `GET`, `PUT` | `/api/capacity?date=AAAA-MM-JJ` / `/api/capacity` | Lecture des réservations/capacités et sauvegarde des capacités par utilisateur |
| `GET` | `/api/overview/export?date=AAAA-MM-JJ` | Export CSV de la journée |
| `GET` | `/api/orders/:numero` | Détail d’une commande via l’adaptateur |
| `GET` | `/api/orders?q=...&period=recent|history` | Recherche de commandes |
| `GET` | `/api/promotions` | Agrégation des usages répétés du code surveillé |
| `POST` | `/api/zone-check` | Évaluation de la couverture à partir des coordonnées/polygones disponibles |
| `POST` | `/api/maps/geocode` | Géocodage serveur d’une adresse marocaine |
| `POST` | `/api/maps/route` | Calcul de distance, durée et polyligne côté serveur |
| `GET`, `PUT` | `/api/preferences` | Lire/enregistrer les préférences de l’utilisateur courant |

## Documentation backoffice et mapping

Voir [`docs/BACKOFFICE_MAPPING.md`](docs/BACKOFFICE_MAPPING.md). Aucun endpoint ou champ externe n’est actuellement utilisé parce que la documentation et les exemples JSON ne sont pas disponibles. Les schémas Zod de réponse doivent être ajoutés dans `lib/backoffice/mappers.ts` après réception des vraies réponses, puis seul `lib/backoffice/` doit changer.

## Coûts Google Maps et risques

Surveiller les unités facturables Maps JavaScript, Places Autocomplete/Place Details, Geocoding et Routes Compute Routes dans la console Google Cloud. Les prix et crédits évoluent : consulter la [grille de prix Google Maps Platform](https://developers.google.com/maps/billing-and-pricing/pricing) plutôt que de figer un tarif dans l’application. Activer la facturation, définir des budgets/alertes et des quotas par API. L’autocomplétion, les géocodages et les calculs d’itinéraire peuvent générer des coûts par session/requête; le code ne calcule les routes que pour les magasins candidats à 21 km à vol d’oiseau et met les résultats en cache 15 minutes par instance.

Risques à suivre : quota/budget atteint, clés sans restriction, latences ou pannes de Google/backoffice, réponses externes incompatibles, cache mémoire non partagé entre instances, doublons d’adresses approchés qui nécessitent une validation humaine, et absence de coordonnées/polygones qui empêche une conclusion réelle sur la zone. Les appels Google ont un timeout de 8 secondes et une seule tentative de reprise. Ne jamais présenter les résultats démo comme réels.
