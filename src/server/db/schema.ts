/**
 * Database schema (Postgres, via Drizzle).
 *
 * Conventions:
 * - every table has a uuid primary key unless it is keyed by a fixed name (settings, pages);
 * - `status` is "draft" or "published"; only published rows reach the public site;
 * - `sort_order` is ascending, lowest first;
 * - pictures are stored as a small JSON object ({ src, alt, width, height }), never as bytes.
 *   The files themselves live in media storage (see src/server/storage) and are listed in `media`.
 *
 * Change this file, then run `npm run db:generate` to write the migration.
 */
import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, real, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { ImageAsset } from "@/types/content";
import type { RichDoc } from "@/lib/rich-text";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const status = () => text("status").$type<"draft" | "published">().notNull().default("draft");
const sortOrder = () => integer("sort_order").notNull().default(0);
const image = (name: string) => jsonb(name).$type<ImageAsset | null>();

/* ------------------------------------------------------------------ admin */

export const adminUsers = pgTable(
  "admin_users",
  {
    id: id(),
    /** Always stored in lower case. */
    email: text("email").notNull(),
    name: text("name").notNull(),
    /** scrypt, see src/server/auth/password.ts. Never returned by any API. */
    passwordHash: text("password_hash").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex("admin_users_email_key").on(table.email)],
);

export const adminSessions = pgTable(
  "admin_sessions",
  {
    id: id(),
    /** SHA-256 of the cookie value. The cookie itself is never stored. */
    tokenHash: text("token_hash").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    userAgent: text("user_agent").notNull().default(""),
  },
  (table) => [uniqueIndex("admin_sessions_token_key").on(table.tokenHash), index("admin_sessions_user_idx").on(table.userId)],
);

export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("password_reset_tokens_token_key").on(table.tokenHash)],
);

/** Fixed-window counters for sign-in attempts and public form submissions. */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

/** What administrators did and when. Holds no visitor data and no field values. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    adminId: uuid("admin_id").references(() => adminUsers.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entity: text("entity").notNull().default(""),
    entityId: text("entity_id").notNull().default(""),
    summary: text("summary").notNull().default(""),
    createdAt: createdAt(),
  },
  (table) => [index("audit_log_created_idx").on(table.createdAt)],
);

/* ------------------------------------------------------------------ media */

