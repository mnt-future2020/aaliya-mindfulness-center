/**
 * List, read, create, update, delete and reorder for any collection described
 * in src/server/resources.ts. The route files under /api/admin/[resource] call
 * these after checking that the caller is a signed-in administrator.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- generic over tables of different shapes */
import "server-only";
import { and, asc, eq, getTableColumns, ilike, ne, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { slugify } from "@/lib/slug";
import { audit } from "./audit";
import { SITE_TIME_ZONE } from "./content/mappers";
import { getDb } from "./db/client";
import { HttpError, conflict, invalid, notFound, parse } from "./http";
import { invalidate } from "./invalidate";
import { RESOURCES, type Resource } from "./resources";

export function resourceOf(key: string): Resource {
  const resource = RESOURCES[key];
  if (!resource) throw notFound();
  return resource;
}

const idSchema = z.uuid();

function rowId(value: string): string {
  const result = idSchema.safeParse(value);
  if (!result.success) throw notFound();
  return result.data;
}

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (character) => `\\${character}`);

/* ------------------------------------------------------------------ list */

export type Page = { rows: Record<string, unknown>[]; total: number; page: number; pageSize: number };

export async function listRows(resource: Resource, query: URLSearchParams): Promise<Page> {
  const table = resource.table;
  const conditions: SQL[] = [];

  const search = (query.get("q") ?? "").trim().slice(0, 100);
  if (search && resource.search.length) {
    const pattern = `%${escapeLike(search)}%`;
    conditions.push(or(...resource.search.map((column) => ilike(column, pattern)))!);
  }
  for (const [name, filter] of Object.entries(resource.filters)) {
    const value = query.get(name);
    if (value === null || value === "") continue;
    conditions.push(eq(filter.column, (filter.read ? filter.read(value) : value) as never));
  }
  // by date received, in the site's own timezone
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const from = query.get("from") ?? "";
  const to = query.get("to") ?? "";
  if (table.createdAt && day.test(from)) conditions.push(sql`${table.createdAt} >= (${from}::date)::timestamp at time zone ${SITE_TIME_ZONE}`);
  if (table.createdAt && day.test(to)) conditions.push(sql`${table.createdAt} < ((${to}::date) + 1)::timestamp at time zone ${SITE_TIME_ZONE}`);

  const where = conditions.length ? and(...conditions) : undefined;
  const pageSize = Math.min(100, Math.max(1, Number(query.get("pageSize")) || 20));
  const page = Math.max(1, Number(query.get("page")) || 1);
  const sortName = query.get("sort") ?? "";
  const order = resource.sorts[sortName] ?? Object.values(resource.sorts)[0] ?? [];

  const db = getDb();
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(table).where(where);
  const rows = await db
    .select({ ...getTableColumns(table), ...(resource.listExtras ?? {}) })
    .from(table)
    .where(where)
    // the id settles any tie, so a row can never show on two pages or on none
    .orderBy(...order, asc(table.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  return { rows: rows as Record<string, unknown>[], total, page, pageSize };
}

/* ------------------------------------------------------------------ read */

export async function getRow(resource: Resource, id: string): Promise<Record<string, any>> {
  const [row] = await getDb().select().from(resource.table).where(eq(resource.table.id, rowId(id))).limit(1);
  if (!row) throw notFound();
  return row as Record<string, any>;
}

/* ------------------------------------------------------------------ slugs */

async function slugTaken(resource: Resource, slug: string, exceptId?: string): Promise<boolean> {
  const table = resource.table;
  const [row] = await getDb()
    .select({ id: table.id })
    .from(table)
    .where(exceptId ? and(eq(table.slug, slug), ne(table.id, exceptId)) : eq(table.slug, slug))
    .limit(1);
  return Boolean(row);
}

/** A free slug close to the one asked for: "title", "title-2", "title-3" ... */
async function freeSlug(resource: Resource, base: string, exceptId?: string): Promise<string> {
  const root = base || "item";
  if (!(await slugTaken(resource, root, exceptId))) return root;
  for (let suffix = 2; suffix < 500; suffix++) {
    const candidate = `${root.slice(0, 74)}-${suffix}`;
    if (!(await slugTaken(resource, candidate, exceptId))) return candidate;
  }
  throw conflict("Could not find a free address for this item. Please set one by hand.", { slug: "Already in use." });
}

/* ------------------------------------------------------------------ write */

function withoutUndefined(value: Record<string, unknown>): Record<string, any> {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined));
}

