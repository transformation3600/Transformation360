export type Role = "participant" | "admin" | "super_admin";
export type AccountStatus = "active" | "suspended" | "pending";
export type Frequency = "daily" | "weekly" | "monthly";
export type SavingsAnswer = "yes" | "free" | "no";
export type TxKind = "in" | "out";

export type Profile = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  whatsapp: string;
  country: string;
  city: string | null;
  institution: string | null;
  role: Role;
  status: AccountStatus;
  access_code_id: string | null;
  leaderboard_public: boolean;
  reminder_morning: string | null;
  reminder_evening: string | null;
  last_seen_at: string | null;
  created_at: string;
  /** Compte non activé : date de sa demande de code à l'équipe, s'il en a fait une. */
  code_requested_at?: string | null;
  /** Suite donnée par l'équipe : vide tant que la demande attend. */
  code_request_status?: "contacted" | "declined" | null;
};

export type SheetAction = { label: string; done: boolean };
export type SheetObjective = { title: string; achievement: number | null; actions: SheetAction[] };
export type SheetPayload = {
  objectives: SheetObjective[];
  lesson: string;
  mood: string;
  mood_note: string;
};

export type Transaction = {
  id: string;
  tx_date: string;
  kind: TxKind;
  label: string;
  amount: number;
  created_at?: string;
};

export type Enrollment = {
  id: string;
  frequency: Frequency;
  base_amount: number;
  effective_from: string;
  is_initial: boolean;
  created_at: string;
};

export type SavingsEntry = {
  frequency: Frequency;
  period_index: number;
  answer: SavingsAnswer;
  amount: number;
  expected_amount: number;
};

export type Stats = {
  sheets_filled: number;
  sheets_days: number;
  sheets_pct: number;
  savings_ok: number;
  savings_due: number;
  savings_pct: number;
  savings_total: number;
  score: number;
};

export type LeaderRow = {
  rank: number;
  display_name: string;
  sheets_pct: number;
  savings_pct: number;
  score: number;
  is_me: boolean;
};

export type AdminParticipant = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  whatsapp: string;
  country: string;
  city: string | null;
  institution: string | null;
  status: AccountStatus;
  created_at: string;
  last_seen_at: string | null;
  code: string | null;
  session_name: string | null;
  level_frequency: Frequency | null;
  level_base: number | null;
  sheets_pct: number;
  savings_pct: number;
  savings_total: number;
  score: number;
};

/** Résultat standard d'une action serveur. */
export type ActionResult = {
  ok: boolean;
  message?: string;
  fields?: Record<string, string>;
  requiresTurnstile?: boolean;
  /** Inscription : un code vient d'être envoyé par mail, il reste à le saisir. */
  needsCode?: boolean;
  /** Valeurs déjà validées, à renvoyer avec l'étape suivante. */
  values?: Record<string, string>;
};

export type TrainingVideo = {
  id: string;
  title: string;
  youtube_id: string;
  position: number;
};

/** Une formation : un parcours fait d'une ou plusieurs vidéos, dans l'ordre. */
export type Training = {
  id: string;
  title: string;
  description: string | null;
  is_published: boolean;
  created_at: string;
  videos: TrainingVideo[];
};

export type Book = {
  id: string;
  title: string;
  description: string | null;
  cover_object_key: string | null;
  file_size: number;
  is_published: boolean;
  created_at: string;
};
