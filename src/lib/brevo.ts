import "server-only";
import { env } from "@/lib/env";
import { escapeHtml } from "@/lib/security";

// Envoi des e-mails transactionnels par l'API Brevo.
// (Les e-mails d'authentification — code de récupération à 6 chiffres — partent
// de Supabase Auth, configuré avec le SMTP de Brevo : voir le README.)

type Mail = { to: string; toName?: string; subject: string; html: string; attachment?: { name: string; content: string } };
type MailCta = { label: string; url: string };
type MailTemplate = { preheader: string; eyebrow: string; title: string; bodyHtml: string; cta?: MailCta; footer?: string };

function layout({ preheader, eyebrow, title, bodyHtml, cta, footer }: MailTemplate) {
  const action = cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px"><tr><td align="center" bgcolor="#FF914D" style="border-radius:10px">
<a href="${escapeHtml(cta.url)}" style="display:inline-block;padding:15px 24px;border:1px solid #FF914D;border-radius:10px;color:#351B08;font-size:15px;font-weight:700;line-height:1.2;text-decoration:none">${escapeHtml(cta.label)}</a>
</td></tr></table>`
    : "";
  const footerText = footer ?? "Planifier · Optimiser · Réussir";

  return `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background-color:#F3F5F9;color:#142744;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(preheader)}&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F3F5F9" style="width:100%;background-color:#F3F5F9">
<tr><td align="center" style="padding:30px 14px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td style="padding:0 8px 18px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="font-size:17px;font-weight:700;letter-spacing:.045em;color:#0A2F6E">TRANSFORMATION <span style="color:#FF914D">360</span>
<div style="padding-top:5px;font-size:10px;font-weight:600;letter-spacing:.13em;color:#74819A">PLANIFIER · OPTIMISER · RÉUSSIR</div></td>
<td align="right" style="font-size:11px;font-weight:700;letter-spacing:.08em;color:#71809A">ESPACE T360</td>
</tr></table>
</td></tr>
<tr><td style="height:4px;background-color:#FF914D;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td bgcolor="#FFFFFF" style="padding:38px 40px 40px;background-color:#FFFFFF;border:1px solid #E5EAF1;border-top:0;border-radius:0 0 18px 18px">
<p style="margin:0 0 12px;color:#C45B17;font-size:11px;font-weight:700;letter-spacing:.13em;line-height:1.4">${escapeHtml(eyebrow.toUpperCase())}</p>
<h1 style="margin:0 0 20px;color:#0A2F6E;font-size:28px;font-weight:700;line-height:1.25;letter-spacing:-.02em">${escapeHtml(title)}</h1>
<div style="color:#43516A;font-size:15px;line-height:1.75">${bodyHtml}</div>
${action}
</td></tr>
<tr><td align="center" style="padding:22px 18px 0;color:#77839A;font-size:12px;line-height:1.65">
<strong style="color:#52617A">TRANSFORMATION 360</strong><br>${escapeHtml(footerText)}
</td></tr>
</table>
</td></tr></table>
</body></html>`;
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
  return send({
    to,
    toName: firstName,
    subject: "Bienvenue sur TRANSFORMATION 360",
    html: layout({
      preheader: "Ton compte est actif. Voici comment démarrer sur TRANSFORMATION 360.",
      eyebrow: "Bienvenue dans ton espace",
      title: `Bienvenue, ${firstName}.`,
      bodyHtml: `<p style="margin:0 0 18px">Ton compte est prêt. Quelques minutes chaque jour suffisent pour transformer tes intentions en actions.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse">
<tr><td valign="top" width="76" style="padding:12px 0;border-top:1px solid #E8EDF4;color:#C45B17;font-size:12px;font-weight:700;letter-spacing:.08em">LE MATIN</td><td style="padding:12px 0;border-top:1px solid #E8EDF4">Choisis tes objectifs et prépare ton plan d’action.</td></tr>
<tr><td valign="top" width="76" style="padding:12px 0;border-top:1px solid #E8EDF4;color:#C45B17;font-size:12px;font-weight:700;letter-spacing:.08em">LE SOIR</td><td style="padding:12px 0;border-top:1px solid #E8EDF4">Fais le point sur tes actions, tes finances et ton épargne.</td></tr>
</table>
<p style="margin:18px 0 0">Tu peux aussi ajouter la plateforme à l’écran d’accueil de ton téléphone pour retrouver facilement ton espace.</p>`,
      cta: { label: "Ouvrir ma fiche du jour", url: `${env.siteUrl}/aujourdhui` },
      footer: "La plateforme ne détient jamais ton argent : ton épargne reste là où tu la places.",
    }),
  });
}

/** Code de vérification de l'adresse, envoyé pendant l'inscription. */
export function sendSignupCodeEmail(to: string, firstName: string, code: string) {
  return send({
    to,
    toName: firstName,
    subject: `${code} est ton code de vérification TRANSFORMATION 360`,
    html: layout({
      preheader: "Saisis ce code pour confirmer ton adresse et créer ton compte.",
      eyebrow: "Confirme ton adresse",
      title: `${firstName}, voici ton code.`,
      bodyHtml: `<p style="margin:0 0 18px">Saisis ce code sur la page d’inscription pour confirmer que cette adresse est bien la tienne.</p>
<p style="margin:0 0 18px;padding:18px 16px;background-color:#F3F6FB;border-radius:10px;color:#0A2F6E;font-size:30px;font-weight:700;letter-spacing:.32em;text-align:center">${escapeHtml(code)}</p>
<p style="margin:0">Ce code reste valable une heure. Si tu n’as pas demandé à créer un compte, ignore ce message : rien ne sera créé.</p>`,
      footer: "Ne transmets ce code à personne. L’équipe ne te le demandera jamais.",
    }),
  });
}

/** Relance unique d'un compte créé sans code et jamais activé. */
export function sendActivationReminderEmail(to: string, firstName: string) {
  return send({
    to,
    toName: firstName,
    subject: "Il te manque ton code pour utiliser TRANSFORMATION 360",
    html: layout({
      preheader: "Ton compte existe, mais il n’est pas encore activé.",
      eyebrow: "Ton compte t’attend",
      title: `${firstName}, il ne manque que ton code.`,
      bodyHtml: `<p style="margin:0 0 16px">Tu as créé ton compte, mais il n’est pas encore activé : la fiche du jour, la planification, le reporting, l’épargne, les formations vidéo et les livres restent fermés.</p>
<p style="margin:0 0 16px">Saisis le code d’accès remis pendant ta session de formation pour tout ouvrir.</p>
<p style="margin:0">Tu n’as pas de code ? Depuis la page d’activation, tu peux en faire la demande à l’équipe.</p>`,
      cta: { label: "Activer mon compte", url: `${env.siteUrl}/activation` },
      footer: "Tu ne recevras pas d’autre rappel à ce sujet.",
    }),
  });
}

/** Prévient l'équipe qu'un compte non activé demande un code. */
export function sendCodeRequestEmail(to: string, person: { id: string; name: string; email: string; whatsapp: string; place: string }) {
  const row = (label: string, value: string) =>
    `<tr><td valign="top" width="96" style="padding:10px 0;border-top:1px solid #E8EDF4;color:#74819A;font-size:12px;font-weight:700;letter-spacing:.06em">${label}</td><td style="padding:10px 0;border-top:1px solid #E8EDF4;word-break:break-word">${escapeHtml(value)}</td></tr>`;
  return send({
    to,
    subject: `Demande de code d’accès : ${person.name}`,
    html: layout({
      preheader: `${person.name} a créé un compte sans code et demande à l’activer.`,
      eyebrow: "Demande de code",
      title: `${person.name} demande un code.`,
      bodyHtml: `<p style="margin:0 0 16px">Cette personne a créé un compte sans code d’accès et souhaite l’activer.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse">
${row("NOM", person.name)}${row("MAIL", person.email)}${row("WHATSAPP", person.whatsapp)}${person.place ? row("LIEU", person.place) : ""}
</table>
<p style="margin:18px 0 0">Depuis sa fiche, tu peux activer son compte en le rattachant à une session, ou la contacter pour l’inscrire à une formation.</p>`,
      cta: { label: "Ouvrir sa fiche", url: `${env.adminSiteUrl || env.siteUrl}/admin/suivi/${person.id}` },
      footer: "Message envoyé à l’équipe d’administration.",
    }),
  });
}

export function sendNudgeEmail(to: string, firstName: string, message: string) {
  return send({
    to,
    toName: firstName,
    subject: "On t’attend sur TRANSFORMATION 360",
    html: layout({
      preheader: "Ton espace t’attend. Reprends ton suivi à ton rythme.",
      eyebrow: "Un petit pas aujourd’hui",
      title: `${firstName}, on reprend ?`,
      bodyHtml: `<p style="margin:0">${escapeHtml(message)}</p>`,
      cta: { label: "Reprendre mon suivi", url: `${env.siteUrl}/aujourdhui` },
      footer: "La régularité se construit un jour à la fois.",
    }),
  });
}

export function sendStaffInviteEmail(to: string, firstName: string) {
  return send({
    to,
    toName: firstName,
    subject: "Ton accès à l’administration TRANSFORMATION 360",
    html: layout({
      preheader: "Ton accès administrateur est prêt : connecte-toi avec un lien magique.",
      eyebrow: "Accès à l’administration",
      title: `Bienvenue dans l’équipe, ${firstName}.`,
      bodyHtml: `<p style="margin:0 0 16px">Un accès administrateur vient d’être créé pour cette adresse.</p>
<p style="margin:0 0 16px">Pour te connecter, demande un lien magique depuis la page de connexion administrateur. Chaque lien est à usage unique et expire après 10 minutes.</p>
<p style="margin:0;padding:14px 16px;background-color:#F3F6FB;border-left:3px solid #FF914D;border-radius:4px;color:#43516A;font-size:13px">Ne transfère jamais un lien de connexion, même à un membre de l’équipe.</p>`,
      cta: { label: "Connexion administrateur", url: `${env.adminSiteUrl || env.siteUrl}/connexion/admin` },
      footer: "Ce message concerne un accès privilégié à la plateforme.",
    }),
  });
}

export function sendAdminEmailRecoveryNotice(to: string, firstName: string, newEmail: string) {
  return send({
    to,
    toName: firstName,
    subject: "Modification de l’adresse de ton compte administrateur",
    html: layout({
      preheader: "L’adresse e-mail de ton compte administrateur a été modifiée.",
      eyebrow: "Alerte de sécurité",
      title: "Adresse de connexion modifiée.",
      bodyHtml: `<p style="margin:0 0 18px">Après vérification par un super-administrateur, l’adresse de connexion de ton compte a été remplacée par :</p>
<p style="margin:0 0 18px;padding:14px 16px;background-color:#F3F6FB;border-radius:8px;color:#0A2F6E;font-weight:700;word-break:break-word">${escapeHtml(newEmail)}</p>
<p style="margin:0">Toutes les sessions précédentes ont été invalidées. Si tu n’es pas à l’origine de ce changement, contacte immédiatement l’équipe par ton canal habituel.</p>`,
      footer: "Cette notification concerne la sécurité de ton compte administrateur.",
    }),
  });
}

/** Rapport mensuel en pièce jointe (PDF encodé en base64). */
export function sendMonthlyReportEmail(to: string, firstName: string, monthLabel: string, pdf: { name: string; content: string }) {
  return send({
    to,
    toName: firstName,
    subject: `Ton rapport de ${monthLabel.toLowerCase()} · TRANSFORMATION 360`,
    html: layout({
      preheader: `Ton bilan de ${monthLabel.toLowerCase()} est disponible en pièce jointe.`,
      eyebrow: "Ton bilan mensuel",
      title: `${firstName}, voici ton rapport de ${monthLabel.toLowerCase()}.`,
      bodyHtml: `<p style="margin:0 0 16px">Ton rapport PDF est joint à ce message. Tu y retrouveras tes fiches du jour, ton reporting financier, ton épargne et ta planification du mois.</p>
<p style="margin:0">Prends quelques minutes pour relire tes progrès et préparer la suite.</p>`,
      cta: { label: "Ouvrir mon reporting", url: `${env.siteUrl}/reporting` },
      footer: "Ton rapport est personnel : conserve cette pièce jointe dans un endroit sûr.",
    }),
    attachment: pdf,
  });
}

export const isMailConfigured = () => Boolean(env.brevoApiKey && env.brevoSenderEmail);