export async function createRow(resource: Resource, body: unknown, adminId: string): Promise<Record<string, any>> {
  if (resource.readOnlyCreate) throw new HttpError(405, "not_allowed", "This cannot be created here.");
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw invalid("The request is not valid.");
  const table = resource.table;
  const db = getDb();

  const input: Record<string, unknown> = { ...resource.defaults, ...(body as Record<string, unknown>) };
  if (resource.ordered && input.sortOrder === undefined) {
    if (resource.newFirst) {
      const [{ first }] = await db.select({ first: sql<number>`coalesce(min(${table.sortOrder}), 1)::int` }).from(table);
      input.sortOrder = first - 1;
    } else {
      // new rows go to the end
      const [{ last }] = await db.select({ last: sql<number>`coalesce(max(${table.sortOrder}), -1)::int` }).from(table);
      input.sortOrder = last + 1;
    }
  }
  const value = parse(resource.shape, input) as Record<string, any>;

  if (resource.slugFrom) {
    if (value.slug) {
      if (await slugTaken(resource, value.slug)) throw conflict("That address is already used by another item.", { slug: "Already in use. Choose another." });
    } else {
      value.slug = await freeSlug(resource, slugify(String(value[resource.slugFrom] ?? "")));
    }
  }
  await resource.prepare?.(value, value, null);

  const [row] = (await db.insert(table).values(value).returning()) as any[];
  await audit(adminId, "created", resource.label, (row as any).id, resource.title(row));
  invalidate(resource.tags);
  return row as Record<string, any>;
}

export async function updateRow(resource: Resource, id: string, body: unknown, adminId: string): Promise<Record<string, any>> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw invalid("The request is not valid.");
  const table = resource.table;
  const existing = await getRow(resource, id);
  const change = withoutUndefined(parse(resource.shape.partial(), body) as Record<string, unknown>);

  if (resource.slugFrom && "slug" in change) {
    if (change.slug === "") {
      change.slug = await freeSlug(resource, slugify(String(change[resource.slugFrom] ?? existing[resource.slugFrom] ?? "")), existing.id);
    } else if (change.slug !== existing.slug && (await slugTaken(resource, change.slug, existing.id))) {
      throw conflict("That address is already used by another item.", { slug: "Already in use. Choose another." });
    }
  }
  await resource.prepare?.(change, { ...existing, ...change }, existing);
  if (!Object.keys(change).length) return existing;

  if (table.updatedAt) change.updatedAt = new Date();
  const [row] = (await getDb().update(table).set(change).where(eq(table.id, existing.id)).returning()) as any[];
  if (!row) throw notFound();
  await audit(adminId, "updated", resource.label, existing.id, resource.title(row));
  invalidate(resource.tags);
  return row as Record<string, any>;
}

export async function deleteRow(resource: Resource, id: string, adminId: string): Promise<void> {
  const existing = await getRow(resource, id);
  await getDb().delete(resource.table).where(eq(resource.table.id, existing.id));
  await audit(adminId, "deleted", resource.label, existing.id, resource.title(existing));
  invalidate(resource.tags);
}

/**
 * Moves one item a place up or down in the hand-set order.
 *
 * The list is shown a page at a time, so the browser never holds the whole
 * order. The move is therefore worked out here, over every row: the item swaps
 * with its neighbour, wherever that neighbour is (the next page included), and
 * the rows are numbered 0, 1, 2... afresh, which also clears any ties or gaps
 * left by earlier edits. Answers with the item's new place, counted from 0, so
 * the screen can follow it to another page.
 */
export async function reorderRows(resource: Resource, body: unknown, adminId: string): Promise<{ position: number; total: number }> {
  if (!resource.ordered) throw new HttpError(405, "not_allowed", "These items have no set order.");
  const { id, by } = parse(z.object({ id: z.uuid(), by: z.union([z.literal(-1), z.literal(1)]) }), body);
  const table = resource.table;
  // the same order the list is shown in
  const order = Object.values(resource.sorts)[0] ?? [];
  const result = await getDb().transaction(async (tx) => {
    const rows: { id: string; sortOrder: number }[] = await tx
      .select({ id: table.id, sortOrder: table.sortOrder })
      .from(table)
      .orderBy(...order, asc(table.id));
    const from = rows.findIndex((row) => row.id === id);
    if (from === -1) throw notFound();
    const to = from + by;
    // already first or last: there is nowhere to go
    if (to < 0 || to >= rows.length) return { position: from, total: rows.length, moved: false };
    [rows[from], rows[to]] = [rows[to], rows[from]];
    for (const [index, row] of rows.entries()) {
      if (row.sortOrder !== index) await tx.update(table).set({ sortOrder: index }).where(eq(table.id, row.id));
    }
    return { position: to, total: rows.length, moved: true };
  });
  if (result.moved) {
    await audit(adminId, "reordered", resource.label);
    invalidate(resource.tags);
  }
  return { position: result.position, total: result.total };
}
