"use client";

import { FileText, UploadCloud } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Switch, TextArea } from "@/components/admin/fields";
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
import { cx } from "@/lib/format";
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

/** Nom de fichier → titre lisible : sans extension, tirets et soulignés remplacés par des espaces. */
function titleFromFileName(name: string) {
  return name.replace(/\.pdf$/i, "").replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);
}

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo` : `${Math.max(1, Math.ceil(bytes / 1024))} Ko`;
}

/** Envoi direct vers R2 avec suivi de la progression (fetch ne sait pas la donner). */
function putWithProgress(url: string, body: Blob, type: string, onProgress?: (ratio: number) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", type);
    request.withCredentials = false;
    if (onProgress) request.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(event.loaded / event.total); };
    request.onload = () => resolve(request.status >= 200 && request.status < 300);
    request.onerror = () => resolve(false);
    request.onabort = () => resolve(false);
    request.send(body);
  });
}

type Picked = { file: File; cover: Promise<Blob>; preview: string | null; coverFailed: boolean };
type Step = { label: string; percent: number | null };

export function BookUploadForm() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionResult | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [title, setTitle] = useState("");
  const [step, setStep] = useState<Step | null>(null);

  function clearFile() {
    if (picked?.preview) URL.revokeObjectURL(picked.preview);
    setPicked(null);
    if (input.current) input.current.value = "";
  }

  function choose(file: File | undefined) {
    if (!file) return;
    setState(null);
    if (!file.name.toLowerCase().endsWith(".pdf") || (file.type && file.type !== "application/pdf")) {
      setFileError("Ce fichier n’est pas un PDF. Choisis un fichier qui se termine par .pdf.");
      return;
    }
    if (file.size === 0 || file.size > MAX_FILE_SIZE) {
      setFileError(file.size === 0 ? "Ce fichier est vide." : `Ce PDF pèse ${formatSize(file.size)} : la limite est de 50 Mo.`);
      return;
    }
    setFileError(null);
    if (picked?.preview) URL.revokeObjectURL(picked.preview);
    // La couverture (première page) est créée tout de suite : elle sert d'aperçu
    // puis elle est envoyée telle quelle avec le livre.
    const cover = renderBookCover(file);
    setPicked({ file, cover, preview: null, coverFailed: false });
    setTitle((current) => current.trim() ? current : titleFromFileName(file.name));
    cover.then(
      (blob) => setPicked((now) => (now?.file === file ? { ...now, preview: URL.createObjectURL(blob) } : now)),
      (error) => {
        console.error("Could not render the first page of the selected PDF.", error);
        setPicked((now) => (now?.file === file ? { ...now, coverFailed: true } : now));
      },
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    if (!picked) {
      setFileError("Ajoute le fichier PDF du livre.");
      return;
    }
    const { file } = picked;
    const description = String(values.get("description") ?? "");
    const isPublished = values.get("draft") !== "on";

    const payload = new FormData();
    payload.set("title", title);
    payload.set("description", description);
    payload.set("file_size", String(file.size));
    start(async () => {
      setState(null);
      setStep({ label: "Préparation de la couverture…", percent: null });
      let cover: Blob;
      try {
        cover = await picked.cover;
      } catch {
        setStep(null);
        setFileError("La couverture n’a pas pu être créée. Vérifie que le PDF s’ouvre correctement, sans mot de passe.");
        return;
      }

      let bookId: string | null = null;
      try {
        setStep({ label: "Préparation de l’envoi…", percent: null });
        const prepared = await prepareBookUploadAction(payload);
        if (!prepared.ok) {
          setState(prepared);
          return;
        }
        bookId = prepared.bookId;

        setStep({ label: "Envoi du livre…", percent: 0 });
        const [uploaded, coverUploaded] = await Promise.all([
          putWithProgress(prepared.uploadUrl, file, "application/pdf", (ratio) => setStep({ label: "Envoi du livre…", percent: Math.round(ratio * 100) })),
          putWithProgress(prepared.coverUploadUrl, cover, "image/jpeg"),
        ]);
        if (!uploaded || !coverUploaded) {
          const cleanup = await cleanupFailedUpload(bookId);
          setState({
            ok: false,
            message: cleanup.ok
              ? "L’envoi du livre a échoué. Vérifie ta connexion et réessaie ; si le problème persiste, la politique CORS du bucket R2 est à vérifier."
              : `L’envoi du livre a échoué. ${cleanup.message ?? "Les fichiers temporaires n’ont pas pu être nettoyés."}`,
          });
          return;
        }

        setStep({ label: "Enregistrement dans la bibliothèque…", percent: null });
        const result = await completeBookUploadAction({ bookId, title, description, fileSize: file.size, coverSize: cover.size, isPublished });
        if (result.ok) {
          setState(result);
          form.reset();
          setTitle("");
          clearFile();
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
      } finally {
        setStep(null);
      }
    });
  }

  const shownFileError = fileError ?? state?.fields?.file ?? null;

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <p id="book-file-label" className="mb-1.5 text-sm font-medium text-ink">Fichier PDF</p>
        <input
          ref={input}
          id="book-file"
          type="file"
          accept="application/pdf,.pdf"
          disabled={pending}
          aria-labelledby="book-file-label"
          aria-describedby={shownFileError ? "book-file-error" : "book-file-hint"}
          className="peer sr-only"
          onChange={(event) => choose(event.target.files?.[0])}
        />
        {picked ? (
          <div className="flex items-center gap-4 rounded-control border border-line bg-surface p-3">
            <div className="grid aspect-[3/4] w-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-brand-50 text-brand ring-1 ring-line">
              {picked.preview
                // eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob) de la première page
                ? <img src={picked.preview} alt="" className="size-full object-cover" />
                : picked.coverFailed ? <FileText className="size-6" aria-hidden="true" /> : <Spinner />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-navy">{picked.file.name}</p>
              <p className="mt-0.5 text-[13px] text-muted tnum">PDF · {formatSize(picked.file.size)}</p>
              {!pending && (
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-semibold">
                  <label htmlFor="book-file" className="cursor-pointer text-brand underline-offset-4 hover:underline">Changer de fichier</label>
                  <button type="button" onClick={clearFile} className="text-no underline-offset-4 hover:underline">Retirer</button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <label
            htmlFor="book-file"
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => { event.preventDefault(); setDragging(false); if (!pending) choose(event.dataTransfer.files[0]); }}
            className={cx(
              "flex cursor-pointer flex-col items-center gap-2 rounded-control border-[1.5px] border-dashed px-5 py-8 text-center transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand",
              dragging ? "border-brand bg-brand-50" : shownFileError ? "border-no/60 bg-no-50/40" : "border-line bg-paper/60 hover:border-brand/50 hover:bg-brand-50/60",
            )}
          >
            <span className="grid size-12 place-items-center rounded-full bg-brand text-white">
              <UploadCloud className="size-6" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-navy">{dragging ? "Dépose le PDF ici" : "Glisse le PDF ici"}</span>
            <span className="text-[13px] text-muted">ou <span className="font-semibold text-brand">parcours tes fichiers</span></span>
          </label>
        )}
        {shownFileError
          ? <p id="book-file-error" role="alert" className="mt-1.5 text-[13px] leading-snug text-no">{shownFileError}</p>
          : <p id="book-file-hint" className="mt-1.5 text-[13px] leading-snug text-muted">PDF uniquement, 50 Mo au plus. La première page sert de couverture.</p>}
      </div>

      <TextField label="Titre du livre" name="title" maxLength={140} required value={title} onChange={(event) => setTitle(event.target.value)} error={state?.fields?.title} />
      <TextArea label="Description" name="description" maxLength={1000} placeholder="Facultatif : présente le livre aux participants." error={state?.fields?.description} />
      <Switch name="draft" defaultChecked label="Garder en brouillon" description="Les participants ne le verront qu’une fois publié." />

      {step && (
        <div role="status" className="rounded-control bg-brand-50 px-4 py-3">
          <div className="flex items-center justify-between gap-3 text-sm font-medium text-navy">
            <span className="flex items-center gap-2"><Spinner /> {step.label}</span>
            {step.percent !== null && <span className="tnum">{step.percent} %</span>}
          </div>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-brand-100">
            <div className={cx("h-full rounded-full bg-brand transition-[width] duration-300", step.percent === null && "w-1/3 animate-pulse")} style={step.percent === null ? undefined : { width: `${step.percent}%` }} />
          </div>
        </div>
      )}
      {state && !step && <FormMessage state={state} />}
      <button type="submit" disabled={pending} className={buttonClass({ block: true, size: "lg" })}>
        {pending ? "Envoi en cours…" : "Ajouter le livre"}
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
