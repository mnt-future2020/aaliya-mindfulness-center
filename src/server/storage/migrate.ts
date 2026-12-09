/**
 * Moves pictures stored before Cloudinary was set up (on this server's disk, or
 * in Vercel Blob) into Cloudinary, without losing any.
 *
 * For each file, in this order:
 *   1. read it from where it is now;
 *   2. store that exact file in Cloudinary, and check Cloudinary holds as many
 *      bytes as were sent and serves the file;
 *   3. only then, in one database transaction, give the media record its new
 *      address and put the new address wherever the old one was used (a
 *      service, an article's text, the logo in the settings, and so on).
 *
 * The original file is never deleted here, so there is always a copy to fall
 * back on, and the /media route goes on serving it. A file that cannot be read
 * or stored is reported and left exactly as it was. Running it again picks up
 * only what is still to move.
 *
 * It runs from the Media library in the admin panel, on the server where the
 * files are, and as `npm run media:cloudinary` from a terminal. So nothing here
 * depends on Next.js.
 */
import { readFile } from "node:fs/promises";
import { join, normalize, sep } from "node:path";
import { and, asc, eq, ne, notInArray, sql } from "drizzle-orm";
import { getDb, schema } from "../db/client";
import { env } from "../env";
import { CloudinaryError, cloudinaryUpload, publicIdFor, type CloudinaryConfig } from "./cloudinary";

const { media } = schema;

/** A reason a file was left where it is, in words fit to show an administrator. */
class MoveError extends Error {}

export type MigrationResult = {
  /** Files now in Cloudinary. */
  moved: { id: string; name: string; from: string; to: string }[];
  /** Files left exactly as they were, and why. */
  failed: { id: string; name: string; reason: string }[];
  /** Places that still mention an old address after the move (they keep working; listed so they can be looked at). */
  leftovers: string[];
  /** How many files are still outside Cloudinary after this run. */
  remaining: number;
};

export type MigrationOptions = {
  /** At most this many files in one run. */
  limit?: number;
  /** Records to pass over, e.g. ones that have just failed. */
  skip?: string[];
  /** Report what would be moved, and change nothing. */
  dryRun?: boolean;
  /** The folder holding the locally stored files. Defaults to .data/uploads. */
  uploadsDir?: string;
  log?: (message: string) => void;
};

/** Tables that are not content: no picture address is ever kept in them. */
const NOT_CONTENT = new Set(["media", "admin_users", "admin_sessions", "password_reset_tokens", "rate_limits", "audit_log", "enquiries"]);

export async function countOutsideCloudinary(): Promise<number> {
  const [row] = await getDb().select({ total: sql<number>`count(*)::int` }).from(media).where(ne(media.storage, "cloudinary"));
  return row?.total ?? 0;
}

function localFile(uploadsDir: string, storageKey: string): string {
  const path = normalize(join(uploadsDir, storageKey));
  if (!path.startsWith(uploadsDir + sep)) throw new MoveError("The file's path is not valid.");
  return path;
}

async function readOriginal(row: typeof media.$inferSelect, uploadsDir: string): Promise<Buffer> {
  if (row.storage === "local") {
    try {
      return await readFile(localFile(uploadsDir, row.storageKey));
    } catch {
      throw new MoveError("The file is not on this server's disk.");
    }
  }
  let response: Response;
  try {
    response = await fetch(row.url, { signal: AbortSignal.timeout(60_000) });
  } catch {
    throw new MoveError("The file's present storage could not be reached.");
  }
  if (!response.ok) throw new MoveError(`The file's present storage answered ${response.status}.`);
  return Buffer.from(await response.arrayBuffer());
}

