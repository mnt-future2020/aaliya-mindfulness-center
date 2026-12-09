"use client";

/**
 * What each content module looks like in the admin panel: the columns of its
 * list, its filters, and the fields of its form. The list and form screens in
 * resource-screens.tsx are drawn from these descriptions, so every module
 * behaves the same way.
 *
 * The server has its own, authoritative description of each module's fields
 * (src/server/resources.ts). This file only decides how they are shown.
 */
import Image from "next/image";
import { useSyncExternalStore, type ReactNode } from "react";
import type { ImageAsset } from "@/types/content";
import type { IconName } from "./icons";
import { Badge, formatDate, formatDateTime } from "./ui";

export type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- rows of different modules

export type Option = { value: string; label: string };

export type FieldDef = {
  name: string;
  label: string;
  type: "text" | "textarea" | "slug" | "select" | "switch" | "number" | "datetime" | "date" | "lines" | "image" | "gallery" | "richtext";
  hint?: string;
  required?: boolean;
  /** Character guide shown as "12 / 70". */
  max?: number;
  rows?: number;
  placeholder?: string;
  /** For a select: fixed options, or the name of a list loaded from the server. */
  options?: Option[] | "post-categories";
  /** Shown beside a switch. */
  description?: string;
  /** Show this field only when the rest of the form says so. */
  showIf?: (values: Row) => boolean;
  /** For a text field: offer the values other items already hold in it, so one name is not spelled two ways. */
  suggest?: boolean;
  /** For a gallery: how many pictures it may hold. */
  maxItems?: number;
  /** For a gallery: the website shows these pictures whole, so the form previews them whole too. */
  uncropped?: boolean;
};

export type Section = { title: string; description?: string; fields: FieldDef[]; aside?: boolean; notice?: ReactNode };

export type Column = { key: string; label: string; render: (row: Row) => ReactNode; className?: string };

export type Filter = { name: string; label: string; options: Option[] | "post-categories" };

export type ResourceConfig = {
  /** Name in the API: /api/admin/<key>. */
  key: string;
  /** Address in the panel. */
  path: string;
  singular: string;
  plural: string;
  description: string;
  icon: IconName;
  columns: Column[];
  filters: Filter[];
  sections: Section[];
  /** What a new item starts with. */
  defaults: Row;
  /** The field that names an item in messages. */
  titleField: string;
  /** Items are shown in an order set by hand. */
  ordered?: boolean;
  hasStatus?: boolean;
  hasFeatured?: boolean;
  /** Where a published item can be seen on the website. */
  publicUrl?: (row: Row) => string | null;
  searchPlaceholder: string;
  emptyBody: string;
  /** Modules that make up one page of the website, shown under one heading with a tab each (the Gallery's photos and videos). */
  group?: { label: string; tabs: Array<{ label: string; path: string }> };
  /** The list has a drop area that adds one item for every picture dropped on it. */
  bulk?: {
    /** Said under the drop area. */
    hint: string;
    /** The field the pictures are filed under, and what to call it. */
    categoryLabel: string;
    categoryPlaceholder: string;
    /** A reminder shown beside the drop area. */
    reminder: string;
  };
};

/* ------------------------------------------------------------------ shared pieces */

const STATUS_OPTIONS: Option[] = [
  { value: "draft", label: "Draft (hidden from the website)" },
  { value: "published", label: "Published" },
];

const STATUS_FILTER: Filter = {
  name: "status",
  label: "Status",
  options: [
    { value: "published", label: "Published" },
    { value: "draft", label: "Draft" },
  ],
};

const FEATURED_FILTER: Filter = { name: "featured", label: "Featured", options: [{ value: "true", label: "Featured only" }] };

const statusField: FieldDef = { name: "status", label: "Status", type: "select", options: STATUS_OPTIONS };
const sampleField: FieldDef = {
  name: "sample",
  label: "Sample content",
  type: "switch",
  description: "Stand-in content. While the website is in preview mode it is shown with a small \"Sample\" mark.",
};
const slugField: FieldDef = {
  name: "slug",
  label: "Web address",
  type: "slug",
  hint: "The last part of the page's address. Leave empty and it is made from the title.",
};
const seoSection: Section = {
  title: "Search engines",
  description: "How this page appears in Google and when shared. Leave empty to use the title and summary.",
  aside: true,
  fields: [
    { name: "seoTitle", label: "SEO title", type: "text", max: 60 },
    { name: "seoDescription", label: "Meta description", type: "textarea", rows: 3, max: 160 },
  ],
};

