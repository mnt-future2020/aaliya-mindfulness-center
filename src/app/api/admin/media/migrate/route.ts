/**
 *   POST /api/admin/media/migrate   { skip?: string[] }
 *
 * Moves a few of the pictures stored before Cloudinary was set up into
 * Cloudinary (see src/server/storage/migrate.ts for how, and why nothing can be
 * lost). A few at a time, so one request never runs long; the Media library
 * calls it until none are left. `skip` names records that have just failed, so
 * they are not tried again in the same go.
 */
import { z } from "zod";
import { adminRoute } from "@/server/admin-route";
import { audit } from "@/server/audit";
import { TAGS } from "@/server/cache-tags";
import { HttpError, ok, readJson } from "@/server/http";
import { invalidate } from "@/server/invalidate";
import { storageMode } from "@/server/storage";
import { moveToCloudinary } from "@/server/storage/migrate";

const BATCH = 4;

export const POST = adminRoute(async ({ request, session }) => {
  if (storageMode() !== "cloudinary") {
    throw new HttpError(409, "not_configured", "Cloudinary is not set up yet. Add its settings to the site's environment variables, then deploy again.");
  }
  const body = await readJson(request, z.object({ skip: z.array(z.uuid()).max(500).default([]) }));
  const result = await moveToCloudinary({ limit: BATCH, skip: body.skip });
  if (result.moved.length) {
    // every page that showed one of these pictures reads its new address on the next visit
    invalidate(Object.values(TAGS));
    await audit(session.user.id, "moved", "media", "", `${result.moved.length} to cloudinary`);
  }
  return ok({
    moved: result.moved.map((item) => ({ id: item.id, name: item.name })),
    failed: result.failed,
    remaining: result.remaining,
  });
});
