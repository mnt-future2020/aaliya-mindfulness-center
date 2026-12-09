import NextImage, { type ImageProps } from "next/image";
import { current } from "@/lib/picture-version";

/**
 * next/image, with one difference: a picture from /public/images is asked for by its current
 * address (see src/lib/picture-version.ts), so a replaced file shows at once on the live site.
 * Use this wherever the site shows a picture.
 */
export default function Image({ src, alt, ...rest }: ImageProps) {
  return <NextImage src={typeof src === "string" ? current(src) : src} alt={alt} {...rest} />;
}
