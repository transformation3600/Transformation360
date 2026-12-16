# TRANSFORMATION 360

Plateforme de suivi du programme TRANSFORMATION 360 : fiche d'objectifs du jour, planification et bilans (semaine, mois), reporting financier, Challenge Épargne 2027, bibliothèque de livres PDF et espace d'administration.

- **Next.js 16** (App Router, Server Actions, `src/proxy.ts`), React 19, Tailwind CSS 4, TypeScript
- **Supabase** : PostgreSQL + Auth (e-mail / mot de passe, Google)
- **Brevo** : e-mails transactionnels
- **Vercel** : hébergement — **Cloudflare** : DNS, WAF, Turnstile
- Application installable (PWA), notifications push, saisie hors ligne mise en file d'attente

L'audit de sécurité est dans [docs/AUDIT-SECURITE.md](docs/AUDIT-SECURITE.md).

## Démarrer en local

```bash
pnpm install
cp .env.example .env.local   # puis renseigner les valeurs
pnpm dev
```

| Commande | Rôle |
| --- | --- |
| `pnpm dev` | serveur de développement |
| `pnpm build` | build de production |
| `pnpm typecheck` | vérification TypeScript |
| `pnpm lint` | ESLint |
| `pnpm test:db` | Vérifications des migrations, des règles métier et de la RLS (PGlite, sans connexion) |
| `pnpm admin:create` | crée le premier super-administrateur |

## Architecture

```
src/proxy.ts            session, redirections par rôle, CSP avec nonce, verrou d'origine
src/lib/dal.ts          requireParticipant / requireAdmin / requireSuperAdmin
src/lib/actions/        Server Actions (auth, participant, admin)
src/lib/data.ts         lectures côté participant
src/lib/admin-data.ts   lectures côté équipe
src/app/(auth)          connexion, inscription, mot de passe oublié, activation
src/app/(app)           espace participant, dont la bibliothèque de livres
src/app/admin           espace d'administration
src/app/api             export CSV, cron des rappels, téléchargements R2
supabase/migrations     schéma, fonctions, sécurité, données de départ
```

### Contrôle d'accès : trois barrières indépendantes

1. **Proxy** : rafraîchit la session et redirige selon l'état de connexion.
2. **Couche d'accès aux données** : chaque page, layout et action appelle `requireParticipant()`, `requireAdmin()` ou `requireSuperAdmin()`, qui relisent le rôle et le statut en base.
3. **PostgreSQL** : RLS sur toutes les tables, privilèges retirés par défaut puis accordés colonne par colonne, écritures sensibles uniquement via des fonctions `SECURITY DEFINER`.

Le navigateur ne parle jamais à Supabase : aucune clé n'est exposée (pas de variable `NEXT_PUBLIC_SUPABASE_*`), les cookies de session sont `HttpOnly`.

Rôles : `participant`, `admin`, `super_admin`. Les leçons, ressentis et le détail du reporting financier restent invisibles de l'équipe, y compris en base (aucune politique RLS ne les lui ouvre).

## Mise en production

### 1. Supabase

