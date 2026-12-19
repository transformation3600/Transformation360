import "server-only";
import { addDays } from "@/lib/dates";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Book, Enrollment, LeaderRow, SavingsEntry, SheetObjective, Stats, Training, Transaction } from "@/lib/types";

// Lectures du participant. Toutes passent par le client de session : la RLS
// garantit qu'on ne lit jamais que ses propres lignes, même en cas d'erreur ici.

export type Sheet = {
  sheet_date: string;
  lesson: string;
  mood: string;
  mood_note: string;
  is_complete: boolean;
  objectives: SheetObjective[];
};

type RawSheet = {
  sheet_date: string;
  lesson: string | null;
  mood: string | null;
  mood_note: string | null;
  is_complete: boolean;
  daily_objectives: Array<{
    position: number;
    title: string;
    achievement: number | null;
    objective_actions: Array<{ position: number; label: string; done: boolean }>;
  }>;
};

export async function getSheet(date: string): Promise<Sheet | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("daily_sheets")
    .select("sheet_date, lesson, mood, mood_note, is_complete, daily_objectives(position, title, achievement, objective_actions(position, label, done))")
    .eq("sheet_date", date)
    .maybeSingle<RawSheet>();
  if (!data) return null;
  return {
    sheet_date: data.sheet_date,
    lesson: data.lesson ?? "",
    mood: data.mood ?? "",
    mood_note: data.mood_note ?? "",
    is_complete: data.is_complete,
    objectives: [...data.daily_objectives]
      .sort((a, b) => a.position - b.position)
      .map((o) => ({
        title: o.title,
        achievement: o.achievement,
        actions: [...o.objective_actions].sort((a, b) => a.position - b.position).map((a) => ({ label: a.label, done: a.done })),
      })),
  };
}

export const dayAverage = (objectives: SheetObjective[]): number | null => {
  const rated = objectives.filter((o) => o.achievement !== null);
  if (rated.length === 0) return null;
  return Math.round(rated.reduce((s, o) => s + (o.achievement as number), 0) / rated.length);
};

/** Dates (parmi un intervalle) où une fiche du jour existe. */
export async function getSheetDates(from: string, to: string): Promise<Set<string>> {
  const supabase = await createClient();
  const { data } = await supabase.from("daily_sheets").select("sheet_date").gte("sheet_date", from).lte("sheet_date", to);
  return new Set((data ?? []).map((r) => r.sheet_date as string));
}

export async function getTransactions(from: string, to: string): Promise<Transaction[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("transactions")
    .select("id, tx_date, kind, label, amount, created_at")
    .gte("tx_date", from)
    .lte("tx_date", to)
    .order("created_at", { ascending: true });
  return (data ?? []) as Transaction[];
}

export function totals(list: Transaction[]) {
  let income = 0;
  let spent = 0;
  let biggest: Transaction | null = null;
  for (const t of list) {
    if (t.kind === "in") income += t.amount;
    else {
      spent += t.amount;
      if (!biggest || t.amount > biggest.amount) biggest = t;
    }
  }
  return { income, spent, balance: income - spent, biggest };
}

export async function getChallenge(): Promise<{ enrollments: Enrollment[]; entries: SavingsEntry[] }> {
  const supabase = await createClient();
  const [e, s] = await Promise.all([
    supabase.from("challenge_enrollments").select("id, frequency, base_amount, effective_from, is_initial, created_at"),
    supabase.from("savings_entries").select("frequency, period_index, answer, amount, expected_amount"),
  ]);
  return { enrollments: (e.data ?? []) as Enrollment[], entries: (s.data ?? []) as SavingsEntry[] };
}

const NO_STATS: Stats = { sheets_filled: 0, sheets_days: 1, sheets_pct: 0, savings_ok: 0, savings_due: 0, savings_pct: 0, savings_total: 0, score: 0 };

export async function getMyStats(): Promise<Stats> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_stats");
  const row = Array.isArray(data) ? data[0] : data;
  return row ? { ...row, savings_total: Number(row.savings_total) } : NO_STATS;
}

/** Nombre de jours de suite avec une fiche remplie (la série tient jusqu'à ce soir). */
export async function getStreak(today: string): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("daily_sheets")
    .select("sheet_date")
    .eq("is_complete", true)
    .lte("sheet_date", today)
    .order("sheet_date", { ascending: false })
    .limit(400);
  const days = new Set((data ?? []).map((d) => d.sheet_date as string));
  let cursor = days.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export async function getLeaderboard(): Promise<LeaderRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("leaderboard");
  return (data ?? []) as LeaderRow[];
}

const TRAINING = "id, title, description, is_published, created_at, videos:training_videos(id, title, youtube_id, position)";

const withOrderedVideos = (training: Training): Training => ({
  ...training,
  videos: [...(training.videos ?? [])].sort((a, b) => a.position - b.position),
});

/** Formations vidéo. La RLS ne montre au participant que celles qui sont publiées. */
export async function getTrainings(): Promise<Training[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("trainings").select(TRAINING).order("created_at", { ascending: false });
  return ((data ?? []) as Training[]).map(withOrderedVideos);
}

// ---------------------------------------------------------------------------
// Vitrine d'un compte non activé. La RLS ne lui montre ni formation ni livre :
// le serveur lit donc lui-même le catalogue publié et n'en renvoie que de quoi
// donner envie. Jamais l'identifiant d'une vidéo, jamais un fichier.
// ---------------------------------------------------------------------------
export type TrainingTeaser = { id: string; title: string; description: string | null; videos: number; created_at: string };

export async function getTrainingTeasers(): Promise<TrainingTeaser[]> {
  if (!env.supabaseServiceKey) return [];
  const { data } = await createAdminClient()
    .from("trainings")
    .select("id, title, description, created_at, videos:training_videos(id)")
    .eq("is_published", true)
    .order("created_at", { ascending: false });
  return ((data ?? []) as Array<Omit<TrainingTeaser, "videos"> & { videos: unknown[] | null }>)
    .map((t) => ({ id: t.id, title: t.title, description: t.description, created_at: t.created_at, videos: t.videos?.length ?? 0 }))
    .filter((t) => t.videos > 0);
}

export async function getBookTeasers(): Promise<Book[]> {
  if (!env.supabaseServiceKey) return [];
  const { data } = await createAdminClient()
    .from("books")
    .select("id, title, description, cover_object_key, file_size, is_published, created_at")
    .eq("is_published", true)
    .order("created_at", { ascending: false });
  return (data ?? []) as Book[];
}

export async function getTraining(id: string): Promise<Training | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("trainings").select(TRAINING).eq("id", id).maybeSingle<Training>();
  return data ? withOrderedVideos(data) : null;
}

/** Bibliothèque publiée pour les participants ; l'accès est filtré par RLS. */
export async function getBooks(): Promise<Book[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("books")
    .select("id, title, description, cover_object_key, file_size, is_published, created_at")
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Could not load the book library.", error);
    throw new Error("La bibliothèque n’est pas disponible pour le moment.");
  }
  return (data ?? []) as Book[];
}

export async function getBook(id: string): Promise<Book | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("books")
    .select("id, title, description, cover_object_key, file_size, is_published, created_at")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("Could not load a book from the library.", error);
    throw new Error("Ce livre n’est pas disponible pour le moment.");
  }
  return data as Book | null;
}
