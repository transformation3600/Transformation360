# Audit de sécurité — TRANSFORMATION 360

Revue du code et de la base réalisée en fin de développement (décembre 2026). Elle porte sur le dépôt ; elle ne remplace pas un test d'intrusion sur l'environnement de production une fois Supabase, Vercel et Cloudflare configurés.

## Modèle de menace

| Acteur | Ce qu'il cherche | Barrière principale |
| --- | --- | --- |
| Visiteur anonyme, robot | créer des comptes, deviner des codes ou des mots de passe | Turnstile, limitation de débit, codes à places limitées |
| Participant | lire ou modifier les données d'un autre, s'attribuer un rôle | RLS, privilèges par colonne, fonctions `SECURITY DEFINER` |
| Administrateur curieux | lire leçons, ressentis, détail financier | aucune politique RLS ne les lui ouvre |
| Attaquant réseau | contourner Cloudflare, voler une session | verrou d'origine, cookies `HttpOnly` `Secure` `SameSite=Lax`, HSTS |

## Vulnérabilités trouvées et corrigées

| # | Gravité | Constat | Correction |
| --- | --- | --- | --- |
| 1 | Élevée | `securePreexistingAccount` était exportée depuis un fichier `"use server"` : elle devenait une action appelable par n'importe qui | déplacée dans `src/lib/account-security.ts`, marqué `server-only` |
| 2 | Élevée | Prise de contrôle anticipée : un compte créé par mot de passe avec l'adresse d'autrui pouvait être rejoint par la vraie personne via Google | colonne `email_verified` ; au retour Google, mot de passe réinitialisé et autres sessions révoquées si le compte n'était pas vérifié |
| 3 | Élevée | Le site restait joignable directement sur l'adresse Vercel, hors WAF | verrou d'origine : en-tête `x-origin-secret` exigé par le proxy quand `ORIGIN_SECRET` est défini |
| 4 | Moyenne | Adresse IP du client lue dans un en-tête falsifiable, ce qui permettait d'échapper à la limitation de débit | `cf-connecting-ip` n'est cru que si la requête vient de Cloudflare, sinon l'adresse fournie par la plateforme |
| 5 | Moyenne | SSRF possible via l'adresse d'abonnement push, choisie par le client | liste blanche des hôtes des services push (Google, Mozilla, Apple, Microsoft), HTTPS obligatoire |
| 6 | Moyenne | Pages privées pré-rendues en statique quand les variables Supabase manquaient au build | rendu dynamique forcé (`connection()` dans la couche d'accès, `force-dynamic` sur le layout racine) |
| 7 | Moyenne | Injection de formules dans l'export CSV (cellules commençant par `=`, `+`, `-`, `@`) | préfixe apostrophe et échappement systématique |
| 8 | Moyenne | Redirection ouverte via le paramètre `next` | `safeNext` : chemins internes uniquement |
| 9 | Faible | La seconde étape du mot de passe oublié se retrouvait bloquée par le proxy une fois la session ouverte | vérification du code et changement de mot de passe dans une seule action |

## Mesures en place

**Authentification et sessions**
- Aucun client Supabase dans le navigateur ; clés uniquement côté serveur ; cookies de session `HttpOnly`.
- Connexion Google en PKCE, échange du code côté serveur.
- Turnstile vérifié côté serveur sur inscription, connexion et mot de passe oublié.
- Limitation de débit en base (IP hachée) sur ces mêmes actions et sur la vérification des codes d'accès.
- Messages d'erreur de connexion identiques que le compte existe ou non.

**Autorisation**
- Trois barrières : proxy, couche d'accès (`require*`), RLS.
- `revoke all` puis accords explicites ; rôle, statut, e-mail et code d'accès jamais modifiables par le client.
- Fonctions `SECURITY DEFINER` avec `search_path = ''` ; fonctions d'inscription réservées au rôle de service.
- Un compte suspendu perd l'accès à ses données au niveau de la base, pas seulement de l'interface.
- 63 vérifications automatisées (`pnpm test:db`), dont l'isolement entre participants et la confidentialité vis-à-vis des administrateurs.

**Navigateur**
- CSP avec nonce par requête et `strict-dynamic`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`.
- HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`.
- Server Actions : vérification d'origine native de Next.js, taille de corps limitée, toutes les entrées validées par zod.

**Traçabilité**
- Journal d'audit en lecture seule pour l'équipe (suspension, suppression, codes, rôles), écrit par le serveur uniquement.
- Point d'entrée cron protégé par un secret comparé en temps constant.

## Risques résiduels

| Risque | Pourquoi il subsiste | Recommandation |
| --- | --- | --- |
| Adresse e-mail non vérifiée à l'inscription | le cahier des charges demande une activation immédiate | atténué par le correctif n° 2 ; envisager une vérification différée |
| Énumération de comptes à l'inscription (« adresse déjà utilisée ») | exigence d'unicité visible par l'utilisateur | Turnstile + limitation de débit ; règle WAF Cloudflare |
| Mot de passe de 6 caractères minimum | cahier des charges | activer la protection Supabase contre les mots de passe compromis ; passer à 8 dès que possible |
| `style-src 'unsafe-inline'` | styles en ligne de React et de Next.js | acceptable : les scripts restent sous nonce |
| La limitation de débit laisse passer si la base est injoignable | éviter de bloquer tous les utilisateurs sur une panne | la règle WAF Cloudflare sert de seconde ligne |
| File d'attente hors ligne conservée après déconnexion | stockage local du navigateur | la vider à la déconnexion ; à ne pas utiliser sur un appareil partagé en attendant |
| L'API d'authentification Supabase reste publique | propre à Supabase | garder « Confirm email » activé ; ne jamais exposer la clé de service |
| Dépendances | évoluent | `pnpm audit` à chaque livraison, Dependabot sur le dépôt |

## Liste de contrôle avant ouverture

- [ ] Les quatre migrations exécutées, `pnpm test:db` vert
- [ ] « Confirm email » activé, protection des mots de passe compromis activée
- [ ] Redirect URLs Supabase limitées au domaine de production
- [ ] `ORIGIN_SECRET` défini dans Vercel et règle Transform Cloudflare active ; l'adresse `*.vercel.app` répond 403
- [ ] SSL Cloudflare en Full (strict), règles WAF managées et limitation de débit actives
- [ ] Turnstile en production (clés du domaine réel)
- [ ] `CRON_SECRET`, `ORIGIN_SECRET` et clés VAPID générés aléatoirement, jamais commités
- [ ] SPF, DKIM, DMARC du domaine d'envoi valides dans Brevo
- [ ] Sauvegardes Supabase activées (PITR si l'offre le permet)
- [ ] Parcours complet rejoué en préproduction avec deux comptes participants et un compte admin
