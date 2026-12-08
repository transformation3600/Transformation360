"use client";

import { useActionState, useRef } from "react";
import { EMPTY, FormMessage, Submit, TextField } from "@/components/form";
import { Button, Card, CardTitle } from "@/components/ui";
import { deleteMyAccountAction } from "@/lib/actions/auth";
import { changePasswordAction, updateProfileAction } from "@/lib/actions/participant";
import { COUNTRIES } from "@/lib/countries";
import type { Profile } from "@/lib/types";

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, action] = useActionState(updateProfileAction, EMPTY);
  const f = state.fields;
  const countries = COUNTRIES.includes(profile.country) ? COUNTRIES : [profile.country, ...COUNTRIES];
  return (
    <form action={action} className="space-y-4" noValidate>
      <Card className="space-y-4">
        <CardTitle className="!mb-0">Mon identité</CardTitle>
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Prénom" name="first_name" defaultValue={profile.first_name} maxLength={60} required error={f?.first_name} />
          <TextField label="Nom" name="last_name" defaultValue={profile.last_name} maxLength={60} required error={f?.last_name} />
        </div>
        <TextField label="Numéro WhatsApp" name="whatsapp" type="tel" inputMode="tel" defaultValue={profile.whatsapp} required error={f?.whatsapp} />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="country" className="mb-1.5 block text-sm font-medium">Pays</label>
            <select id="country" name="country" defaultValue={profile.country} className="field appearance-none">
              {countries.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <TextField label="Ville" name="city" defaultValue={profile.city ?? ""} maxLength={80} error={f?.city} />
        </div>
        <TextField label="Établissement et classe ou filière" name="institution" defaultValue={profile.institution ?? ""} maxLength={160} placeholder="Facultatif" error={f?.institution} />
        <p className="text-[13px] text-muted">Adresse mail de connexion : <strong className="font-semibold text-ink">{profile.email}</strong></p>
      </Card>

      <Card className="space-y-4">
        <CardTitle className="!mb-0">Mes heures de rappel</CardTitle>
        <p className="text-sm text-muted">Laisse vide pour suivre les heures du programme : 6 h 30 le matin, 21 h le soir.</p>
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Le matin" name="reminder_morning" type="time" defaultValue={profile.reminder_morning?.slice(0, 5) ?? ""} error={f?.reminder_morning} />
          <TextField label="Le soir" name="reminder_evening" type="time" defaultValue={profile.reminder_evening?.slice(0, 5) ?? ""} error={f?.reminder_evening} />
        </div>
      </Card>

      <Card>
        <label className="flex cursor-pointer items-start gap-4">
          <input type="checkbox" name="leaderboard_public" defaultChecked={profile.leaderboard_public} className="peer sr-only" />
          <span className="relative mt-0.5 h-7 w-12 shrink-0 rounded-full bg-line transition-colors after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-brand peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-brand peer-focus-visible:ring-offset-2" />
          <span>
            <span className="block font-semibold text-navy">Apparaître avec mon nom dans le classement</span>
            <span className="mt-0.5 block text-sm text-muted">Si tu désactives, les autres participants ne verront que tes initiales.</span>
          </span>
        </label>
      </Card>

      <FormMessage state={state} />
      <Submit>Enregistrer mon profil</Submit>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePasswordAction, EMPTY);
  return (
    <form action={action} noValidate>
      <Card className="space-y-4">
        <CardTitle className="!mb-0">Mon mot de passe</CardTitle>
        <TextField label="Nouveau mot de passe" name="password" type="password" autoComplete="new-password" minLength={6} required error={state.fields?.password} hint="Au moins six caractères." />
        <TextField label="Confirme le mot de passe" name="confirm" type="password" autoComplete="new-password" required error={state.fields?.confirm} />
        <FormMessage state={state} />
        <Submit variant="soft" size="md">Changer mon mot de passe</Submit>
      </Card>
    </form>
  );
}

export function DeleteAccount() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action] = useActionState(deleteMyAccountAction, EMPTY);
  return (
    <>
      <Card tone="flat">
        <CardTitle className="!mb-2">Supprimer mon compte</CardTitle>
        <p className="text-sm text-muted">Ton compte et toutes tes données (fiches, planifications, reporting, épargne) seront effacés définitivement. Cette action ne peut pas être annulée.</p>
        <Button type="button" variant="danger" className="mt-4" onClick={() => dialog.current?.showModal()}>Supprimer mon compte et mes données</Button>
      </Card>
      <dialog ref={dialog} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-card bg-surface p-6 text-ink">
        <h2 className="text-xl font-semibold tracking-tight text-navy">Supprimer définitivement ?</h2>
        <p className="mt-2 text-sm text-muted">Pour confirmer, écris <strong className="font-semibold text-ink">SUPPRIMER</strong> ci-dessous.</p>
        <form action={action} className="mt-4 space-y-3">
          <TextField label="Confirmation" name="confirm" autoComplete="off" autoCapitalize="characters" error={state.fields?.confirm} />
          <FormMessage state={state} />
          <Submit variant="danger" size="md">Oui, tout supprimer</Submit>
        </form>
        <Button type="button" variant="ghost" block className="mt-2" onClick={() => dialog.current?.close()}>Annuler</Button>
      </dialog>
    </>
  );
}
