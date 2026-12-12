"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/dal";
import { dbMessage } from "@/lib/errors";
import { createBookUploadUrl, deleteBookFile, isR2Configured, MAX_BOOK_SIZE, verifyBookUpload } from "@/lib/r2";
import { strictRateLimit } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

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
  const title = typeof form.get("title") === "string" ? (form.get("title") as string).trim() : "";
  const description = typeof form.get("description") === "string" ? (form.get("description") as string).trim() : "";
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
    const uploadUrl = await createBookUploadUrl(bookId);
    return { ok: true as const, bookId, uploadUrl };
  } catch (error) {
    console.error("Could not create a Cloudflare R2 upload URL.", error);
    return { ok: false as const, message: "Impossible de préparer le dépôt du PDF. Vérifie la configuration R2." };
  }
}

export async function completeBookUploadAction(input: {
  bookId: string;
  title: string;
  description: string;
  fileSize: number;
  isPublished: boolean;
}): Promise<ActionResult> {
  const { userId } = await requireAdmin();
  if (!isR2Configured()) return { ok: false, message: "Le stockage Cloudflare R2 n’est pas encore configuré." };
  if (!(await strictRateLimit("book-upload-complete-ip", 20, 3600))) return { ok: false, message: "Trop de dépôts depuis cette connexion. Réessaie plus tard." };
  if (!(await strictRateLimit("book-upload-complete-admin", 20, 3600, userId))) return { ok: false, message: "Tu as atteint la limite de dépôts. Réessaie plus tard." };
  if (!input || !UUID.test(input.bookId) || typeof input.title !== "string" || typeof input.description !== "string"
      || typeof input.fileSize !== "number" || typeof input.isPublished !== "boolean") return INVALID;

  const title = input.title.trim();
  const description = input.description.trim();
  if (title.length < 2 || title.length > 140 || description.length > 1000
      || !Number.isSafeInteger(input.fileSize) || input.fileSize < 1 || input.fileSize > MAX_BOOK_SIZE) return INVALID;

  const supabase = await createClient();
  const { data: existingBook, error: existingError } = await supabase.from("books")
    .select("id")
    .eq("id", input.bookId)
    .maybeSingle();
  if (existingError) return { ok: false, message: dbMessage(existingError) };
  if (existingBook) return { ok: false, message: "Ce fichier est déjà enregistré dans la bibliothèque." };

  let actualSize: number | null;
  try {
    actualSize = await verifyBookUpload(input.bookId);
  } catch (error) {
    console.error("Could not verify the uploaded PDF in Cloudflare R2.", error);
    return { ok: false, message: "Le fichier n’a pas pu être vérifié dans R2. Réessaie le dépôt." };
  }
  if (actualSize === null || actualSize !== input.fileSize) {
    try {
      await deleteBookFile(input.bookId);
    } catch (error) {
      console.error("Could not remove an invalid PDF from Cloudflare R2.", error);
    }
    return { ok: false, message: "Le fichier envoyé n’est pas un PDF valide ou dépasse 50 Mo." };
  }

  const { error } = await supabase.from("books").insert({
    id: input.bookId,
    title,
    description: description || null,
    object_key: `books/${input.bookId}.pdf`,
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
  return {
    ok: true,
    message: auditError ? "Livre ajouté, mais la journalisation de l’action a échoué." : "Livre ajouté à la bibliothèque.",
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
