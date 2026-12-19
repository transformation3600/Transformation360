import { z } from "zod";
import { LEVELS } from "@/lib/challenge";
import { isIsoDate, todayWAT } from "@/lib/dates";

// Toute donnée venant du navigateur est validée ici avant de toucher la base.
// (La base revalide de son côté : contraintes CHECK, RLS et fonctions.)

/**
 * Retire les caractères de contrôle et les marques invisibles (espace de largeur
 * nulle, inversion du sens d'écriture) : ils n'ont rien à faire dans un champ et
 * servent à maquiller un texte. Tabulations et retours à la ligne sont conservés.
 */
export const cleanText = (value: string) =>
  value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "");

const cleaned = <T extends z.ZodType>(schema: T) => z.preprocess((value) => (typeof value === "string" ? cleanText(value) : value), schema);
const tooLong = (max: number) => `${max} caractères au plus.`;
const text = (max: number) => cleaned(z.string().trim().max(max, tooLong(max)));
const required = (max: number, message: string, min = 1) => cleaned(z.string().trim().min(min, message).max(max, tooLong(max)));

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email("Cette adresse mail n’est pas valide."));

export const passwordSchema = z
  .string()
  .min(8, "Le mot de passe doit contenir au moins 8 caractères.")
  .max(72, "Le mot de passe est trop long.");

export const whatsappSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[^\d+]/g, ""))
  .pipe(z.string().regex(/^\+?\d{8,15}$/, "Indique un numéro WhatsApp valide, par exemple +237 6 70 10 21 30."));

export const codeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9-]{3,30}$/, "Ce code d’accès n’a pas le bon format.");

const identity = {
  first_name: required(60, "Indique ton prénom."),
  last_name: required(60, "Indique ton nom."),
  whatsapp: whatsappSchema,
  country: required(60, "Indique ton pays."),
  city: text(80),
  institution: text(160),
};

// Le code est facultatif à la création : sans lui, le compte reste à activer.
const optionalCodeSchema = z.union([z.string().trim().length(0), codeSchema]);

export const activationSchema = z.object({ code: optionalCodeSchema, ...identity });
export const registerSchema = activationSchema.extend({ email: emailSchema, password: passwordSchema });
export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, "Saisis ton mot de passe.").max(72) });

const time = z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]);
export const profileSchema = z.object({
  ...identity,
  leaderboard_public: z.boolean(),
  reminder_morning: time,
  reminder_evening: time,
});

export const dateSchema = z.string().refine(isIsoDate, "Date invalide.");
const achievement = z.union([z.null(), z.number().int().min(10).max(100).multipleOf(10)]);

export const sheetSchema = z.object({
  objectives: z
    .array(
      z.object({
        title: required(300, "Écris ton objectif."),
        achievement,
        actions: z.array(z.object({ label: required(200, "Action vide."), done: z.boolean() })).max(20),
      }),
    )
    .min(1)
    .max(5),
  lesson: text(1000),
  mood: z.union([z.literal(""), z.enum(["fier", "motive", "serein", "fatigue", "decu", "stresse"])]),
  mood_note: text(300),
});

const list = (maxItems: number, maxLen: number) => z.array(text(maxLen)).max(maxItems);
const review = {
  review_feeling: text(1000),
  review_learned: text(1000),
  review_achievement: achievement,
  review_lessons: text(1000),
};

export const weekPlanSchema = z.object({
  week: z.number().int().min(1).max(52),
  objectives: list(7, 300),
  book_title: text(200),
  book_author: text(120),
  book_reason: text(500),
  resolutions: list(5, 300),
});
export const weekReviewSchema = z.object({ week: z.number().int().min(1).max(52), ...review });

export const monthPlanSchema = z.object({
  month: z.number().int().min(1).max(12),
  objectives: list(10, 300),
  books: list(4, 200),
  trainings: list(3, 200),
});
export const monthReviewSchema = z.object({ month: z.number().int().min(1).max(12), ...review });

export const transactionSchema = z.object({
  id: z.uuid(),
  tx_date: dateSchema,
  kind: z.enum(["in", "out"]),
  label: required(140, "Écris la désignation."),
  amount: z
    .number("Saisis un montant.")
    .int("Le montant doit être un nombre entier.")
    .positive("Le montant doit être supérieur à zéro.")
    .max(1_000_000_000),
});

export const levelSchema = z
  .object({ frequency: z.enum(["daily", "weekly", "monthly"]), base: z.number().int() })
  .refine((v) => (v.frequency === "daily" && v.base === 0) || LEVELS[v.frequency].includes(v.base), "Ce niveau n’existe pas.");

export const savingsSchema = z
  .object({
    frequency: z.enum(["daily", "weekly", "monthly"]),
    index: z.number().int().min(1).max(365),
    answer: z.enum(["yes", "free", "no"]),
    amount: z.number().int().positive().max(100_000_000).nullable(),
  })
  .refine((v) => v.answer !== "free" || v.amount !== null, "Saisis le montant réellement épargné.");

export const accessCodeSchema = z.object({
  code: codeSchema,
  session_name: required(120, "Indique le nom de la session (2 caractères au moins).", 2),
  seats: z.number("Indique le nombre de places.").int("Le nombre de places est un nombre entier.").min(1, "Au moins une place.").max(100000, "100 000 places au plus."),
});

export const reminderSchema = z
  .object({
    moment: z.enum(["morning", "evening", "sunday", "month_end", "once"]),
    send_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure invalide."),
    once_date: z.union([z.literal(""), dateSchema], "Date invalide."),
    channel: z.enum(["push", "whatsapp", "both"]),
    message: required(500, "Écris le message."),
    target_code_id: z.union([z.literal(""), z.uuid()]),
  })
  .refine((v) => v.moment !== "once" || v.once_date !== "", { message: "Choisis la date d’envoi.", path: ["once_date"] })
  // Un rappel ponctuel daté d'hier ne partirait jamais.
  .refine((v) => v.moment !== "once" || v.once_date === "" || v.once_date >= todayWAT(), { message: "Choisis une date à partir d’aujourd’hui.", path: ["once_date"] });

export const broadcastSchema = z.object({
  message: required(500, "Écris le message."),
  target_code_id: z.union([z.literal(""), z.uuid()]),
});

/** Transforme une erreur Zod en { champ: message } pour l'afficher sous le champ. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
