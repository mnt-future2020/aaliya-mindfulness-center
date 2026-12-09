/**
 * Server configuration, read from the environment. Nothing here is sent to the browser.
 * See .env.example for what each variable is for.
 */

function productionUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  // On Vercel the project's production address is known without any setting.
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

export const env = {
  /** Postgres connection string. Without it the site serves its built-in content and the admin is unavailable. */
  get databaseUrl() {
    return process.env.DATABASE_URL?.trim() ?? "";
  },
  /** Long random string. Encrypts stored secrets (the SMTP password) and keys the rate limiter. */
  get appSecret() {
    return process.env.APP_SECRET?.trim() ?? "";
  },
  /** Vercel Blob token. Only used when Cloudinary is not set up. */
  get blobToken() {
    return process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
  },
  /**
   * The Cloudinary account uploaded pictures are kept in, or null when it is not set up.
   * Either CLOUDINARY_URL (cloudinary://<key>:<secret>@<cloud name>, as Cloudinary's
   * dashboard shows it) or the three separate variables.
   */
  get cloudinary(): { cloudName: string; apiKey: string; apiSecret: string; folder: string } | null {
    const folder = (process.env.CLOUDINARY_FOLDER?.trim() || "aaliya").replace(/^\/+|\/+$/g, "");
    const url = process.env.CLOUDINARY_URL?.trim();
    if (url) {
      try {
        const parsed = new URL(url);
        if (parsed.protocol === "cloudinary:" && parsed.hostname && parsed.username && parsed.password) {
          return { cloudName: parsed.hostname, apiKey: decodeURIComponent(parsed.username), apiSecret: decodeURIComponent(parsed.password), folder };
        }
      } catch {
        // not an address: fall through to the separate variables
      }
    }
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() ?? "";
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim() ?? "";
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() ?? "";
    return cloudName && apiKey && apiSecret ? { cloudName, apiKey, apiSecret, folder } : null;
  },
  /** One-time code that allows the first administrator to be created at /admin/setup. */
  get setupToken() {
    return process.env.ADMIN_SETUP_TOKEN?.trim() ?? "";
  },
  get siteUrl() {
    return productionUrl();
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
  /** True on Vercel, where a request body cannot exceed about 4.5 MB. */
  get isVercel() {
    return Boolean(process.env.VERCEL);
  },
};

export function hasDatabase(): boolean {
  return env.databaseUrl.length > 0;
}
