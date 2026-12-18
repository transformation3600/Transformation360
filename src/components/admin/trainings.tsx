"use client";

/* eslint-disable @next/next/no-img-element -- miniatures servies par YouTube */
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { ActionButton } from "@/components/admin/actions";
import { Switch, TextArea } from "@/components/admin/fields";
import { EMPTY, FormMessage, Spinner, Submit, TextField } from "@/components/form";
import {
  addTrainingVideoAction, createTrainingAction, deleteTrainingVideoAction, fetchTrainingMetaAction, moveTrainingVideoAction,
} from "@/lib/actions/admin";
import type { ActionResult, TrainingVideo } from "@/lib/types";
import { youtubeId, youtubeThumb } from "@/lib/youtube";

type Row = { key: number; url: string; title: string; titleEdited: boolean; loading: boolean; note: { ok: boolean; text: string } | null };

const blank = (key: number): Row => ({ key, url: "", title: "", titleEdited: false, loading: false, note: null });
const iconButton = "grid size-9 shrink-0 place-items-center rounded-control border border-line bg-surface text-muted transition-colors hover:bg-paper hover:text-navy disabled:opacity-40 disabled:hover:bg-surface";

export function TrainingForm() {
  // Le compteur vide le formulaire après chaque ajout réussi.
  const [version, setVersion] = useState(0);
  const [state, action] = useActionState(async (previous: ActionResult, form: FormData) => {
    const result = await createTrainingAction(previous, form);
    if (result.ok) setVersion((n) => n + 1);
    return result;
  }, EMPTY);
  return (
    <form action={action} className="space-y-4" noValidate>
      <TrainingFields key={version} errors={state.fields} />
      <Switch name="draft" label="Garder en brouillon" description="Les participants ne la verront qu’une fois publiée." />
      <FormMessage state={state} />
      <Submit>Ajouter la formation</Submit>
    </form>
  );
}

/**
 * Vidéos, titre et description. Dès qu'un lien YouTube valide est collé, le
 * titre de la vidéo est lu sur YouTube ; la première vidéo propose aussi le
 * titre et la description de la formation. Un champ déjà modifié à la main
 * n'est jamais écrasé.
 */