/* The time, to the minute, for telling a scheduled item from a published one. */
let clock = 0;
function readClock() {
  if (!clock) clock = Date.now();
  return clock;
}
function watchClock(onChange: () => void) {
  const timer = window.setInterval(() => {
    clock = Date.now();
    onChange();
  }, 60_000);
  return () => window.clearInterval(timer);
}
export function useNow(): number {
  return useSyncExternalStore(watchClock, readClock, () => 0);
}

export function StatusBadge({ row }: { row: Row }) {
  const now = useNow();
  if (row.status !== "published") return <Badge tone="grey">Draft</Badge>;
  if (row.publishedAt && new Date(row.publishedAt).getTime() > now) return <Badge tone="blue">Scheduled</Badge>;
  if (row.isActive === false) return <Badge tone="amber">Inactive</Badge>;
  return <Badge tone="green">Published</Badge>;
}

function Thumb({ image }: { image: ImageAsset | null }) {
  return (
    <span className="relative block size-11 flex-none overflow-hidden rounded-lg bg-mist">
      {image ? <Image src={image.src} alt="" fill sizes="44px" className="object-cover" /> : null}
    </span>
  );
}

function TitleCell({ image, title, detail, sample }: { image?: ImageAsset | null; title: string; detail?: string; sample?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      {image !== undefined ? <Thumb image={image} /> : null}
      <span className="min-w-0">
        <span className="flex items-center gap-2">
          <span className="truncate font-medium text-ink">{title}</span>
          {sample ? <Badge tone="amber">Sample</Badge> : null}
        </span>
        {detail ? <span className="mt-0.5 block truncate text-[0.8rem] text-ink-mute">{detail}</span> : null}
      </span>
    </span>
  );
}

const muted = (value: ReactNode) => <span className="text-ink-soft">{value || <span className="text-ink-mute/60">—</span>}</span>;

/* ------------------------------------------------------------------ modules */

const services: ResourceConfig = {
  key: "services",
  path: "/admin/services",
  singular: "service",
  plural: "Services",
  description: "The areas of work shown on the Home, About and Contact pages. Use the arrows to set the order they appear in.",
  icon: "services",
  titleField: "title",
  ordered: true,
  hasStatus: true,
  searchPlaceholder: "Search services",
  emptyBody: "Add the first service and it will appear on the website once it is published.",
  publicUrl: (row) => `/#${row.slug}`,
  filters: [STATUS_FILTER],
  columns: [
    { key: "title", label: "Service", render: (row) => <TitleCell image={row.image} title={row.title} detail={row.summary} /> },
    { key: "items", label: "Includes", className: "hidden lg:table-cell", render: (row) => muted(`${row.items?.length ?? 0} items`) },
  ],
  defaults: { title: "", slug: "", summary: "", description: "", items: [], image: null, category: "", isActive: true, status: "draft", seoTitle: "", seoDescription: "" },
  sections: [
    {
      title: "Service",
      fields: [
        { name: "title", label: "Title", type: "text", required: true },
        { name: "summary", label: "Description", type: "textarea", rows: 3, max: 220, hint: "One or two sentences, shown under the title." },
        { name: "items", label: "What it includes", type: "lines", rows: 6, hint: "One per line, for example \"Individual Counseling\"." },
      ],
    },
    {
      title: "Publishing",
      aside: true,
      fields: [
        statusField,
        { name: "isActive", label: "Active", type: "switch", description: "Switch off to take the service off the website for now without unpublishing it." },
      ],
    },
    { title: "Picture", aside: true, fields: [{ name: "image", label: "Featured picture", type: "image" }] },
    { title: "Link", aside: true, fields: [{ ...slugField, label: "Anchor", hint: "Used for links straight to this service, such as /#psychological-counseling. Leave empty and it is made from the title." }] },
  ],
};

/** The Gallery page has two sections, and the panel keeps them together: one sidebar entry, a tab for each. */
const GALLERY_GROUP = {
  label: "Gallery",
  tabs: [
    { label: "Photos", path: "/admin/gallery/photos" },
    { label: "Videos", path: "/admin/gallery/videos" },
  ],
};

