# TRANSFORMATION 360

Plateforme de suivi du programme TRANSFORMATION 360 : fiche d'objectifs du jour, planification et bilans (semaine, mois), reporting financier, Challenge Épargne 2027 et espace d'administration.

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
src/app/(app)           les 5 onglets du participant
src/app/admin           espace d'administration
src/app/api             export CSV, cron des rappels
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
2. Exécuter dans l'ordre tous les fichiers de `supabase/migrations`, de `0001_schema.sql` à `0007_admin_email_otp.sql` (ou utiliser `pnpm db:reset` en local).
3. **Authentication > Providers > Email** : laisser « Confirm email » **activé** (l'inscription par code passe par le serveur, qui confirme lui-même l'adresse ; cette option bloque les inscriptions directes sur l'API). Activer la protection contre les mots de passe compromis si l'offre le permet.
4. **Authentication > Providers > Google** : renseigner l'identifiant et le secret OAuth créés dans Google Cloud Console. URI de redirection à déclarer chez Google : `https://<projet>.supabase.co/auth/v1/callback`.
5. **Authentication > URL Configuration** : Site URL = `https://<domaine>` ; Redirect URLs = `https://<domaine>/auth/callback`. Pour tester Google sur une Preview Vercel, ajoute aussi son URL exacte suivie de `/auth/callback` et configure `NEXT_PUBLIC_SITE_URL` pour cet environnement. Garde une URL précise en production.
6. **Authentication > SMTP Settings** : SMTP Brevo (`smtp-relay.brevo.com`, port 587, identifiants SMTP Brevo).
7. **Authentication > Email Templates > Reset Password** : coller le contenu de [supabase/email-templates/recovery.html](./supabase/email-templates/recovery.html). Le modèle doit conserver `{{ .Token }}` pour afficher le code à 6 chiffres (et non un lien).
8. **Rappels** : activer les extensions `pg_cron` et `pg_net`, puis exécuter le bloc commenté à la fin de `0004_seed.sql` en remplaçant `<DOMAINE>` et `<CRON_SECRET>`.

### 2. Brevo

Valider le domaine d'envoi (SPF, DKIM, DMARC dans Cloudflare), créer une clé API, renseigner `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`.

### 3. Notifications push

```bash
npx web-push generate-vapid-keys
```

Reporter les deux clés dans `NEXT_PUBLIC_VAPID_PUBLIC_KEY` et `VAPID_PRIVATE_KEY`.

### 4. Vercel

Importer le dépôt, puis renseigner toutes les variables de `.env.example` dans **Settings > Environment Variables**. `NEXT_PUBLIC_SITE_URL` doit valoir l'adresse publique exacte (`https://<domaine>`). Cette adresse sert aussi aux URL canoniques et au sitemap.

La page d'accueil fournit les métadonnées Open Graph et Twitter, avec une image de partage générée automatiquement. Le sitemap ne référence que l'accueil et la politique de confidentialité ; les espaces de compte et d'administration ne sont pas destinés à l'indexation.

L’accès à l’administration exige un mot de passe puis un code à usage unique envoyé par Brevo. Les variables `BREVO_API_KEY` et `BREVO_SENDER_EMAIL` doivent donc être configurées, et la migration `0007_admin_email_otp.sql` doit être appliquée en production.

### 5. Cloudflare

1. DNS : `CNAME` du domaine vers Vercel, proxy activé (nuage orange) ; SSL/TLS en mode **Full (strict)**.
2. **Turnstile** : créer un widget pour le domaine, renseigner `NEXT_PUBLIC_TURNSTILE_SITE_KEY` et `TURNSTILE_SECRET_KEY`.
3. **Verrou d'origine** : Rules > Transform Rules > Modify Request Header : ajouter `x-origin-secret` avec une valeur aléatoire, la même que `ORIGIN_SECRET` dans Vercel. Toute requête qui n'arrive pas par Cloudflare est alors refusée.
4. **WAF** : activer les règles managées, et ajouter une règle de limitation de débit sur `/connexion`, `/inscription` et `/mot-de-passe-oublie` (par exemple 20 requêtes par minute et par IP).
5. Laisser le cache désactivé sur les pages HTML (elles sont toutes dynamiques et propres à chaque utilisateur).

### 6. Premier super-administrateur

```bash
pnpm admin:create -- --email=toi@domaine.com --prenom=Prénom --nom=Nom --whatsapp=+2376XXXXXXXX
```

Le script utilise `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` de `.env.local`. Les administrateurs suivants s'invitent depuis **Administration > Équipe**.

## Règles métier clés

- Fuseau de référence : Africa/Douala (UTC+1). Montants en francs CFA, entiers.
- Semaine 1 = 1er au 7 janvier 2027 ; semaine 52 = 24 au 31 décembre.
- Fiche du jour : 1 à 5 objectifs, modifiable pendant 7 jours.
- Challenge : montant attendu = base × rang de l'échéance ; un changement de niveau par mois.
- Classement : moyenne de la régularité des fiches et de la régularité de l'épargne ; initiales pour qui le demande.

## Ce qui reste à brancher

- **WhatsApp** : le canal existe dans le modèle de données, l'envoi n'est pas branché (prévu « plus tard » au cahier des charges). Les rappels partent en notification push.
- Aucun service réel n'a été connecté pendant le développement : les parcours connectés ont été vérifiés contre un faux serveur Supabase local. Un passage complet en préproduction (inscription par code, Google, mot de passe oublié, push, export) est à faire avant l'ouverture.
