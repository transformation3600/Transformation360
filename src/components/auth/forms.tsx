"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { activateAction, confirmRegistrationAction, loginAction, registerAction, requestResetAction, resetPasswordAction } from "@/lib/actions/auth";
import { COUNTRIES } from "@/lib/countries";
import { EMPTY, FormMessage, Honeypot, Submit, TextField } from "@/components/form";
import { Turnstile } from "@/components/turnstile";
import { Notice } from "@/components/ui";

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

function IdentityFields({ fields, defaults }: { fields?: Record<string, string>; defaults?: { first_name?: string; last_name?: string } }) {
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
      <TextField
        label="Établissement et classe ou filière"
        name="institution"
        maxLength={160}
        placeholder="Facultatif"
        hint="Si tu es élève ou étudiant. Sinon, laisse vide."
        error={fields?.institution}
      />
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
      <CodeField error={state.fields?.code} defaultValue={previous?.code ?? code} />
      <IdentityFields fields={state.fields} defaults={previous} />
      <TextField label="Adresse mail" name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={previous?.email} error={state.fields?.email} hint="Tu y recevras un code pour confirmer ton inscription." />
      <TextField label="Mot de passe" name="password" type="password" autoComplete="new-password" required minLength={8} error={state.fields?.password} hint="Au moins huit caractères." />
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
      <CodeField error={state.fields?.code} />
      <IdentityFields fields={state.fields} defaults={defaults} />
      <FormMessage state={state} />
      <Submit>Activer mon compte</Submit>
    </form>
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
