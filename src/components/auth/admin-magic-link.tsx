"use client";

import { useActionState } from "react";
import { EMPTY, FormMessage, Honeypot, Submit, TextField } from "@/components/form";
import { Turnstile } from "@/components/turnstile";
import { requestAdminMagicLinkAction } from "@/lib/actions/admin-magic";

export function AdminMagicLinkForm({ siteKey, nonce }: { siteKey: string; nonce?: string }) {
  const [state, action] = useActionState(requestAdminMagicLinkAction, EMPTY);
  return (
    <form action={action} className="relative space-y-4" noValidate>
      <Honeypot />
      <TextField
        label="Adresse e-mail administrateur"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        error={state.fields?.email}
      />
      {state.requiresTurnstile && <Turnstile siteKey={siteKey} nonce={nonce} resetKey={state} />}
      <FormMessage state={state} />
      <Submit>Recevoir mon lien de connexion</Submit>
    </form>
  );
}
