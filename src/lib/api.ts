/**
 * Data access layer: the only place the public pages read content from.
 *
 * Content lives in the database and is managed from the admin panel. Each
 * function here reads published content, caches it, and tags the cache so that
 * a change made in the admin panel refreshes it (see src/server/cache-tags.ts).
 *
 * If no database is configured, or it cannot be reached, the site's built-in
 * content in src/content is served instead, so a page is never left empty by a
 * connection problem. In that case the result is kept only briefly, so the real
 * content returns as soon as the database does.
 */
import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { approach, mindfulNotes, reasons, services, testimonials, therapist, values, visionStages } from "@/content/center";
import { defaultAbout, defaultSeo, defaultSite } from "@/content/defaults";
import { galleryAlbums, galleryPhotos } from "@/content/gallery";
import { portfolio, portfolioCategories } from "@/content/portfolio";
import { postCategories, posts } from "@/content/posts";
import { videoCategories, videos } from "@/content/videos";
import { TAGS } from "@/server/cache-tags";
import * as queries from "@/server/content/queries";
import { mergeSite } from "@/server/content/site";
import { env, hasDatabase } from "@/server/env";
import { describeError } from "@/server/errors";
import type {
  AboutContent,
  ApproachStep,
  GalleryImage,
  MindfulNote,
  PageKey,
  PageSeo,
  PortfolioEntry,
  Post,
  Reason,
  Service,
  SiteSettings,
  Testimonial,
  Therapist,
  Value,
  Video,
  VisionStage,
} from "@/types/content";

/**
 * Runs a database read. Without a database, or if the read fails, returns the
 * built-in content and keeps that answer for a minute only.
 */
async function load<T>(read: () => Promise<T>, builtIn: () => T, life: "days" | "frequent" = "days"): Promise<T> {
  if (!hasDatabase()) {
    cacheLife("days");
    return builtIn();
  }
  try {
    const value = await read();
    // "frequent" is for content that can appear by itself, without an edit: a scheduled article
    if (life === "frequent") cacheLife({ stale: 300, revalidate: 600, expire: 60 * 60 * 24 * 30 });
    else cacheLife("days");
    return value;
  } catch (error) {
    unstable_rethrow(error);
    console.error("[content] database read failed, serving built-in content:", describeError(error));
    cacheLife("minutes");
    return builtIn();
  }
}

/** The same order the first video in a list of names appears in, without repeats. */
function distinct(names: string[]): string[] {
  return [...new Set(names.filter(Boolean))];
}

/* ------------------------------------------------------------------ site and pages */

export async function getSite(): Promise<SiteSettings> {
  "use cache";
  cacheTag(TAGS.site);
  return load(async () => mergeSite(await queries.readSiteSettings()), () => ({ ...defaultSite, url: env.siteUrl }));
}

export async function getPageSeo(key: PageKey): Promise<PageSeo> {
  "use cache";
  cacheTag(TAGS.seo);
  return load(async () => (await queries.readPageSeo(key)) ?? defaultSeo[key], () => defaultSeo[key]);
}

export async function getAbout(): Promise<AboutContent> {
  "use cache";
  cacheTag(TAGS.blocks);
  return load(async () => (await queries.readBlock<AboutContent>("about")) ?? defaultAbout, () => defaultAbout);
}

/* ------------------------------------------------------------------ single documents */

export async function getReasons(): Promise<Reason[]> {
  "use cache";
  cacheTag(TAGS.blocks);
  return load(async () => (await queries.readBlock<Reason[]>("reasons")) ?? reasons, () => reasons);
}

export async function getValues(): Promise<Value[]> {
  "use cache";
  cacheTag(TAGS.blocks);
  return load(async () => (await queries.readBlock<Value[]>("values")) ?? values, () => values);
}

export async function getVisionStages(): Promise<VisionStage[]> {
  "use cache";
  cacheTag(TAGS.blocks);
  return load(async () => (await queries.readBlock<VisionStage[]>("vision")) ?? visionStages, () => visionStages);
}

export async function getApproach(): Promise<ApproachStep[]> {
  "use cache";
  cacheTag(TAGS.blocks);
  return load(async () => (await queries.readBlock<ApproachStep[]>("approach")) ?? approach, () => approach);
}

