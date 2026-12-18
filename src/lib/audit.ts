import "server-only";
import { createClient } from "@/lib/supabase/server";

// Journal d'audit : lecture, filtres et libellés en clair. La table
// public.audit_logs n'est lisible que par l'équipe (RLS) et personne ne peut
// la modifier ni la purger depuis l'application.

export type AuditRow = { id: number; actor_id: string | null; action: string; target: string | null; meta: Record<string, unknown>; created_at: string };
export type AuditEntry = AuditRow & { label: string; tone: "ok" | "no" | "mute"; category: string; actor: string | null; subject: string | null; details: string[] };

export const CATEGORIES = [
  { key: "", label: "Tout" },
  { key: "security", label: "Sécurité" },
  { key: "account", label: "Comptes" },
  { key: "staff", label: "Équipe" },
] as const;

export const PERIODS = [
  { key: "1", label: "24 h" },
  { key: "7", label: "7 jours" },
  { key: "30", label: "30 jours" },
  { key: "", label: "Tout" },
] as const;

export type AuditFilters = { categorie: string; periode: string; echecs: boolean; page: number };
export const PAGE_SIZE = 50;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

export function readAuditFilters(params: Record<string, string | string[] | undefined>): AuditFilters {
  const categorie = one(params.categorie);
  const periode = one(params.periode);
  const page = Number.parseInt(one(params.page), 10);
  return {
    categorie: CATEGORIES.some((c) => c.key === categorie) ? categorie : "",
    // Sans choix explicite on montre la dernière semaine, pas tout l'historique.
    periode: params.periode === undefined ? "7" : periode === "tout" ? "" : PERIODS.some((p) => p.key === periode) ? periode : "7",
    echecs: one(params.echecs) === "1",
    page: Number.isSafeInteger(page) && page >= 1 && page <= 10000 ? page : 1,
  };
}

/** Paramètres d'URL correspondant à des filtres (les valeurs par défaut sont omises). */
export function auditQuery(filters: AuditFilters, change: Partial<AuditFilters> = {}): string {
  const next = { ...filters, page: 1, ...change };
  const query = new URLSearchParams();
  if (next.categorie) query.set("categorie", next.categorie);
  if (next.periode !== "7") query.set("periode", next.periode || "tout");
  if (next.echecs) query.set("echecs", "1");
  if (next.page > 1) query.set("page", String(next.page));
  const text = query.toString();
  return text ? `?${text}` : "";
}

const FAILED_ACTIONS = ["security.admin_magic_link_failed", "security.admin_password_login_blocked"];
const FAILED_OUTCOMES = ["delivery_failed", "not_authorized"];

const LABELS: Record<string, string> = {
  "account.delete": "Compte supprimé par l’équipe",
  "account.self_delete": "Compte supprimé par son titulaire",
  "account.email_proven_by_google": "Adresse confirmée par Google",
  "security.admin_email_recovery": "Adresse d’un administrateur modifiée",
  "security.admin_magic_link_requested": "Lien de connexion admin demandé",
  "security.admin_magic_link_delivery": "Lien de connexion admin envoyé",
  "security.admin_magic_link_used": "Connexion admin réussie",
  "security.admin_magic_link_failed": "Lien de connexion admin refusé",
  "security.admin_magic_link_logout": "Déconnexion d’un administrateur",
  "security.admin_mfa_verified": "Code de vérification admin validé",
  "security.admin_password_login_blocked": "Connexion admin par mot de passe bloquée",
  "security.lift_ban": "Blocage d’une connexion levé",
  "staff.create": "Administrateur ajouté",
  "staff.delete": "Administrateur retiré",
};

const OUTCOMES: Record<string, string> = {
  eligible: "Adresse habilitée",
  not_authorized: "Adresse non habilitée",
  sent: "Mail parti",
  delivery_failed: "Le mail n’a pas pu partir",
  invalid_link_parameters: "Lien incomplet ou mal formé",
  invalid_origin: "Origine de la demande refusée",
  rate_limited: "Trop de tentatives",
  invalid_or_expired: "Lien expiré ou déjà utilisé",
  not_authorized_or_session_unavailable: "Compte non habilité ou session impossible à ouvrir",
};

