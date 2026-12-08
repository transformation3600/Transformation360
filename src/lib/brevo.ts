import "server-only";
import { env } from "@/lib/env";
import { escapeHtml } from "@/lib/security";

// Envoi des e-mails transactionnels par l'API Brevo.
// (Les e-mails d'authentification — code de récupération à 6 chiffres — partent
// de Supabase Auth, configuré avec le SMTP de Brevo : voir le README.)

type Mail = { to: string; toName?: string; subject: string; html: string; attachment?: { name: string; content: string } };

function layout(title: string, bodyHtml: string, cta?: { label: string; url: string }) {
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#F6F5F1;font-family:Poppins,Helvetica,Arial,sans-serif;color:#0A1F44">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:24px;overflow:hidden">
<tr><td style="background:#004AAD;padding:28px 32px;color:#ffffff;font-size:15px;font-weight:700;letter-spacing:.04em">TRANSFORMATION <span style="color:#FF914D">360</span></td></tr>
<tr><td style="padding:32px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#0A2F6E">${title}</h1>
<div style="font-size:15px;line-height:1.7;color:#3A4660">${bodyHtml}</div>
${cta ? `<p style="margin:28px 0 0"><a href="${cta.url}" style="display:inline-block;background:#FF914D;color:#3B1B03;text-decoration:none;font-weight:600;padding:14px 24px;border-radius:14px">${cta.label}</a></p>` : ""}
</td></tr>
<tr><td style="padding:20px 32px;border-top:1px solid #EEECE6;font-size:12px;line-height:1.6;color:#7B859B">Planifier - Optimiser - Réussir. La plateforme ne détient jamais ton argent : ton épargne reste là où tu la places.</td></tr>
</table></td></tr></table></body></html>`;
}

async function send(mail: Mail): Promise<boolean> {
  if (!env.brevoApiKey || !env.brevoSenderEmail) return false;
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": env.brevoApiKey, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { email: env.brevoSenderEmail, name: env.brevoSenderName },
        to: [{ email: mail.to, name: mail.toName }],
        subject: mail.subject,
        htmlContent: mail.html,
        ...(mail.attachment ? { attachment: [mail.attachment] } : {}),
      }),
      signal: AbortSignal.timeout(mail.attachment ? 20000 : 10000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function sendWelcomeEmail(to: string, firstName: string) {
  const name = escapeHtml(firstName);
  return send({
    to,
    toName: firstName,
    subject: "Bienvenue sur TRANSFORMATION 360",
    html: layout(
      `Bienvenue, ${name}.`,
      `<p style="margin:0 0 12px">Ton compte est actif. À partir de maintenant, tout se joue en quelques minutes par jour :</p>
       <p style="margin:0 0 6px"><strong>Le matin</strong> — écris un à cinq objectifs et ton plan d’action.</p>
       <p style="margin:0 0 6px"><strong>Le soir</strong> — coche tes actions, note ton reporting et ton épargne.</p>
       <p style="margin:0">Ajoute la plateforme à l’écran d’accueil de ton téléphone pour recevoir les rappels.</p>`,
      { label: "Ouvrir ma fiche du jour", url: `${env.siteUrl}/aujourdhui` },
    ),
  });
}

export function sendNudgeEmail(to: string, firstName: string, message: string) {
  return send({
    to,
    toName: firstName,
    subject: "On t’attend sur TRANSFORMATION 360",
    html: layout(
      `${escapeHtml(firstName)}, on reprend ?`,
      `<p style="margin:0">${escapeHtml(message)}</p>`,
      { label: "Reprendre mon suivi", url: `${env.siteUrl}/aujourdhui` },
    ),
  });
}

export function sendStaffInviteEmail(to: string, firstName: string) {
  return send({
    to,
    toName: firstName,
    subject: "Ton accès à l’administration TRANSFORMATION 360",
    html: layout(
      `Bienvenue dans l’équipe, ${escapeHtml(firstName)}.`,
      `<p style="margin:0 0 12px">Un accès administrateur vient d’être créé pour cette adresse.</p>
       <p style="margin:0">Pour ta première connexion, choisis « Mot de passe oublié » et définis ton mot de passe avec le code reçu par mail, ou connecte-toi avec Google si cette adresse est un compte Google.</p>`,
      { label: "Définir mon mot de passe", url: `${env.siteUrl}/mot-de-passe-oublie` },
    ),
  });
}

/** Rapport mensuel en pièce jointe (PDF encodé en base64). */
export function sendMonthlyReportEmail(to: string, firstName: string, monthLabel: string, pdf: { name: string; content: string }) {
  return send({
    to,
    toName: firstName,
    subject: `Ton rapport de ${monthLabel.toLowerCase()} · TRANSFORMATION 360`,
    html: layout(
      `${escapeHtml(firstName)}, voici ton rapport de ${escapeHtml(monthLabel.toLowerCase())}.`,
      `<p style="margin:0 0 12px">Tu le trouveras en pièce jointe, au format PDF : tes fiches du jour, ton reporting financier, ton épargne et ta planification du mois.</p>
       <p style="margin:0">Prends cinq minutes pour le relire : c’est en regardant le mois écoulé qu’on prépare bien le suivant.</p>`,
      { label: "Ouvrir la plateforme", url: `${env.siteUrl}/reporting` },
    ),
    attachment: pdf,
  });
}

export const isMailConfigured = () => Boolean(env.brevoApiKey && env.brevoSenderEmail);
