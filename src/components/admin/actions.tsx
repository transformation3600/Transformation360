"use client";

import { Check, Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Select, TextArea } from "@/components/admin/fields";
import { EMPTY, FormMessage, Spinner, Submit, TextField } from "@/components/form";
import { Button, buttonClass } from "@/components/ui";
import {
  activateAccountAction, broadcastAction, createCodeAction, createReminderAction, createStaffAction, deleteAccountAction, deleteReminderAction, deleteTrainingAction, liftBanAction, recoverStaffEmailAction,
  nudgeAction, removeStaffAction, resolveCodeRequestAction, setStatusAction, toggleCodeAction, toggleReminderAction, toggleTrainingAction,
} from "@/lib/actions/admin";
import type { ActionResult } from "@/lib/types";

/** Bouton qui lance une action serveur, avec confirmation facultative pour les gestes irréversibles. */
export function ActionButton({
  run, children, variant = "soft", size = "sm", confirm, done, block,
}: {
  run: () => Promise<ActionResult>;
  children: React.ReactNode;
  variant?: "soft" | "danger" | "accent" | "primary" | "outline";
  size?: "sm" | "md";
  confirm?: { title: string; text: string; cta: string };
  done?: string;
  block?: boolean;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const go = () =>
    start(async () => {
      dialog.current?.close();
      try {
        const r = await run();
        setNote(r.ok ? (done || r.message ? { ok: true, text: r.message ?? done ?? "" } : null) : { ok: false, text: r.message ?? "L’action a échoué." });
        if (r.ok) router.refresh();
      } catch {
        setNote({ ok: false, text: "Pas de connexion." });
      }
    });

  return (
    <>
      <div className={block ? "w-full" : undefined}>
        <button type="button" disabled={pending} onClick={() => (confirm ? dialog.current?.showModal() : go())} className={buttonClass({ variant, size, block })}>
          {pending && <Spinner />}
          {children}
        </button>
        {note && <p role="status" className={`mt-1.5 text-xs ${note.ok ? "text-ok" : "text-no"}`}>{note.text}</p>}
      </div>
      {confirm && (
        <dialog ref={dialog} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-card bg-surface p-6 text-ink">
          <h2 className="text-xl font-semibold tracking-tight text-navy">{confirm.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">{confirm.text}</p>
          <div className="mt-6 grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => dialog.current?.close()}>Annuler</Button>
            <Button type="button" variant="danger" onClick={go}>{confirm.cta}</Button>
          </div>
        </dialog>
      )}
    </>
  );
}

/** Session à laquelle l'équipe peut rattacher un compte non activé. */
export type CodeOption = { id: string; label: string };

/** Active un compte créé sans code : l'équipe choisit la session, le compte y prend une place. */
function ActivateButton({ id, name, codes, size, block }: { id: string; name: string; codes: CodeOption[]; size: "sm" | "md"; block?: boolean }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();
  const [codeId, setCodeId] = useState(codes.length === 1 ? codes[0].id : "");
  const [error, setError] = useState("");

  const go = () =>
    start(async () => {
      try {
        const r = await activateAccountAction(id, codeId);
        if (!r.ok) return setError(r.message ?? "L’action a échoué.");
        dialog.current?.close();
        router.refresh();
      } catch {
        setError("Pas de connexion.");
      }
    });

  return (
    <>
      <button type="button" onClick={() => { setError(""); dialog.current?.showModal(); }} className={buttonClass({ variant: "accent", size, block })}>
        Activer
      </button>
      <dialog ref={dialog} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-card bg-surface p-6 text-left text-ink">
        <h2 className="text-xl font-semibold tracking-tight text-navy">Activer le compte de {name} ?</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Le compte sera rattaché à la session choisie et y prendra une place. Il aura accès à toute la plateforme, comme s’il avait saisi le code.
        </p>
        {codes.length === 0 ? (
          <p role="alert" className="mt-4 rounded-2xl bg-no-50 px-4 py-3 text-sm text-no">Aucune session n’a de place libre. Crée un code d’accès ou augmente ses places.</p>
        ) : (
          <label className="mt-4 block text-sm font-medium text-ink">
            Session
            <select value={codeId} onChange={(event) => setCodeId(event.target.value)} className="field mt-1.5 appearance-none">
              <option value="">Choisir une session…</option>
              {codes.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </label>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-no">{error}</p>}
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" onClick={() => dialog.current?.close()}>Annuler</Button>
          <Button type="button" variant="accent" disabled={pending || !codeId} onClick={go}>
            {pending && <Spinner />}
            Activer
          </Button>
        </div>
      </dialog>
    </>
  );
}

export function AccountButtons({ id, name, suspended, pending, codes, compact }: { id: string; name: string; suspended: boolean; pending?: boolean; codes?: CodeOption[]; compact?: boolean }) {
  return (
    <div className={compact ? "flex flex-wrap gap-2 md:flex-nowrap md:justify-end" : "grid grid-cols-2 gap-2"}>
      {pending && !suspended && (
        <div className={compact ? undefined : "col-span-2"}>
          <ActivateButton id={id} name={name} codes={codes ?? []} size={compact ? "sm" : "md"} block={!compact} />
        </div>
      )}
      <ActionButton block={!compact} size={compact ? "sm" : "md"} run={() => setStatusAction(id, suspended ? "active" : "suspended")}>
        {suspended ? "Réactiver" : "Suspendre"}
      </ActionButton>
      <ActionButton
        block={!compact}
        size={compact ? "sm" : "md"}
        variant="danger"
        run={() => deleteAccountAction(id)}
        confirm={{ title: `Supprimer le compte de ${name} ?`, text: "Le compte et toutes ses données (fiches, planifications, reporting, épargne) seront effacés définitivement. Cette action ne peut pas être annulée.", cta: "Supprimer" }}
      >
        Supprimer
      </ActionButton>
    </div>
  );
}

/** Suite donnée à une demande de code en attente. */
export function CodeRequestButtons({ id }: { id: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ActionButton variant="soft" run={() => resolveCodeRequestAction(id, "contacted")}>Contacté</ActionButton>
      <ActionButton variant="outline" run={() => resolveCodeRequestAction(id, "declined")}>Classer</ActionButton>
    </div>
  );
}

export const NudgeButton = ({ id }: { id: string }) => (
  <ActionButton variant="accent" run={() => nudgeAction(id)} done="Relance envoyée.">Relancer</ActionButton>
);

export const CodeToggle = ({ id, active }: { id: string; active: boolean }) => (
  <ActionButton variant="outline" run={() => toggleCodeAction(id, !active)}>{active ? "Désactiver" : "Activer"}</ActionButton>
);

export function ReminderButtons({ id, active }: { id: string; active: boolean }) {
  return (
    <div className="flex gap-2">
      <ActionButton variant="outline" run={() => toggleReminderAction(id, !active)}>{active ? "Désactiver" : "Activer"}</ActionButton>
      <ActionButton variant="danger" run={() => deleteReminderAction(id)} confirm={{ title: "Supprimer ce rappel ?", text: "Il ne sera plus envoyé aux participants.", cta: "Supprimer" }}>
        Supprimer
      </ActionButton>
    </div>
  );
}

export const RemoveStaffButton = ({ id, name }: { id: string; name: string }) => (
  <ActionButton variant="danger" run={() => removeStaffAction(id)} confirm={{ title: `Retirer ${name} de l’équipe ?`, text: "Son accès à l’administration sera supprimé définitivement.", cta: "Retirer" }}>
    Retirer
  </ActionButton>
);

export function StaffEmailRecoveryForm({ id, name, email }: { id: string; name: string; email: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [state, action] = useActionState(recoverStaffEmailAction, EMPTY);

  useEffect(() => {
    if (state.ok) {
      dialog.current?.close();
      router.refresh();
    }
  }, [router, state.ok]);

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => dialog.current?.showModal()}>
        Récupérer l’accès
      </Button>
      <dialog ref={dialog} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-card bg-surface p-6 text-ink">
        <h2 className="text-xl font-semibold tracking-tight text-navy">Récupérer le compte de {name}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Adresse actuelle : {email}. Cette action change l’adresse d’authentification, invalide ses sessions OTP et sera inscrite au journal.
          Une alerte sera aussi envoyée à l’ancienne adresse. À effectuer uniquement après vérification d’identité en dehors de la plateforme.
        </p>
        <form action={action} className="mt-4 space-y-4" noValidate>
          <input type="hidden" name="user_id" value={id} />
          <TextField label="Nouvelle adresse mail" name="new_email" type="email" autoComplete="email" required error={state.fields?.new_email} />
          <label className="flex items-start gap-3 text-sm leading-relaxed">
            <input type="checkbox" name="verified" value="yes" required className="mt-1 size-4 accent-[var(--color-brand)]" />
            <span>Je confirme avoir vérifié l’identité de cette personne et son droit à cette adresse.</span>
          </label>
          <FormMessage state={state} />
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => dialog.current?.close()}>Annuler</Button>
            <Submit variant="danger" size="md">Changer l’adresse</Submit>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function CodeForm() {
  const [state, action] = useActionState(createCodeAction, EMPTY);
  return (
    <form action={action} className="space-y-4" noValidate>
      <TextField label="Session de formation" name="session_name" placeholder="Douala, session du 9 janvier 2027" maxLength={120} required error={state.fields?.session_name} />
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Nombre de places" name="seats" type="number" inputMode="numeric" min={1} placeholder="50" required error={state.fields?.seats} />
        <TextField label="Code (facultatif)" name="code" placeholder="T360-DLA-7K3Q" autoCapitalize="characters" maxLength={31} error={state.fields?.code} className="[&_input]:uppercase [&_input]:placeholder:normal-case" />
      </div>
      <p className="-mt-1 text-[13px] text-muted">Sans code saisi, il est généré à partir du nom de la session.</p>
      <FormMessage state={state} />
      <Submit key={state.ok ? state.message : "f"}>Générer le code</Submit>
    </form>
  );
}

type Option = { id: string; label: string };

function TargetSelect({ codes }: { codes: Option[] }) {
  return (
    <Select label="Destinataires" name="target_code_id" defaultValue="">
      <option value="">Tous les participants</option>
      {codes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
    </Select>
  );
}

export function ReminderForm({ codes }: { codes: Option[] }) {
  const [state, action] = useActionState(createReminderAction, EMPTY);
  const [moment, setMoment] = useState("morning");
  return (
    <form action={action} className="space-y-4" noValidate>
      <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-3">
        <Select label="Moment" name="moment" value={moment} onChange={(e) => setMoment(e.target.value)}>
          <option value="morning">Chaque matin</option>
          <option value="evening">Chaque soir</option>
          <option value="sunday">Chaque dimanche</option>
          <option value="month_end">Dernier jour du mois</option>
          <option value="once">Une seule fois</option>
        </Select>
        <TextField label="Heure (Douala)" name="send_time" type="time" defaultValue="06:30" required error={state.fields?.send_time} />
      </div>
      {moment === "once" && <TextField label="Date d’envoi" name="once_date" type="date" required error={state.fields?.once_date} />}
      <Select label="Canal" name="channel" defaultValue="push">
        <option value="push">Notification</option>
        <option value="both">Notification et WhatsApp</option>
        <option value="whatsapp">WhatsApp (dès que le canal sera en place)</option>
      </Select>
      <TargetSelect codes={codes} />
      <TextArea label="Message" name="message" maxLength={500} required error={state.fields?.message} />
      <FormMessage state={state} />
      <Submit>Programmer le rappel</Submit>
    </form>
  );
}

export function BroadcastForm({ codes }: { codes: Option[] }) {
  const [state, action] = useActionState(broadcastAction, EMPTY);
  return (
    <form action={action} className="space-y-4" noValidate>
      <TargetSelect codes={codes} />
      <TextArea label="Message" name="message" maxLength={500} required error={state.fields?.message} />
      <FormMessage state={state} />
      <Submit variant="accent">Envoyer maintenant</Submit>
    </form>
  );
}

export function StaffForm() {
  const [state, action] = useActionState(createStaffAction, EMPTY);
  return (
    <form action={action} className="space-y-4" noValidate>
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Prénom" name="first_name" maxLength={60} required error={state.fields?.first_name} />
        <TextField label="Nom" name="last_name" maxLength={60} required error={state.fields?.last_name} />
      </div>
      <TextField label="Adresse mail" name="email" type="email" required error={state.fields?.email} />
      <TextField label="Numéro WhatsApp" name="whatsapp" type="tel" placeholder="+237 6 .. .. .. .." required error={state.fields?.whatsapp} />
      <FormMessage state={state} />
      <Submit>Créer l’administrateur</Submit>
    </form>
  );
}

/** Message de classement prêt à coller dans le groupe WhatsApp. */
export function ShareMessage({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!open) return <Button variant="accent" size="lg" block onClick={() => setOpen(true)}>Préparer le message du classement</Button>;
  return (
    <div className="space-y-3 animate-rise">
      <textarea readOnly value={text} rows={Math.min(18, text.split("\n").length + 1)} aria-label="Message du classement" className="field resize-none font-mono text-[13px] leading-relaxed" />
      <Button
        variant="accent"
        size="lg"
        block
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
          } catch {}
        }}
      >
        {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
        {copied ? "Copié" : "Copier le message"}
      </Button>
    </div>
  );
}

export function TrainingButtons({ id, title, published }: { id: string; title: string; published: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ActionButton run={() => toggleTrainingAction(id, !published)}>{published ? "Retirer de la liste" : "Publier"}</ActionButton>
      <ActionButton
        variant="danger"
        run={() => deleteTrainingAction(id)}
        confirm={{ title: "Supprimer cette formation ?", text: `« ${title} » disparaîtra de la plateforme. La vidéo reste sur YouTube.`, cta: "Supprimer" }}
      >
        Supprimer
      </ActionButton>
    </div>
  );
}

export function LiftBanButton({ ipHash }: { ipHash: string }) {
  return <ActionButton run={() => liftBanAction(ipHash)}>Lever le blocage</ActionButton>;
}
