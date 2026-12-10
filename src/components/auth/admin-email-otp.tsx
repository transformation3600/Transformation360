"use client";

import { useActionState } from "react";
import { EMPTY, FormMessage, Honeypot, Submit, TextField } from "@/components/form";
import { Button } from "@/components/ui";
import { logoutAction } from "@/lib/actions/auth";
import { sendAdminEmailOtpAction, verifyAdminEmailOtpAction } from "@/lib/actions/admin-mfa";

export function AdminEmailOtpForm() {
  const [verifyState, verifyAction] = useActionState(verifyAdminEmailOtpAction, EMPTY);
  const [sendState, sendAction] = useActionState(sendAdminEmailOtpAction, EMPTY);

  return (
    <div className="space-y-4">
      <form action={verifyAction} className="space-y-4" noValidate>
        <Honeypot />
        <TextField
          label="Code de vérification"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          error={verifyState.fields?.code}
          hint="Le code ne peut être utilisé qu’une seule fois."
          className="[&_input]:text-center [&_input]:text-2xl [&_input]:font-semibold [&_input]:tracking-[0.4em]"
        />
        <FormMessage state={verifyState} />
        <Submit>Vérifier et continuer</Submit>
      </form>

      <form action={sendAction} className="space-y-3">
        <FormMessage state={sendState} />
        <Submit variant="soft" size="md">Renvoyer le code</Submit>
      </form>

      <form action={logoutAction}>
        <Button type="submit" variant="ghost" block>Se déconnecter</Button>
      </form>
    </div>
  );
}
