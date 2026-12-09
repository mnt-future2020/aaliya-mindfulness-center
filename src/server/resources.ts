/**
 * The managed collections: services, gallery photographs, videos, articles,
 * article categories, portfolio entries, testimonials and enquiries.
 *
 * Each one is described once here (its table, the fields an administrator may
 * set and how they are validated, what can be searched, filtered and sorted).
 * The generic handlers in src/server/resource-handlers.ts turn a description
 * into the list / create / read / update / delete / reorder API.
 *
 * Validation lives here, on the server. The admin panel's forms are a
 * convenience; nothing is saved that does not pass these schemas.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- the generic layer handles tables of different shapes */
import { asc, desc, eq, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { z } from "zod";
import { cleanDoc, docText, safeHref, safeImageSrc } from "@/lib/rich-text";
import { SLUG_PATTERN } from "@/lib/slug";
import { videoLinkProblem } from "@/lib/video-source";
import { TAGS } from "./cache-tags";
import { getDb, schema } from "./db/client";
import { invalid } from "./http";
import { facebookRatio, readVideoLink } from "./video-links";

/* ------------------------------------------------------------------ field schemas */

export const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`);
export const required = (max: number, message = "This field is required.") => z.string().trim().min(1, message).max(max, `Keep this under ${max} characters.`);
export const longText = (max = 20000) => z.string().max(max, "This text is too long.").transform((value) => value.replace(/\r\n/g, "\n").trim());

export const imageSchema = z
  .object({
    src: z.string().refine((value) => safeImageSrc(value) !== null, "This picture address is not allowed."),
    alt: z.string().trim().max(300).default(""),
    width: z.number().int().positive().max(20000),
    height: z.number().int().positive().max(20000),
  })
  .nullable();

export const statusSchema = z.enum(["draft", "published"]);
export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(80)
  .refine((value) => value === "" || SLUG_PATTERN.test(value), "Use lower-case letters, numbers and hyphens only.");
export const stringList = (maxItems: number, maxLength: number) =>
  z.array(z.string().trim().max(maxLength)).max(maxItems, `At most ${maxItems} lines.`).transform((items) => items.filter(Boolean));
export const sortOrderSchema = z.number().int().min(-100000).max(100000);
/** An ISO date-time, or null. */
export const dateTimeSchema = z
  .union([z.string().trim(), z.null()])
  .transform((value, context) => {
    if (value === null || value === "") return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      context.addIssue({ code: "custom", message: "Enter a valid date and time." });
      return z.NEVER;
    }
    return date;
  });
export const isoDateSchema = z
  .string()
  .trim()
  .refine((value) => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value), "Use the form YYYY-MM-DD.");

const seoFields = { seoTitle: text(70), seoDescription: text(200) };

/* ------------------------------------------------------------------ description */

export type Resource = {
  /** Name in the URL: /api/admin/<key>. */
  key: string;
  /** For the audit log. */
  label: string;
  table: any;
  /** Fields an administrator may set, without defaults (see `defaults`). */
  shape: z.ZodObject<any>;
  /** Values a new row starts with when the request leaves them out. */
  defaults: Record<string, unknown>;
  /** Columns the search box looks in. */
  search: AnyPgColumn[];
  /** Query-string filters: name -> column and how to read the value. */
  filters: Record<string, { column: AnyPgColumn; read?: (value: string) => unknown }>;
  /** Named sort orders. The first is the default. */
  sorts: Record<string, SQL[]>;
  /** Make a URL slug from this field when none is given, and keep it unique. */
  slugFrom?: string;
  /** Rows can be put in order by hand (sort_order). */
  ordered?: boolean;
  /** A new row goes to the front of that order instead of the end. */
  newFirst?: boolean;
  /** No POST: rows are created elsewhere (enquiries come from the public form). */
  readOnlyCreate?: boolean;
  /** Cache tags to refresh after any change, so the public site shows it. */
  tags: string[];
  /** What to call a row in the audit log. Must not contain visitor data. */
  title: (row: any) => string;
  /**
   * Checks that span several fields, and values worked out from others.
   * `next` is the row as it will be saved (existing values overlaid with the change).
   */
  prepare?: (change: Record<string, any>, next: Record<string, any>, existing: Record<string, any> | null) => Promise<void> | void;
  /** Extra columns for list rows (e.g. a joined category name). */
  listExtras?: Record<string, SQL>;
};

const { enquiries, galleryImages, portfolioEntries, postCategories, posts, services, testimonials, videos } = schema;

/* ------------------------------------------------------------------ services */

const servicesResource: Resource = {
  key: "services",
  label: "service",
  table: services,
  shape: z.object({
    title: required(120, "Give the service a title."),
    slug: slugSchema,
    summary: text(400),
    description: longText(10000),
    items: stringList(30, 140),
    image: imageSchema,
    category: text(80),
    isActive: z.boolean(),
    status: statusSchema,
    sortOrder: sortOrderSchema,
    ...seoFields,
  }),
  defaults: { slug: "", summary: "", description: "", items: [], image: null, category: "", isActive: true, status: "draft", seoTitle: "", seoDescription: "" },
  search: [services.title, services.summary, services.category],
  filters: {
    status: { column: services.status },
    active: { column: services.isActive, read: (value) => value === "true" },
  },
  sorts: { order: [asc(services.sortOrder), asc(services.title)], title: [asc(services.title)], newest: [desc(services.createdAt)] },
  slugFrom: "title",
  ordered: true,
  tags: [TAGS.services],
  title: (row) => row.title,
};

/* ------------------------------------------------------------------ gallery photographs */

const galleryImagesResource: Resource = {
  key: "gallery-images",
  label: "gallery photo",
  table: galleryImages,
  shape: z.object({
    title: text(160),
    category: text(80),
    image: imageSchema,
    sample: z.boolean(),
    status: statusSchema,
    sortOrder: sortOrderSchema,
  }),
  defaults: { title: "", category: "", image: null, sample: false, status: "draft" },
  search: [galleryImages.title, galleryImages.category],
  filters: { status: { column: galleryImages.status }, category: { column: galleryImages.category } },
  sorts: { order: [asc(galleryImages.sortOrder), desc(galleryImages.createdAt)], newest: [desc(galleryImages.createdAt)] },
  ordered: true,
  // the latest photographs lead the gallery until the order is changed by hand
  newFirst: true,
  tags: [TAGS.gallery],
  title: (row) => row.title ?? "",
  prepare(_change, next) {
    // the picture is the entry: there is nothing to show without one
    if (!next.image) throw invalid("Choose a picture first.", { image: "A gallery photo needs a picture." });
  },
};

/* ------------------------------------------------------------------ videos */

/** The sites a gallery video may be played from. */
const VIDEO_SOURCES = ["youtube", "instagram", "facebook"];

const videosResource: Resource = {
  key: "videos",
  label: "video",
  table: videos,
  shape: z.object({
    title: required(160, "Give the video a title."),
    slug: slugSchema,
    description: text(500),
    body: longText(10000),
    category: text(80),
    duration: text(12),
    // a YouTube, Instagram or Facebook link, or empty. `source_type` is not taken from the request: it follows from this (see prepare)
    sourceUrl: text(2048),
    poster: imageSchema,
    isFeatured: z.boolean(),
    sample: z.boolean(),
    status: statusSchema,
    sortOrder: sortOrderSchema,
    publishedAt: dateTimeSchema,
    ...seoFields,
  }),
  defaults: {
    slug: "",
    description: "",
    body: "",
    category: "",
    duration: "",
    sourceUrl: "",
    poster: null,
    isFeatured: false,
    sample: false,
    status: "draft",
    publishedAt: null,
    seoTitle: "",
    seoDescription: "",
  },
  search: [videos.title, videos.description, videos.category],
  filters: {
    status: { column: videos.status },
    category: { column: videos.category },
    featured: { column: videos.isFeatured, read: (value) => value === "true" },
  },
  sorts: { order: [asc(videos.sortOrder), desc(videos.publishedAt)], newest: [desc(videos.createdAt)], title: [asc(videos.title)] },
  slugFrom: "title",
  ordered: true,
  tags: [TAGS.videos],
  title: (row) => row.title,
  async prepare(change, next, existing) {
    // A video is a link to YouTube, Instagram or Facebook: nothing is uploaded, and no
    // other site is embedded. An entry kept from before that rule (a Vimeo link or an
    // uploaded file) loses its source the next time it is saved, unless one of those
    // links is given in the same request.
    const kept = existing && change.sourceUrl === undefined;
    const known = existing && VIDEO_SOURCES.includes(existing.sourceType);
    let url = kept && !known ? "" : String(next.sourceUrl ?? "").trim();
    let sourceType = "none";
    let ratio: number | null = null;
    if (url) {
      // a short share link is followed to its video; a link already stored is in its plain form and needs no request
      const link = await readVideoLink(url);
      if (!link.ok) throw invalid("Please check the video link.", { sourceUrl: videoLinkProblem(link) });
      sourceType = link.provider;
      // Instagram and Facebook links are kept in their plain form, without the codes that say who shared them
      if (link.provider !== "youtube") url = link.url;
      if (link.provider === "facebook") {
        const changed = !existing || existing.sourceUrl !== url;
        ratio = changed ? null : (existing.sourceRatio ?? null);
        // the shape is looked up when the link is new, and again on a save of the form while it is still unknown
        if (changed || (ratio === null && !kept)) ratio = await facebookRatio(url);
      }
    }
    if (!existing || existing.sourceType !== sourceType) change.sourceType = sourceType;
    if (!existing || existing.sourceUrl !== url) change.sourceUrl = url;
    if (!existing || (existing.sourceRatio ?? null) !== ratio) change.sourceRatio = ratio;
    if (next.status === "published" && !next.publishedAt) change.publishedAt = new Date();
  },
};

/* ------------------------------------------------------------------ articles */

const categoriesResource: Resource = {
  key: "post-categories",
  label: "article category",
  table: postCategories,
  shape: z.object({
    name: required(60, "Give the category a name."),
    slug: slugSchema,
    sortOrder: sortOrderSchema,
  }),
  defaults: { slug: "" },
  search: [postCategories.name],
  filters: {},
  sorts: { order: [asc(postCategories.sortOrder), asc(postCategories.name)] },
  slugFrom: "name",
  ordered: true,
  tags: [TAGS.posts],
  title: (row) => row.name,
  listExtras: { postCount: sql<number>`(select count(*)::int from posts where posts.category_id = ${postCategories.id})` },
};

/** How many pictures an article's gallery may hold. The admin form offers the same number. */
const POST_GALLERY_MAX = 3;

const postsResource: Resource = {
  key: "posts",
  label: "article",
  table: posts,
  shape: z.object({
    title: required(180, "Give the article a title."),
    slug: slugSchema,
    excerpt: text(400),
    content: z.unknown().transform((value) => cleanDoc(value)),
    cover: imageSchema,
    gallery: z.array(imageSchema.unwrap()).max(POST_GALLERY_MAX, `An article can have at most ${POST_GALLERY_MAX} gallery pictures.`),
    categoryId: z.union([z.uuid(), z.null()]),
    author: text(80),
    publishedAt: dateTimeSchema,
    status: statusSchema,
    isFeatured: z.boolean(),
    readMinutes: z.number().int().min(0).max(120),
    sample: z.boolean(),
    ogImage: imageSchema,
    ...seoFields,
  }),
  defaults: {
    slug: "",
    excerpt: "",
    content: { type: "doc", content: [{ type: "paragraph" }] },
    cover: null,
    gallery: [],
    categoryId: null,
    author: "",
    publishedAt: null,
    status: "draft",
    isFeatured: false,
    readMinutes: 0,
    sample: false,
    ogImage: null,
    seoTitle: "",
    seoDescription: "",
  },
  search: [posts.title, posts.excerpt],
  filters: {
    status: { column: posts.status },
    categoryId: { column: posts.categoryId },
    featured: { column: posts.isFeatured, read: (value) => value === "true" },
  },
  sorts: { newest: [desc(sql`coalesce(${posts.publishedAt}, ${posts.createdAt})`)], title: [asc(posts.title)], updated: [desc(posts.updatedAt)] },
  slugFrom: "title",
  tags: [TAGS.posts],
  title: (row) => row.title,
  listExtras: { categoryName: sql<string | null>`(select name from post_categories where post_categories.id = ${posts.categoryId})` },
  async prepare(change, next) {
    if (change.categoryId) {
      const [category] = await getDb().select({ id: postCategories.id }).from(postCategories).where(eq(postCategories.id, change.categoryId)).limit(1);
      if (!category) throw invalid("Please choose a category.", { categoryId: "That category no longer exists." });
    }
    if (next.status === "published") {
      if (!docText(next.content)) throw invalid("An article needs some text before it can be published.", { content: "Write the article first." });
      if (!next.publishedAt) change.publishedAt = new Date();
    }
  },
};

/* ------------------------------------------------------------------ portfolio */

const portfolioResource: Resource = {
  key: "portfolio",
  label: "portfolio entry",
  table: portfolioEntries,
  shape: z.object({
    title: required(180, "Give the entry a title."),
    slug: slugSchema,
    category: text(80),
    scope: text(120),
    summary: text(500),
    body: longText(20000),
    highlights: stringList(20, 140),
    cover: imageSchema,
    gallery: z.array(imageSchema.unwrap()).max(24, "At most 24 pictures."),
    eventDate: isoDateSchema,
    sample: z.boolean(),
    status: statusSchema,
    sortOrder: sortOrderSchema,
    ...seoFields,
  }),
  defaults: {
    slug: "",
    category: "",
    scope: "",
    summary: "",
    body: "",
    highlights: [],
    cover: null,
    gallery: [],
    eventDate: "",
    sample: false,
    status: "draft",
    seoTitle: "",
    seoDescription: "",
  },
  search: [portfolioEntries.title, portfolioEntries.summary, portfolioEntries.category],
  filters: { status: { column: portfolioEntries.status }, category: { column: portfolioEntries.category } },
  sorts: { order: [asc(portfolioEntries.sortOrder), asc(portfolioEntries.title)], newest: [desc(portfolioEntries.createdAt)], title: [asc(portfolioEntries.title)] },
  slugFrom: "title",
  ordered: true,
  tags: [TAGS.portfolio],
  title: (row) => row.title,
};

/* ------------------------------------------------------------------ testimonials */

const testimonialsResource: Resource = {
  key: "testimonials",
  label: "testimonial",
  table: testimonials,
  shape: z.object({
    quote: required(1200, "Enter what was said."),
    attribution: required(120, "Say who it is from, or use a label such as \"Counseling client\"."),
    context: text(120),
    image: imageSchema,
    permissionConfirmed: z.boolean(),
    isFeatured: z.boolean(),
    sample: z.boolean(),
    status: statusSchema,
    sortOrder: sortOrderSchema,
  }),
  defaults: { context: "", image: null, permissionConfirmed: false, isFeatured: false, sample: false, status: "draft" },
  search: [testimonials.quote, testimonials.attribution, testimonials.context],
  filters: { status: { column: testimonials.status }, featured: { column: testimonials.isFeatured, read: (value) => value === "true" } },
  sorts: { order: [asc(testimonials.sortOrder), asc(testimonials.createdAt)], newest: [desc(testimonials.createdAt)] },
  ordered: true,
  tags: [TAGS.testimonials],
  // the quote is a client's words: the log records only that a testimonial changed
  title: () => "",
  prepare(_change, next) {
    // A real person's words are published only with their agreement, and the administrator has to say so.
    if (next.status === "published" && !next.sample && !next.permissionConfirmed) {
      throw invalid("Confirm that you have permission before publishing.", {
        permissionConfirmed: "Tick this to confirm the person agreed to their words being published.",
      });
    }
    if (next.image && !next.permissionConfirmed && !next.sample) {
      throw invalid("Confirm that you have permission before adding a photo.", { permissionConfirmed: "A photo needs the person's permission." });
    }
  },
};

/* ------------------------------------------------------------------ enquiries */

const enquiriesResource: Resource = {
  key: "enquiries",
  label: "enquiry",
  table: enquiries,
  // Only the handling fields can be changed. What the visitor wrote is never edited.
  shape: z.object({
    status: z.enum(["new", "contacted", "in_progress", "resolved"]),
    notes: longText(5000),
  }),
  defaults: {},
  search: [enquiries.name, enquiries.email, enquiries.phone, enquiries.subject, enquiries.message],
  filters: { status: { column: enquiries.status } },
  sorts: { newest: [desc(enquiries.createdAt)], oldest: [asc(enquiries.createdAt)] },
  readOnlyCreate: true,
  tags: [],
  // never the visitor's name: the log says only that an enquiry was handled
  title: () => "",
};

export const RESOURCES: Record<string, Resource> = Object.fromEntries(
  [servicesResource, galleryImagesResource, videosResource, categoriesResource, postsResource, portfolioResource, testimonialsResource, enquiriesResource].map((resource) => [
    resource.key,
    resource,
  ]),
);

/** Link fields that take an address, checked the same way everywhere. */
export const linkSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => value === "" || safeHref(value) !== null, "Enter a full web address starting with https://");
