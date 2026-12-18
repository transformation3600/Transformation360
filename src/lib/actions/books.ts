"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/dal";
import { dbMessage } from "@/lib/errors";
import {
  bookCoverObjectKey,
  createBookCoverUploadUrl,
  createBookUploadUrl,
  deleteBookCoverFile,
  deleteBookFile,
  isR2Configured,
  MAX_BOOK_COVER_SIZE,
  MAX_BOOK_SIZE,
  verifyBookCoverUpload,
  verifyBookUpload,
} from "@/lib/r2";
import { strictRateLimit } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { cleanText } from "@/lib/validation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INVALID: ActionResult = { ok: false, message: "Les informations du livre sont invalides." };

function audit(actor: string, action: string, bookId: string, title: string) {
  return createAdminClient().rpc("write_audit", {
    p_actor: actor,
    p_action: action,
    p_target: bookId,
    p_meta: { title },
  });
}

export async function prepareBookUploadAction(form: FormData) {
  const { userId } = await requireAdmin();
  if (!isR2Configured()) return { ok: false as const, message: "Le stockage Cloudflare R2 n’est pas encore configuré." };
  if (!(await strictRateLimit("book-upload-ip", 10, 3600))) return { ok: false as const, message: "Trop de dépôts depuis cette connexion. Réessaie plus tard." };
  if (!(await strictRateLimit("book-upload-admin", 10, 3600, userId))) return { ok: false as const, message: "Tu as atteint la limite de dépôts. Réessaie plus tard." };

  const sizeText = form.get("file_size");
  const title = typeof form.get("title") === "string" ? cleanText(form.get("title") as string).trim() : "";
  const description = typeof form.get("description") === "string" ? cleanText(form.get("description") as string).trim() : "";
  const size = typeof sizeText === "string" && /^\d+$/.test(sizeText) ? Number(sizeText) : 0;
  const fields: Record<string, string> = {};
  if (title.length < 2 || title.length > 140) fields.title = "Le titre doit contenir entre 2 et 140 caractères.";
  if (description.length > 1000) fields.description = "La description fait 1 000 caractères au plus.";
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_BOOK_SIZE) {
    fields.file = "Choisis un PDF de 50 Mo au plus.";
  }
  if (Object.keys(fields).length) return { ok: false as const, message: "Vérifie les informations du livre.", fields };

  const bookId = randomUUID();
  try {
    const [uploadUrl, coverUploadUrl] = await Promise.all([
      createBookUploadUrl(bookId),
      createBookCoverUploadUrl(bookId),
    ]);
    return { ok: true as const, bookId, uploadUrl, coverUploadUrl };
  } catch (error) {
    console.error("Could not create Cloudflare R2 upload URLs.", error);
    return { ok: false as const, message: "Impossible de préparer le dépôt du livre. Vérifie la configuration R2." };
  }
}

export async function cancelBookUploadAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID.test(id)) return INVALID;

  const supabase = await createClient();
  const { data: book, error } = await supabase.from("books").select("id").eq("id", id).maybeSingle();
  if (error) {
    console.error("Could not verify an incomplete book upload before cleanup.", error);
    return { ok: false, message: dbMessage(error) };
  }
  if (book) return { ok: false, message: "Le livre est déjà enregistré." };

  try {
    await deleteBookFile(id);
    return { ok: true };
  } catch (error) {
    console.error("Could not remove incomplete book files from Cloudflare R2.", error);
    return { ok: false, message: "Les fichiers temporaires n’ont pas pu être nettoyés." };
  }
}

