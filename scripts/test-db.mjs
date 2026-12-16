// Vérifie les migrations et les règles de sécurité dans un Postgres embarqué
// (PGlite), sans avoir besoin d'un projet Supabase. Usage : pnpm test:db
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "supabase", "migrations");
const db = new PGlite();

let passed = 0;
let failed = 0;
const ok = (name) => { passed++; console.log(`  ✓ ${name}`); };
const ko = (name, detail) => { failed++; console.log(`  ✗ ${name}${detail ? " — " + detail : ""}`); };
const check = (name, cond, detail) => (cond ? ok(name) : ko(name, detail));

async function as(userId, fn, sessionId = userId ? `test-session-${userId}` : "") {
  const claims = JSON.stringify(userId ? { sub: userId, session_id: sessionId } : {});
  await db.exec(`reset role;
    select set_config('request.jwt.claim.sub', '${userId ?? ""}', false);
    select set_config('request.jwt.claims', '${claims}', false);
    set role ${userId ? "authenticated" : "anon"};`);
  try { return await fn(); } finally { await db.exec("reset role;"); }
}
async function fails(name, userId, sql, expected) {
  try {
    await as(userId, () => db.query(sql));
    ko(name, "aurait dû échouer");
  } catch (e) {
    check(name, !expected || String(e.message).includes(expected), `reçu : ${e.message}`);
  }
}
const rows = async (userId, sql) => (await as(userId, () => db.query(sql))).rows;

// --- Environnement Supabase minimal -----------------------------------------
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`);

console.log("Migrations");
for (const file of readdirSync(dir).sort()) {
  try { await db.exec(readFileSync(join(dir, file), "utf8")); ok(file); }
  catch (e) { ko(file, e.message); process.exit(1); }
}

// On fige « aujourd'hui » au lundi 4 janvier 2027 pour tester le challenge.
await db.exec(`create or replace function private.today_wat() returns date language sql stable as $$ select date '2027-01-04' $$;`);

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
const C = "00000000-0000-0000-0000-00000000000c";
const ADM = "00000000-0000-0000-0000-0000000000ad";
const SA = "00000000-0000-0000-0000-0000000000ae";
const REC = "00000000-0000-0000-0000-0000000000af";
const BOOK1 = "00000000-0000-0000-0000-000000000101";
const BOOK2 = "00000000-0000-0000-0000-000000000102";
await db.exec(`
  insert into auth.users values
    ('${A}','mireille@example.com', now()), ('${B}','kevin@example.com', now()),
    ('${C}','grace@example.com', now()), ('${ADM}','admin@example.com', now()),
    ('${SA}','superadmin@example.com', now()), ('${REC}','recovery@example.com', now());
  insert into public.profiles (id, email, first_name, last_name, whatsapp, role)
    values ('${ADM}','admin@example.com','Équipe','T360','+237600000000','admin'),
           ('${SA}','superadmin@example.com','Super','Admin','+237600000001','super_admin'),
           ('${REC}','recovery@example.com','Admin','Recovery','+237600000002','admin');
  select public.grant_admin_magic_session('${ADM}', 'test-session-${ADM}');
  select public.grant_admin_magic_session('${SA}', 'test-session-${SA}');
  select public.grant_admin_magic_session('${REC}', 'test-session-${REC}');
  insert into public.access_codes (code, session_name, seats) values ('T360-YDE-01','Yaoundé',2), ('T360-OFF-01','Inactif',5);
  update public.access_codes set is_active = false where code = 'T360-OFF-01';
