"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { activateAction, confirmRegistrationAction, loginAction, redeemCodeAction, registerAction, requestCodeAction, requestResetAction, resetPasswordAction } from "@/lib/actions/auth";
import { COUNTRIES } from "@/lib/countries";
import { EMPTY, FormMessage, Honeypot, Submit, TextField } from "@/components/form";
import { Turnstile } from "@/components/turnstile";
import { Notice, buttonClass } from "@/components/ui";
import { cx } from "@/lib/format";

type Guard = { siteKey: string; nonce?: string };

export function LoginForm({ next, siteKey, nonce }: Guard & { next: string }) {
  const [state, action] = useActionState(loginAction, EMPTY);
  return (
    <form action={action} className="relative space-y-4" noValidate>
      <Honeypot />
      <input type="hidden" name="next" value={next} />
      <TextField label="Adresse mail" name="email" type="email" autoComplete="email" inputMode="email" required error={state.fields?.email} />
      <TextField label="Mot de passe" name="password" type="password" autoComplete="current-password" required error={state.fields?.password} />
      <div className="-mt-1 text-right">
        <Link href="/mot-de-passe-oublie" className="text-sm font-medium text-brand underline-offset-4 hover:underline">
          Mot de passe oublié ?
        </Link>
      </div>
      <Turnstile siteKey={siteKey} nonce={nonce} resetKey={state} />
      <FormMessage state={state} />
      <Submit>Me connecter</Submit>
    </form>
  );
}

type IdentityDefaults = { first_name?: string; last_name?: string; whatsapp?: string; city?: string; is_student?: string; school?: string; level?: string; field?: string };

/**
 * Case « Je suis élève ou étudiant » : cochée, elle ajoute l'établissement, le
 * niveau et la filière. Décochée, rien de tout cela n'est demandé ni envoyé.
 */
function StudentFields({ fields, defaults }: { fields?: Record<string, string>; defaults?: IdentityDefaults }) {
  const [student, setStudent] = useState(defaults?.is_student === "on");
  return (
    <div className="space-y-4">
      <label className="flex cursor-pointer items-center gap-3 rounded-control border border-line bg-surface px-4 py-3.5 text-sm font-medium text-ink has-checked:border-navy has-focus-visible:ring-2 has-focus-visible:ring-brand/40">
        <input type="checkbox" name="is_student" checked={student} onChange={(event) => setStudent(event.target.checked)} className="size-5 shrink-0 accent-[#0a2f6e]" />
        Je suis élève ou étudiant
      </label>
      {student && (
        <>
          <TextField label="Établissement" name="school" autoComplete="organization" placeholder="Ton lycée, ton université…" required maxLength={150} defaultValue={defaults?.school} error={fields?.school} />
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Niveau" name="level" placeholder="Terminale" required maxLength={60} defaultValue={defaults?.level} error={fields?.level} />
            <TextField label="Filière" name="field" placeholder="Série D" maxLength={100} defaultValue={defaults?.field} error={fields?.field} hint="Si tu en as une." />
          </div>
        </>
      )}
    </div>
  );
}

function IdentityFields({ fields, defaults }: { fields?: Record<string, string>; defaults?: IdentityDefaults }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Prénom" name="first_name" autoComplete="given-name" required maxLength={60} defaultValue={defaults?.first_name} error={fields?.first_name} />
        <TextField label="Nom" name="last_name" autoComplete="family-name" required maxLength={60} defaultValue={defaults?.last_name} error={fields?.last_name} />
      </div>
      <TextField
        label="Numéro WhatsApp"
        name="whatsapp"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="+237 6 .. .. .. .."
        required
        error={fields?.whatsapp}
        hint="Il sert aux rappels et à te retrouver si tu perds ton accès."
      />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="country" className="mb-1.5 block text-sm font-medium text-ink">
            Pays
          </label>
          <select id="country" name="country" defaultValue="Cameroun" className="field appearance-none">
            {COUNTRIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <TextField label="Ville" name="city" autoComplete="address-level2" maxLength={80} error={fields?.city} />
      </div>
      <StudentFields fields={fields} defaults={defaults} />
    </>
  );
}

function CodeField({ error, defaultValue }: { error?: string; defaultValue?: string }) {
  return (
    <TextField
      label="Code d’accès"
      name="code"
      placeholder="T360-YDE-7K3Q"
      autoCapitalize="characters"
      autoComplete="off"
      spellCheck={false}
      required
      maxLength={31}
      defaultValue={defaultValue}
      error={error}
      hint="Le code reçu pendant ta session de formation."
      className="[&_input]:font-semibold [&_input]:uppercase [&_input]:tracking-[0.12em] [&_input]:placeholder:font-normal [&_input]:placeholder:tracking-normal"
    />
  );
}

