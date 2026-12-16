"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Spinner } from "@/components/form";
import { Button, Notice } from "@/components/ui";
import { chooseLevelAction, markSavingsAction } from "@/lib/actions/participant";
import { cx, fcfa } from "@/lib/format";
import type { Frequency, SavingsAnswer } from "@/lib/types";

type MarkerProps = { frequency: Frequency; index: number; expected: number; flexible?: boolean; current?: { answer: SavingsAnswer; amount: number } };

/** Les trois réponses d'une échéance : OUI, Libre (montant saisi) ou NON. */
export function SavingsMarker({ frequency, index, expected, flexible = false, current }: MarkerProps) {
  const router = useRouter();
  const [free, setFree] = useState(flexible || current?.answer === "free");
  const [amount, setAmount] = useState(current?.answer === "free" ? String(current.amount) : "");
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  const mark = (answer: SavingsAnswer, value: number | null = null) =>
    start(async () => {
      setError("");
      try {
        const result = await markSavingsAction({ frequency, index, answer, amount: value });
        if (!result.ok) return setError(result.message ?? "L’enregistrement a échoué.");
        if (answer !== "free") setFree(false);
        router.refresh();
      } catch {
        setError("Pas de connexion. Réessaie dès que le réseau revient.");
      }
    });

  const choice = (answer: SavingsAnswer, label: string, on: string) => {
    const active = answer === "free" ? free : !free && current?.answer === answer;
    return (
      <button
        type="button"
        aria-pressed={active}
        disabled={pending}
        onClick={() => (answer === "free" ? setFree(true) : mark(answer))}
        className={cx("h-13 rounded-2xl text-sm font-bold tracking-wide transition-colors disabled:opacity-60", active ? on : "border border-line bg-surface text-ink/75 hover:border-brand/40")}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="space-y-3">
      {!flexible && (
        <div className="grid grid-cols-3 gap-2">
          {choice("yes", "OUI", "bg-ok text-white")}
          {choice("free", "Libre", "bg-accent text-accent-ink")}
          {choice("no", "NON", "bg-no text-white")}
        </div>
      )}

      {free && (
        <form
          className="animate-rise space-y-2.5 rounded-3xl bg-accent-50 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(amount.replace(/\s/g, ""));
            if (!Number.isInteger(n) || n <= 0) return setError("Saisis le montant réellement épargné, en francs CFA.");
            mark("free", n);
          }}
        >
          <label htmlFor="free-amount" className="block text-sm font-semibold text-accent-deep">
            {flexible ? "Combien as-tu mis de côté ?" : "Montant réellement épargné"}
          </label>
          <input id="free-amount" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d\s]/g, ""))} inputMode="numeric" autoComplete="off" placeholder={flexible ? "Ex. 500 F" : `Prévu : ${fcfa(expected)}`} className="field text-xl font-semibold tnum" />
          <p className="text-[13px] text-accent-deep/80">
            {flexible ? "Aucun montant minimum : note simplement ce que tu as pu épargner." : "Plus ou moins que prévu, c’est permis. L’essentiel, c’est d’épargner à chaque échéance."}
          </p>
          <Button type="submit" variant="accent" block disabled={pending}>
            {pending && <Spinner />} {flexible ? "Enregistrer mon épargne" : "Enregistrer ce montant"}
          </Button>
        </form>
      )}

      {flexible && (
        <Button type="button" variant="outline" block disabled={pending} onClick={() => mark("no")}>
          {pending && <Spinner />} Je n’ai rien épargné pour cette journée
        </Button>
      )}

      {error && <Notice tone="no">{error}</Notice>}
      {!flexible && (
        <p className="text-[13px] leading-relaxed text-muted">
          <strong className="font-semibold text-ink">OUI</strong> : j’ai épargné le montant prévu. <strong className="font-semibold text-ink">Libre</strong> : j’ai épargné un autre montant. <strong className="font-semibold text-ink">NON</strong> : je n’ai rien épargné.
        </p>
      )}
    </div>
  );
}

export function ChooseLevelButton({ frequency, base, current, disabled }: { frequency: Frequency; base: number; current: boolean; disabled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  if (current) return <span className="rounded-full bg-ok-50 px-3.5 py-2 text-xs font-bold text-ok">Mon niveau</span>;
  return (
    <div className="text-right">
      <Button
        type="button"
        variant="accent"
        size="sm"
        disabled={disabled || pending}
        onClick={() =>
          start(async () => {
            setError("");
            try {
              const result = await chooseLevelAction({ frequency, base });
              if (!result.ok) return setError(result.message ?? "Impossible de choisir ce niveau.");
              router.push("/epargne");
              router.refresh();
            } catch {
              setError("Pas de connexion.");
            }
          })
        }
      >
        {pending && <Spinner />} Choisir
      </Button>
      {error && <p role="alert" className="mt-1.5 max-w-[14rem] text-xs text-no">{error}</p>}
    </div>
  );
}
