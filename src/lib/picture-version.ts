/**
 * The address a picture in /public/images is shown from.
 *
 * Browsers, and the network in front of the live site, keep a picture for hours or days under its
 * address. When a file is replaced under the same name the address stays the same, so the old
 * picture goes on showing. Here every address ends in a stamp made from the files themselves
 * (see next.config.mjs): replace any picture, and the next build gives all of them new addresses.
 *
 * Content keeps the plain address ("/images/lotus.jpg"), in code and in the database. The stamp is
 * added only where a picture is shown, so a saved address never goes out of date.
 */
const STAMP = process.env.NEXT_PUBLIC_PICTURES_VERSION;

export function current(src: string): string {
  if (!STAMP || !src.startsWith("/images/") || src.includes("?")) return src;
  return `${src}?v=${STAMP}`;
}
