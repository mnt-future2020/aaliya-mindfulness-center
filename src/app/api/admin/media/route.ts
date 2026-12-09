/**
 *   GET  /api/admin/media?kind=image&q=&page=   the media library
 *   POST /api/admin/media                        upload one picture (multipart form: file, alt)
 *
 * Pictures only. Videos are YouTube, Instagram or Facebook links (Gallery, Videos), never uploaded files.
 */
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { adminRoute } from "@/server/admin-route";
import { audit } from "@/server/audit";
import { getDb, schema } from "@/server/db/client";
import { HttpError, badRequest, invalid, ok } from "@/server/http";
import { imageLimitBytes, saveImage } from "@/server/media";
import { assertStorage, storageMode } from "@/server/storage";
import { countOutsideCloudinary } from "@/server/storage/migrate";

const { media } = schema;

export const GET = adminRoute(async ({ request }) => {
  const query = request.nextUrl.searchParams;
  const conditions: SQL[] = [];
  const kind = query.get("kind");
  if (kind === "image" || kind === "video") conditions.push(eq(media.kind, kind));
  const search = (query.get("q") ?? "").trim().slice(0, 100);
  if (search) {
    const pattern = `%${search.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
    conditions.push(or(ilike(media.originalName, pattern), ilike(media.alt, pattern))!);
  }
  const where = conditions.length ? and(...conditions) : undefined;
  const pageSize = Math.min(60, Math.max(1, Number(query.get("pageSize")) || 20));
  const page = Math.max(1, Number(query.get("page")) || 1);

  const db = getDb();
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(media).where(where);
  const rows = await db
    .select()
    .from(media)
    .where(where)
    // the id settles any tie, so a picture can never show on two pages or on none
    .orderBy(desc(media.createdAt), desc(media.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  const storage = storageMode();
  // pictures stored before Cloudinary was set up, which the library offers to move across
  const toMove = storage === "cloudinary" ? await countOutsideCloudinary() : 0;
  return ok(rows, { meta: { total, page, pageSize, storage, toMove, imageLimit: imageLimitBytes() } });
});

export const POST = adminRoute(async ({ request, session }) => {
  assertStorage();
  const declared = Number(request.headers.get("content-length") ?? 0);
  // refused before the body is read: a picture, plus the little the form adds around it
  if (declared > imageLimitBytes() + 1024 * 1024) {
    throw new HttpError(413, "too_large", `That file is too large. The limit is ${Math.floor(imageLimitBytes() / (1024 * 1024))} MB.`, { file: "Too large." });
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw badRequest("The upload could not be read. Please try again.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw invalid("Choose a file to upload.", { file: "No file was sent." });
  const alt = typeof form.get("alt") === "string" ? String(form.get("alt")) : "";

  if (file.type.startsWith("video/")) {
    throw invalid("Videos are not uploaded here. Add the video's YouTube, Instagram or Facebook link under Gallery, Videos.", { file: "Video files are not accepted." });
  }
  const row = await saveImage(file, alt, session.user.id);
  await audit(session.user.id, "uploaded", "media", row.id, row.kind);
  return ok(row, { status: 201 });
});