const galleryPhotos: ResourceConfig = {
  key: "gallery-images",
  path: "/admin/gallery/photos",
  singular: "photo",
  plural: "Gallery photos",
  description: "The Photos section of the Gallery page. New photos go to the front; use the arrows to change the order.",
  icon: "gallery",
  titleField: "title",
  ordered: true,
  hasStatus: true,
  group: GALLERY_GROUP,
  searchPlaceholder: "Search photos by caption or album",
  emptyBody: "Add photographs of the center's work. They appear in the Gallery once they are published.",
  publicUrl: () => "/gallery#photos",
  filters: [STATUS_FILTER],
  columns: [
    { key: "title", label: "Photo", render: (row) => <TitleCell image={row.image} title={row.title || "Untitled photo"} detail={row.image?.alt} sample={row.sample} /> },
    { key: "category", label: "Album", className: "hidden md:table-cell", render: (row) => muted(row.category) },
  ],
  defaults: { title: "", category: "", image: null, sample: false, status: "draft" },
  bulk: {
    hint: "Add several at once: every picture becomes a photo in the gallery. JPG, PNG or WebP.",
    categoryLabel: "Album for these photos",
    categoryPlaceholder: "For example, Workshops",
    reminder: "Photographs of sessions and events show real people. Add a photo only when the people in it have agreed to it being shown.",
  },
  sections: [
    {
      title: "Photo",
      fields: [
        { name: "image", label: "Picture", type: "image", required: true },
        { name: "title", label: "Caption", type: "text", max: 120, hint: "Optional. Shown when a visitor opens the photo." },
      ],
    },
    { title: "Publishing", aside: true, fields: [statusField, sampleField] },
    {
      title: "Album",
      aside: true,
      fields: [{ name: "category", label: "Album", type: "text", suggest: true, hint: "Photos are grouped by album on the Gallery page, for example \"Workshops\". Leave empty for none." }],
    },
  ],
};

/** The sites a gallery video can be played from, as named in the list. */
const VIDEO_SITES: Record<string, string> = { youtube: "YouTube", instagram: "Instagram", facebook: "Facebook" };