function TrainingFields({ errors }: { errors?: Record<string, string> }) {
  const nextKey = useRef(1);
  const [rows, setRows] = useState<Row[]>([blank(0)]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const edited = useRef({ title: false, description: false });
  const looked = useRef(new Map<number, string>());

  const patch = (key: number, change: Partial<Row>) => setRows((list) => list.map((row) => (row.key === key ? { ...row, ...change } : row)));

  async function lookup(key: number, url: string, first: boolean) {
    const video = youtubeId(url);
    if (!video || looked.current.get(key) === video) return;
    looked.current.set(key, video);
    patch(key, { loading: true, note: null });
    try {
      const result = await fetchTrainingMetaAction(url);
      if (looked.current.get(key) !== video) return;
      if (!result.ok) {
        patch(key, { loading: false, note: { ok: false, text: result.message } });
        return;
      }
      setRows((list) => list.map((row) => (row.key === key
        ? { ...row, loading: false, title: row.titleEdited ? row.title : result.title, note: { ok: true, text: "Titre récupéré depuis YouTube. Tu peux le modifier." } }
        : row)));
      if (first) {
        if (!edited.current.title) setTitle(result.title);
        if (!edited.current.description) setDescription(result.description);
      }
    } catch {
      if (looked.current.get(key) === video) patch(key, { loading: false, note: { ok: false, text: "Impossible de joindre YouTube. Saisis le titre à la main." } });
    }
  }

  const move = (index: number, to: number) => setRows((list) => {
    const copy = [...list];
    [copy[index], copy[to]] = [copy[to], copy[index]];
    return copy;
  });

  return (
    <>
      <fieldset className="space-y-3">
        <legend className="mb-1.5 text-sm font-medium text-ink">Vidéos de la formation</legend>
        <p className="text-[13px] leading-snug text-muted">Colle un lien YouTube par vidéo, dans l’ordre où les participants doivent les regarder.</p>
        {rows.map((row, index) => {
          const video = youtubeId(row.url);
          return (
            <div key={row.key} className="rounded-control border border-line bg-paper/50 p-3">
              <div className="mb-2.5 flex items-center gap-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-navy text-xs font-semibold tabular-nums text-white">{index + 1}</span>
                <span className="flex-1 text-sm font-semibold text-navy">Vidéo {index + 1}</span>
                {rows.length > 1 && (
                  <>
                    <button type="button" className={iconButton} disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={`Monter la vidéo ${index + 1}`}>
                      <ArrowUp className="size-4" aria-hidden="true" />
                    </button>
                    <button type="button" className={iconButton} disabled={index === rows.length - 1} onClick={() => move(index, index + 1)} aria-label={`Descendre la vidéo ${index + 1}`}>
                      <ArrowDown className="size-4" aria-hidden="true" />
                    </button>
                    <button type="button" className={iconButton} onClick={() => setRows((list) => list.filter((item) => item.key !== row.key))} aria-label={`Retirer la vidéo ${index + 1}`}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
              <div className="space-y-3">
                <TextField
                  label="Lien YouTube" name="video_url" type="url" inputMode="url" placeholder="https://www.youtube.com/watch?v=…" autoComplete="off" required
                  error={errors?.[`video_url_${index}`]} value={row.url}
                  onChange={(event) => { patch(row.key, { url: event.target.value }); void lookup(row.key, event.target.value, index === 0); }}
                />
                {video && (
                  <div className="flex items-center gap-3">
                    <img src={youtubeThumb(video)} alt="" width={96} height={54} className="aspect-video w-24 shrink-0 rounded-lg bg-paper object-cover" />
                    <p aria-live="polite" className={`flex min-w-0 items-center gap-2 text-[13px] leading-snug ${row.note && !row.note.ok ? "text-no" : "text-muted"}`}>
                      {row.loading ? <><Spinner className="shrink-0" /> Lecture de la vidéo sur YouTube…</> : row.note?.text ?? "Vidéo reconnue."}
                    </p>
                  </div>
                )}
                <TextField
                  label="Titre de la vidéo" name="video_title" maxLength={140} required
                  error={errors?.[`video_title_${index}`]} value={row.title}
                  onChange={(event) => patch(row.key, { title: event.target.value, titleEdited: event.target.value !== "" })}
                />
              </div>
            </div>
          );
        })}
        {errors?.videos && <p className="text-sm text-no">{errors.videos}</p>}
        <button
          type="button"
          onClick={() => setRows((list) => [...list, blank(nextKey.current++)])}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-control border border-dashed border-line bg-surface text-sm font-semibold text-brand transition-colors hover:bg-paper"
        >
          <Plus className="size-4" aria-hidden="true" />
          Ajouter une autre vidéo
        </button>
      </fieldset>
      <TextField label="Titre de la formation" name="title" maxLength={140} required error={errors?.title} hint={rows.length > 1 ? "Le nom du parcours complet, pas celui d’une vidéo." : undefined} value={title} onChange={(event) => { edited.current.title = event.target.value !== ""; setTitle(event.target.value); }} />
      <TextArea label="Description" name="description" rows={5} maxLength={600} placeholder="Facultatif : ce que le participant va apprendre." error={errors?.description} value={description} onChange={(event) => { edited.current.description = event.target.value !== ""; setDescription(event.target.value); }} />
    </>
  );
}

/** Vidéos d'une formation existante : ordre, retrait et ajout. */
export function TrainingVideos({ trainingId, videos }: { trainingId: string; videos: TrainingVideo[] }) {
  return (
    <details className="group mt-3 rounded-control border border-line bg-paper/50">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3.5 text-sm font-semibold text-navy [&::-webkit-details-marker]:hidden">
        Gérer les vidéos ({videos.length})
        <ArrowDown className="size-4 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-3 border-t border-line p-3.5">
        <ol className="space-y-2.5">
          {videos.map((video, index) => (
            <li key={video.id} className="flex items-start gap-3">
              <img src={youtubeThumb(video.youtube_id)} alt="" width={80} height={45} loading="lazy" className="aspect-video w-20 shrink-0 rounded-lg bg-paper object-cover" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-snug text-ink"><span className="tabular-nums text-muted">{index + 1}.</span> {video.title}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {index > 0 && <ActionButton run={() => moveTrainingVideoAction(video.id, "up")}>Monter</ActionButton>}
                  {index < videos.length - 1 && <ActionButton run={() => moveTrainingVideoAction(video.id, "down")}>Descendre</ActionButton>}
                  {videos.length > 1 && (
                    <ActionButton
                      variant="danger"
                      run={() => deleteTrainingVideoAction(video.id)}
                      confirm={{ title: "Retirer cette vidéo ?", text: `« ${video.title} » sera retirée de la formation. Elle reste sur YouTube.`, cta: "Retirer" }}
                    >
                      Retirer
                    </ActionButton>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
        <AddVideoForm trainingId={trainingId} />
      </div>
    </details>
  );
}

function AddVideoForm({ trainingId }: { trainingId: string }) {
  const [version, setVersion] = useState(0);
  const [state, action] = useActionState(async (previous: ActionResult, form: FormData) => {
    const result = await addTrainingVideoAction(previous, form);
    if (result.ok) setVersion((n) => n + 1);
    return result;
  }, EMPTY);
  return (
    <form action={action} className="space-y-3 border-t border-line pt-3" noValidate>
      <input type="hidden" name="training_id" value={trainingId} />
      <AddVideoFields key={version} errors={state.fields} />
      <FormMessage state={state} />
      <Submit size="md" variant="soft">Ajouter cette vidéo</Submit>
    </form>
  );
}

function AddVideoFields({ errors }: { errors?: Record<string, string> }) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(false);
  const titleEdited = useRef(false);
  const last = useRef<string | null>(null);

  async function lookup(value: string) {
    const video = youtubeId(value);
    if (!video || video === last.current) return;
    last.current = video;
    setLoading(true);
    try {
      const result = await fetchTrainingMetaAction(value);
      if (last.current === video && result.ok && !titleEdited.current) setTitle(result.title);
    } catch {
      // Le titre reste à saisir à la main.
    } finally {
      if (last.current === video) setLoading(false);
    }
  }

  return (
    <>
      <TextField label="Ajouter une vidéo (lien YouTube)" name="video_url" type="url" inputMode="url" placeholder="https://www.youtube.com/watch?v=…" autoComplete="off" required error={errors?.video_url} value={url} onChange={(event) => { setUrl(event.target.value); void lookup(event.target.value); }} />
      <TextField label="Titre de la vidéo" name="video_title" maxLength={140} required error={errors?.video_title} hint={loading ? "Lecture du titre sur YouTube…" : undefined} value={title} onChange={(event) => { titleEdited.current = event.target.value !== ""; setTitle(event.target.value); }} />
    </>
  );
}
