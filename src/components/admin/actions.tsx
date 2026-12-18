"use client";

import { Check, Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Select, Switch, TextArea } from "@/components/admin/fields";
import { EMPTY, FormMessage, Spinner, Submit, TextField } from "@/components/form";
import { Button, buttonClass } from "@/components/ui";
import {
  broadcastAction, createCodeAction, createReminderAction, createStaffAction, createTrainingAction, deleteAccountAction, fetchTrainingMetaAction, deleteReminderAction, deleteTrainingAction, liftBanAction, recoverStaffEmailAction,
  nudgeAction, removeStaffAction, setStatusAction, toggleCodeAction, toggleReminderAction, toggleTrainingAction,
} from "@/lib/actions/admin";
import type { ActionResult } from "@/lib/types";
import { youtubeId, youtubeThumb } from "@/lib/youtube";

/** Bouton qui lance une action serveur, avec confirmation facultative pour les gestes irréversibles. */
function ActionButton({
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

export function AccountButtons({ id, name, suspended, compact }: { id: string; name: string; suspended: boolean; compact?: boolean }) {
  return (
    <div className={compact ? "flex flex-wrap gap-2 md:flex-nowrap md:justify-end" : "grid grid-cols-2 gap-2"}>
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
        <TextField label="Code (facultatif)" name="code" placeholder="T360-DLA-01" autoCapitalize="characters" maxLength={31} error={state.fields?.code} className="[&_input]:uppercase [&_input]:placeholder:normal-case" />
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

export function TrainingForm() {
  const [state, action] = useActionState(createTrainingAction, EMPTY);
  const f = state.fields;
  return (
    <form action={action} className="space-y-4" noValidate>
      <TrainingFields key={state.ok ? state.message : "form"} errors={f} />
      <Switch name="draft" label="Garder en brouillon" description="Les participants ne la verront qu’une fois publiée." />
      <FormMessage state={state} />
      <Submit>Ajouter la formation</Submit>
    </form>
  );
}

/**
 * Lien, titre et description. Dès qu'un lien YouTube valide est collé, le titre
 * et la description sont lus sur YouTube et préremplis ; un champ que l'admin a
 * déjà modifié à la main n'est jamais écrasé.
 */
function TrainingFields({ errors }: { errors?: Record<string, string> }) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const edited = useRef({ title: false, description: false });
  const lastVideo = useRef<string | null>(null);
  const video = youtubeId(url);

  async function lookup(url: string) {
    const video = youtubeId(url);
    if (!video || video === lastVideo.current) return;
    lastVideo.current = video;
    setLoading(true);
    setNote(null);
    try {
      const result = await fetchTrainingMetaAction(url);
      if (lastVideo.current !== video) return;
      if (!result.ok) {
        setNote({ ok: false, text: result.message });
        return;
      }
      if (!edited.current.title) setTitle(result.title);
      if (!edited.current.description) setDescription(result.description);
      setNote({ ok: true, text: result.description ? "Titre et description récupérés depuis YouTube. Tu peux les modifier." : "Titre récupéré depuis YouTube. Cette vidéo n’a pas de description." });
    } catch {
      if (lastVideo.current === video) setNote({ ok: false, text: "Impossible de joindre YouTube. Saisis le titre à la main." });
    } finally {
      if (lastVideo.current === video) setLoading(false);
    }
  }

  return (
    <>
      <TextField label="Lien de la vidéo YouTube" name="url" type="url" inputMode="url" placeholder="https://www.youtube.com/watch?v=…" autoComplete="off" required error={errors?.url} hint="Colle le lien : le titre et la description se remplissent tout seuls." value={url} onChange={(event) => { setUrl(event.target.value); void lookup(event.target.value); }} />
      {video && (
        <div className="flex items-center gap-3 rounded-control border border-line bg-surface p-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element -- miniature servie par YouTube */}
          <img src={youtubeThumb(video)} alt="" width={112} height={63} className="aspect-video w-28 shrink-0 rounded-lg bg-paper object-cover" />
          <p aria-live="polite" className={`flex min-w-0 items-center gap-2 text-[13px] leading-snug ${note && !note.ok ? "text-no" : "text-muted"}`}>
            {loading ? <><Spinner className="shrink-0" /> Lecture de la vidéo sur YouTube…</> : note?.text ?? "Vidéo reconnue."}
          </p>
        </div>
      )}
      <TextField label="Titre de la formation" name="title" maxLength={140} required error={errors?.title} value={title} onChange={(event) => { edited.current.title = event.target.value !== ""; setTitle(event.target.value); }} />
      <TextArea label="Description" name="description" rows={5} maxLength={600} placeholder="Facultatif : ce que le participant va apprendre." error={errors?.description} value={description} onChange={(event) => { edited.current.description = event.target.value !== ""; setDescription(event.target.value); }} />
    </>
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
