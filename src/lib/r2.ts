import "server-only";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "@/lib/env";

export const MAX_BOOK_SIZE = 50 * 1024 * 1024;
export const MAX_BOOK_COVER_SIZE = 2 * 1024 * 1024;
const PDF_TYPE = "application/pdf";
const COVER_TYPE = "image/jpeg";
const ACCOUNT_ID = /^[a-f0-9]{32}$/i;

let client: S3Client | null = null;

export function isR2Configured() {
  return ACCOUNT_ID.test(env.r2AccountId)
    && Boolean(env.r2AccessKeyId && env.r2SecretAccessKey && env.r2BucketName);
}

function getClient() {
  if (!isR2Configured()) throw new Error("Cloudflare R2 is not configured.");
  if (!client) {
    client = new S3Client({
      endpoint: `https://${env.r2AccountId}.r2.cloudflarestorage.com`,
      region: "auto",
      forcePathStyle: true,
      // R2 ne gère pas les sommes de contrôle que le SDK ajoute par défaut : sans
      // ce réglage, l'URL pré-signée embarque le CRC32 d'un corps vide et l'envoi
      // du fichier peut être refusé.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      credentials: {
        accessKeyId: env.r2AccessKeyId,
        secretAccessKey: env.r2SecretAccessKey,
      },
    });
  }
  return client;
}

function keyForBook(id: string) {
  return `books/${id}.pdf`;
}

export function bookCoverObjectKey(id: string) {
  return `books/${id}-cover.jpg`;
}

export async function createBookUploadUrl(id: string) {
  return getSignedUrl(
    getClient(),
    new PutObjectCommand({
      Bucket: env.r2BucketName,
      Key: keyForBook(id),
      ContentType: PDF_TYPE,
    }),
    { expiresIn: 300 },
  );
}

export async function createBookCoverUploadUrl(id: string) {
  return getSignedUrl(
    getClient(),
    new PutObjectCommand({
      Bucket: env.r2BucketName,
      Key: bookCoverObjectKey(id),
      ContentType: COVER_TYPE,
    }),
    { expiresIn: 300 },
  );
}

export async function verifyBookUpload(id: string) {
  const s3 = getClient();
  const head = await s3.send(new HeadObjectCommand({ Bucket: env.r2BucketName, Key: keyForBook(id) }));
  const size = head.ContentLength;
  if (!size || size > MAX_BOOK_SIZE || head.ContentType !== PDF_TYPE) return null;

  const sample = await s3.send(new GetObjectCommand({
    Bucket: env.r2BucketName,
    Key: keyForBook(id),
    Range: "bytes=0-4",
  }));
  const signature = await sample.Body?.transformToByteArray();
  if (!signature || new TextDecoder().decode(signature) !== "%PDF-") return null;
  return size;
}

export async function verifyBookCoverUpload(id: string) {
  const s3 = getClient();
  const head = await s3.send(new HeadObjectCommand({ Bucket: env.r2BucketName, Key: bookCoverObjectKey(id) }));
  const size = head.ContentLength;
  if (!size || size > MAX_BOOK_COVER_SIZE || head.ContentType !== COVER_TYPE) return null;

  const sample = await s3.send(new GetObjectCommand({
    Bucket: env.r2BucketName,
    Key: bookCoverObjectKey(id),
    Range: "bytes=0-2",
  }));
  const signature = await sample.Body?.transformToByteArray();
  if (!signature || signature[0] !== 0xff || signature[1] !== 0xd8 || signature[2] !== 0xff) return null;
  return size;
}

export async function getBookFileInfo(id: string) {
  return getClient().send(new HeadObjectCommand({ Bucket: env.r2BucketName, Key: keyForBook(id) }));
}

export async function getBookFile(id: string, range?: string) {
  return getClient().send(new GetObjectCommand({
    Bucket: env.r2BucketName,
    Key: keyForBook(id),
    Range: range,
  }));
}

export async function getBookCoverFile(id: string) {
  return getClient().send(new GetObjectCommand({
    Bucket: env.r2BucketName,
    Key: bookCoverObjectKey(id),
  }));
}

export async function deleteBookCoverFile(id: string) {
  await getClient().send(new DeleteObjectCommand({ Bucket: env.r2BucketName, Key: bookCoverObjectKey(id) }));
}

export async function deleteBookFile(id: string) {
  const s3 = getClient();
  await Promise.all([
    s3.send(new DeleteObjectCommand({ Bucket: env.r2BucketName, Key: keyForBook(id) })),
    deleteBookCoverFile(id),
  ]);
}
