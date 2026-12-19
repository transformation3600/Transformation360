import "server-only";

// Lecture centralisée des variables d'environnement côté serveur.
// Rien ici n'est jamais importé par un composant client.

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const isProduction = process.env.NODE_ENV === "production";

function resolveAdminSiteUrl() {
  const configured = process.env.ADMIN_SITE_URL;
  if (!configured) return isProduction ? "" : siteUrl;
  try {
    const url = new URL(configured);
    const siteHost = new URL(siteUrl).hostname;
    const localHttp = !isProduction && url.protocol === "http:"
      && (["localhost", "127.0.0.1"].includes(url.hostname) || url.hostname.endsWith(".localhost"));
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash
        || (url.protocol !== "https:" && !localHttp)
        || (isProduction && url.hostname === siteHost)) return "";
    return url.origin;
  } catch {
    return "";
  }
}

const adminSiteUrl = resolveAdminSiteUrl();

export const env = {
  siteUrl,
  adminSiteUrl,
  supabaseUrl: process.env.SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY ?? "",
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  brevoApiKey: process.env.BREVO_API_KEY ?? "",
  brevoSenderEmail: process.env.BREVO_SENDER_EMAIL ?? "",
  brevoSenderName: process.env.BREVO_SENDER_NAME ?? "TRANSFORMATION 360",
  turnstileSecret: process.env.TURNSTILE_SECRET_KEY ?? "",
  r2AccountId: process.env.R2_ACCOUNT_ID ?? "",
  r2AccessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
  r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
  r2BucketName: process.env.R2_BUCKET_NAME ?? "",
  vapidPublicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "",
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY ?? "",
  vapidSubject: process.env.VAPID_SUBJECT ?? "",
  cronSecret: process.env.CRON_SECRET ?? "",
  // Numéro WhatsApp de l'équipe (chiffres, indicatif compris), proposé sur la
  // page d'activation. TEAM_WHATSAPP permet de le changer sans toucher au code.
  teamWhatsapp: (process.env.TEAM_WHATSAPP || "237678196007").replace(/[^0-9]/g, ""),
  isProd: isProduction,
};

export const isSupabaseConfigured = () => Boolean(env.supabaseUrl && env.supabaseAnonKey);
