"use client";

import { useState, useTransition } from "react";
import { Spinner } from "@/components/form";
import { Button, Card, CardTitle, Notice } from "@/components/ui";
import { saveMonthPlanAction, saveMonthReviewAction, saveWeekPlanAction, saveWeekReviewAction } from "@/lib/actions/participant";
import { cx } from "@/lib/format";
import type { ActionResult } from "@/lib/types";

const LEVELS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const pad = (list: string[], n: number) => Array.from({ length: n }, (_, i) => list[i] ?? "");
const trimList = (list: string[]) => list.map((v) => v.trim());

function NumberedList({ values, onChange, placeholder, max }: { values: string[]; onChange: (v: string[]) => void; placeholder: string; max: number }) {
  return (
    <ol className="space-y-0.5">
      {values.map((v, i) => (
        <li key={i} className="flex items-baseline gap-3">
          <span className="w-5 shrink-0 text-right font-serif text-lg italic text-accent tnum">{i + 1}</span>
          <input
            value={v}
            maxLength={max}
            placeholder={placeholder}
            aria-label={`${placeholder} ${i + 1}`}
            onChange={(e) => onChange(values.map((x, k) => (k === i ? e.target.value : x)))}
            className="field-quiet"
          />
        </li>
      ))}
    </ol>
  );
}

function useSaver() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      setResult(null);
      try {
        setResult(await fn());
      } catch {
        setResult({ ok: false, message: "Pas de connexion. Réessaie dès que le réseau revient." });
      }
    });
  return { pending, result, run };
}

function SaveBar({ pending, result, label }: { pending: boolean; result: ActionResult | null; label: string }) {
  return (
    <div className="space-y-3">
      {result?.message && <Notice tone={result.ok ? "ok" : "no"}>{result.message}</Notice>}
      <Button type="submit" size="lg" block disabled={pending}>
        {pending && <Spinner />} {label}
      </Button>
    </div>
  );
}

export type WeekPlan = { objectives: string[]; book_title: string; book_author: string; book_reason: string; resolutions: string[] };

export function WeekPlanForm({ week, initial }: { week: number; initial: WeekPlan }) {
  const [objectives, setObjectives] = useState(pad(initial.objectives, 7));
  const [resolutions, setResolutions] = useState(pad(initial.resolutions, 5));
  const [book, setBook] = useState({ title: initial.book_title, author: initial.book_author, reason: initial.book_reason });
  const { pending, result, run } = useSaver();

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveWeekPlanAction({ week, objectives: trimList(objectives), resolutions: trimList(resolutions), book_title: book.title, book_author: book.author, book_reason: book.reason }));
      }}
    >
      <Card>
        <CardTitle>Mes principaux objectifs de la semaine</CardTitle>
        <NumberedList values={objectives} onChange={setObjectives} placeholder="Objectif" max={300} />
      </Card>
      <Card>
        <CardTitle>Le livre à lire cette semaine</CardTitle>
        <div className="space-y-3">
          <input value={book.title} onChange={(e) => setBook({ ...book, title: e.target.value })} maxLength={200} placeholder="Titre" aria-label="Titre du livre" className="field" />
          <input value={book.author} onChange={(e) => setBook({ ...book, author: e.target.value })} maxLength={120} placeholder="Auteur" aria-label="Auteur du livre" className="field" />
          <textarea value={book.reason} onChange={(e) => setBook({ ...book, reason: e.target.value })} maxLength={500} rows={2} placeholder="Pourquoi ce livre ?" aria-label="Raison de ce choix" className="field resize-none" />
        </div>
      </Card>
      <Card>
        <CardTitle>Mes résolutions de la semaine</CardTitle>
        <NumberedList values={resolutions} onChange={setResolutions} placeholder="Résolution" max={300} />
      </Card>
      <SaveBar pending={pending} result={result} label="Enregistrer ma planification" />
    </form>
  );
}

export type MonthPlan = { objectives: string[]; books: string[]; trainings: string[] };

export function MonthPlanForm({ month, initial }: { month: number; initial: MonthPlan }) {
  const [objectives, setObjectives] = useState(pad(initial.objectives, 10));
  const [books, setBooks] = useState(pad(initial.books, 4));
  const [trainings, setTrainings] = useState(pad(initial.trainings, 3));
  const { pending, result, run } = useSaver();

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveMonthPlanAction({ month, objectives: trimList(objectives), books: trimList(books), trainings: trimList(trainings) }));
      }}
    >
      <Card>
        <CardTitle>Mes principaux objectifs du mois</CardTitle>
        <NumberedList values={objectives} onChange={setObjectives} placeholder="Objectif" max={300} />
      </Card>
      <Card>
        <CardTitle>Liste des livres à lire</CardTitle>
        <NumberedList values={books} onChange={setBooks} placeholder="Livre" max={200} />
      </Card>
      <Card>
        <CardTitle>Formations ou conférences à suivre</CardTitle>
        <NumberedList values={trainings} onChange={setTrainings} placeholder="Formation" max={200} />
      </Card>
      <SaveBar pending={pending} result={result} label="Enregistrer ma planification" />
    </form>
  );
}

export type Review = { review_feeling: string; review_learned: string; review_achievement: number | null; review_lessons: string };

export function ReviewForm({ scope, n, initial }: { scope: "week" | "month"; n: number; initial: Review }) {
  const [v, setV] = useState(initial);
  const { pending, result, run } = useSaver();
  const what = scope === "week" ? "de la semaine" : "du mois";

  const area = (key: "review_feeling" | "review_learned" | "review_lessons", label: string, placeholder: string) => (
    <div>
      <label htmlFor={key} className="eyebrow block">{label}</label>
      <textarea id={key} value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} rows={3} maxLength={1000} placeholder={placeholder} className="field mt-2 resize-none" />
    </div>
  );

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => (scope === "week" ? saveWeekReviewAction({ week: n, ...v }) : saveMonthReviewAction({ month: n, ...v })));
      }}
    >
      <Card className="space-y-6">
        <h2 className="text-[17px] font-semibold tracking-tight text-navy">Mon bilan {what}</h2>
        {area("review_feeling", "Mon sentiment global", "Comment je me sens en regardant cette période ?")}
        {area("review_learned", "Ce que j’ai appris", "Ce que cette période m’a enseigné.")}
        <div>
          <p className="eyebrow">Niveau d’atteinte de mes objectifs</p>
          <div role="radiogroup" aria-label="Niveau d’atteinte de mes objectifs" className="mt-2 grid grid-cols-5 gap-1.5">
            {LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={v.review_achievement === l}
                onClick={() => setV({ ...v, review_achievement: v.review_achievement === l ? null : l })}
                className={cx("h-11 rounded-full text-[13px] font-semibold tnum transition-colors", v.review_achievement === l ? "bg-navy text-white" : "border border-line bg-surface text-ink/75 hover:border-brand/40")}
              >
                {l} %
              </button>
            ))}
          </div>
        </div>
        {area("review_lessons", "Leçons principales", "Ce que je garde pour la suite.")}
        <p className="text-xs text-faint">Ton bilan reste privé : toi seul peux le lire.</p>
      </Card>
      <SaveBar pending={pending} result={result} label="Enregistrer mon bilan" />
    </form>
  );
}
