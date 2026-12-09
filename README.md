# Aaliya Mindfulness Center — website and admin panel

The website of Aaliya Mindfulness Center, Madurai, with the database, API and admin panel that manage its content. Everything lives in this one Next.js project: the public site, the REST API under `/api` and the admin panel under `/admin`.

## Stack

- Next.js 16 (App Router, Cache Components, Partial Prefetching), React 19, TypeScript
- Tailwind CSS 4, with design tokens in `src/app/globals.css`
- Motion (`motion/react`) for scroll and interaction animation, Lenis for smooth scrolling
- Postgres with Drizzle ORM; migrations in `drizzle/`
- Cloudinary for uploaded pictures in production, local disk in development. Videos are YouTube, Instagram or Facebook links and are never uploaded
- zod for request validation, nodemailer for email, sharp for image processing, Tiptap for the article editor

> This Next.js version differs from older releases. Read `AGENTS.md` and the bundled docs in `node_modules/next/dist/docs/` before changing framework-level code.

## Running it locally

```bash
cp .env.example .env.local     # then fill in APP_SECRET and ADMIN_SETUP_TOKEN
npm install
npm run db:dev                 # terminal 1: a local Postgres, kept in .data/postgres
npm run db:setup               # once: creates the tables and loads the starting content
npm run dev                    # terminal 2: the site on http://localhost:3000
```

Open `http://localhost:3000/admin/setup`, enter the `ADMIN_SETUP_TOKEN` from `.env.local` and create the first administrator. After that, sign in at `/admin/login`.

Without `DATABASE_URL` the public site still builds and runs on its built-in content (`src/content/`), and the admin panel says that the database is not connected.

## Commands

```bash
npm run dev            # development server
npm run build          # applies pending migrations (when DATABASE_URL is set), then builds
npm run start          # serve the production build
npm run lint           # ESLint
npm run db:dev         # local Postgres for development (port 54329)
npm run db:setup       # apply migrations and fill empty tables with the starting content
npm run db:generate    # after changing src/server/db/schema.ts: write a new migration
npm run admin:create   # create an administrator, or reset one's password, from the terminal
```

## Deploying on Vercel

1. **Database**: in the Vercel project, open Storage and add a Postgres database (Neon). Make sure `DATABASE_URL` is set for the project.
2. **Uploads**: add `CLOUDINARY_URL` under Settings > Environment Variables (see Uploaded pictures below).
3. **Secrets**: under Settings > Environment Variables add `APP_SECRET` (`openssl rand -base64 48`) and `ADMIN_SETUP_TOKEN` (`openssl rand -hex 24`).
4. **Deploy**. The build creates the tables and loads the starting content.
5. Open `/admin/setup` on the live site, enter the setup token and create the administrator. The setup page closes for good once an administrator exists.
6. In the admin panel, open Email settings and enter the SMTP details so enquiry notifications and password-reset emails can be sent.

`NEXT_PUBLIC_SITE_URL` is optional on Vercel: the production domain is used when it is not set. Set it when a custom domain is added. `vercel.json` pins the framework to Next.js and must stay.

A forgotten password is reset by email from `/admin/forgot`, or from a terminal that has the production `DATABASE_URL`: `npm run admin:create`.

## Deploying on another Node.js host (for example Hostinger)

The same repository builds there with `npm run build` and starts with `npm run start`. Set these environment variables in the host's panel:

- `DATABASE_URL`, `APP_SECRET` and `ADMIN_SETUP_TOKEN`, as on Vercel. The database is Postgres; a host that only offers MySQL needs an outside Postgres (for example Neon).
- `NEXT_PUBLIC_SITE_URL`, the site's full address (`https://example.com`). Outside Vercel nothing fills it in, and without it links in the sitemap and in emails point at `localhost`.
- `CLOUDINARY_URL`, from the Cloudinary dashboard (see Uploaded pictures below). Without it uploaded pictures are written to `.data/uploads` inside the deployed folder, and a host that replaces that folder on each deployment loses them.