export const media = pgTable(
  "media",
  {
    id: id(),
    /** Public address of the file. */
    url: text("url").notNull(),
    /** Where the storage driver keeps it, for deletion. */
    storageKey: text("storage_key").notNull(),
    storage: text("storage").$type<"local" | "blob" | "cloudinary">().notNull(),
    /** Only pictures are uploaded now. "video" is a file left from when videos could be uploaded too. */
    kind: text("kind").$type<"image" | "video">().notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    width: integer("width"),
    height: integer("height"),
    alt: text("alt").notNull().default(""),
    originalName: text("original_name").notNull().default(""),
    uploadedBy: uuid("uploaded_by").references(() => adminUsers.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("media_url_key").on(table.url), index("media_created_idx").on(table.createdAt)],
);

/* ------------------------------------------------------------------ content */

export const services = pgTable(
  "services",
  {
    id: id(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    /** Short description, shown in lists. */
    summary: text("summary").notNull().default(""),
    /** Full description. Plain text, one paragraph per line. */
    description: text("description").notNull().default(""),
    /** What the service includes, as short lines. */
    items: jsonb("items").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    image: image("image"),
    category: text("category").notNull().default(""),
    isActive: boolean("is_active").notNull().default(true),
    status: status(),
    sortOrder: sortOrder(),
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex("services_slug_key").on(table.slug), index("services_order_idx").on(table.sortOrder)],
);

export const videos = pgTable(
  "videos",
  {
    id: id(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    body: text("body").notNull().default(""),
    category: text("category").notNull().default(""),
    /** As shown on the tile, e.g. "12:40". */
    duration: text("duration").notNull().default(""),
    /** Videos are links, never files: the site the video is played from. "none" until a link is added: the entry then shows its poster. */
    sourceType: text("source_type").$type<"youtube" | "instagram" | "facebook" | "none">().notNull().default("none"),
    /** The video's link on that site. Empty while `sourceType` is "none". */
    sourceUrl: text("source_url").notNull().default(""),
    /** Width divided by height, for a Facebook video whose shape could be read: its player needs a frame of that shape. */
    sourceRatio: real("source_ratio"),
    poster: image("poster"),
    isFeatured: boolean("is_featured").notNull().default(false),
    /** Stand-in content, shown with a "Sample" mark while the site is in preview. */
    sample: boolean("sample").notNull().default(false),
    status: status(),
    sortOrder: sortOrder(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex("videos_slug_key").on(table.slug), index("videos_order_idx").on(table.sortOrder)],
);

/** Photographs in the Gallery page's photo section. The videos beside them are the `videos` table. */
export const galleryImages = pgTable(
  "gallery_images",
  {
    id: id(),
    /** Caption, shown when the photograph is opened. May be empty. */
    title: text("title").notNull().default(""),
    /** The album it is filed under on the Gallery page. */
    category: text("category").notNull().default(""),
    image: image("image"),
    sample: boolean("sample").notNull().default(false),
    status: status(),
    sortOrder: sortOrder(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("gallery_images_order_idx").on(table.sortOrder)],
);

export const postCategories = pgTable(
  "post_categories",
  {
    id: id(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    sortOrder: sortOrder(),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("post_categories_name_key").on(table.name), uniqueIndex("post_categories_slug_key").on(table.slug)],
);

export const posts = pgTable(
  "posts",
  {
    id: id(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    excerpt: text("excerpt").notNull().default(""),
    /** The article, as the editor's document (see src/lib/rich-text.ts). */
    content: jsonb("content").$type<RichDoc>().notNull(),
    cover: image("cover"),
    /** Up to three pictures shown under the article, each whole and at its own proportions. */
    gallery: jsonb("gallery").$type<ImageAsset[]>().notNull().default(sql`'[]'::jsonb`),
    categoryId: uuid("category_id").references(() => postCategories.id, { onDelete: "set null" }),
    author: text("author").notNull().default(""),
    /** A published post with a date still to come is scheduled: it appears once that time arrives. */
    publishedAt: timestamp("published_at", { withTimezone: true }),
    status: status(),
    isFeatured: boolean("is_featured").notNull().default(false),
    /** Zero means "work it out from the text". */
    readMinutes: integer("read_minutes").notNull().default(0),
    sample: boolean("sample").notNull().default(false),
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    ogImage: image("og_image"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("posts_slug_key").on(table.slug),
    index("posts_published_idx").on(table.status, table.publishedAt),
    index("posts_category_idx").on(table.categoryId),
  ],
);

export const portfolioEntries = pgTable(
  "portfolio_entries",
  {
    id: id(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    category: text("category").notNull().default(""),
    /** Short qualifier beside the title, e.g. where or for whom. */
    scope: text("scope").notNull().default(""),
    summary: text("summary").notNull().default(""),
    /** Full description. Plain text, one paragraph per line. */
    body: text("body").notNull().default(""),
    highlights: jsonb("highlights").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    cover: image("cover"),
    gallery: jsonb("gallery").$type<ImageAsset[]>().notNull().default(sql`'[]'::jsonb`),
    /** ISO date (YYYY-MM-DD), or empty. */
    eventDate: text("event_date").notNull().default(""),
    sample: boolean("sample").notNull().default(false),
    status: status(),
    sortOrder: sortOrder(),
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex("portfolio_entries_slug_key").on(table.slug), index("portfolio_entries_order_idx").on(table.sortOrder)],
);

export const testimonials = pgTable(
  "testimonials",
  {
    id: id(),
    quote: text("quote").notNull(),
    /** A display name the person agreed to, or an anonymous label such as "Individual counseling client". */
    attribution: text("attribution").notNull(),
    /** Designation or the service it relates to. */
    context: text("context").notNull().default(""),
    image: image("image"),
    /** The administrator confirms that the person agreed to this being published. Required to publish. */
    permissionConfirmed: boolean("permission_confirmed").notNull().default(false),
    isFeatured: boolean("is_featured").notNull().default(false),
    sample: boolean("sample").notNull().default(false),
    status: status(),
    sortOrder: sortOrder(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("testimonials_order_idx").on(table.sortOrder)],
);

/* ------------------------------------------------------------------ enquiries */

export const enquiries = pgTable(
  "enquiries",
  {
    id: id(),
    name: text("name").notNull(),
    email: text("email").notNull().default(""),
    phone: text("phone").notNull(),
    /** What the visitor asked about (the form's "What can we help with?"). */
    subject: text("subject").notNull().default(""),
    preferredDate: text("preferred_date").notNull().default(""),
    message: text("message").notNull(),
    consent: boolean("consent").notNull().default(false),
    status: text("status").$type<"new" | "contacted" | "in_progress" | "resolved">().notNull().default("new"),
    /** Internal notes. Never sent to visitors or returned by a public API. */
    notes: text("notes").notNull().default(""),
    /** Whether the notification email went out. A failure never loses the enquiry. */
    emailStatus: text("email_status").$type<"pending" | "sent" | "failed" | "not_configured">().notNull().default("pending"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("enquiries_created_idx").on(table.createdAt), index("enquiries_status_idx").on(table.status)],
);

/* ------------------------------------------------------------------ single documents */

/**
 * Content that exists once: the therapist's profile, the About page text, the values,
 * the reasons, the approach, the vision and the mindful notes. Keyed by name; the shape
 * of each value is in src/server/content/blocks.ts.
 */
export const contentBlocks = pgTable("content_blocks", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
});

/** Search-engine details for the fixed pages. Posts, services and portfolio entries carry their own. */
export const seoPages = pgTable("seo_pages", {
  /** "home", "about", "gallery", "blogs", "portfolio", "contact". */
  key: text("key").primaryKey(),
  title: text("title").notNull().default(""),
  description: text("description").notNull().default(""),
  keywords: text("keywords").notNull().default(""),
  canonical: text("canonical").notNull().default(""),
  ogTitle: text("og_title").notNull().default(""),
  ogDescription: text("og_description").notNull().default(""),
  ogImage: image("og_image"),
  noIndex: boolean("no_index").notNull().default(false),
  updatedAt: updatedAt(),
});

/**
 * Website settings, one row per group ("general", "contact", "social", "footer", "smtp").
 * The SMTP password inside the "smtp" row is encrypted (see src/server/crypto.ts).
 */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
});