const videos: ResourceConfig = {
  key: "videos",
  path: "/admin/gallery/videos",
  singular: "video",
  plural: "Gallery videos",
  description: "The Videos section of the Gallery page: talks and guided practices. Each video is a YouTube, Instagram or Facebook link.",
  icon: "video",
  titleField: "title",
  ordered: true,
  hasStatus: true,
  hasFeatured: true,
  group: GALLERY_GROUP,
  searchPlaceholder: "Search videos",
  emptyBody: "Add a video by pasting its YouTube, Instagram or Facebook link.",
  publicUrl: () => "/gallery#videos",
  filters: [STATUS_FILTER, FEATURED_FILTER],
  columns: [
    { key: "title", label: "Video", render: (row) => <TitleCell image={row.poster} title={row.title} detail={row.category} sample={row.sample} /> },
    {
      key: "source",
      label: "Source",
      className: "hidden md:table-cell",
      render: (row) => (VIDEO_SITES[row.sourceType] ? <Badge tone="grey">{VIDEO_SITES[row.sourceType]}</Badge> : <Badge tone="amber">No video linked</Badge>),
    },
    { key: "duration", label: "Length", className: "hidden lg:table-cell", render: (row) => muted(row.duration) },
  ],
  defaults: {
    title: "",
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
  sections: [
    {
      title: "Video",
      fields: [
        { name: "title", label: "Title", type: "text", required: true },
        { name: "description", label: "Description", type: "textarea", rows: 3, max: 220 },
      ],
    },
    {
      title: "Video link",
      description: "Videos are played from YouTube, Instagram or Facebook, inside the website. Post the video there first, then paste its link here. On Instagram and Facebook the video must be public, or visitors cannot play it.",
      fields: [
        { name: "sourceUrl", label: "YouTube, Instagram or Facebook link", type: "text", placeholder: "https://www.youtube.com/watch?v=...", hint: "The link of one video, reel or video post. Leave this empty until the video is posted: the entry then shows its poster only." },
        { name: "duration", label: "Length", type: "text", placeholder: "12:40", hint: "Shown on the video's tile." },
      ],
    },
    { title: "Publishing", aside: true, fields: [statusField, { name: "isFeatured", label: "Featured", type: "switch", description: "Shown in the large frame in the Gallery, and on the Home page." }, sampleField] },
    { title: "Poster", description: "The picture shown before the video plays.", aside: true, fields: [{ name: "poster", label: "Poster picture", type: "image" }] },
    { title: "Details", aside: true, fields: [{ name: "category", label: "Topic", type: "text", suggest: true, hint: "Videos are grouped by topic in the Gallery, for example \"Mindfulness\"." }] },
  ],
};

const posts: ResourceConfig = {
  key: "posts",
  path: "/admin/blogs",
  singular: "article",
  plural: "Blog articles",
  description: "Articles on the Blogs page. Save as a draft while you write; publish when it is ready, or set a future date to schedule it.",
  icon: "article",
  titleField: "title",
  hasStatus: true,
  hasFeatured: true,
  searchPlaceholder: "Search articles",
  emptyBody: "Write the first article. It stays a draft until you publish it.",
  publicUrl: (row) => (row.status === "published" && (!row.publishedAt || new Date(row.publishedAt).getTime() <= Date.now()) ? `/blogs/${row.slug}` : null),
  filters: [STATUS_FILTER, { name: "categoryId", label: "Category", options: "post-categories" }, FEATURED_FILTER],
  columns: [
    { key: "title", label: "Article", render: (row) => <TitleCell image={row.cover} title={row.title} detail={row.excerpt} sample={row.sample} /> },
    { key: "category", label: "Category", className: "hidden md:table-cell", render: (row) => muted(row.categoryName) },
    {
      key: "date",
      label: "Date",
      className: "hidden lg:table-cell",
      render: (row) => muted(row.publishedAt ? formatDate(row.publishedAt) : `Edited ${formatDate(row.updatedAt)}`),
    },
  ],
  defaults: {
    title: "",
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
  sections: [
    {
      title: "Article",
      fields: [
        { name: "title", label: "Title", type: "text", required: true },
        { name: "excerpt", label: "Short description", type: "textarea", rows: 3, max: 220, hint: "Shown under the title and in the list of articles." },
        { name: "content", label: "Main content", type: "richtext" },
      ],
    },
    {
      title: "Picture gallery",
      description: "Optional. Up to 3 pictures, shown under the article in this order. A picture of any shape is shown whole on the website: nothing is cropped.",
      fields: [{ name: "gallery", label: "Pictures", type: "gallery", maxItems: 3, uncropped: true }],
    },
    {
      title: "Publishing",
      aside: true,
      fields: [
        statusField,
        { name: "publishedAt", label: "Publication date", type: "datetime", hint: "Leave empty to publish now. A date in the future schedules the article: it appears by itself when that time comes." },
        { name: "isFeatured", label: "Featured", type: "switch", description: "Opens the Blogs page and the Home page's book." },
        sampleField,
      ],
    },
    { title: "Featured picture", aside: true, fields: [{ name: "cover", label: "Cover", type: "image" }] },
    {
      title: "Details",
      aside: true,
      fields: [
        { name: "categoryId", label: "Category", type: "select", options: "post-categories" },
        { name: "author", label: "Author", type: "text", hint: "Leave empty to show the center's name." },
        { name: "readMinutes", label: "Reading time (minutes)", type: "number", hint: "Leave at 0 and it is worked out from the text." },
        slugField,
      ],
    },
    {
      ...seoSection,
      fields: [...seoSection.fields, { name: "ogImage", label: "Social sharing picture", type: "image", hint: "Optional. The cover is used when this is empty." }],
    },
  ],
};

const categories: ResourceConfig = {
  key: "post-categories",
  path: "/admin/blog-categories",
  singular: "category",
  plural: "Blog categories",
  description: "The groups articles are filed under. They appear as filters on the Blogs page once they hold a published article.",
  icon: "tag",
  titleField: "name",
  ordered: true,
  searchPlaceholder: "Search categories",
  emptyBody: "Add a category, then choose it when writing an article.",
  filters: [],
  columns: [
    { key: "name", label: "Category", render: (row) => <TitleCell title={row.name} detail={`/${row.slug}`} /> },
    { key: "posts", label: "Articles", render: (row) => muted(`${row.postCount ?? 0}`) },
  ],
  defaults: { name: "", slug: "" },
  sections: [{ title: "Category", fields: [{ name: "name", label: "Name", type: "text", required: true }, { ...slugField, hint: "Leave empty and it is made from the name." }] }],
};

const portfolio: ResourceConfig = {
  key: "portfolio",
  path: "/admin/portfolio",
  singular: "portfolio entry",
  plural: "Portfolio",
  description: "Professional work shown on the Portfolio page: talks, programmes, publications and outreach.",
  icon: "portfolio",
  titleField: "title",
  ordered: true,
  hasStatus: true,
  searchPlaceholder: "Search the portfolio",
  emptyBody: "Add the first entry and it will appear on the Portfolio page once it is published.",
  publicUrl: (row) => (row.status === "published" ? `/portfolio/${row.slug}` : null),
  filters: [STATUS_FILTER],
  columns: [
    { key: "title", label: "Entry", render: (row) => <TitleCell image={row.cover} title={row.title} detail={row.scope} sample={row.sample} /> },
    { key: "category", label: "Category", className: "hidden md:table-cell", render: (row) => muted(row.category) },
    { key: "gallery", label: "Pictures", className: "hidden lg:table-cell", render: (row) => muted(`${row.gallery?.length ?? 0}`) },
  ],
  defaults: {
    title: "",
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
  sections: [
    {
      title: "Entry",
      fields: [
        { name: "title", label: "Title", type: "text", required: true },
        { name: "scope", label: "Who or where", type: "text", hint: "A short line beside the title, for example \"Across Tamil Nadu\"." },
        { name: "summary", label: "Short description", type: "textarea", rows: 3, max: 260 },
        { name: "body", label: "Full description", type: "textarea", rows: 9, hint: "Start a new line for each paragraph." },
        { name: "highlights", label: "Programme areas", type: "lines", rows: 4, hint: "One per line. Shown as a list beside the description." },
      ],
    },
    { title: "Picture gallery", description: "Shown on the entry's own page, in this order.", fields: [{ name: "gallery", label: "Pictures", type: "gallery" }] },
    { title: "Publishing", aside: true, fields: [statusField, sampleField] },
    { title: "Featured picture", aside: true, fields: [{ name: "cover", label: "Cover", type: "image" }] },
    {
      title: "Details",
      aside: true,
      fields: [
        { name: "category", label: "Category", type: "text", hint: "Entries are filtered by category on the Portfolio page." },
        slugField,
      ],
    },
    seoSection,
  ],
};

const testimonials: ResourceConfig = {
  key: "testimonials",
  path: "/admin/testimonials",
  singular: "testimonial",
  plural: "Testimonials",
  description: "Words from people the center has worked with, shown on the Home page. Publish one only with that person's permission.",
  icon: "quote",
  titleField: "attribution",
  ordered: true,
  hasStatus: true,
  hasFeatured: true,
  searchPlaceholder: "Search testimonials",
  emptyBody: "Add a testimonial once someone has agreed to their words being shared.",
  publicUrl: () => "/",
  filters: [STATUS_FILTER, FEATURED_FILTER],
  columns: [
    { key: "quote", label: "Testimonial", render: (row) => <TitleCell title={row.attribution} detail={row.quote} sample={row.sample} /> },
    { key: "context", label: "About", className: "hidden md:table-cell", render: (row) => muted(row.context) },
    {
      key: "permission",
      label: "Permission",
      className: "hidden lg:table-cell",
      render: (row) => (row.sample ? <Badge tone="amber">Sample</Badge> : row.permissionConfirmed ? <Badge tone="green">Confirmed</Badge> : <Badge tone="red">Not confirmed</Badge>),
    },
  ],
  defaults: { quote: "", attribution: "", context: "", image: null, permissionConfirmed: false, isFeatured: false, sample: false, status: "draft" },
  sections: [
    {
      title: "Testimonial",
      fields: [
        { name: "quote", label: "What they said", type: "textarea", rows: 5, required: true, max: 400 },
        {
          name: "attribution",
          label: "Shown as",
          type: "text",
          required: true,
          hint: "A name the person agreed to, or a label that does not identify them, such as \"Individual counseling client\".",
        },
        { name: "context", label: "Relates to", type: "text", hint: "Optional. For example the service, or a role such as \"School coordinator\"." },
      ],
    },
    {
      title: "Privacy and permission",
      description: "A counseling relationship is confidential. A testimonial is published only when the person has clearly agreed. The website shows their words only, never a photograph.",
      fields: [
        {
          name: "permissionConfirmed",
          label: "Permission confirmed",
          type: "switch",
          description: "I confirm this person agreed to these words, and how they are named, being published on the website.",
        },
      ],
    },
    { title: "Publishing", aside: true, fields: [statusField, { name: "isFeatured", label: "Featured", type: "switch", description: "Shown first." }, sampleField] },
  ],
};

export const RESOURCES = { services, "gallery-images": galleryPhotos, videos, posts, "post-categories": categories, portfolio, testimonials } as const;

export type ResourceKey = keyof typeof RESOURCES;

export { formatDateTime };