`);

console.log("Accès administrateur par lien magique");
const adminSessionExpiry = (await db.query(`select expires_at from public.admin_magic_sessions where session_id='test-session-${ADM}'`)).rows[0].expires_at;
check("session magique d’administrateur limitée à 12 heures", new Date(adminSessionExpiry).getTime() <= Date.now() + 12 * 60 * 60 * 1000 + 5000);
check("session magique journalisée", (await db.query(`select count(*)::int n from public.audit_logs where action='security.admin_magic_link_used' and actor_id='${ADM}'`)).rows[0].n === 1);
check("mot de passe seul ne donne pas les droits admin", (
  await as(ADM, () => db.query(`select private.is_admin() as allowed`), "password-session-without-link")
).rows[0].allowed === false);
check("lien magique accorde les droits admin", (
  await rows(ADM, `select private.is_admin() as allowed`)
)[0].allowed === true);
check("session magique d’un utilisateur non-admin refusée", (
  await db.query(`select public.grant_admin_magic_session('${A}', 'participant-session') as granted`)
).rows[0].granted === false);
await db.exec(`update public.profiles set status='suspended' where id='${REC}'`);
check("suspension révoque la session magique", (
  await db.query(`select count(*)::int n from public.admin_magic_sessions where session_id='test-session-${REC}'`)
).rows[0].n === 0);
await db.exec(`update public.profiles set status='active' where id='${REC}'`);
await db.query(`select public.grant_admin_magic_session('${REC}', 'test-session-${REC}')`);
await fails("session magique inaccessible au rôle authenticated", ADM, `select * from public.admin_magic_sessions`, "permission denied");
await fails("création de session magique interdite au client", A, `select public.grant_admin_magic_session('${ADM}', 'forged-session')`, "permission denied");

console.log("Second facteur administrateur");
await db.exec(`insert into public.admin_email_otp_challenges (session_id, user_id, code_hash, expires_at)
  values ('test-admin-session','${ADM}','${"a".repeat(64)}', now() + interval '10 minutes')`);
const otpResult = (await db.query(`select public.consume_admin_email_otp(
  '${ADM}', 'test-admin-session', '${"a".repeat(64)}', now() + interval '12 hours'
) as consumed`)).rows[0];
check("code OTP valide consommé une seule fois", otpResult.consumed === true);
const otpReplay = (await db.query(`select public.consume_admin_email_otp(
  '${ADM}', 'test-admin-session', '${"a".repeat(64)}', now() + interval '12 hours'
) as consumed`)).rows[0];
check("rejeu du code OTP refusé", otpReplay.consumed === false);
check("validation OTP journalisée", (await db.query(`select count(*)::int n from public.audit_logs where action = 'security.admin_mfa_verified'`)).rows[0].n === 1);
await fails("challenge OTP inaccessible au participant", A, `select * from public.admin_email_otp_challenges`, "permission denied");
await fails("session MFA inaccessible au rôle authenticated", ADM, `select * from public.admin_mfa_sessions`, "permission denied");
await fails("consommation OTP interdite au client", A, `select public.consume_admin_email_otp('${ADM}','test-admin-session','${"a".repeat(64)}',now() + interval '12 hours')`, "permission denied");
await db.exec(`insert into public.admin_email_otp_challenges (session_id, user_id, code_hash, expires_at)
  values ('recovery-admin-session','${REC}','${"b".repeat(64)}', now() + interval '10 minutes');
  insert into public.admin_mfa_sessions (session_id, user_id, expires_at)
  values ('recovery-admin-session','${REC}', now() + interval '12 hours');
  select public.grant_admin_magic_session('${REC}', 'recovery-admin-session')`);
await db.query(`select public.complete_admin_email_recovery(
  '${SA}', '${REC}', 'recovery@example.com', 'restored@example.com'
)`);
check("récupération super-admin change l’adresse et révoque les sessions", (
  await db.query(`select email from public.profiles where id='${REC}'`)
).rows[0].email === "restored@example.com" && (
  await db.query(`select count(*)::int n from public.admin_mfa_sessions where user_id='${REC}'`)
).rows[0].n === 0 && (
  await db.query(`select count(*)::int n from public.admin_email_otp_challenges where user_id='${REC}'`)
).rows[0].n === 0 && (
  await db.query(`select count(*)::int n from public.admin_magic_sessions where user_id='${REC}'`)
).rows[0].n === 0);
check("récupération admin journalisée", (
  await db.query(`select count(*)::int n from public.audit_logs where action='security.admin_email_recovery' and actor_id='${SA}'`)
).rows[0].n === 1);
await fails("récupération admin interdite au client", A, `select public.complete_admin_email_recovery('${SA}','${REC}','recovery@example.com','restored@example.com')`, "permission denied");
await db.exec(`delete from auth.users where id in ('${SA}','${REC}')`);

console.log("Inscription par code");
await db.exec(`select public.register_participant('${A}','Mireille@Example.com','t360-yde-01','Mireille','Kamga','+237 6 70 10 21 30','Cameroun','Yaoundé','Université de Yaoundé II');`);
await db.exec(`update public.profiles set created_at = timestamptz '2027-01-01 08:00+01' where id = '${A}';`);
await as(B, () => db.query(`select public.activate_account('T360-YDE-01','Kevin','Essomba','+237679313642','Cameroun','Douala',null)`));
await db.exec(`update public.profiles set created_at = timestamptz '2027-01-01 08:00+01', leaderboard_public = false where id = '${B}';`);
check("deux places prises", (await db.query(`select seats_used from public.access_codes where code='T360-YDE-01'`)).rows[0].seats_used === 2);
console.log("Bibliothèque de livres");
await as(ADM, () => db.query(`insert into public.books (id, title, object_key, cover_object_key, file_size, is_published, created_by)
  values ('${BOOK1}', 'Livre publié', 'books/${BOOK1}.pdf', 'books/${BOOK1}-cover.jpg', 1024, true, '${ADM}'),
         ('${BOOK2}', 'Livre brouillon', 'books/${BOOK2}.pdf', null, 2048, false, '${ADM}')`));
check("participant actif voit uniquement les livres publiés", (
  await rows(A, `select id from public.books order by id`)
).map((book) => book.id).join(",") === BOOK1);
check("administrateur voit aussi les brouillons", (
  await rows(ADM, `select count(*)::int n from public.books`)
)[0].n === 2);
await fails("participant ne peut pas ajouter un livre", A, `insert into public.books (title, object_key, file_size, created_by)
  values ('Livre interdit', 'books/00000000-0000-0000-0000-000000000103.pdf', 100, '${A}')`, "row-level security");
await as(A, () => db.query(`update public.books set is_published = true where id = '${BOOK2}'`));
check("participant ne peut pas publier un brouillon", (
  await db.query(`select is_published from public.books where id='${BOOK2}'`)
).rows[0].is_published === false);
await as(A, () => db.query(`update public.books set cover_object_key = 'books/${BOOK2}-cover.jpg' where id = '${BOOK2}'`));
check("participant ne peut pas modifier la couverture d’un brouillon", (
  await db.query(`select cover_object_key from public.books where id='${BOOK2}'`)
).rows[0].cover_object_key === null);
await fails("clé R2 liée à l’identifiant du livre", ADM, `insert into public.books (id, title, object_key, file_size, created_by)
  values ('00000000-0000-0000-0000-000000000103', 'Clé incorrecte', 'books/${BOOK2}.pdf', 100, '${ADM}')`, "books_object_key_matches_id");
await fails("clé de couverture R2 liée à l’identifiant du livre", ADM, `insert into public.books (id, title, object_key, cover_object_key, file_size, created_by)
  values ('00000000-0000-0000-0000-000000000103', 'Couverture incorrecte', 'books/00000000-0000-0000-0000-000000000103.pdf', 'books/${BOOK2}-cover.jpg', 100, '${ADM}')`, "books_cover_object_key_matches_id");
await fails("fichier de plus de 50 Mo refusé", ADM, `insert into public.books (title, object_key, file_size, created_by)
  values ('Trop gros', 'books/00000000-0000-0000-0000-000000000104.pdf', 52428801, '${ADM}')`, "books_file_size_limit");
await fails("code complet refusé", C, `select public.activate_account('T360-YDE-01','Grâce','Ndzi','+237682384146','Cameroun',null,null)`, "CODE_FULL");
await fails("code inactif refusé", C, `select public.activate_account('T360-OFF-01','Grâce','Ndzi','+237682384146','Cameroun',null,null)`, "CODE_INACTIVE");
await fails("code inexistant refusé", C, `select public.activate_account('NOPE-0000','Grâce','Ndzi','+237682384146','Cameroun',null,null)`, "CODE_NOT_FOUND");
await fails("double inscription refusée", A, `select public.activate_account('T360-YDE-01','M','K','+237670102130','Cameroun',null,null)`, "ALREADY_REGISTERED");
check("aucun profil créé pour le refusé", (await db.query(`select count(*)::int n from public.profiles where id='${C}'`)).rows[0].n === 0);
await fails("register_participant interdit au client", A, `select public.register_participant('${C}','x@y.z','T360-YDE-01','a','b','+237600000000','c',null,null)`, "permission denied");

console.log("Fiche journalière");
const payload = JSON.stringify({
  objectives: [
    { title: "Réviser le chapitre 3", achievement: 80, actions: [{ label: "6 h 30 : relire le cours", done: true }, { label: "17 h : réciter", done: false }] },
    { title: "30 minutes de sport", achievement: 100, actions: [{ label: "Footing", done: true }] },
    { title: "Lire 10 pages", achievement: 60, actions: [] },
  ],
  lesson: "Téléphone loin = deux fois plus vite.", mood: "fier", mood_note: "Fatiguée, mais fière",
}).replace(/'/g, "''");
await as(A, () => db.query(`select public.save_daily_sheet('2027-01-04', '${payload}'::jsonb)`));
const avg = (await rows(A, `select round(avg(achievement))::int a, count(*)::int n from public.daily_objectives`))[0];
check("3 objectifs, niveau moyen 80 %", avg.n === 3 && avg.a === 80, JSON.stringify(avg));
check("fiche marquée complète", (await rows(A, `select is_complete from public.daily_sheets`))[0].is_complete === true);
const six = JSON.stringify({ objectives: Array.from({ length: 6 }, (_, i) => ({ title: "o" + i })) });
await fails("6 objectifs refusés", A, `select public.save_daily_sheet('2027-01-04', '${six}'::jsonb)`, "OBJECTIVES_COUNT");
await fails("0 objectif refusé", A, `select public.save_daily_sheet('2027-01-04', '{"objectives":[]}'::jsonb)`, "OBJECTIVES_COUNT");
await fails("fiche de plus de 7 jours verrouillée", A, `select public.save_daily_sheet('2026-12-20', '{"objectives":[{"title":"x"}]}'::jsonb)`, "SHEET_LOCKED");
await fails("écriture directe d'une fiche interdite", A, `insert into public.daily_sheets (user_id, sheet_date) values ('${A}','2027-01-03')`, "permission denied");

console.log("Reporting financier");
await as(B, () => db.query(`insert into public.transactions (tx_date, kind, label, amount) values
  ('2027-01-04','in','Parents',3000),('2027-01-04','in','Saisie',1500),('2027-01-04','in','Cadeau',500),
  ('2027-01-04','out','Transport',400),('2027-01-04','out','Repas',600),('2027-01-04','out','Internet',500),('2027-01-04','out','Photocopies',250)`));
const tot = (await rows(B, `select sum(amount) filter (where kind='in')::int i, sum(amount) filter (where kind='out')::int o from public.transactions`))[0];
check("3 entrées + 4 sorties : 5 000 / 1 750 / solde 3 250", tot.i === 5000 && tot.o === 1750 && tot.i - tot.o === 3250, JSON.stringify(tot));
await fails("montant nul refusé", B, `insert into public.transactions (tx_date, kind, label, amount) values ('2027-01-04','out','x',0)`, "check");
await fails("mouvement au nom d'un autre refusé", B, `insert into public.transactions (user_id, tx_date, kind, label, amount) values ('${A}','2027-01-04','out','x',10)`, "row-level security");

console.log("Challenge Épargne");
check("niveau quotidien Libre autorisé sans montant de base", (
  await db.query(`select public.t360_level_ok('daily', 0) as allowed`)
).rows[0].allowed === true);
const totals = (await db.query(`
  select f::text, b, (select sum(b * i)::int from generate_series(1, private.period_count(f)) i) total
  from (values ('daily'::public.challenge_frequency,25),('daily',50),('daily',100),
               ('weekly',100),('weekly',250),('weekly',500),('weekly',1000),('weekly',1500),
               ('monthly',5000),('monthly',10000),('monthly',15000),('monthly',20000)) v(f,b)`)).rows;
const expect = { "daily25": 1669875, "daily50": 3339750, "daily100": 6679500, "weekly100": 137800, "weekly250": 344500, "weekly500": 689000, "weekly1000": 1378000, "weekly1500": 2067000, "monthly5000": 390000, "monthly10000": 780000, "monthly15000": 1170000, "monthly20000": 1560000 };
check("totaux annuels des 12 niveaux fixes", totals.every((t) => expect[t.f + t.b] === t.total), JSON.stringify(totals));
const bounds = (await db.query(`select private.period_start('weekly',52)::text s, private.period_end('weekly',52)::text e, private.period_end('weekly',1)::text w1, private.period_end('monthly',2)::text feb`)).rows[0];
check("semaine 52 : 24 → 31 décembre ; semaine 1 → 7 janvier", bounds.s === "2027-12-24" && bounds.e === "2027-12-31" && bounds.w1 === "2027-01-07" && bounds.feb === "2027-02-28", JSON.stringify(bounds));
await fails("marquer sans niveau refusé", A, `select public.mark_savings('daily', 4, 'yes')`, "NO_LEVEL_FOR_PERIOD");
await db.exec(`insert into public.challenge_enrollments (user_id, frequency, base_amount, effective_from, is_initial) values ('${A}','daily',25,'2027-01-01',true)`);
await as(A, () => db.query(`select public.mark_savings('daily', 3, 'free', 15)`));
await as(A, () => db.query(`select public.mark_savings('daily', 4, 'yes')`));
const sav = await rows(A, `select period_index i, amount a, expected_amount e from public.savings_entries order by 1`);
check("4 janvier au niveau 25 F : 100 F prévus ; Libre 15 F le 3", sav[1].a === 100 && sav[1].e === 100 && sav[0].a === 15 && sav[0].e === 75, JSON.stringify(sav));
await fails("échéance future refusée", A, `select public.mark_savings('daily', 5, 'yes')`, "PERIOD_NOT_STARTED");
await fails("échéance trop ancienne verrouillée", A, `select public.mark_savings('daily', 2, 'yes')`, "PERIOD_LOCKED");
await fails("Libre sans montant refusé", A, `select public.mark_savings('daily', 4, 'free', 0)`, "AMOUNT_INVALID");
await fails("écriture directe de l'épargne interdite", A, `insert into public.savings_entries values ('${A}','daily',1,'yes',25,25,25)`, "permission denied");
const st = (await rows(A, `select * from public.my_stats()`))[0];
// Jours 1 à 4 dus : 1 et 2 manqués, 3 (Libre) et 4 (OUI) tenus → 50 % ; fiches : 1 sur 4 → 25 %.
check("indicateurs : épargne 115 F, régularité 50 %, fiches 25 %, score 38", Number(st.savings_total) === 115 && st.savings_pct === 50 && st.sheets_pct === 25 && st.score === 38, JSON.stringify(st, (_, v) => typeof v === "bigint" ? Number(v) : v));
await as(B, () => db.query(`select public.choose_challenge_level('daily', 0)`));
await as(B, () => db.query(`select public.mark_savings('daily', 4, 'free', 350)`));
const flexibleStats = (await rows(B, `select savings_ok, savings_due, savings_pct, savings_total from public.my_stats()`))[0];
check("niveau Libre enregistre un montant sans cible", (
  await rows(B, `select amount, expected_amount, base_amount from public.savings_entries where user_id='${B}'`)
).some((entry) => entry.amount === 350 && entry.expected_amount === 0 && entry.base_amount === 0));
check("tout dépôt positif valide la régularité du niveau Libre", flexibleStats.savings_ok === 1 && flexibleStats.savings_due === 1 && flexibleStats.savings_pct === 100 && Number(flexibleStats.savings_total) === 350);
await fails("niveau Libre ne peut pas marquer un montant cible OUI", B, `select public.mark_savings('daily', 4, 'yes')`, "LEVEL_INVALID");
await as(A, () => db.query(`select public.choose_challenge_level('weekly', 100)`));
await fails("deuxième changement de niveau dans le mois refusé", A, `select public.choose_challenge_level('weekly', 250)`, "LEVEL_CHANGE_LIMIT");
await fails("niveau inexistant refusé", B, `select public.choose_challenge_level('daily', 30)`, "LEVEL_INVALID");
check("épargne acquise conservée après changement", Number((await rows(A, `select savings_total from public.my_stats()`))[0].savings_total) === 115);

console.log("Cloisonnement des données");
check("B ne voit aucune fiche de A", (await rows(B, `select 1 from public.daily_sheets`)).length === 0);
check("B ne voit aucun objectif de A", (await rows(B, `select 1 from public.daily_objectives`)).length === 0);
check("A ne voit aucun mouvement de B", (await rows(A, `select 1 from public.transactions`)).length === 0);
check("A ne voit aucune épargne de B / B aucune de A",
  (await rows(A, `select 1 from public.savings_entries where user_id='${B}'`)).length === 0
  && (await rows(B, `select 1 from public.savings_entries where user_id='${A}'`)).length === 0);
check("A ne voit que son propre profil", (await rows(A, `select id from public.profiles`)).length === 1);
check("A ne voit que son code", (await rows(A, `select code from public.access_codes`)).length === 1);
await fails("A ne peut pas se promouvoir administrateur", A, `update public.profiles set role = 'admin' where id = '${A}'`, "permission denied");
await fails("A ne peut pas changer son statut", A, `update public.profiles set status = 'active' where id = '${A}'`, "permission denied");
await fails("A ne peut pas créer de code", A, `insert into public.access_codes (code, session_name, seats, created_by) values ('HACK-0001','x',10,'${A}')`, "row-level security");
check("A ne modifie pas le profil de B", (await as(A, () => db.query(`update public.profiles set first_name = 'X' where id = '${B}'`))).affectedRows === 0);
await fails("A n'accède pas au suivi admin", A, `select * from public.admin_participants()`, "NOT_ALLOWED");
await fails("A ne peut pas suspendre B", A, `select public.admin_set_status('${B}','suspended')`, "NOT_ALLOWED");
await fails("visiteur anonyme : aucune table", null, `select 1 from public.profiles`, "permission denied");
await fails("visiteur anonyme : aucune fonction", null, `select * from public.leaderboard()`, "permission denied");
await fails("limiteur de débit interdit au client", A, `select public.check_rate_limit('k', 1, 60)`, "permission denied");

console.log("Classement");
const lb = await rows(A, `select * from public.leaderboard()`);
check("A se voit en clair, B en initiales", lb.find((r) => r.is_me)?.display_name === "Mireille Kamga" && lb.find((r) => !r.is_me)?.display_name === "K. E.", JSON.stringify(lb));

console.log("Administration");
check("l'équipe voit tous les profils", (await rows(ADM, `select 1 from public.profiles`)).length === 3);
check("l'équipe ne voit AUCUNE fiche (leçons, ressentis privés)", (await rows(ADM, `select 1 from public.daily_sheets`)).length === 0);
check("l'équipe ne voit AUCUN mouvement d'argent", (await rows(ADM, `select 1 from public.transactions`)).length === 0);
const ap = await rows(ADM, `select * from public.admin_participants()`);
check("suivi : 2 participants avec indicateurs", ap.length === 2 && ap.every((r) => typeof r.sheets_pct === "number"), JSON.stringify(ap.map((r) => [r.first_name, r.sheets_pct, r.savings_pct])));
check("évolution sur 8 semaines", (await rows(ADM, `select * from public.admin_participant_timeline('${A}')`)).length === 8);
await as(ADM, () => db.query(`insert into public.access_codes (code, session_name, seats, created_by) values ('T360-DLA-01','Douala',50,'${ADM}')`));
ok("l'équipe crée un code");
await fails("code en minuscules refusé", ADM, `insert into public.access_codes (code, session_name, seats, created_by) values ('t360-x','x',5,'${ADM}')`, "check");
await as(ADM, () => db.query(`select public.admin_set_status('${B}','suspended')`));
check("compte suspendu : plus aucune donnée lisible", (await rows(B, `select 1 from public.transactions`)).length === 0);
await fails("compte suspendu : plus aucune écriture", B, `insert into public.transactions (tx_date, kind, label, amount) values ('2027-01-04','out','x',10)`, "row-level security");
await fails("compte suspendu : fiche refusée", B, `select public.save_daily_sheet('2027-01-04', '{"objectives":[{"title":"x"}]}'::jsonb)`, "NOT_ALLOWED");
check("suspension journalisée", (await rows(ADM, `select 1 from public.audit_logs where action = 'account.suspended'`)).length === 1);
await as(ADM, () => db.query(`select public.admin_set_status('${B}','active')`));
check("après réactivation, les données sont intactes", (await rows(B, `select 1 from public.transactions`)).length === 7);
await fails("un admin ne se suspend pas lui-même", ADM, `select public.admin_set_status('${ADM}','suspended')`, "SELF_ACTION");
await db.exec(`delete from auth.users where id = '${B}'`);
check("suppression : données effacées en cascade, place libérée",
  (await db.query(`select (select count(*) from public.transactions)::int t, (select seats_used from public.access_codes where code='T360-YDE-01') s`)).rows[0].t === 0
  && (await db.query(`select seats_used s from public.access_codes where code='T360-YDE-01'`)).rows[0].s === 1);

console.log("Limitation de débit");
const rl = [];
for (let i = 0; i < 4; i++) rl.push((await db.query(`select public.check_rate_limit('ip:test', 3, 60) v`)).rows[0].v);
check("3 essais autorisés, le 4e bloqué", rl.join() === "true,true,true,false", rl.join());

console.log(`\n${passed} vérifications réussies, ${failed} en échec.`);
process.exit(failed ? 1 : 0);