const CATEGORY_LABELS: Record<string, string> = { security: "Sécurité", account: "Comptes", staff: "Équipe" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (value: unknown) => (typeof value === "string" && value ? value : null);

function isFailure(row: AuditRow) {
  return FAILED_ACTIONS.includes(row.action) || FAILED_OUTCOMES.includes(text(row.meta.outcome) ?? "");
}

function describe(row: AuditRow, names: Map<string, string>): AuditEntry {
  const outcome = text(row.meta.outcome);
  const failed = isFailure(row);
  const details: string[] = [];
  if (outcome) details.push(OUTCOMES[outcome] ?? outcome);
  const role = text(row.meta.role);
  if (role) details.push(`Rôle : ${role === "participant" ? "participant" : "équipe"}`);
  const email = text(row.meta.email);
  if (email) details.push(email);
  const oldEmail = text(row.meta.old_email);
  const newEmail = text(row.meta.new_email);
  if (oldEmail && newEmail) details.push(`${oldEmail} → ${newEmail}`);
  const ip = text(row.meta.ip_hash);
  if (ip) details.push(`Connexion ${ip.slice(0, 8)}`);

  let label = LABELS[row.action] ?? row.action;
  if (row.action === "security.admin_magic_link_delivery" && outcome === "delivery_failed") label = "Envoi du lien admin échoué";
  if (row.action === "security.admin_magic_link_requested" && outcome === "not_authorized") label = "Lien admin demandé pour une adresse non habilitée";

  const category = row.action.split(".")[0] ?? "";
  return {
    ...row,
    label,
    tone: failed ? "no" : row.action.endsWith("_used") || row.action.endsWith("_verified") ? "ok" : "mute",
    category: CATEGORY_LABELS[category] ?? category,
    actor: row.actor_id ? names.get(row.actor_id) ?? "Compte supprimé" : null,
    // La cible est un compte (identifiant) ou une empreinte anonyme d'adresse mail.
    subject: row.target && UUID.test(row.target) ? names.get(row.target) ?? "Compte supprimé" : null,
    details,
  };
}

type Client = Awaited<ReturnType<typeof createClient>>;

function filtered(supabase: Client, filters: AuditFilters, count: boolean) {
  let query = supabase.from("audit_logs").select("id, actor_id, action, target, meta, created_at", count ? { count: "exact" } : undefined);
  if (filters.categorie) query = query.like("action", `${filters.categorie}.%`);
  if (filters.periode) query = query.gte("created_at", new Date(Date.now() - Number(filters.periode) * 86_400_000).toISOString());
  if (filters.echecs) query = query.or(`action.in.(${FAILED_ACTIONS.join(",")}),meta->>outcome.in.(${FAILED_OUTCOMES.join(",")})`);
  return query.order("created_at", { ascending: false }).order("id", { ascending: false });
}

async function withNames(supabase: Client, rows: AuditRow[]): Promise<AuditEntry[]> {
  const ids = [...new Set(rows.flatMap((r) => [r.actor_id, r.target]).filter((v): v is string => Boolean(v) && UUID.test(v as string)))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data } = await supabase.from("profiles").select("id, first_name, last_name").in("id", ids);
    for (const p of data ?? []) names.set(p.id, `${p.first_name} ${p.last_name}`);
  }
  return rows.map((row) => describe(row, names));
}

/** Une page du journal, la plus récente d'abord, avec le nombre total de lignes correspondantes. */
export async function getAuditPage(filters: AuditFilters): Promise<{ entries: AuditEntry[]; total: number; failed: boolean }> {
  const supabase = await createClient();
  const from = (filters.page - 1) * PAGE_SIZE;
  const { data, count, error } = await filtered(supabase, filters, true).range(from, from + PAGE_SIZE - 1);
  if (error) {
    console.error("Could not read the audit log.", error);
    return { entries: [], total: 0, failed: true };
  }
  return { entries: await withNames(supabase, (data ?? []) as AuditRow[]), total: count ?? 0, failed: false };
}

/** Jusqu'à 5 000 lignes pour l'export tableur. */
export async function getAuditExport(filters: AuditFilters): Promise<AuditEntry[]> {
  const supabase = await createClient();
  const { data, error } = await filtered(supabase, filters, false).limit(5000);
  if (error) {
    console.error("Could not export the audit log.", error);
    return [];
  }
  return withNames(supabase, (data ?? []) as AuditRow[]);
}

/** Chiffres des dernières 24 heures, pour l'en-tête de la page. */
export async function getAuditSummary(): Promise<{ events: number; failures: number; logins: number }> {
  const supabase = await createClient();
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const base = () => supabase.from("audit_logs").select("id", { count: "exact", head: true }).gte("created_at", since);
  const [events, failures, logins] = await Promise.all([
    base(),
    base().or(`action.in.(${FAILED_ACTIONS.join(",")}),meta->>outcome.in.(${FAILED_OUTCOMES.join(",")})`),
    base().eq("action", "security.admin_magic_link_used"),
  ]);
  return { events: events.count ?? 0, failures: failures.count ?? 0, logins: logins.count ?? 0 };
}