export async function completeBookUploadAction(input: {
  bookId: string;
  title: string;
  description: string;
  fileSize: number;
  coverSize: number;
  isPublished: boolean;
}): Promise<ActionResult> {
  const { userId } = await requireAdmin();
  if (!isR2Configured()) return { ok: false, message: "Le stockage Cloudflare R2 n’est pas encore configuré." };
  if (!(await strictRateLimit("book-upload-complete-ip", 20, 3600))) return { ok: false, message: "Trop de dépôts depuis cette connexion. Réessaie plus tard." };
  if (!(await strictRateLimit("book-upload-complete-admin", 20, 3600, userId))) return { ok: false, message: "Tu as atteint la limite de dépôts. Réessaie plus tard." };
  if (!input || !UUID.test(input.bookId) || typeof input.title !== "string" || typeof input.description !== "string"
      || typeof input.fileSize !== "number" || typeof input.coverSize !== "number" || typeof input.isPublished !== "boolean") return INVALID;

  const title = cleanText(input.title).trim();
  const description = cleanText(input.description).trim();
  if (title.length < 2 || title.length > 140 || description.length > 1000
      || !Number.isSafeInteger(input.fileSize) || input.fileSize < 1 || input.fileSize > MAX_BOOK_SIZE
      || !Number.isSafeInteger(input.coverSize) || input.coverSize < 1 || input.coverSize > MAX_BOOK_COVER_SIZE) return INVALID;

  const supabase = await createClient();
  const { data: existingBook, error: existingError } = await supabase.from("books")
    .select("id")
    .eq("id", input.bookId)
    .maybeSingle();
  if (existingError) return { ok: false, message: dbMessage(existingError) };
  if (existingBook) return { ok: false, message: "Ce fichier est déjà enregistré dans la bibliothèque." };

  let actualSize: number | null;
  let actualCoverSize: number | null;
  try {
    [actualSize, actualCoverSize] = await Promise.all([
      verifyBookUpload(input.bookId),
      verifyBookCoverUpload(input.bookId),
    ]);
  } catch (error) {
    console.error("Could not verify the uploaded book files in Cloudflare R2.", error);
    try {
      await deleteBookFile(input.bookId);
    } catch (cleanupError) {
      console.error("Could not clean up an unverified book upload in Cloudflare R2.", cleanupError);
    }
    return { ok: false, message: "Le livre ou sa couverture n’a pas pu être vérifié dans R2. Réessaie le dépôt." };
  }
  if (actualSize === null || actualSize !== input.fileSize || actualCoverSize === null || actualCoverSize !== input.coverSize) {
    try {
      await deleteBookFile(input.bookId);
    } catch (error) {
      console.error("Could not remove invalid book files from Cloudflare R2.", error);
    }
    return { ok: false, message: "Le PDF ou sa couverture est invalide ou dépasse la taille autorisée." };
  }

  const { error } = await supabase.from("books").insert({
    id: input.bookId,
    title,
    description: description || null,
    object_key: `books/${input.bookId}.pdf`,
    cover_object_key: bookCoverObjectKey(input.bookId),
    file_size: actualSize,
    is_published: input.isPublished,
    created_by: userId,
  });
  if (error) {
    const { data: registeredBook, error: lookupError } = await supabase.from("books")
      .select("id")
      .eq("id", input.bookId)
      .maybeSingle();
    if (lookupError) {
      console.error("Could not determine whether an unregistered R2 file is already in use.", lookupError);
    } else if (!registeredBook) {
      try {
        await deleteBookFile(input.bookId);
      } catch (cleanupError) {
        console.error("Could not clean up an unregistered PDF in Cloudflare R2.", cleanupError);
      }
    }
    return { ok: false, message: dbMessage(error) };
  }

  const { error: auditError } = await audit(userId, "books.upload", input.bookId, title);
  if (auditError) console.error("Book upload could not be written to the audit log.", auditError);
  revalidatePath("/admin/livres");
  revalidatePath("/livres");
  revalidatePath("/formations");
  return {
    ok: true,
    message: auditError ? "Livre ajouté, mais la journalisation de l’action a échoué." : "Livre ajouté à la bibliothèque.",
  };
}

export async function prepareBookCoverRepairAction(id: string) {
  const { userId } = await requireAdmin();
  if (!UUID.test(id)) return { ok: false as const, message: INVALID.message };
  if (!isR2Configured()) return { ok: false as const, message: "Le stockage Cloudflare R2 n’est pas encore configuré." };
  if (!(await strictRateLimit("book-cover-repair-ip", 60, 3600))) return { ok: false as const, message: "Trop de tentatives. Réessaie plus tard." };
  if (!(await strictRateLimit("book-cover-repair-admin", 60, 3600, userId))) return { ok: false as const, message: "Trop de tentatives. Réessaie plus tard." };

  const supabase = await createClient();
  const { data: book, error } = await supabase.from("books").select("cover_object_key").eq("id", id).maybeSingle();
  if (error) {
    console.error("Could not check whether a book needs a cover.", error);
    return { ok: false as const, message: dbMessage(error) };
  }
  if (!book) return { ok: false as const, message: "Ce livre n’existe plus." };
  if (book.cover_object_key) return { ok: false as const, message: "Ce livre possède déjà une couverture." };

  try {
    return { ok: true as const, uploadUrl: await createBookCoverUploadUrl(id) };
  } catch (error) {
    console.error("Could not create a Cloudflare R2 cover upload URL.", error);
    return { ok: false as const, message: "Impossible de préparer la couverture. Vérifie la configuration R2." };
  }
}

export async function cancelBookCoverRepairAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID.test(id)) return INVALID;

  const supabase = await createClient();
  const { data: book, error } = await supabase.from("books").select("cover_object_key").eq("id", id).maybeSingle();
  if (error) {
    console.error("Could not verify an incomplete cover before cleanup.", error);
    return { ok: false, message: dbMessage(error) };
  }
  if (!book) return { ok: false, message: "Ce livre n’existe plus." };
  if (book.cover_object_key) return { ok: false, message: "La couverture est déjà enregistrée." };

  try {
    await deleteBookCoverFile(id);
    return { ok: true };
  } catch (error) {
    console.error("Could not remove an incomplete book cover from Cloudflare R2.", error);
    return { ok: false, message: "La couverture temporaire n’a pas pu être nettoyée." };
  }
}

