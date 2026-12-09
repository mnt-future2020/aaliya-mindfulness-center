/**
 * Content models shared by the pages and the data layer (src/lib/api.ts).
 * These mirror the modules the admin panel will manage in the next phase:
 * services, about, videos, blogs, portfolio, testimonials, SEO and leads.
 */
import type { VideoEmbed } from "@/lib/video-source";

export type ImageAsset = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

/** Search-engine details a single entry may carry. Empty values fall back to the entry's own title and summary. */
export type EntrySeo = { title?: string; description?: string; image?: ImageAsset | null };

export type Service = {
  slug: string;
  index: string;
  title: string;
  summary: string;
  /** Full description, one paragraph per item. Optional. */
  description?: string[];
  items: string[];
  image: ImageAsset;
  category?: string;
  seo?: EntrySeo;
};

export type VisionStage = {
  /** One part of the vision statement. Read in order, the phrases form the whole sentence. */
  phrase: string;
  /** Words in the phrase to pick out in colour. */
  emphasis?: string[];
  /** Short name for this stage of the vision. */
  label: string;
  /** Words carried around this stage's ring. */
  ring: string;
  caption: string;
};

export type Value = {
  title: string;
  description: string;
};

export type ApproachStep = {
  index: string;
  title: string;
  description: string;
};

export type MindfulNote = {
  title: string;
  body: string;
};

export type Testimonial = {
  id: string;
  quote: string;
  attribution: string;
  context: string;
  /** True while this is stand-in copy awaiting real client feedback. */
  sample: boolean;
  /** Shown only when the person agreed to it. */
  image?: ImageAsset | null;
  featured?: boolean;
};

export type Video = {
  id: string;
  title: string;
  description: string;
  category: string;
  duration: string;
  /** YouTube video id, when the video is on YouTube. Null otherwise, and until a video is added in the admin panel. */
  youtubeId: string | null;
  /** How to play the video: videos are links to YouTube, Instagram or Facebook, never files. Absent until one is added. */
  embed?: VideoEmbed;
  poster: ImageAsset;
  featured?: boolean;
  sample: boolean;
};

/** One photograph in the Gallery page's photo section. */
export type GalleryImage = {
  id: string;
  /** Caption, shown when the photograph is opened. May be empty. */
  title: string;
  /** The album it is filed under. May be empty. */
  category: string;
  image: ImageAsset;
  sample: boolean;
};

/** A run of text inside a paragraph, with its formatting. A run whose text is "\n" is a line break. */
export type Inline = { text: string; bold?: boolean; italic?: boolean; underline?: boolean; href?: string };

export type TextAlign = "left" | "center" | "right";

/**
 * One block of an article. `text` is always the plain words; `inlines` is present
 * only when part of the block is formatted (bold, a link and so on).
 */
export type ArticleBlock =
  | { type: "p"; text: string; inlines?: Inline[]; align?: TextAlign }
  | { type: "h2"; text: string; align?: TextAlign }
  | { type: "h3"; text: string; align?: TextAlign }
  | { type: "quote"; text: string; inlines?: Inline[] }
  | { type: "list"; items: string[]; ordered?: boolean; rich?: Inline[][] }
  | { type: "image"; image: ImageAsset; caption?: string };

export type Post = {
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  /** ISO date (YYYY-MM-DD). */
  date: string;
  readMinutes: number;
  cover: ImageAsset;
  body: ArticleBlock[];
  /** Up to three pictures shown under the article, whole and at their own proportions. */
  gallery?: ImageAsset[];
  featured?: boolean;
  sample: boolean;
  /** Who wrote it. Empty means the center itself. */
  author?: string;
  seo?: EntrySeo;
};

export type PortfolioEntry = {
  slug: string;
  title: string;
  category: string;
  /** Short qualifier shown beside the title, e.g. where or for whom. */
  scope: string;
  summary: string;
  body: string[];
  highlights: string[];
  cover: ImageAsset;
  gallery: ImageAsset[];
  sample: boolean;
  /** ISO date (YYYY-MM-DD) of the work, when one is recorded. */
  date?: string;
  seo?: EntrySeo;
};

export type Qualification = {
  title: string;
  detail: string;
  placeholder: boolean;
};

/** One strand of the founder's public work, as the home page introduces it. */
export type Recognition = {
  /** The achievement, as the brochure words it. */
  title: string;
  /** Where that work is seen, in a few words. Connecting copy written for the website. */
  label: string;
  /** Which small drawing stands for it. */
  icon: "microphone" | "trophy" | "television" | "book" | "board";
  /** A photograph of that kind of work. */
  image: ImageAsset;
  /** CSS object-position, for photographs whose subject sits off-centre. */
  focus?: string;
};

export type Therapist = {
  /** Null until supplied; the UI shows the role instead. */
  name: string | null;
  role: string;
  intro: string;
  /** The introduction as one short line, without a full stop, for the home page. */
  summary?: string;
  bio: string[];
  /** Null until a portrait is supplied; the UI shows a neutral frame. */
  portrait: ImageAsset | null;
  qualifications: Qualification[];
  achievements: string[];
  /** The same achievements with a label, a drawing and a photograph each, for the home page. */
  recognition: Recognition[];
};

export type Enquiry = {
  name: string;
  phone: string;
  email: string;
  service: string;
  preferredDate: string;
  message: string;
  consent: boolean;
};

/** One of the "Why choose Aaliya" commitments on the home page. */
export type Reason = {
  /** The commitment, as the brochure words it. */
  title: string;
  /** One line that says what it means in practice. Connecting copy written for the website. */
  description: string;
  /** Which small drawing stands for it. */
  icon: "shield" | "lock" | "flask" | "medal" | "sliders" | "lotus" | "people";
};

/* ------------------------------------------------------------------
   Website settings and page content managed from the admin panel.
   ------------------------------------------------------------------ */

export type SocialLink = { label: string; href: string };

/** Site-wide settings. The defaults are in src/content/site.ts; the admin panel overrides them. */
export type SiteSettings = {
  name: string;
  shortName: string;
  descriptor: string;
  tagline: string;
  description: string;
  /** Public address of the site, without a trailing slash. */
  url: string;
  locale: string;
  /** Preview mode: stand-in content carries a "Sample" mark. */
  preview: boolean;
  phone: { display: string; href: string };
  whatsapp: { number: string; message: string };
  email: string | null;
  address: {
    lines: string[];
    city: string;
    region: string;
    country: string;
    /** What the map searches for. */
    mapQuery: string;
    /** A Google Maps link to use instead of the search, when one is given. */
    mapUrl?: string;
  };
  hours: { text: string; placeholder: boolean };
  socials: SocialLink[];
  vision: string;
  /** The logo, when one has been uploaded. Otherwise the supplied artwork in /public/brand is used. */
  logo?: ImageAsset | null;
  /** The browser-tab icon, when one has been uploaded. */
  favicon?: ImageAsset | null;
  footer: { description: string };
};

export type Principle = { title: string; body: string };

/** The words of the About page that the admin panel can change. Layout and photographs of the sections stay in code. */
export type AboutContent = {
  hero: { eyebrow: string; lead: string; lede: string };
  practice: { heading: string; intro: string };
  philosophy: { heading: string; principles: Principle[] };
  values: { eyebrow: string; lede: string };
};

/** Search-engine details for one of the fixed pages. */
export type PageSeo = {
  title: string;
  description: string;
  keywords: string;
  canonical: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: ImageAsset | null;
  noIndex: boolean;
};

export type PageKey = "home" | "about" | "gallery" | "blogs" | "portfolio" | "contact";
