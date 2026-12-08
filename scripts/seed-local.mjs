// Crée les comptes de test du Supabase LOCAL (à relancer sans risque).
//   pnpm db:seed
// Refuse de tourner ailleurs que sur 127.0.0.1 / localhost : ces comptes ont
// des mots de passe connus et ne doivent jamais exister en production.
import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const url = process.env.SUPABASE_URL ?? "";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error(`Refusé : SUPABASE_URL (${url || "vide"}) n'est pas un Supabase local.`);
if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY manquante dans .env.local.");

const PASSWORD = "Transformation360!";
const CODE = "TEST-2027";
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what} : ${error.message}`);
  return data;
};

/** Crée le compte d'authentification, ou retrouve celui qui existe déjà. */
async function authUser(email) {
  const { data, error } = await db.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (!error) return { id: data.user.id, created: true };
  const list = must(await db.auth.admin.listUsers({ perPage: 1000 }), "Lecture des comptes");
  const found = list.users.find((u) => u.email === email);
  if (!found) throw new Error(`Création de ${email} : ${error.message}`);
  must(await db.auth.admin.updateUserById(found.id, { password: PASSWORD }), `Mot de passe de ${email}`);
  return { id: found.id, created: false };
}

const hasProfile = async (id) => Boolean(must(await db.from("profiles").select("id").eq("id", id).maybeSingle(), "Lecture du profil"));

// 1. L'équipe : un super-administrateur.
const admin = await authUser("admin@t360.test");
if (!(await hasProfile(admin.id))) {
  must(
    await db.from("profiles").insert({ id: admin.id, email: "admin@t360.test", first_name: "Rodrigue", last_name: "ADMIN", whatsapp: "+237600000001", role: "super_admin", email_verified: true }),
    "Profil administrateur",
  );
}

// 2. Un code d'accès de session, pour tester aussi l'inscription.
if (!must(await db.from("access_codes").select("id").eq("code", CODE).maybeSingle(), "Lecture du code")) {
  must(await db.from("access_codes").insert({ code: CODE, session_name: "Session de test locale", seats: 50, created_by: admin.id }), "Code d'accès");
}

// 3. Un participant, inscrit par la même fonction que le vrai formulaire.
const participant = await authUser("mireille@t360.test");
if (!(await hasProfile(participant.id))) {
  must(
    await db.rpc("register_participant", {
      p_user_id: participant.id, p_email: "mireille@t360.test", p_code: CODE, p_first_name: "Mireille", p_last_name: "TEST",
      p_whatsapp: "+237600000002", p_country: "Cameroun", p_city: "Douala", p_institution: "",
    }),
    "Inscription du participant",
  );
  must(await db.from("profiles").update({ email_verified: true }).eq("id", participant.id), "Vérification de l'adresse");
}

console.log(`
Comptes de test prêts (mot de passe commun : ${PASSWORD})
  Participant        mireille@t360.test
  Super-admin        admin@t360.test
  Code d'accès       ${CODE}  (pour tester /inscription)
Connexion : http://localhost:3000/connexion
`);
