"use client";

import { Download, Mail } from "lucide-react";
import { useState, useTransition } from "react";
import { Spinner } from "@/components/form";
import { Button, Notice, buttonClass } from "@/components/ui";
import { emailMonthlyReportAction } from "@/lib/actions/participant";

/** Télécharger le rapport du mois en PDF, ou le recevoir par mail. */
export function ReportActions({ month, label, email }: { month: string; label: string; email: string }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const send = () =>
    start(async () => {
      setNote(null);
      try {
        const r = await emailMonthlyReportAction(month);
        setNote({ ok: r.ok, text: r.message ?? (r.ok ? "Rapport envoyé." : "L’envoi a échoué.") });
      } catch {
        setNote({ ok: false, text: "Pas de connexion. Réessaie dès que le réseau revient." });
      }
    });

  return (
    <div className="rounded-[22px] bg-surface p-5 ring-1 ring-inset ring-line/80">
      <p className="eyebrow">Rapport mensuel</p>
      <p className="mt-2 font-serif text-[26px] leading-[1.1] text-navy">
        Ton mois de <em className="text-accent">{label.toLowerCase()}</em> en une page.
      </p>
      <p className="mt-2 text-sm leading-relaxed text-muted">Fiches, reporting financier, épargne et planification, réunis dans un PDF que tu peux garder ou partager.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <a href={`/api/rapport?mois=${month}`} download className={buttonClass({ variant: "primary", block: true })}>
          <Download className="size-4" aria-hidden="true" /> Télécharger le PDF
        </a>
        <Button type="button" variant="soft" block onClick={send} disabled={pending}>
          {pending ? <Spinner /> : <Mail className="size-4" aria-hidden="true" />} Recevoir par mail
        </Button>
      </div>
      {note ? <Notice tone={note.ok ? "ok" : "no"} className="mt-3">{note.text}</Notice> : <p className="mt-3 text-xs text-faint">Le mail part à {email}.</p>}
    </div>
  );
}