/** Cloudinary must hold what was sent, and hand it out, before anything is pointed at it. */
async function confirmStored(asset: { url: string; bytes: number }, sent: number): Promise<void> {
  if (asset.bytes !== sent) throw new MoveError(`Cloudinary holds ${asset.bytes} bytes of a ${sent}-byte file.`);
  let response: Response;
  try {
    response = await fetch(asset.url, { method: "HEAD", signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new MoveError("The stored file could not be fetched back from Cloudinary.");
  }
  if (!response.ok) throw new MoveError(`Cloudinary answered ${response.status} for the stored file.`);
}

type Column = { table: string; column: string; type: string };

/** Every column of the content tables that could hold a picture's address. */
async function contentColumns(): Promise<Column[]> {
  const result = await getDb().execute(sql`
    select table_name as "table", column_name as "column", data_type as "type"
    from information_schema.columns
    where table_schema = 'public' and data_type in ('jsonb', 'json', 'text', 'character varying')
    order by table_name, ordinal_position
  `);
  return (result.rows as Column[]).filter((item) => !NOT_CONTENT.has(item.table));
}

/**
 * Points everything at the file's new address, in one transaction.
 *
 * In a JSON column an address is always a whole string value, so it is matched
 * with its quotes: `"/media/a.png"` can then never be mistaken for part of a
 * longer address. A plain text column is changed only when it is the address.
 */
async function repoint(row: typeof media.$inferSelect, asset: { url: string; publicId: string }, columns: Column[]): Promise<void> {
  const from = JSON.stringify(row.url);
  const to = JSON.stringify(asset.url);
  await getDb().transaction(async (tx) => {
    for (const { table, column, type } of columns) {
      const target = sql`${sql.identifier(table)}`;
      const field = sql`${sql.identifier(column)}`;
      if (type === "jsonb" || type === "json") {
        const cast = type === "jsonb" ? sql`::jsonb` : sql`::json`;
        await tx.execute(sql`update ${target} set ${field} = replace(${field}::text, ${from}, ${to})${cast} where position(${from} in ${field}::text) > 0`);
      } else {
        await tx.execute(sql`update ${target} set ${field} = ${asset.url} where ${field} = ${row.url}`);
      }
    }
    await tx.update(media).set({ url: asset.url, storageKey: asset.publicId, storage: "cloudinary" }).where(eq(media.id, row.id));
  });
}

/** Where an old address is still written after the move, in any form. */
async function stillMentioned(url: string, columns: Column[]): Promise<string[]> {
  const places: string[] = [];
  for (const { table, column } of columns) {
    const result = await getDb().execute(sql`select 1 from ${sql.identifier(table)} where position(${url} in ${sql.identifier(column)}::text) > 0 limit 1`);
    if (result.rows.length) places.push(`${table}.${column}`);
  }
  return places;
}

export async function moveToCloudinary(options: MigrationOptions = {}): Promise<MigrationResult> {
  const config: CloudinaryConfig | null = env.cloudinary;
  if (!config) throw new Error("Cloudinary is not set up: add CLOUDINARY_URL (or the cloud name, API key and API secret) first.");
  const log = options.log ?? (() => {});
  const uploadsDir = options.uploadsDir ?? join(process.cwd(), ".data", "uploads");
  const skip = options.skip?.length ? options.skip : null;

  const db = getDb();
  const rows = await db
    .select()
    .from(media)
    .where(skip ? and(ne(media.storage, "cloudinary"), notInArray(media.id, skip)) : ne(media.storage, "cloudinary"))
    .orderBy(asc(media.createdAt))
    .limit(Math.max(1, options.limit ?? 1000));

  const result: MigrationResult = { moved: [], failed: [], leftovers: [], remaining: 0 };
  const columns = rows.length ? await contentColumns() : [];

  for (const row of rows) {
    const name = row.originalName || row.storageKey;
    try {
      const data = await readOriginal(row, uploadsDir);
      if (options.dryRun) {
        log(`would move  ${name}  (${data.length} bytes, now in ${row.storage})`);
        result.moved.push({ id: row.id, name, from: row.url, to: "" });
        continue;
      }
      const asset = await cloudinaryUpload(config, publicIdFor(config, row.storageKey), data, row.mime, row.kind === "video" ? "video" : "image");
      await confirmStored(asset, data.length);
      await repoint(row, asset, columns);
      result.moved.push({ id: row.id, name, from: row.url, to: asset.url });
      log(`moved  ${name}`);
      for (const place of await stillMentioned(row.url, columns)) {
        if (!result.leftovers.includes(place)) result.leftovers.push(place);
      }
    } catch (error) {
      // our own reasons and Cloudinary's are safe to show; a database error is not (it can carry the query), so it is said plainly
      const reason = error instanceof MoveError || error instanceof CloudinaryError ? error.message : "The database could not be updated.";
      result.failed.push({ id: row.id, name, reason });
      log(`left as it was  ${name}: ${reason}`);
    }
  }

  result.remaining = await countOutsideCloudinary();
  return result;
}
