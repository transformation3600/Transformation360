"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { FormMessage, Spinner, TextField } from "@/components/form";
import { Button, buttonClass } from "@/components/ui";
import {
  cancelBookCoverRepairAction,
  cancelBookUploadAction,
  completeBookCoverRepairAction,
  completeBookUploadAction,
  deleteBookAction,
  prepareBookCoverRepairAction,
  prepareBookUploadAction,
  toggleBookAction,
} from "@/lib/actions/books";
import { renderBookCover } from "@/lib/pdf-cover";
import type { ActionResult } from "@/lib/types";

const MAX_FILE_SIZE = 50 * 1024 * 1024;

async function cleanupFailedUpload(bookId: string): Promise<ActionResult> {
  try {
    return await cancelBookUploadAction(bookId);
  } catch (error) {
    console.error("Could not request cleanup of an incomplete book upload.", error);
    return { ok: false, message: "Le nettoyage des fichiers temporaires n’a pas pu être confirmé." };
  }
}

async function cleanupFailedCover(id: string): Promise<ActionResult> {
  try {
    return await cancelBookCoverRepairAction(id);
  } catch (error) {
    console.error("Could not request cleanup of an incomplete book cover.", error);
    return { ok: false, message: "Le nettoyage de la couverture temporaire n’a pas pu être confirmé." };
  }
}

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
      let cover: Blob;
      try {
        cover = await renderBookCover(file);
      } catch (error) {
        console.error("Could not render the first page of the uploaded PDF.", error);
        setState({ ok: false, fields: { file: "La couverture n’a pas pu être créée. Vérifie que le PDF peut être ouvert." } });
        return;
      }

      let bookId: string | null = null;
      try {
        const prepared = await prepareBookUploadAction(payload);
        if (!prepared.ok) {
          setState(prepared);
          return;
        }
        bookId = prepared.bookId;

        const uploads = await Promise.allSettled([
          fetch(prepared.uploadUrl, {
            method: "PUT",
            headers: { "Content-Type": "application/pdf" },
            body: file,
            credentials: "omit",
            cache: "no-store",
          }),
          fetch(prepared.coverUploadUrl, {
            method: "PUT",
            headers: { "Content-Type": "image/jpeg" },
            body: cover,
            credentials: "omit",
            cache: "no-store",
          }),
        ]);
        const uploaded = uploads[0].status === "fulfilled" && uploads[0].value.ok;
        const coverUploaded = uploads[1].status === "fulfilled" && uploads[1].value.ok;
        if (!uploaded || !coverUploaded) {
          const cleanup = await cleanupFailedUpload(bookId);
          setState({
            ok: false,
            message: cleanup.ok
              ? "L’envoi du PDF ou de sa couverture a échoué. Vérifie la politique CORS du bucket puis réessaie."
              : `L’envoi du livre a échoué. ${cleanup.message ?? "Les fichiers temporaires n’ont pas pu être nettoyés."}`,
          });
          return;
        }

        const result = await completeBookUploadAction({
          bookId,
          title: String(values.get("title") ?? ""),
          description: String(values.get("description") ?? ""),
          fileSize: file.size,
          coverSize: cover.size,
          isPublished: values.get("draft") !== "on",
        });
        if (result.ok) {
          setState(result);
          form.reset();
          router.refresh();
        } else {
          const cleanup = await cleanupFailedUpload(bookId);
          setState({
            ...result,
            message: cleanup.ok ? result.message : `${result.message ?? "Le dépôt a échoué."} ${cleanup.message ?? ""}`.trim(),
          });
        }
      } catch (error) {
        console.error("Book upload failed.", error);
        const message = "Le dépôt n’a pas abouti. Vérifie ta connexion et réessaie.";
        if (bookId) {
          const cleanup = await cleanupFailedUpload(bookId);
          setState({ ok: false, message: cleanup.ok ? message : `${message} ${cleanup.message ?? ""}`.trim() });
        } else {
          setState({ ok: false, message });
        }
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
        {pending ? "Préparation du livre…" : "Ajouter le livre"}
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

function BookCoverButton({ id }: { id: string }) {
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
          setMessage(null);
          let cleanupNeeded = false;
          try {
            const response = await fetch(`/api/admin/books/${id}/file`, { cache: "no-store" });
            if (!response.ok) {
              setMessage("Le PDF ne peut pas être lu pour créer sa couverture.");
              return;
            }

            let cover: Blob;
            try {
              cover = await renderBookCover(await response.blob());
            } catch (error) {
              console.error("Could not render the first page of an existing book.", error);
              setMessage("La couverture n’a pas pu être créée. Vérifie que le PDF peut être ouvert.");
              return;
            }

            const prepared = await prepareBookCoverRepairAction(id);
            if (!prepared.ok) {
              setMessage(prepared.message ?? "La couverture ne peut pas être préparée.");
              return;
            }
            cleanupNeeded = true;

            const uploaded = await fetch(prepared.uploadUrl, {
              method: "PUT",
              headers: { "Content-Type": "image/jpeg" },
              body: cover,
              credentials: "omit",
              cache: "no-store",
            });
            if (!uploaded.ok) {
              const cleanup = await cleanupFailedCover(id);
              if (!cleanup.ok && cleanup.message === "La couverture est déjà enregistrée.") {
                setMessage("Couverture créée.");
                router.refresh();
                return;
              }
              setMessage(cleanup.ok
                ? "L’envoi de la couverture vers R2 a échoué. Vérifie la politique CORS du bucket puis réessaie."
                : cleanup.message ?? "La couverture temporaire n’a pas pu être nettoyée.");
              return;
            }

            const result = await completeBookCoverRepairAction(id, cover.size);
            if (!result.ok) {
              const cleanup = await cleanupFailedCover(id);
              if (!cleanup.ok && cleanup.message === "La couverture est déjà enregistrée.") {
                setMessage("Couverture créée.");
                router.refresh();
                return;
              }
              setMessage(cleanup.ok ? result.message ?? "La couverture n’a pas pu être enregistrée." : cleanup.message ?? result.message ?? "La couverture n’a pas pu être enregistrée.");
              return;
            }
            cleanupNeeded = false;
            setMessage(result.message ?? "Couverture créée.");
            router.refresh();
          } catch (error) {
            console.error("Existing book cover generation failed.", error);
            const message = "La couverture n’a pas pu être générée. Vérifie ta connexion et réessaie.";
            if (cleanupNeeded) {
              const cleanup = await cleanupFailedCover(id);
              if (!cleanup.ok && cleanup.message === "La couverture est déjà enregistrée.") {
                setMessage("Couverture créée.");
                router.refresh();
                return;
              }
              setMessage(cleanup.ok ? message : cleanup.message ?? message);
            } else {
              setMessage(message);
            }
          }
        })}
      >
        {pending ? <Spinner /> : null}
        {pending ? "Création…" : "Générer la couverture"}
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

export function BookControls({ id, title, published, hasCover }: { id: string; title: string; published: boolean; hasCover: boolean }) {
  return (
    <div className="flex flex-wrap items-start gap-2">
      <BookActionButton id={id} published={published} />
      {!hasCover && <BookCoverButton id={id} />}
      <DeleteBookButton id={id} title={title} />
    </div>
  );
}