1. Créer le projet (région proche des utilisateurs, par exemple `eu-west`).
2. Exécuter dans l'ordre tous les fichiers de `supabase/migrations`, de `0001_schema.sql` à `0011_book_covers.sql` (ou utiliser `pnpm db:reset` en local).
3. **Authentication > Providers > Email** : laisser « Confirm email » **activé** (l'inscription par code passe par le serveur, qui confirme lui-même l'adresse ; cette option bloque les inscriptions directes sur l'API). Activer la protection contre les mots de passe compromis si l'offre le permet.
4. **Authentication > Providers > Google** : renseigner l'identifiant et le secret OAuth créés dans Google Cloud Console. URI de redirection à déclarer chez Google : `https://<projet>.supabase.co/auth/v1/callback`.
5. **Authentication > URL Configuration** : Site URL = `https://<domaine>` ; Redirect URLs = `https://<domaine>/auth/callback` et `https://360team.plateforme-transformation360.com/auth/admin-magic`. Pour tester Google sur une Preview Vercel, ajoute son URL exacte suivie de `/auth/callback` ; configure aussi `ADMIN_SITE_URL` pour le sous-domaine admin de l’environnement. Garde des URL précises en production.
6. **Authentication > SMTP Settings** : SMTP Brevo (`smtp-relay.brevo.com`, port 587, identifiants SMTP Brevo). L’envoi des liens magiques en dépend ; utiliser les identifiants SMTP, pas la clé API Brevo.
7. **Authentication > Email Templates** : coller le contenu du fichier correspondant à chaque modèle :
   - **Confirm signup** : [confirmation.html](./supabase/email-templates/confirmation.html)
   - **Invite user** : [invite.html](./supabase/email-templates/invite.html)
   - **Magic link** : [magic-link.html](./supabase/email-templates/magic-link.html)
   - **Change email address** : [email-change.html](./supabase/email-templates/email-change.html)
   - **Reset password** : [recovery.html](./supabase/email-templates/recovery.html)
   - **Reauthentication** : [reauthentication.html](./supabase/email-templates/reauthentication.html)

   Sujets conseillés : « Confirme ton adresse e-mail », « Invitation à TRANSFORMATION 360 », « Ton lien de connexion », « Confirme ta nouvelle adresse e-mail », « Code pour réinitialiser ton mot de passe », « Code de vérification ». Le modèle **Magic link** utilise `{{ .TokenHash }}` via `{{ .RedirectTo }}` pour fonctionner avec PKCE et les liens ouverts sur un autre appareil. Les autres modèles avec un bouton utilisent `{{ .ConfirmationURL }}` ; ceux avec un code affichent `{{ .Token }}`.
8. **Authentification e-mail** : régler l’expiration des liens OTP à **600 secondes** (10 minutes) dans les paramètres Auth e-mail.
9. **Rappels** : activer les extensions `pg_cron` et `pg_net`, puis exécuter le bloc commenté à la fin de `0004_seed.sql` en remplaçant `<DOMAINE>` et `<CRON_SECRET>`.

### 2. Brevo

Valider le domaine d'envoi (SPF, DKIM, DMARC dans Cloudflare), créer une clé API, renseigner `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`.

### 3. Notifications push

```bash
npx web-push generate-vapid-keys
```

Reporter les deux clés dans `NEXT_PUBLIC_VAPID_PUBLIC_KEY` et `VAPID_PRIVATE_KEY`.

### 4. Vercel

Importer le dépôt, puis renseigner toutes les variables de `.env.example` dans **Settings > Environment Variables**. `NEXT_PUBLIC_SITE_URL` doit valoir l'adresse publique exacte (`https://<domaine>`), et `ADMIN_SITE_URL` doit être `https://360team.plateforme-transformation360.com`. Ajouter ces deux domaines au même projet Vercel. L'adresse publique sert aux URL canoniques et au sitemap.

La page d'accueil fournit les métadonnées Open Graph et Twitter, avec une image de partage générée automatiquement. Le sitemap ne référence que l'accueil et la politique de confidentialité ; les espaces de compte et d'administration ne sont pas destinés à l'indexation.

L’administration est servie uniquement sur `ADMIN_SITE_URL` ; les routes `/admin`, `/connexion/admin` et `/api/admin` sur le domaine public sont redirigées vers ce sous-domaine. En production, ces routes renvoient 404 tant que `ADMIN_SITE_URL` n’est pas configuré. Aucun lien d’accès admin n’est affiché sur la connexion publique ; les cookies de session restent propres à chaque hôte et ne sont pas partagés entre le site et le sous-domaine admin. L’accès administrateur se fait uniquement par lien magique e-mail, réservé aux comptes actifs `admin` et `super_admin`. Le lien Supabase est à usage unique et doit expirer après 600 secondes ; la session d’administration est ensuite limitée à 12 heures et liée au `session_id` Supabase, y compris dans les contrôles RLS. Les demandes sont limitées par IP et adresse e-mail ; Turnstile est demandé après activité répétée. Appliquer `0008_admin_magic_link.sql` en production avant de déployer le parcours. La livraison nécessite un SMTP Supabase fonctionnel.

### 5. Cloudflare

1. DNS : ajouter les `CNAME` du domaine public et de `360team.plateforme-transformation360.com` vers Vercel, proxy activé (nuage orange), puis déclarer les deux domaines dans le projet Vercel ; SSL/TLS en mode **Full (strict)**.
2. **R2 — bibliothèque de livres** : créer un bucket privé, puis une clé API R2 avec les droits de lecture/écriture sur ce bucket. Renseigner `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` et `R2_BUCKET_NAME` dans Vercel et `.env.local`. Dans les paramètres CORS du bucket, autoriser l'origine exacte du site (et `http://localhost:3000` en développement), la méthode `PUT` et l'en-tête `Content-Type`. Les PDF sont stockés sous `books/<UUID>.pdf` ; la première page est générée en couverture JPEG sous `books/<UUID>-cover.jpg`. L'envoi utilise des URL pré-signées valables 5 minutes ; les PDF sont limités à 50 Mo et leurs signatures sont vérifiées côté serveur. La lecture en ligne passe par une route authentifiée qui transmet le PDF par plages depuis R2 ; les couvertures sont également servies par une route authentifiée. Les couvertures des livres déjà présents se génèrent depuis **Administration > Livres**. Aucune URL R2 n'est exposée au navigateur. Ne pas rendre le bucket public.
3. **Turnstile** : créer un widget pour le domaine, renseigner `NEXT_PUBLIC_TURNSTILE_SITE_KEY` et `TURNSTILE_SECRET_KEY`.
4. **Verrou d'origine** : Rules > Transform Rules > Modify Request Header : ajouter `x-origin-secret` avec une valeur aléatoire, la même que `ORIGIN_SECRET` dans Vercel. Toute requête qui n'arrive pas par Cloudflare est alors refusée.
5. **WAF** : activer les règles managées et limiter les requêtes de connexion sur le domaine public (`/connexion`, `/inscription`, `/mot-de-passe-oublie`) et sur `360team.plateforme-transformation360.com` (`/connexion/admin`, `/auth/admin-magic`), par exemple à 20 requêtes par minute et par IP.
6. Laisser le cache désactivé sur les pages HTML (elles sont toutes dynamiques et propres à chaque utilisateur).

### 6. Premier super-administrateur

```bash
pnpm admin:create -- --email=toi@domaine.com --prenom=Prénom --nom=Nom --whatsapp=+2376XXXXXXXX
```

Le script utilise `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` de `.env.local`. Les administrateurs suivants s'invitent depuis **Administration > Équipe**.

## Règles métier clés

- Fuseau de référence : Africa/Douala (UTC+1). Montants en francs CFA, entiers.
- Semaine 1 = 1er au 7 janvier 2027 ; semaine 52 = 24 au 31 décembre.
- Fiche du jour : 1 à 5 objectifs, modifiable pendant 7 jours.
- Challenge : montant attendu = base × rang de l'échéance pour les niveaux fixes ; le niveau quotidien « Libre » n'impose aucun montant et compte chaque dépôt positif dans la régularité. Un changement de niveau par mois.
- Classement : moyenne de la régularité des fiches et de la régularité de l'épargne ; initiales pour qui le demande.

## Ce qui reste à brancher

- **WhatsApp** : le canal existe dans le modèle de données, l'envoi n'est pas branché (prévu « plus tard » au cahier des charges). Les rappels partent en notification push.
- Aucun service réel n'a été connecté pendant le développement : les parcours connectés ont été vérifiés contre un faux serveur Supabase local. Un passage complet en préproduction (inscription par code, Google, mot de passe oublié, push, export) est à faire avant l'ouverture.
