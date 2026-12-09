/**
 * GET /media/<path>
 *
 * Serves pictures kept on this server's own disk, in .data/uploads: every upload
 * in local development, and any picture stored that way before the site moved
 * its uploads to Cloudinary. It answers whatever storage new uploads use, so an
 * older picture keeps showing until it has been moved across. Where there is no
 * such file (a host with no disk of its own) it answers 404.
 */
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import type { NextRequest } from "next/server";
import { localPath } from "@/server/storage";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export async function GET(_request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const key = path.join("/");
  const type = TYPES[key.split(".").pop()?.toLowerCase() ?? ""];
  // only the kinds of file an upload can produce, and only plain path segments
  if (!type || !/^[a-z0-9/_.-]+$/i.test(key) || key.includes("..")) return new Response("Not found", { status: 404 });

  let file: string;
  let size: number;
  try {
    file = localPath(key);
    const info = await stat(file);
    if (!info.isFile()) throw new Error("not a file");
    size = info.size;
  } catch {
    return new Response("Not found", { status: 404 });
  }

  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, {
    headers: {
      "Content-Type": type,
      "Content-Length": String(size),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
