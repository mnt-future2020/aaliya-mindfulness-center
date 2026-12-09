/**
 * The few calls this site makes to Cloudinary, written against its HTTP API.
 *
 * No SDK: an upload is one signed form post and a delete is another, and a
 * package less is one thing less for the build servers to carry. Used by the
 * storage driver (./index.ts) and by the move from the older storage
 * (./migrate.ts), which also runs as a plain script, so nothing here depends on
 * Next.js.
 *
 * Signing is Cloudinary's own scheme: the parameters in alphabetical order,
 * joined as a query string, with the API secret on the end, hashed with SHA-1.
 * The secret itself is never sent.
 */
import { createHash } from "node:crypto";

export type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string; folder: string };
export type CloudinaryKind = "image" | "video";
export type CloudinaryAsset = { url: string; publicId: string; bytes: number; kind: CloudinaryKind; existing: boolean };

export class CloudinaryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CloudinaryError";
  }
}

function signature(params: Record<string, string>, secret: string): string {
  const text = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1").update(text + secret).digest("hex");
}

async function call(config: CloudinaryConfig, kind: CloudinaryKind, action: "upload" | "destroy", params: Record<string, string>, file?: { data: Buffer; type: string }) {
  const signed = { ...params, timestamp: String(Math.floor(Date.now() / 1000)) };
  const form = new FormData();
  for (const [key, value] of Object.entries(signed)) form.set(key, value);
  form.set("api_key", config.apiKey);
  form.set("signature", signature(signed, config.apiSecret));
  if (file) form.set("file", new Blob([new Uint8Array(file.data)], { type: file.type }), "upload");

  let response: Response;
  try {
    response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/${kind}/${action}`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new CloudinaryError("Cloudinary could not be reached.");
  }
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!response.ok || !body) {
    const reason = body && typeof body.error === "object" && body.error ? String((body.error as { message?: unknown }).message ?? "") : "";
    throw new CloudinaryError(reason || `Cloudinary answered ${response.status}.`);
  }
  return body;
}

/**
 * The name a file gets in Cloudinary: the folder for this site, then the file's
 * own path without its extension (Cloudinary adds the format itself), with
 * anything it does not allow in a name replaced.
 */
export function publicIdFor(config: CloudinaryConfig, storageKey: string): string {
  const path = storageKey
    .replace(/^\/+/, "")
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^A-Za-z0-9/_-]+/g, "-")
    .replace(/\/{2,}/g, "/");
  return `${config.folder}/${path}`;
}

/**
 * Stores one file. A name that is already taken is left as it is and its
 * details are returned (`existing`), so sending the same file twice is harmless.
 */
export async function cloudinaryUpload(config: CloudinaryConfig, publicId: string, data: Buffer, contentType: string, kind: CloudinaryKind = "image"): Promise<CloudinaryAsset> {
  const body = await call(config, kind, "upload", { overwrite: "false", public_id: publicId }, { data, type: contentType });
  if (typeof body.secure_url !== "string" || typeof body.public_id !== "string") throw new CloudinaryError("Cloudinary did not return the file's address.");
  return { url: body.secure_url, publicId: body.public_id, bytes: Number(body.bytes ?? 0), kind, existing: body.existing === true };
}

/** Removes one file, and the copies of it Cloudinary's delivery network holds. A file already gone is not an error. */
export async function cloudinaryDestroy(config: CloudinaryConfig, publicId: string, kind: CloudinaryKind = "image"): Promise<void> {
  await call(config, kind, "destroy", { invalidate: "true", public_id: publicId });
}

/** Which kind of file a Cloudinary address points at. */
export function cloudinaryKindOf(url: string): CloudinaryKind {
  return /\/video\/upload\//.test(url) ? "video" : "image";
}
