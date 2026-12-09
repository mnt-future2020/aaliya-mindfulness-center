/**
 * POST /api/admin/<resource>/reorder  { id, by: -1 | 1 }
 *
 * Moves one item a place up or down in the display order, across pages too.
 * Answers with its new place (`position`, from 0) and how many items there are.
 */
import { z } from "zod";
import { adminRoute, param } from "@/server/admin-route";
import { ok, readJson } from "@/server/http";
import { reorderRows, resourceOf } from "@/server/resource-handlers";

export const POST = adminRoute(async ({ request, session, params }) => {
  const resource = resourceOf(param(params.resource));
  const result = await reorderRows(resource, await readJson(request, z.unknown()), session.user.id);
  return ok({ reordered: true, ...result });
});
