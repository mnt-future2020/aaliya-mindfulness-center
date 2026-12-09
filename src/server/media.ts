/**
 * Uploads: checking, optimising and recording files.
 *
 * Pictures are decoded and re-encoded with sharp. That confirms the file really
 * is an image (whatever its name claims), drops location and camera details,
 * turns it the right way up and caps it at 2400px, so a phone photo of several
 * megabytes becomes a web-sized file. SVG is not accepted, because an SVG can
 * carry scripts.
 *
 * Only pictures are uploaded. A video is added to the Gallery as a YouTube, Instagram or Facebook link,
 * so no video file ever passes through here.
 */
import "server-only";
import { eq, sql } from "drizzle-orm";
import sharp, { type Sharp } from "sharp";
import { slugify } from "@/lib/slug";
import { randomToken } from "./crypto";
import { getDb, schema } from "./db/client";
import { env } from "./env";
import { HttpError, invalid } from "./http";
import { putFile } from "./storage";

const MB = 1024 * 1024;
const MAX_EDGE = 2400;
// A PNG this small is a logo, an icon or a favicon. It stays a PNG: icons are not shown
// reliably from WebP (home-screen icons in particular), and flat artwork is small as PNG anyway.
const PNG_KEEP_EDGE = 1600;
const PNG_KEEP_BYTES = 1.5 * MB;

/** The largest picture this server accepts. Vercel cuts a request off at about 4.5 MB. */
export function imageLimitBytes(): number {
  return env.isVercel ? 4 * MB : 12 * MB;
}

/** Where a new picture is kept: images/<year>/<month>/<name>-<random>.<extension>. */
function storageKeyFor(originalName: string, extension: string): string {
  const now = new Date();
  const folder = `images/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const base = slugify(originalName.replace(/\.[^.]+$/, "")).slice(0, 48) || "file";
  return `${folder}/${base}-${randomToken(6).toLowerCase().replace(/[^a-z0-9]/g, "x")}.${extension}`;
}

export type ProcessedImage = { data: Buffer; mime: string; extension: string; width: number; height: number };

export async function processImage(input: Buffer): Promise<ProcessedImage> {
  let pipeline: Sharp;
  let format: string | undefined;
  let hasAlpha = false;
  let longestEdge = 0;
  try {
    pipeline = sharp(input, { failOn: "error", limitInputPixels: 60_000_000 });
    const metadata = await pipeline.metadata();
    format = metadata.format;
    hasAlpha = Boolean(metadata.hasAlpha);
    longestEdge = Math.max(metadata.width ?? 0, metadata.height ?? 0);
  } catch {
    throw invalid("That file is not a picture we can read. Upload a JPG, PNG or WebP image.", { file: "Not a readable image." });
  }
  if (!format || !["jpeg", "png", "webp", "avif", "gif", "heif"].includes(format)) {
    throw invalid("Upload a JPG, PNG or WebP image.", { file: "This kind of file is not accepted." });
  }

  const resized = pipeline.rotate().resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true });
  // photographs stay JPEG; anything with transparency, and the newer formats, become WebP
  const asJpeg = format === "jpeg" || (format === "heif" && !hasAlpha);
  try {
    if (format === "png" && longestEdge > 0 && longestEdge <= PNG_KEEP_EDGE) {
      // re-encoded all the same, so nothing but pixels survives from the uploaded file
      const png = await resized.clone().png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true });
      if (png.data.length <= PNG_KEEP_BYTES) return { data: png.data, mime: "image/png", extension: "png", width: png.info.width, height: png.info.height };
    }
    const { data, info } = asJpeg
      ? await resized.jpeg({ quality: 84, mozjpeg: true }).toBuffer({ resolveWithObject: true })
      : await resized.webp({ quality: 86 }).toBuffer({ resolveWithObject: true });
    return { data, mime: asJpeg ? "image/jpeg" : "image/webp", extension: asJpeg ? "jpg" : "webp", width: info.width, height: info.height };
  } catch {
    throw invalid("That picture could not be processed. Try saving it again as a JPG.", { file: "Could not be processed." });
  }
}

/** Checks, optimises, stores and records one uploaded picture. */
export async function saveImage(file: File, alt: string, adminId: string) {
  if (file.size === 0) throw invalid("That file is empty.", { file: "Empty file." });
  if (file.size > imageLimitBytes()) {
    throw new HttpError(413, "too_large", `That picture is too large. The limit is ${Math.floor(imageLimitBytes() / MB)} MB.`, { file: "Too large." });
  }
  const image = await processImage(Buffer.from(await file.arrayBuffer()));
  const stored = await putFile(storageKeyFor(file.name, image.extension), image.data, image.mime);
  const [row] = await getDb()
    .insert(schema.media)
    .values({
      url: stored.url,
      storageKey: stored.storageKey,
      storage: stored.storage,
      kind: "image",
      mime: image.mime,
      size: image.data.length,
      width: image.width,
      height: image.height,
      alt: alt.trim().slice(0, 300),
      originalName: file.name.slice(0, 200),
      uploadedBy: adminId,
    })
    .returning();
  return row;
}

/** Where a file is used, so that deleting it does not leave a hole on a page. */
export async function findUsage(url: string): Promise<string[]> {
  const pattern = `%${url.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
  const checks: Array<[string, ReturnType<typeof sql>]> = [
    ["a service", sql`select 1 from services where image::text like ${pattern} limit 1`],
    ["a video", sql`select 1 from videos where poster::text like ${pattern} limit 1`],
    ["a gallery photo", sql`select 1 from gallery_images where image::text like ${pattern} limit 1`],
    ["an article", sql`select 1 from posts where cover::text like ${pattern} or og_image::text like ${pattern} or content::text like ${pattern} or gallery::text like ${pattern} limit 1`],
    ["a portfolio entry", sql`select 1 from portfolio_entries where cover::text like ${pattern} or gallery::text like ${pattern} limit 1`],
    ["a testimonial", sql`select 1 from testimonials where image::text like ${pattern} limit 1`],
    ["the About or Home page content", sql`select 1 from content_blocks where value::text like ${pattern} limit 1`],
    ["a page's SEO settings", sql`select 1 from seo_pages where og_image::text like ${pattern} limit 1`],
    ["the website settings", sql`select 1 from settings where key = 'site' and value::text like ${pattern} limit 1`],
  ];
  const used: string[] = [];
  const db = getDb();
  for (const [label, query] of checks) {
    const result = await db.execute(query);
    if (result.rows.length) used.push(label);
  }
  return used;
}

export async function getMedia(id: string) {
  const [row] = await getDb().select().from(schema.media).where(eq(schema.media.id, id)).limit(1);
  return row ?? null;
}
