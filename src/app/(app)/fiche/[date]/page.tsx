import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SheetEditor } from "@/components/app/sheet-editor";
import { Page, PageHeader } from "@/components/app/shell";
import { requireParticipant } from "@/lib/dal";
import { getSheet } from "@/lib/data";
import { addDays, capitalize, formatLong, isIsoDate, todayWAT } from "@/lib/dates";

export const metadata: Metadata = { title: "Fiche du jour" };

export default async function FichePage({ params }: PageProps<"/fiche/[date]">) {
  const [{ userId }, { date }] = await Promise.all([requireParticipant(), params]);
  const today = todayWAT();
  // On peut préparer demain ; on ne remplit pas un futur plus lointain.
  if (!isIsoDate(date) || date > addDays(today, 1)) notFound();

  const sheet = await getSheet(date);
  const locked = date < addDays(today, -7);

  return (
    <Page>
      <PageHeader back={`/aujourdhui${date === today ? "" : `?date=${date > today ? today : date}`}`} eyebrow={capitalize(formatLong(date))} title="Ma fiche" accent={date === today ? "du jour." : date > today ? "de demain." : "de ce jour."}>
        <p>Le matin, un à cinq objectifs et leur plan d’action. Le soir, tu coches et tu notes.</p>
      </PageHeader>
      <SheetEditor
        key={date}
        userId={userId}
        date={date}
        locked={locked}
        initial={sheet ? { objectives: sheet.objectives, lesson: sheet.lesson, mood: sheet.mood, mood_note: sheet.mood_note } : null}
      />
    </Page>
  );
}