/**
 * À la création du compte, la personne dit elle-même si elle a un code : le
 * champ n'apparaît que dans ce cas, et rien n'est choisi à sa place.
 */
function CodeChoice({ error, defaultValue }: { error?: string; defaultValue?: string }) {
  const [has, setHas] = useState<"yes" | "no" | "">(defaultValue ? "yes" : "");
  const options = [
    { value: "yes", label: "J’ai un code" },
    { value: "no", label: "Je n’ai pas de code" },
  ] as const;
  return (
    <fieldset className="space-y-3">
      <legend className="mb-1.5 block text-sm font-medium text-ink">As-tu un code d’accès ?</legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className={cx(
              "flex h-12 cursor-pointer items-center justify-center rounded-control border px-3 text-center text-sm font-semibold transition-colors has-focus-visible:ring-2 has-focus-visible:ring-brand/40",
              has === o.value ? "border-navy bg-navy text-white" : "border-line bg-surface text-ink hover:border-brand/40",
            )}
          >
            <input type="radio" name="has_code" value={o.value} checked={has === o.value} onChange={() => setHas(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
      {has === "yes" && <CodeField error={error} defaultValue={defaultValue} />}
      {has === "no" && (
        <p className="text-[13px] leading-relaxed text-muted">
          Tu pourras découvrir la plateforme. Pour l’utiliser, tu activeras ton compte plus tard avec le code remis pendant la formation.
        </p>
      )}
      {has !== "yes" && error && (
        <p role="alert" className="text-[13px] text-no">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/**
 * Inscription en deux étapes : le formulaire, puis le code reçu par mail. Le
 * compte n'est créé qu'une fois l'adresse prouvée.
 */
export function RegisterForm({ siteKey, nonce, code }: Guard & { code?: string }) {
  const [state, action] = useActionState(registerAction, EMPTY);
  const [confirm, confirmAction] = useActionState(confirmRegistrationAction, EMPTY);
  // « Recommencer » ramène au formulaire jusqu'au prochain envoi réussi.
  const [dismissed, setDismissed] = useState<unknown>(null);
  const values = state.ok && state.needsCode && dismissed !== state ? state.values : undefined;

  if (values) {
    return (
      <form action={confirmAction} className="relative space-y-4" noValidate>
        <Honeypot />
        <Notice>
          Un code de vérification vient d’être envoyé à <strong className="font-semibold">{values.email}</strong>. Il reste valable une heure. Pense à regarder dans les courriers indésirables.
        </Notice>
        {Object.entries(values).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <TextField
          label="Code reçu par mail"
          name="token"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={10}
          required
          autoFocus
          error={confirm.fields?.token}
          className="[&_input]:text-center [&_input]:text-2xl [&_input]:font-semibold [&_input]:tracking-[0.4em]"
        />
        <FormMessage state={confirm} />
        <Submit>Vérifier et créer mon compte</Submit>
        <button type="button" onClick={() => setDismissed(state)} className="mx-auto block text-sm font-medium text-brand underline-offset-4 hover:underline">
          Je n’ai rien reçu, recommencer
        </button>
      </form>
    );
  }

  const previous = state.values;
  return (
    <form action={action} className="relative space-y-4" noValidate>
      <Honeypot />
      <IdentityFields fields={state.fields} defaults={previous} />
      <TextField label="Adresse mail" name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={previous?.email} error={state.fields?.email} hint="Tu y recevras un code pour confirmer ton inscription." />
      <TextField label="Mot de passe" name="password" type="password" autoComplete="new-password" required minLength={8} error={state.fields?.password} hint="Au moins huit caractères." />
      <CodeChoice error={state.fields?.code} defaultValue={previous?.code || code} />
      <Turnstile siteKey={siteKey} nonce={nonce} resetKey={state} />
      {!state.ok && <FormMessage state={state} />}
      <Submit>Recevoir mon code de vérification</Submit>
      <p className="text-center text-[13px] leading-relaxed text-muted">
        En créant ton compte, tu acceptes notre{" "}
        <Link href="/confidentialite" className="font-medium text-brand underline-offset-4 hover:underline">
          politique de confidentialité
        </Link>
        .
      </p>
    </form>
  );
}

export function ActivationForm({ defaults }: { defaults: { first_name?: string; last_name?: string } }) {
  const [state, action] = useActionState(activateAction, EMPTY);
  return (
    <form action={action} className="relative space-y-4" noValidate>
      <Honeypot />
      <IdentityFields fields={state.fields} defaults={defaults} />
      <CodeChoice error={state.fields?.code} />
      <FormMessage state={state} />
      <Submit>Créer mon compte</Submit>
    </form>
  );
}

/** Compte créé sans code : le code de formation ouvre toutes les fonctionnalités. */
export function RedeemForm() {
  const [state, action] = useActionState(redeemCodeAction, EMPTY);
  return (
    <form action={action} className="relative space-y-4" noValidate>
      <Honeypot />
      <CodeField error={state.fields?.code} />
      <FormMessage state={state} />
      <Submit>Activer mon compte</Submit>
    </form>
  );
}

/**
 * « Je n'ai pas de code » : la demande part à l'équipe, qui rappelle la personne
 * pour l'inscrire à une formation ou activer son compte.
 */
export function CodeRequest({ requested, whatsappUrl }: { requested: boolean; whatsappUrl?: string }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const sent = requested || result?.ok;

  const ask = () =>
    start(async () => {
      try {
        const r = await requestCodeAction();
        setResult({ ok: r.ok, text: r.message ?? "" });
      } catch {
        setResult({ ok: false, text: "Pas de connexion. Réessaie dans un instant." });
      }
    });

  return (
    <section className="rounded-card border border-line/60 bg-surface p-5">
      <h2 className="text-[17px] font-semibold tracking-tight text-navy">Je n’ai pas de code</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">
        Le code est remis aux participants des sessions de formation TRANSFORMATION 360. Préviens l’équipe : elle te contactera sur ton numéro WhatsApp ou par mail.
      </p>
      {sent ? (
        <Notice tone="ok" className="mt-4">{result?.text || "Ta demande a bien été envoyée. L’équipe te contactera."}</Notice>
      ) : (
        <button type="button" onClick={ask} disabled={pending} className={cx(buttonClass({ variant: "soft", block: true }), "mt-4")}>
          {pending ? "Envoi…" : "Demander un code à l’équipe"}
        </button>
      )}
      {result && !result.ok && <Notice tone="no" className="mt-3">{result.text}</Notice>}
      {whatsappUrl && (
        <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className={cx(buttonClass({ variant: "outline", block: true }), "mt-2")}>
          Écrire à l’équipe sur WhatsApp
        </a>
      )}
    </section>
  );
}

export function ForgotForm({ siteKey, nonce }: Guard) {
  const [request, requestAction] = useActionState(requestResetAction, EMPTY);
  const [reset, resetAction] = useActionState(resetPasswordAction, EMPTY);
  const [again, setAgain] = useState(false);
  const email = request.ok && !again ? request.message : null;

  if (!email) {
    return (
      <form action={(f) => { setAgain(false); requestAction(f); }} className="relative space-y-4" noValidate>
      <Honeypot />
        <TextField label="Adresse mail de ton compte" name="email" type="email" autoComplete="email" inputMode="email" required error={request.fields?.email} />
        <Turnstile siteKey={siteKey} nonce={nonce} resetKey={request} />
        {!request.ok && <FormMessage state={request} />}
        <Submit>Recevoir mon code</Submit>
      </form>
    );
  }

  return (
    <form action={resetAction} className="relative space-y-4" noValidate>
      <Honeypot />
      <Notice>
        Si un compte existe pour <strong className="font-semibold">{email}</strong>, un code à six chiffres vient de lui être envoyé. Il reste valable une heure.
      </Notice>
      <input type="hidden" name="email" value={email} />
      <TextField
        label="Code reçu par mail"
        name="token"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={6}
        required
        error={reset.fields?.token}
        className="[&_input]:text-center [&_input]:text-2xl [&_input]:font-semibold [&_input]:tracking-[0.4em]"
      />
      <TextField label="Nouveau mot de passe" name="password" type="password" autoComplete="new-password" required minLength={8} error={reset.fields?.password} hint="Au moins huit caractères." />
      <FormMessage state={reset} />
      <Submit>Changer mon mot de passe</Submit>
      <button type="button" onClick={() => setAgain(true)} className="mx-auto block text-sm font-medium text-brand underline-offset-4 hover:underline">
        Je n’ai rien reçu, recommencer
      </button>
    </form>
  );
}
