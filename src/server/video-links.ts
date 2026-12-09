/**
 * The two things about a video link that only the network can answer.
 *
 * 1. Short share links. Facebook's and Instagram's apps hand out addresses such as
 *    fb.watch/abc or facebook.com/share/v/abc: they name no video until the site
 *    that made them is asked where they lead. `readVideoLink` asks, and keeps the
 *    video's plain address instead.
 * 2. A Facebook video's shape. Facebook's player fills the width of its frame, so
 *    the frame has to be the video's own shape or part of it is cut off or left
 *    empty. `facebookRatio` reads the shape from the player's page.
 *
 * Both are best effort: when the other site does not answer, the link is refused
 * with an explanation (1), or a usual shape is assumed (2). Requests go only to
 * the addresses listed in HOSTS, over https, and never follow a redirect elsewhere.
 */
import "server-only";
import { parseVideoLink, type VideoLink } from "@/lib/video-source";

const HOSTS = new Set(["fb.watch", "facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com", "instagram.com", "www.instagram.com"]);
const TIMEOUT_MS = 6000;
const MAX_HOPS = 5;
/** How much of a page is read when looking for something in it. */
const MAX_PAGE = 700_000;

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

async function pageText(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  try {
    while (text.length < MAX_PAGE) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return text;
}

/** The address a page says is its own, from its <link rel="canonical"> or og:url. */
function declaredAddress(html: string): string | null {
  const match =
    html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i);
  return match ? match[1].replace(/&amp;/g, "&") : null;
}

/** Follows a short share link to the video it leads to. Returns what it found, or the reason it could not. */
async function followShortLink(start: string, fetcher: Fetcher): Promise<VideoLink> {
  const first = parseVideoLink(start);
  const failed: VideoLink = first.ok ? { ok: false, site: null, short: true } : first;
  let current = /^https?:\/\//i.test(start.trim()) ? start.trim() : `https://${start.trim()}`;
  const seen = new Set<string>();

  for (let hop = 0; hop < MAX_HOPS; hop++) {
    let url: URL;
    try {
      url = new URL(current);
    } catch {
      return failed;
    }
    if (url.protocol !== "https:" || !HOSTS.has(url.hostname.toLowerCase()) || seen.has(url.href)) return failed;
    seen.add(url.href);

    const link = parseVideoLink(url.href);
    if (link.ok) return link;
    // sent to the sign-in page: the address that was asked for is carried along in ?next=
    const next = /^\/login/i.test(url.pathname) ? url.searchParams.get("next") : null;
    if (next) {
      current = next;
      continue;
    }
    // only a share link is worth asking about; any other address that is not a video stays refused
    if (!link.short) return failed;

    let response: Response;
    try {
      response = await fetcher(url.href, { redirect: "manual", cache: "no-store", headers: { accept: "text/html" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      return failed;
    }
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel().catch(() => {});
      try {
        current = new URL(location, url).href;
      } catch {
        return failed;
      }
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return failed;
    }
    const declared = declaredAddress(await pageText(response).catch(() => ""));
    if (!declared) return failed;
    current = declared;
  }
  return failed;
}

/** Reads a pasted video link, following a short share link to the video it stands for. */
export async function readVideoLink(input: string, fetcher: Fetcher = fetch): Promise<VideoLink> {
  const link = parseVideoLink(input);
  if (link.ok || !link.short) return link;
  return followShortLink(input, fetcher);
}

/**
 * Width divided by height of a Facebook video, read from its player page.
 * Null when it cannot be read (the video is not public, or Facebook did not answer).
 */
export async function facebookRatio(videoUrl: string, fetcher: Fetcher = fetch): Promise<number | null> {
  const link = parseVideoLink(videoUrl);
  if (!link.ok || link.provider !== "facebook") return null;
  try {
    const response = await fetcher(`https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(link.url)}&show_text=false`, {
      redirect: "manual",
      cache: "no-store",
      headers: { accept: "text/html" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return null;
    }
    const html = await pageText(response);
    const width = Number(html.match(/"original_width":(\d{2,5})/)?.[1]);
    const height = Number(html.match(/"original_height":(\d{2,5})/)?.[1]);
    if (!(width > 0) || !(height > 0)) return null;
    const ratio = width / height;
    // anything outside this is not a video's shape: better to assume a usual one
    return ratio >= 0.4 && ratio <= 3 ? Math.round(ratio * 10000) / 10000 : null;
  } catch {
    return null;
  }
}