export async function getMindfulNotes(): Promise<MindfulNote[]> {
  "use cache";
  cacheTag(TAGS.blocks);
  return load(async () => (await queries.readBlock<MindfulNote[]>("mindful_notes")) ?? mindfulNotes, () => mindfulNotes);
}

/**
 * The home page's five cards ("Who you will meet") always come from content/center.ts. The
 * admin panel has no screen for them, so the copy saved with the rest of the therapist's
 * details was frozen on the day the database was filled, pictures and sizes included.
 */
export async function getTherapist(): Promise<Therapist> {
  "use cache";
  cacheTag(TAGS.blocks);
  return load(async () => {
    const saved = await queries.readBlock<Therapist>("therapist");
    return saved ? { ...saved, recognition: therapist.recognition } : therapist;
  }, () => therapist);
}

/* ------------------------------------------------------------------ collections */

export async function getServices(): Promise<Service[]> {
  "use cache";
  cacheTag(TAGS.services);
  return load(queries.listServices, () => services);
}

export async function getTestimonials(): Promise<Testimonial[]> {
  "use cache";
  cacheTag(TAGS.testimonials);
  return load(queries.listTestimonials, () => testimonials);
}

export async function getVideos(): Promise<Video[]> {
  "use cache";
  cacheTag(TAGS.videos);
  return load(queries.listVideos, () => videos);
}

export async function getVideoCategories(): Promise<string[]> {
  "use cache";
  cacheTag(TAGS.videos);
  return load(async () => distinct((await queries.listVideos()).map((video) => video.category)), () => [...videoCategories]);
}

export async function getGalleryImages(): Promise<GalleryImage[]> {
  "use cache";
  cacheTag(TAGS.gallery);
  return load(queries.listGalleryImages, () => galleryPhotos);
}

/** The albums that hold at least one published photograph, in the order they first appear. */
export async function getGalleryAlbums(): Promise<string[]> {
  "use cache";
  cacheTag(TAGS.gallery);
  return load(async () => distinct((await queries.listGalleryImages()).map((photo) => photo.category)), () => [...galleryAlbums]);
}

export async function getPosts(): Promise<Post[]> {
  "use cache";
  cacheTag(TAGS.posts);
  return load(queries.listPosts, () => [...posts].sort((a, b) => b.date.localeCompare(a.date)), "frequent");
}

/** The categories that have at least one published article, in their set order. */
export async function getPostCategories(): Promise<string[]> {
  "use cache";
  cacheTag(TAGS.posts);
  return load(
    async () => {
      const [names, published] = await Promise.all([queries.listPostCategoryNames(), queries.listPosts()]);
      const used = new Set(published.map((post) => post.category));
      return [...names.filter((name) => used.has(name)), ...distinct([...used]).filter((name) => !names.includes(name))];
    },
    () => [...postCategories],
    "frequent",
  );
}

export async function getPost(slug: string): Promise<Post | null> {
  const all = await getPosts();
  return all.find((post) => post.slug === slug) ?? null;
}

export async function getRelatedPosts(slug: string, limit = 3): Promise<Post[]> {
  const all = await getPosts();
  const current = all.find((post) => post.slug === slug);
  const others = all.filter((post) => post.slug !== slug);
  if (!current) return others.slice(0, limit);
  // Same category first, then the most recent of the rest.
  const same = others.filter((post) => post.category === current.category);
  const rest = others.filter((post) => post.category !== current.category);
  return [...same, ...rest].slice(0, limit);
}

export async function getPortfolio(): Promise<PortfolioEntry[]> {
  "use cache";
  cacheTag(TAGS.portfolio);
  return load(queries.listPortfolio, () => portfolio);
}

export async function getPortfolioCategories(): Promise<string[]> {
  "use cache";
  cacheTag(TAGS.portfolio);
  return load(async () => distinct((await queries.listPortfolio()).map((entry) => entry.category)), () => [...portfolioCategories]);
}

export async function getPortfolioEntry(slug: string): Promise<PortfolioEntry | null> {
  const all = await getPortfolio();
  return all.find((entry) => entry.slug === slug) ?? null;
}

export async function getNextPortfolioEntry(slug: string): Promise<PortfolioEntry | null> {
  const all = await getPortfolio();
  const index = all.findIndex((entry) => entry.slug === slug);
  if (index === -1 || all.length < 2) return null;
  return all[(index + 1) % all.length];
}
