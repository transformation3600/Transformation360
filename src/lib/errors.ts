// Traduit les erreurs techniques de la base en messages clairs pour le participant.
// On n'affiche jamais un message technique brut à l'écran.

const MESSAGES: Record<string, string> = {
  CODE_NOT_FOUND: "Ce code d’accès n’existe pas. Vérifie le code reçu pendant la formation.",
  CODE_INACTIVE: "Ce code d’accès n’est plus actif. Contacte l’équipe TRANSFORMATION 360.",
  CODE_FULL: "Toutes les places de ce code sont déjà prises. Contacte l’équipe TRANSFORMATION 360.",
  NOT_PENDING: "Ce compte est déjà activé.",
  ALREADY_REGISTERED: "Ton compte est déjà activé.",
  EMAIL_NOT_VERIFIED: "Ton adresse mail n’a pas pu être vérifiée.",
  SHEET_LOCKED: "Cette fiche a plus de sept jours : elle reste consultable, mais n’est plus modifiable.",
  OBJECTIVES_COUNT: "Une fiche contient entre un et cinq objectifs.",
  LEVEL_INVALID: "Ce niveau n’existe pas.",
  LEVEL_CHANGE_LIMIT: "Tu as déjà changé de niveau ce mois-ci. Tu pourras le refaire le mois prochain.",
  CHALLENGE_OVER: "Le Challenge Épargne 2027 est terminé.",
  PERIOD_NOT_STARTED: "Cette échéance n’a pas encore commencé.",
  PERIOD_LOCKED: "Cette échéance ne peut plus être modifiée.",
  PERIOD_INVALID: "Échéance inconnue.",
  NO_LEVEL_FOR_PERIOD: "Choisis d’abord ton niveau de challenge.",
  AMOUNT_INVALID: "Saisis le montant réellement épargné.",
  SELF_ACTION: "Tu ne peux pas faire cette action sur ton propre compte.",
  USER_NOT_FOUND: "Ce compte n’existe plus.",
  NOT_ALLOWED: "Tu n’as pas le droit de faire cette action.",
};

export const GENERIC_ERROR = "Une erreur est survenue. Réessaie dans un instant.";

export function dbMessage(error: { message?: string; code?: string } | null | undefined): string {
  const raw = error?.message ?? "";
  for (const key of Object.keys(MESSAGES)) {
    if (raw.includes(key)) return MESSAGES[key];
  }
  if (error?.code === "42501") return MESSAGES.NOT_ALLOWED;
  return GENERIC_ERROR;
}
