// Crée le premier compte super-administrateur (à lancer une seule fois).
//   pnpm admin:create -- --email=toi@domaine.com --prenom=Rodrigue --nom=DOUANLA --whatsapp=+237678196007
// Un mot de passe aléatoire inconnu est attribué : les admins se connectent par lien magique.
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const { email, prenom, nom, whatsapp } = args;
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) throw new Error("SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être définies (.env.local).");
if (!email || !prenom || !nom || !whatsapp) throw new Error("Arguments requis : --email= --prenom= --nom= --whatsapp=");

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data, error } = await admin.auth.admin.createUser({
  email: email.toLowerCase(),
  password: randomBytes(48).toString("base64url"),
  email_confirm: true,
});
if (error) throw new Error(`Création du compte impossible : ${error.message}`);

const { error: profileError } = await admin.from("profiles").insert({
  id: data.user.id, email: email.toLowerCase(), first_name: prenom, last_name: nom, whatsapp, role: "super_admin", email_verified: true,
});
if (profileError) {
  await admin.auth.admin.deleteUser(data.user.id);
  throw new Error(`Création du profil impossible : ${profileError.message}`);
}
console.log(`Super-administrateur créé : ${email}. Connecte-toi sur /connexion/admin.`);
