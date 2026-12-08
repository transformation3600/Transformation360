"use client";

import { Check, Plus, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Spinner } from "@/components/form";
import { Badge, Button, Card, Notice, Ring } from "@/components/ui";
import { cx } from "@/lib/format";
import type { SheetObjective, SheetPayload } from "@/lib/types";
import { sendOrQueue } from "@/stores/outbox";

const MAX = 5;
const LEVELS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const MOODS: Array<[string, string]> = [
  ["fier", "Fier de moi"], ["motive", "Motivé"], ["serein", "Serein"], ["fatigue", "Fatigué"], ["decu", "Déçu"], ["stresse", "Stressé"],
];

const blank = (): SheetObjective => ({ title: "", achievement: null, actions: [{ label: "", done: false }] });

type Props = { userId: string; date: string; initial: SheetPayload | null; locked: boolean };

export function SheetEditor({ userId, date, initial, locked }: Props) {
  const router = useRouter();
  const [objectives, setObjectives] = useState<SheetObjective[]>(initial?.objectives.length ? initial.objectives : [blank()]);
  const [lesson, setLesson] = useState(initial?.lesson ?? "");
  const [mood, setMood] = useState(initial?.mood ?? "");
  const [moodNote, setMoodNote] = useState(initial?.mood_note ?? "");
  const [pending, start] = useTransition();
  const [feedback, setFeedback] = useState<{ tone: "ok" | "no" | "accent"; text: string } | null>(null);

  const average = useMemo(() => {
    const rated = objectives.filter((o) => o.achievement !== null);
    return rated.length ? Math.round(rated.reduce((s, o) => s + (o.achievement as number), 0) / rated.length) : null;
  }, [objectives]);

  const patch = (i: number, change: Partial<SheetObjective>) => setObjectives((list) => list.map((o, k) => (k === i ? { ...o, ...change } : o)));
  const patchAction = (i: number, j: number, change: Partial<SheetObjective["actions"][number]>) =>
    patch(i, { actions: objectives[i].actions.map((a, k) => (k === j ? { ...a, ...change } : a)) });

  const save = () => {
    setFeedback(null);
    const cleaned: SheetObjective[] = objectives
      .map((o) => ({ ...o, title: o.title.trim(), actions: o.actions.map((a) => ({ ...a, label: a.label.trim() })).filter((a) => a.label) }))
      .filter((o) => o.title);
    if (cleaned.length === 0) return setFeedback({ tone: "no", text: "Écris au moins un objectif pour enregistrer ta fiche." });

    start(async () => {
      const result = await sendOrQueue({
        id: crypto.randomUUID(), userId, kind: "sheet", date,
        payload: { objectives: cleaned, lesson: lesson.trim(), mood, mood_note: moodNote.trim() },
      });
      if (!result.ok) return setFeedback({ tone: "no", text: result.message ?? "L’enregistrement a échoué." });
      setObjectives(cleaned);
      if (result.queued) return setFeedback({ tone: "accent", text: "Pas de connexion : ta fiche est gardée sur ton téléphone et partira dès le retour du réseau." });
      setFeedback({ tone: "ok", text: cleaned.every((o) => o.achievement !== null) ? "Fiche enregistrée. Elle compte dans ta régularité." : "Fiche enregistrée. Ce soir, note le niveau de chaque objectif." });
      router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      {locked && <Notice tone="accent">Cette fiche a plus de sept jours : elle reste consultable, mais n’est plus modifiable. C’est ce qui garde ton historique honnête.</Notice>}

      <fieldset disabled={locked || pending} className="space-y-4 disabled:opacity-100">
        {objectives.map((o, i) => (
          <Card key={i} className="animate-rise">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-semibold tracking-tight text-navy">
                <span className="mr-2 font-serif text-2xl italic text-accent">{i + 1}</span>Objectif
              </h2>
              {objectives.length > 1 && !locked && (
                <button type="button" onClick={() => setObjectives((l) => l.filter((_, k) => k !== i))} className="inline-flex items-center gap-1.5 rounded-full bg-no-50 px-3 py-1.5 text-xs font-semibold text-no">
                  <Trash2 className="size-3.5" aria-hidden="true" /> Retirer
                </button>
              )}
            </div>

            <label className="sr-only" htmlFor={`o-${i}`}>Objectif {i + 1}</label>
            <textarea
              id={`o-${i}`}
              value={o.title}
              onChange={(e) => patch(i, { title: e.target.value })}
              rows={2}
              maxLength={300}
              placeholder="Ex. : terminer et réviser le chapitre 3 avant 18 heures"
              className="field mt-4 resize-none"
            />

            <p className="eyebrow mt-6">Plan d’action</p>
            <ul className="mt-2 space-y-1">
              {o.actions.map((a, j) => (
                <li key={j} className="flex items-center gap-3">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={a.done}
                    aria-label={a.done ? "Action réalisée" : "Marquer l’action comme réalisée"}
                    onClick={() => patchAction(i, j, { done: !a.done })}
                    className={cx(
                      "grid size-7 shrink-0 place-items-center rounded-lg border-2 transition-colors",
                      a.done ? "border-ok bg-ok text-white" : "border-line bg-surface text-transparent",
                    )}
                  >
                    <Check className="size-4" strokeWidth={3} aria-hidden="true" />
                  </button>
                  <input
                    value={a.label}
                    onChange={(e) => patchAction(i, j, { label: e.target.value })}
                    maxLength={200}
                    placeholder="6 h 30 : relire le cours"
                    aria-label={`Action ${j + 1}`}
                    className={cx("field-quiet", a.done && "text-muted line-through decoration-line")}
                  />
                  {!locked && (
                    <button type="button" aria-label="Supprimer l’action" onClick={() => patch(i, { actions: o.actions.filter((_, k) => k !== j) })} className="grid size-8 shrink-0 place-items-center rounded-lg text-faint hover:bg-paper hover:text-no">
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {!locked && o.actions.length < 20 && (
              <button type="button" onClick={() => patch(i, { actions: [...o.actions, { label: "", done: false }] })} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3.5 py-2 text-[13px] font-semibold text-navy">
                <Plus className="size-4" aria-hidden="true" /> Ajouter une action
              </button>
            )}

            <p className="eyebrow mt-7">Le soir : niveau d’atteinte</p>
            <div role="radiogroup" aria-label={`Niveau d’atteinte de l’objectif ${i + 1}`} className="mt-2 grid grid-cols-5 gap-1.5">
              {LEVELS.map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={o.achievement === v}
                  onClick={() => patch(i, { achievement: o.achievement === v ? null : v })}
                  className={cx(
                    "h-11 rounded-full text-[13px] font-semibold tnum transition-colors",
                    o.achievement === v ? "bg-navy text-white" : "border border-line bg-surface text-ink/75 hover:border-brand/40",
                  )}
                >
                  {v} %
                </button>
              ))}
            </div>
          </Card>
        ))}

        {!locked &&
          (objectives.length < MAX ? (
            <Button type="button" variant="soft" size="lg" block onClick={() => setObjectives((l) => [...l, blank()])}>
              <Plus className="size-4" aria-hidden="true" /> Ajouter un objectif
            </Button>
          ) : (
            <p className="text-center text-sm text-muted">Maximum atteint : cinq objectifs par jour. Mieux vaut peu d’objectifs, bien tenus.</p>
          ))}

        <Card>
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-[17px] font-semibold tracking-tight text-navy">Mon bilan de la journée</h2>
              <p className="mt-1 text-sm text-muted">La moyenne des niveaux d’atteinte de tes objectifs.</p>
            </div>
            <Ring value={average ?? 0} size={72} stroke={7} tone="brand">
              <span className="text-lg font-bold text-navy tnum">{average ?? "–"}</span>
            </Ring>
          </div>

          <label htmlFor="lesson" className="eyebrow mt-6 block">Ma leçon de la journée</label>
          <textarea id="lesson" value={lesson} onChange={(e) => setLesson(e.target.value)} rows={3} maxLength={1000} placeholder="Quand mon téléphone est loin de moi, je travaille deux fois plus vite." className="field mt-2 resize-none" />

          <p className="eyebrow mt-6">Mon ressenti</p>
          <div role="radiogroup" aria-label="Mon ressenti de la journée" className="mt-2 flex flex-wrap gap-2">
            {MOODS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={mood === key}
                onClick={() => setMood(mood === key ? "" : key)}
                className={cx("rounded-full px-4 py-2 text-sm font-medium transition-colors", mood === key ? "bg-accent text-accent-ink" : "border border-line bg-surface text-ink/75 hover:border-accent/60")}
              >
                {label}
              </button>
            ))}
          </div>
          <input value={moodNote} onChange={(e) => setMoodNote(e.target.value)} maxLength={300} placeholder="Quelques mots de plus (facultatif)" aria-label="Précision sur mon ressenti" className="field mt-3" />
          <p className="mt-3 text-xs text-faint">Ta leçon et ton ressenti restent privés : toi seul peux les lire.</p>
        </Card>
      </fieldset>

      {feedback && <Notice tone={feedback.tone}>{feedback.text}</Notice>}

      {!locked && (
        <div className="sticky bottom-24 z-20 lg:bottom-6">
          <Button type="button" size="lg" block onClick={save} disabled={pending} className="shadow-[0_18px_36px_-14px_rgb(0_74_173/0.6)]">
            {pending && <Spinner />} Enregistrer ma fiche
            {average !== null && <Badge tone="accent" className="ml-1">{average} %</Badge>}
          </Button>
        </div>
      )}
    </div>
  );
}