export async function completeBookCoverRepairAction(id: string, coverSize: number): Promise<ActionResult> {
  const { userId } = await requireAdmin();
  if (!isR2Configured()) return { ok: false, message: "Le stockage Cloudflare R2 n’est pas encore configuré." };
  if (!UUID.test(id) || !Number.isSafeInteger(coverSize) || coverSize < 1 || coverSize > MAX_BOOK_COVER_SIZE) return INVALID;

  const supabase = await createClient();
  const { data: book, error: readError } = await supabase.from("books")
    .select("title, cover_object_key")
    .eq("id", id)
    .maybeSingle();
  if (readError) {
    console.error("Could not load a book before repairing its cover.", readError);
    return { ok: false, message: dbMessage(readError) };
  }
  if (!book) return { ok: false, message: "Ce livre n’existe plus." };
  if (book.cover_object_key) return { ok: true, message: "La couverture est déjà enregistrée." };

  let actualSize: number | null;
  try {
    actualSize = await verifyBookCoverUpload(id);
  } catch (error) {
    console.error("Could not verify a repaired book cover in Cloudflare R2.", error);
    return { ok: false, message: "La couverture n’a pas pu être vérifiée dans R2." };
  }
  if (actualSize === null || actualSize !== coverSize) {
    try {
      await deleteBookCoverFile(id);
    } catch (error) {
      console.error("Could not remove an invalid repaired book cover from Cloudflare R2.", error);
    }
    return { ok: false, message: "La couverture envoyée n’est pas une image valide ou dépasse la taille autorisée." };
  }

  const { data: updated, error: updateError } = await supabase.from("books")
    .update({ cover_object_key: bookCoverObjectKey(id) })
    .eq("id", id)
    .is("cover_object_key", null)
    .select("title")
    .maybeSingle();
  if (updateError) {
    console.error("Could not save the repaired book cover reference.", updateError);
    return { ok: false, message: dbMessage(updateError) };
  }
  if (!updated) return { ok: false, message: "La couverture du livre a changé. Recharge la page." };

  const { error: auditError } = await audit(userId, "books.cover_generate", id, updated.title);
  if (auditError) console.error("Book cover generation could not be written to the audit log.", auditError);
  revalidatePath("/admin/livres");
  revalidatePath("/livres");
  revalidatePath("/formations");
  return {
    ok: true,
    message: auditError ? "Couverture créée, mais la journalisation de l’action a échoué." : "Couverture créée.",
  };
}

export async function toggleBookAction(id: string, published: boolean): Promise<ActionResult> {
  const { userId } = await requireAdmin();
  if (!UUID.test(id) || typeof published !== "boolean") return INVALID;
  const supabase = await createClient();
  const { data: book, error } = await supabase.from("books")
    .update({ is_published: published })
    .eq("id", id)
    .select("title")
    .maybeSingle();
  if (error) return { ok: false, message: dbMessage(error) };
  if (!book) return { ok: false, message: "Ce livre n’existe plus." };

  const { error: auditError } = await audit(userId, published ? "books.publish" : "books.unpublish", id, book.title);
  if (auditError) console.error("Book publication change could not be written to the audit log.", auditError);
  revalidatePath("/admin/livres");
  revalidatePath("/livres");
  return {
    ok: true,
    message: auditError ? "Statut modifié, mais la journalisation de l’action a échoué." : undefined,
  };
}

export async function deleteBookAction(id: string): Promise<ActionResult> {
  const { userId } = await requireAdmin();
  if (!UUID.test(id)) return INVALID;
  if (!isR2Configured()) return { ok: false, message: "Le stockage Cloudflare R2 n’est pas encore configuré." };

  const supabase = await createClient();
  const { data: book, error: readError } = await supabase.from("books")
    .select("title")
    .eq("id", id)
    .maybeSingle();
  if (readError) return { ok: false, message: dbMessage(readError) };
  if (!book) return { ok: false, message: "Ce livre n’existe plus." };

  const { error: hideError } = await supabase.from("books").update({ is_published: false }).eq("id", id);
  if (hideError) return { ok: false, message: dbMessage(hideError) };
  revalidatePath("/livres");

  try {
    await deleteBookFile(id);
  } catch (error) {
    console.error("Could not remove a book file from Cloudflare R2.", error);
    revalidatePath("/admin/livres");
    return { ok: false, message: "Le livre a été retiré de la bibliothèque, mais son fichier R2 n’a pas pu être supprimé. Réessaie." };
  }

  const { error: deleteError } = await supabase.from("books").delete().eq("id", id);
  if (deleteError) {
    console.error("The R2 file was removed, but the book record could not be deleted.", deleteError);
    revalidatePath("/admin/livres");
    return { ok: false, message: "Le fichier a été supprimé, mais la fiche du livre reste à nettoyer dans l’administration." };
  }

  const { error: auditError } = await audit(userId, "books.delete", id, book.title);
  if (auditError) console.error("Book deletion could not be written to the audit log.", auditError);
  revalidatePath("/admin/livres");
  return {
    ok: true,
    message: auditError ? "Livre supprimé, mais la journalisation de l’action a échoué." : "Livre supprimé.",
  };
}
