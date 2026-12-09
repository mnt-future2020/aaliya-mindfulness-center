/**
 * Where uploaded files are kept.
 *
 * - With Cloudinary set up (CLOUDINARY_URL, or the three separate variables)
 *   files go there and are served from its delivery network. This is the one to
 *   use in production: the files do not live on the server, so a new deployment
 *   or a new host cannot lose them.
 * - Otherwise, with BLOB_READ_WRITE_TOKEN set, files go to Vercel Blob.
 * - With neither, files go to .data/uploads on this machine and are served by
 *   the /media route. Fine for development; on a host that replaces the folder
 *   on each deployment they would not last.
 *
 * A file stays where it was stored: each record remembers its own storage, so
 * pictures from before a change of storage keep working, and ./migrate.ts moves
 * them across. The database only ever holds the file's address and a few facts
 * about it.
 */
import "server-only";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { dirname, join, normalize, sep } from "node:path";
import { del, put } from "@vercel/blob";
import { env } from "../env";
import { HttpError } from "../http";
import { CloudinaryError, cloudinaryDestroy, cloudinaryKindOf, cloudinaryUpload, publicIdFor } from "./cloudinary";

export type Storage = "local" | "blob" | "cloudinary";
export type Stored = { url: string; storageKey: string; storage: Storage };

export const LOCAL_UPLOAD_DIR = join(process.cwd(), ".data", "uploads");
export const LOCAL_URL_PREFIX = "/media/";

export function storageMode(): Storage | "unavailable" {
  if (env.cloudinary) return "cloudinary";
  if (env.blobToken) return "blob";
  // A serverless host has no disk of its own to keep files on.
  return env.isVercel ? "unavailable" : "local";
}

export function assertStorage(): Storage {
  const mode = storageMode();
  if (mode === "unavailable") {
    throw new HttpError(503, "not_configured", "File storage is not connected yet. Add the Cloudinary settings to the site's environment variables, then deploy again.");
  }
  return mode;
}

/** The path of a local upload on disk. Refuses anything that would leave the uploads folder. */
export function localPath(storageKey: string): string {
  const path = normalize(join(LOCAL_UPLOAD_DIR, storageKey));
  if (!path.startsWith(LOCAL_UPLOAD_DIR + sep)) throw new HttpError(400, "bad_request", "That file path is not valid.");
  return path;
}

export async function putFile(storageKey: string, data: Buffer, contentType: string): Promise<Stored> {
  const mode = assertStorage();
  if (mode === "cloudinary" && env.cloudinary) {
    try {
      const asset = await cloudinaryUpload(env.cloudinary, publicIdFor(env.cloudinary, storageKey), data, contentType);
      return { url: asset.url, storageKey: asset.publicId, storage: "cloudinary" };
    } catch (error) {
      // the reason goes to the server log; the administrator is told what to do about it
      console.error("[storage] Cloudinary upload failed:", error instanceof CloudinaryError ? error.message : "unknown error");
      throw new HttpError(502, "storage_failed", "The picture could not be stored in Cloudinary. Check the Cloudinary settings, then try again.");
    }
  }
  if (mode === "blob") {
    const blob = await put(storageKey, data, { access: "public", contentType, addRandomSuffix: false, token: env.blobToken });
    return { url: blob.url, storageKey: blob.pathname, storage: "blob" };
  }
  const path = localPath(storageKey);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
  return { url: `${LOCAL_URL_PREFIX}${storageKey}`, storageKey, storage: "local" };
}

export async function removeFile(storage: Storage, storageKey: string, url: string): Promise<void> {
  try {
    if (storage === "cloudinary") {
      if (env.cloudinary) await cloudinaryDestroy(env.cloudinary, storageKey, cloudinaryKindOf(url));
    } else if (storage === "blob") {
      if (env.blobToken) await del(url, { token: env.blobToken });
    } else {
      await unlink(localPath(storageKey));
    }
  } catch (error) {
    // The record is removed either way; a file that is already gone is not a failure.
    console.error("[storage] could not remove file:", error instanceof Error ? error.name : "unknown");
  }
}
