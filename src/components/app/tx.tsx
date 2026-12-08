"use client";

import { ArrowDownLeft, ArrowUpRight, Pencil, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Spinner } from "@/components/form";
import { Button, Card, CardTitle, Empty, Notice } from "@/components/ui";
import { deleteTransactionAction, updateTransactionAction } from "@/lib/actions/participant";
import { cx, fcfa } from "@/lib/format";
import type { Transaction, TxKind } from "@/lib/types";
import { sendOrQueue } from "@/stores/outbox";

function KindSwitch({ value, onChange }: { value: TxKind; onChange: (k: TxKind) => void }) {
  return (
    <div role="radiogroup" aria-label="Type de mouvement" className="grid grid-cols-2 gap-1 rounded-2xl bg-paper p-1">
      {(["in", "out"] as const).map((k) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={value === k}
          onClick={() => onChange(k)}
          className={cx(
            "flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors",
            value === k ? (k === "in" ? "bg-ok text-white" : "bg-no text-white") : "text-ink/70",
          )}
        >
          {k === "in" ? <ArrowDownLeft className="size-4" aria-hidden="true" /> : <ArrowUpRight className="size-4" aria-hidden="true" />}
          {k === "in" ? "Entrée" : "Sortie"}
        </button>
      ))}
    </div>
  );
}

const parseAmount = (raw: string) => {
  const n = Number(raw.replace(/\s/g, ""));
  return Number.isInteger(n) && n > 0 ? n : null;
};

type FormProps = { userId: string; date: string; editing?: Transaction; onDone?: () => void };

export function TxForm({ userId, date, editing, onDone }: FormProps) {
  const router = useRouter();
  const [kind, setKind] = useState<TxKind>(editing?.kind ?? "out");
  const [label, setLabel] = useState(editing?.label ?? "");
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ tone: "no" | "accent"; text: string } | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setNote(null);
    const value = parseAmount(amount);
    if (!label.trim()) return setNote({ tone: "no", text: kind === "in" ? "Écris d’où vient cet argent." : "Écris à quoi a servi cet argent." });
    if (value === null) return setNote({ tone: "no", text: "Le montant est un nombre entier supérieur à zéro, en francs CFA." });

    start(async () => {
      const tx: Transaction = { id: editing?.id ?? crypto.randomUUID(), tx_date: date, kind, label: label.trim(), amount: value };
      try {
        const result = editing ? await updateTransactionAction(tx) : await sendOrQueue({ id: tx.id, userId, kind: "tx", payload: tx });
        if (!result.ok) return setNote({ tone: "no", text: result.message ?? Object.values(result.fields ?? {})[0] ?? "L’enregistrement a échoué." });
        if ("queued" in result && result.queued) setNote({ tone: "accent", text: "Pas de connexion : ce mouvement est gardé sur ton téléphone et partira dès le retour du réseau." });
        if (!editing) {
          setLabel("");
          setAmount("");
        }
        onDone?.();
        router.refresh();
      } catch {
        setNote({ tone: "no", text: "Pas de connexion. Réessaie dès que le réseau revient." });
      }
    });
  };

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <KindSwitch value={kind} onChange={setKind} />
      <div>
        <label htmlFor={`label-${editing?.id ?? "new"}`} className="mb-1.5 block text-sm font-medium">
          {kind === "in" ? "D’où vient cet argent ?" : "À quoi a servi cet argent ?"}
        </label>
        <input id={`label-${editing?.id ?? "new"}`} value={label} onChange={(e) => setLabel(e.target.value)} maxLength={140} placeholder={kind === "in" ? "Parents, saisie d’un document…" : "Transport, repas, photocopies…"} className="field" />
      </div>
      <div>
        <label htmlFor={`amount-${editing?.id ?? "new"}`} className="mb-1.5 block text-sm font-medium">Montant en francs CFA</label>
        <input id={`amount-${editing?.id ?? "new"}`} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d\s]/g, ""))} inputMode="numeric" autoComplete="off" placeholder="0" className="field text-xl font-semibold tnum" />
      </div>
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
      <Button type="submit" size="lg" block disabled={pending}>
        {pending && <Spinner />} {editing ? "Enregistrer la correction" : "Ajouter"}
      </Button>
    </form>
  );
}

export function TxList({ userId, date, items }: { userId: string; date: string; items: Transaction[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const remove = (id: string) =>
    start(async () => {
      try {
        await deleteTransactionAction(id);
        router.refresh();
      } catch {}
    });

  return (
    <Card>
      <CardTitle>Mes mouvements du jour</CardTitle>
      {items.length === 0 ? (
        <Empty title="Aucun mouvement noté.">On ne maîtrise que ce que l’on mesure : note chaque franc qui entre et qui sort.</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((t) => (
            <li key={t.id} className="py-3.5 first:pt-0 last:pb-0">
              {editing === t.id ? (
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-sm font-semibold text-navy">Corriger ce mouvement</p>
                    <button type="button" aria-label="Annuler" onClick={() => setEditing(null)} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-paper">
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                  <TxForm userId={userId} date={date} editing={t} onDone={() => setEditing(null)} />
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <span className={cx("grid size-10 shrink-0 place-items-center rounded-2xl", t.kind === "in" ? "bg-ok-50 text-ok" : "bg-no-50 text-no")}>
                    {t.kind === "in" ? <ArrowDownLeft className="size-[18px]" aria-hidden="true" /> : <ArrowUpRight className="size-[18px]" aria-hidden="true" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium leading-snug">{t.label}</p>
                    <p className="text-xs text-muted">{t.kind === "in" ? "Entrée" : "Sortie"}</p>
                  </div>
                  <p className={cx("shrink-0 font-semibold tnum", t.kind === "in" ? "text-ok" : "text-no")}>
                    {t.kind === "in" ? "+ " : "− "}
                    {fcfa(t.amount)}
                  </p>
                  <button type="button" aria-label={`Corriger ${t.label}`} onClick={() => setEditing(t.id)} className="grid size-8 shrink-0 place-items-center rounded-lg text-faint hover:bg-paper hover:text-brand">
                    <Pencil className="size-4" aria-hidden="true" />
                  </button>
                  <button type="button" aria-label={`Supprimer ${t.label}`} disabled={pending} onClick={() => remove(t.id)} className="grid size-8 shrink-0 place-items-center rounded-lg text-faint hover:bg-no-50 hover:text-no">
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
