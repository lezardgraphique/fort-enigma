# Sécurité — Fort Énigma

## Signaler une faille

Ouvrez un signalement privé via l'onglet **Security → Report a vulnerability** du dépôt GitHub (ne publiez pas le détail dans une issue publique). Réponse visée sous 7 jours.

## Mesures en place

**Navigateur (index.html)**
- Politique de sécurité du contenu (CSP) stricte : aucune ressource externe sauf les API météo listées ; `object-src`, `frame-src`, `form-action`, `base-uri` fermés ; `upgrade-insecure-requests`.
- Toutes les saisies (noms de joueurs et d'équipes, ville, messages au Gardien) sont neutralisées avant affichage ; les réponses des API tierces (météo, géolocalisation) sont échappées.
- Les données relues depuis le stockage local passent par `__deepSanitize` ; les sauvegardes corrompues sont réparées au démarrage.
- Aucun `eval`, aucun `new Function`, aucun code construit à partir de données (les boutons de propositions utilisent des attributs de données).
- La « Salle des machines » (outils de test qui permettent de tricher) n'est accessible qu'avec `?machines=1` dans l'adresse.

**Serveur (netlify/functions/*.mjs)**
- Aucune API d'IA ni clé de modèle : le Gardien répond dans le jeu, avec sa mémoire du Fort (vérifié à chaque envoi par `outils/test-securite.mjs`).
- Sauvegarde partagée, rapports et état : limitation de débit Netlify, origines autorisées (site et applications), JSON obligatoire, taille bornée, aucune erreur interne renvoyée au client.

**En-têtes HTTP (netlify.toml)** : HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy` restrictive, `Cross-Origin-Opener-Policy` et `Cross-Origin-Resource-Policy` en same-origin, `frame-ancestors` limité à Netlify.

**Contrôles automatiques** : `outils/test-securite.mjs` (fonctions serveur), recherche de clé API, CodeQL, `outils/verifier.js` et `outils/reparer.py` à chaque envoi.

## Scripts intégrés

Le jeu tient en un seul fichier avec des scripts intégrés. La CSP n'autorise **pas** `'unsafe-inline'` pour les scripts : chaque script en ligne est signé par son empreinte SHA-256 (`python3 outils/csp.py`, vérifié par `--verifier`), dans la balise meta comme dans l'en-tête Netlify. Seuls les styles en ligne restent autorisés.

## Limite connue

`frame-ancestors` autorise aussi `*.netlify.app` et `*.netlify.com` pour l'aperçu intégré de Netlify : un autre site hébergé chez Netlify pourrait donc afficher le jeu dans un cadre. Le jeu ne contient ni compte ni paiement, le risque reste faible.
