/**
 * Page metadata from the SEO settings in the admin panel.
 *
 * The six fixed pages each have an entry (title, description, canonical address,
 * social sharing details, index or no-index). Articles and portfolio entries
 * carry their own. Every page gets exactly one canonical address.
 */
import type { Metadata } from "next";
import { PAGE_LABELS } from "@/content/defaults";
import { images } from "@/content/images";
import { getPageSeo, getSite } from "@/lib/api";
import { current } from "@/lib/picture-version";
import type { ImageAsset, PageKey } from "@/types/content";

const PATHS: Record<PageKey, string> = { home: "/", about: "/about", gallery: "/gallery", blogs: "/blogs", portfolio: "/portfolio", contact: "/contact" };

/** The picture used when a page is shared and has none of its own. */
export const DEFAULT_SHARE_IMAGE: ImageAsset = images.swanLake;

export function shareImages(image: ImageAsset | null | undefined) {
  const picture = image ?? DEFAULT_SHARE_IMAGE;
  return [{ url: current(picture.src), width: picture.width, height: picture.height, alt: picture.alt }];
}

function keywords(value: string): string[] | undefined {
  const list = value
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean);
  return list.length ? list : undefined;
}

export async function pageMetadata(key: PageKey): Promise<Metadata> {
  const [seo, site] = await Promise.all([getPageSeo(key), getSite()]);
  const title = seo.title || PAGE_LABELS[key];
  const description = seo.description || site.description;
  const canonical = seo.canonical || PATHS[key];
  return {
    // the home page's title is the whole title; other pages are followed by the site name
    title: key === "home" ? { absolute: seo.title || `${site.name} | ${site.tagline}` } : title,
    description,
    keywords: keywords(seo.keywords),
    alternates: { canonical },
    robots: seo.noIndex ? { index: false, follow: false } : undefined,
    openGraph: {
      type: "website",
      siteName: site.name,
      locale: site.locale,
      url: canonical,
      title: seo.ogTitle || title,
      description: seo.ogDescription || description,
      images: shareImages(seo.ogImage),
    },
    twitter: { card: "summary_large_image", title: seo.ogTitle || title, description: seo.ogDescription || description },
  };
}