**Older build servers.** Next.js normally builds with Turbopack, which is part of its native compiler, and that compiler needs glibc 2.30 on Linux. Where it cannot be loaded (Hostinger's build servers at the time of writing), `scripts/build.mjs` notices and builds with `next build --webpack` and the WebAssembly compiler instead. Next.js downloads the WebAssembly compiler from the npm registry by itself. Three things exist only for that road and must stay: `next.config.mjs` is plain JavaScript and not TypeScript (a host that wraps the config file cannot compile a TypeScript one without the native compiler), `postcss.config.mjs` runs Tailwind when webpack is the bundler, and `@vercel/blob` is listed in `serverExternalPackages`.

## Uploaded pictures

Uploaded pictures are kept in Cloudinary, so they do not live on the server and a new deployment or a change of host cannot lose them.

- **Setting it up.** In the Cloudinary dashboard open Settings > API Keys and copy the "API environment variable". It has the form `cloudinary://<api key>:<api secret>@<cloud name>`. Set it as `CLOUDINARY_URL` in the host's environment variables (and in `.env.local` to use it in development), then deploy. `CLOUDINARY_FOLDER` is optional and names the folder inside the account (default `aaliya`).
- **Which storage is used.** Cloudinary when `CLOUDINARY_URL` is set; otherwise Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set; otherwise the server's own disk (`.data/uploads`, served by `/media`), which is for development.
- **Pictures uploaded before Cloudinary was set up** keep working where they are: each record remembers its own storage. The Media library shows a notice with a **Move to Cloudinary** button while any remain. Each file is copied to Cloudinary, checked there, and only then is every place that used it pointed at the copy, in one database transaction. The original is not deleted, and a file that cannot be moved is reported and left as it was. From a terminal the same move is `npm run media:cloudinary` (`-- --dry-run` to see what it would do, `-- --from <folder>` to read the files from a backup of `.data/uploads`).

## Pages

| Route | What it is |
| --- | --- |
| `/` | Home: hero, vision, therapist intro, services, reasons, approach, mindful moment, videos, portfolio, blog, testimonials, call to action |
| `/about` | The practice, therapist profile, philosophy, values, vision |
| `/gallery` | Two sections. Photos: a wall of full rows filtered by album, with a full-screen viewer. Videos: featured video, topics, library, player. The old `/videos` address redirects here |
| `/blogs`, `/blogs/[slug]` | Article list with search and filters; article page with related articles |
| `/portfolio`, `/portfolio/[slug]` | Professional work, filterable; detail page. Covers are shown whole, never cropped |
| `/contact` | Contact details, appointment request form, map |
| `/admin` | The admin panel (sign-in required) |

## Admin panel

| Screen | What it manages |
| --- | --- |
| Dashboard | Counts and recent enquiries, read from the database; notices about anything unfinished |
| Enquiries | Requests from the contact form: search, filter by status and date, status, private notes |
| Services, Portfolio | Create, edit, order, publish or hide, delete |
| Gallery | One entry with a tab for each section of the Gallery page. Photos: add one or drop many at once, caption, album, order, publish or hide. Videos: a YouTube, Instagram or Facebook link each (no file upload), played inside the website in that site's own player, topic, featured |
| Blog articles, Blog categories | Rich-text articles with drafts, scheduling, categories and per-article SEO. An article can carry a gallery of up to 3 pictures, shown whole (never cropped) under its text |
| Testimonials | Published only when the person's permission is confirmed |
| About page, Home page | The text of the About page and of the home page sections |
| Media library | Uploaded pictures, with where each one is used |
| SEO | Title, description and share picture for each page |
| Website settings | Name, contact details, opening hours, social links, logo, favicon, preview mode |
| Email settings | SMTP details, connection test and test email |
| My account | Name, email, password, signing out other devices |

Section headings and the short labels inside the animated sections are part of the design and stay in the code.

## API

All responses share one shape: `{ ok: true, data, meta? }` or `{ ok: false, error: { code, message, fields? } }`.

| Path | Access | Purpose |
| --- | --- | --- |
| `GET /api/public/...` | Public | Published content only: `services`, `gallery` (photos and videos together), `videos`, `posts`, `posts/<slug>`, `posts/featured`, `post-categories`, `portfolio`, `portfolio/<slug>`, `testimonials`, `about`, `settings`, `seo/<page>` |
| `POST /api/enquiries` | Public, rate limited | Saves an appointment request, then sends the notification email |
| `/api/auth/<action>` | Mixed | `login`, `logout`, `me`, `setup`, `password`, `profile`, `forgot`, `reset` |
| `/api/admin/<resource>` | Signed-in administrators | List, create, read, update, delete and reorder for `services`, `gallery-images`, `videos`, `posts`, `post-categories`, `portfolio`, `testimonials`, `enquiries` |
| `/api/admin/blocks/<key>`, `seo`, `settings/<group>`, `dashboard`, `media` | Signed-in administrators | Page text, SEO, settings, statistics, uploads |

## Security

- Passwords are hashed with scrypt; they are never stored or logged in plain text. There are no administrator credentials in the source.
- Sessions are random tokens kept only as a hash in the database, in an HttpOnly, SameSite cookie. Every admin API checks the session on the server; `src/proxy.ts` additionally keeps signed-out visitors away from `/admin`.
- Requests that change data must come from the site's own origin.
- Sign-in, setup, password reset and the contact form are rate limited (in the database, so limits hold across serverless instances).
- The SMTP password is encrypted with AES-256-GCM using a key derived from `APP_SECRET`, and is never returned by any API.
- Enquiries and their notes are reachable only through the admin API. An enquiry is saved before any email is attempted, so a mail failure never loses it.
- Only pictures can be uploaded. They are checked by content, not by file name, and re-encoded; SVG and video files are refused.
- Article text is stored as structured data and rendered without raw HTML.
- Changes made in the admin panel are recorded in `audit_log`.

## Where things live

```
src/
  app/
    (site)/            the public pages
    admin/             the admin panel routes
    api/               REST API: public, enquiries, auth, admin
    media/             serves locally stored uploads in development
  admin/               admin panel screens and components (client side)
  server/              database, auth, mail, media, storage, resource definitions
    db/schema.ts       the database tables
    resources.ts       what each managed content type accepts
    content/           reads for the public site, the starting content, mappers
  components/          the website's sections and UI
  content/             the built-in content: the starting point and the fallback
  lib/api.ts           data access layer: the only place pages read content from
  lib/enquiries.ts     appointment form submission
  lib/rich-text.ts     the article format: cleaning and conversion
  proxy.ts             keeps signed-out visitors away from /admin
  types/content.ts     content models
drizzle/               database migrations
scripts/               local database, setup and administrator scripts
public/brand/          the supplied logo and icons
public/images/         photography (see IMAGE-CREDITS.md)
```

To change a photograph, replace its file in `public/images` under the same name and correct its size in `src/content/images.ts`. The live site asks for each of these pictures by an address that ends in a stamp made from the files (`next.config.mjs`, `src/lib/picture-version.ts`), so after the next deployment every visitor gets the new picture at once, with no kept copy in a browser or in the host's network. Show pictures with `@/components/ui/picture`, not `next/image`, to keep that.

Pages read everything through `src/lib/api.ts`. Reads are cached and tagged; saving in the admin panel invalidates the matching tag, so a change appears on the site within a few seconds.

## Content and placeholders

Real content from the brochure: services, reasons to choose the center, values, achievements, vision, tagline, address and phone.

Not supplied, and left as clearly marked placeholders rather than invented: therapist name, portrait and qualifications, opening hours, email, social links, testimonials, videos, blog articles and portfolio details. All of these can now be entered in the admin panel.

Preview mode (Website settings) puts a small "Sample" mark on stand-in content. The sample testimonials are flagged as samples in the database; replace or remove them, then switch preview mode off.

## Motion

Animation tokens are in `src/lib/motion.ts`; CSS-driven hero intros, the preloader, buttons and page transitions are in `globals.css`. Everything respects `prefers-reduced-motion`: the preloader, smooth scrolling and movement are switched off and content is shown immediately.

## Logo

The logo files were cropped from the supplied brochure image, so they are low resolution. Upload the original artwork under Website settings (logo and favicon), or replace `public/brand/aaliya-logo.png`, `aaliya-mark.png`, `icon.png` and `apple-icon.png`.
