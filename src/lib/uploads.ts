import { writeFile, unlink } from "fs/promises";
import { existsSync, mkdirSync } from "fs";
import path from "path";
import { randomBytes } from "crypto";
import { MEMO_ALLOWED_MIME, MEMO_MAX_FILE_SIZE, MEMO_MAX_FILES } from "@/lib/memo";

export const UPLOADS_ROOT = path.join(process.cwd(), "public", "uploads");

/** Error thrown for client-caused upload problems (bad type, size, count). */
export class UploadError extends Error {}

export function sanitizeFileName(name: string): string {
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
  return `${randomBytes(6).toString("hex")}-${base}`;
}

export interface PreparedFile {
  filename: string;
  safeName: string;
  size: number;
  mimeType: string;
  buffer: Buffer;
}

/** Validate a single uploaded file (mime allow-list, size cap). */
export async function prepareUpload(file: File, currentCount: number): Promise<PreparedFile> {
  if (currentCount >= MEMO_MAX_FILES) {
    throw new UploadError(`A memo can have at most ${MEMO_MAX_FILES} attachments.`);
  }
  if (file.size > MEMO_MAX_FILE_SIZE) {
    throw new UploadError(
      `File “${file.name}” exceeds the ${MEMO_MAX_FILE_SIZE / 1024 / 1024} MB limit.`
    );
  }
  const mime = file.type || "application/octet-stream";
  const allowedByExt = [
    ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
    ".txt", ".md", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".zip",
  ].some((ext) => file.name.toLowerCase().endsWith(ext));
  if (!MEMO_ALLOWED_MIME.has(mime) && !allowedByExt) {
    throw new UploadError(`File type “${mime || file.name}” is not allowed.`);
  }
  return {
    filename: file.name,
    safeName: sanitizeFileName(file.name),
    size: file.size,
    mimeType: mime,
    buffer: Buffer.from(await file.arrayBuffer()),
  };
}

/** Persist a staged file under public/uploads/<orgId>/ and return its public URL. */
export async function persistUpload(orgId: string, file: PreparedFile): Promise<string> {
  const dir = path.join(UPLOADS_ROOT, orgId);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  await writeFile(path.join(dir, file.safeName), file.buffer);
  return `/uploads/${orgId}/${file.safeName}`;
}

/** Remove a stored attachment file from disk (best-effort). */
export async function removeStoredFile(url: string) {
  try {
    const p = path.join(process.cwd(), "public", url);
    if (existsSync(p)) await unlink(p);
  } catch {
    // best-effort cleanup
  }
}