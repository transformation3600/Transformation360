"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { FormMessage, Spinner, TextField } from "@/components/form";
import { Button, buttonClass } from "@/components/ui";
import { completeBookUploadAction, deleteBookAction, prepareBookUploadAction, toggleBookAction } from "@/lib/actions/books";
import type { ActionResult } from "@/lib/types";

const MAX_FILE_SIZE = 50 * 1024 * 1024;

export function BookUploadForm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionResult | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const file = values.get("file");
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".pdf")
        || (file.type && file.type !== "application/pdf") || file.size === 0 || file.size > MAX_FILE_SIZE) {
      setState({ ok: false, fields: { file: "Choisis un fichier PDF valide de 50 Mo au plus." } });
      return;
    }

    const payload = new FormData();
    payload.set("title", String(values.get("title") ?? ""));
    payload.set("description", String(values.get("description") ?? ""));
    payload.set("file_size", String(file.size));
    start(async () => {
      setState(null);
      try {
        const prepared = await prepareBookUploadAction(payload);
        if (!prepared.ok) {
          setState(prepared);
          return;
        }

        const uploaded = await fetch(prepared.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": "application/pdf" },
          body: file,
          credentials: "omit",
          cache: "no-store",
        });
        if (!uploaded.ok) {
          setState({ ok: false, message: "L’envoi vers R2 a échoué. Vérifie la politique CORS du bucket puis réessaie." });
          return;
        }

        const result = await completeBookUploadAction({
          bookId: prepared.bookId,
          title: String(values.get("title") ?? ""),
          description: String(values.get("description") ?? ""),
          fileSize: file.size,
          isPublished: values.get("draft") !== "on",
        });
        setState(result);
        if (result.ok) {
          form.reset();
          router.refresh();
        }
      } catch {
        setState({ ok: false, message: "Le dépôt n’a pas abouti. Vérifie ta connexion et réessaie." });
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <TextField label="Titre du livre" name="title" maxLength={140} required error={state?.fields?.title} />
      <div>
        <label htmlFor="book-description" className="mb-1.5 block text-sm font-medium text-ink">Description</label>
        <textarea id="book-description" name="description" rows={3} maxLength={1000} placeholder="Facultatif : présente le livre aux participants." className="field resize-none" />
        {state?.fields?.description && <p role="alert" className="mt-1.5 text-[13px] text-no">{state.fields.description}</p>}
      </div>
      <div>
        <label htmlFor="book-file" className="mb-1.5 block text-sm font-medium text-ink">Fichier PDF</label>
        <input id="book-file" name="file" type="file" accept="application/pdf,.pdf" required disabled={pending} className="field file:mr-3 file:rounded-full file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-navy" />
        {state?.fields?.file
          ? <p role="alert" className="mt-1.5 text-[13px] text-no">{state.fields.file}</p>
          : <p className="mt-1.5 text-xs text-muted">PDF uniquement, 50 Mo maximum. Le fichier est envoyé directement vers le bucket R2 privé.</p>}
      </div>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" name="draft" defaultChecked className="size-5 accent-[var(--color-brand)]" />
        Garder en brouillon : ne pas encore le montrer aux participants
      </label>
      {state && <FormMessage state={state} />}
      <button type="submit" disabled={pending} className={buttonClass({ block: true })}>
        {pending && <Spinner />}
        {pending ? "Envoi du PDF…" : "Ajouter le livre"}
      </button>
    </form>
  );
}

function BookActionButton({ id, published }: { id: string; published: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => start(async () => {
          const result = await toggleBookAction(id, !published);
          setMessage(result.message ?? (result.ok ? "Statut mis à jour." : "L’action a échoué."));
          if (result.ok) router.refresh();
        })}
      >
        {pending ? <Spinner /> : null}
        {published ? "Retirer de la bibliothèque" : "Publier"}
      </Button>
      {message && <p role="status" className="mt-1.5 text-xs text-muted">{message}</p>}
    </div>
  );
}

function DeleteBookButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <>
      <Button type="button" size="sm" variant="danger" disabled={pending} onClick={() => dialog.current?.showModal()}>
        Supprimer
      </Button>
      {message && <p role="status" className="mt-1.5 text-xs text-no">{message}</p>}
      <dialog ref={dialog} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-card bg-surface p-6 text-ink">
        <h2 className="text-xl font-semibold tracking-tight text-navy">Supprimer ce livre ?</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">« {title} » sera retiré de la bibliothèque et son fichier supprimé de R2. Cette action est définitive.</p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" onClick={() => dialog.current?.close()}>Annuler</Button>
          <Button
            type="button"
            variant="danger"
            disabled={pending}
            onClick={() => start(async () => {
              const result = await deleteBookAction(id);
              dialog.current?.close();
              setMessage(result.message ?? (result.ok ? "Livre supprimé." : "La suppression a échoué."));
              router.refresh();
            })}
          >
            {pending ? <Spinner /> : null}
            Supprimer
          </Button>
        </div>
      </dialog>
    </>
  );
}

export function BookControls({ id, title, published }: { id: string; title: string; published: boolean }) {
  return (
    <div className="flex flex-wrap items-start gap-2">
      <BookActionButton id={id} published={published} />
      <DeleteBookButton id={id} title={title} />
    </div>
  );
}
