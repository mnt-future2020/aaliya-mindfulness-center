/**
 * Gallery videos are links, never files: a video lives on YouTube, Instagram or
 * Facebook and is played on the website in that site's own player.
 *
 * This file reads such a link and says what it is. It has no dependencies, so the
 * server uses it to check what an administrator pastes and the public player uses
 * it to build the frame. Nothing here talks to the network: short "share" links,
 * which only the site that made them can open, are followed in src/server/video-links.ts.
 */

export type VideoProvider = "youtube" | "instagram" | "facebook";

export const VIDEO_PROVIDER_NAMES: Record<VideoProvider, string> = {
  youtube: "YouTube",
  instagram: "Instagram",
  facebook: "Facebook",
};

/** What the player needs to show a video from another site. */
export type VideoEmbed = {
  provider: VideoProvider;
  /** The other site's own player, for a frame. Built here from a checked id, never taken from input as it is. */
  embedUrl: string;
  /** The video's page on that site, for "Open on ...". Carries no tracking or sharing codes. */
  url: string;
  /** Width divided by height, where it is known (Facebook). */
  ratio?: number;
  /** A Facebook reel: taken to be phone-shaped when its real shape is not known. */
  reel?: boolean;
};

export type VideoLink =
  | {
      ok: true;
      provider: VideoProvider;
      /** YouTube video id, Instagram post code or Facebook video number. */
      id: string;
      /** The link in its plain form: the same video always gives the same address. */
      url: string;
      reel: boolean;
    }
  | {
      ok: false;
      /** The site the link belongs to, when that much is clear. */
      site: VideoProvider | null;
      /** A short share link (fb.watch, facebook.com/share/..., instagram.com/share/...): it names no video until it is followed. */
      short: boolean;
    };

/** The id of a YouTube video from any of its usual addresses, or from the bare id. */
export function youtubeId(input: string): string | null {
  const value = input.trim();
  if (/^[\w-]{11}$/.test(value)) return value;
  const match = value.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/i);
  return match ? match[1] : null;
}

const FACEBOOK_ID = /^\d{5,25}$/;

function facebookLink(url: URL, depth = 0): VideoLink {
  const fail = (short = false): VideoLink => ({ ok: false, site: "facebook", short });
  const found = (id: string, reel: boolean): VideoLink => ({
    ok: true,
    provider: "facebook",
    id,
    url: reel ? `https://www.facebook.com/reel/${id}` : `https://www.facebook.com/watch/?v=${id}`,
    reel,
  });
  const path = url.pathname;

  if (/^\/share(\/|$)/i.test(path)) return fail(true);
  // the address inside Facebook's own "embed" code
  if (/^\/plugins\/video\.php$/i.test(path)) {
    const inner = url.searchParams.get("href");
    return inner && depth === 0 ? readUrl(inner, depth + 1) : fail();
  }
  const reel = path.match(/^\/reel\/(\d{5,25})(?:\/|$)/i);
  if (reel) return found(reel[1], true);
  const v = url.searchParams.get("v") ?? "";
  if (/^\/(watch(\/live)?|video\.php|video\/video\.php)\/?$/i.test(path) && FACEBOOK_ID.test(v)) return found(v, false);
  // /<page>/videos/<number>/ and /<page>/videos/<title>/<number>/
  const video = path.match(/\/videos\/(?:[^/]+\/)?(\d{5,25})(?:\/|$)/i);
  if (video) return found(video[1], false);
  return fail();
}

function instagramLink(url: URL): VideoLink {
  if (/^\/share(\/|$)/i.test(url.pathname)) return { ok: false, site: "instagram", short: true };
  // /reel/<code>/, /p/<code>/, /tv/<code>/, with or without the account name in front
  const match = url.pathname.match(/^\/(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]{5,64})(?:\/|$)/i);
  if (!match) return { ok: false, site: "instagram", short: false };
  const kind = match[1].toLowerCase().replace("reels", "reel");
  return { ok: true, provider: "instagram", id: match[2], url: `https://www.instagram.com/${kind}/${match[2]}/`, reel: kind === "reel" };
}

function readUrl(input: string, depth: number): VideoLink {
  const value = input.trim();
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return { ok: false, site: null, short: false };
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|web|mbasic|business)\./, "");
  if (host === "instagram.com" || host === "instagr.am") return instagramLink(url);
  if (host === "fb.watch") return { ok: false, site: "facebook", short: true };
  if (host === "facebook.com" || host === "fb.com") return facebookLink(url, depth);
  // a YouTube address that is not one video: a channel, a playlist, the home page
  if (host === "youtube.com" || host === "youtu.be" || host === "youtube-nocookie.com") return { ok: false, site: "youtube", short: false };
  return { ok: false, site: null, short: false };
}

/** Reads what an administrator pasted: a YouTube, Instagram or Facebook video link. */
export function parseVideoLink(input: string): VideoLink {
  const value = input.trim();
  if (!value || value.length > 2048 || /\s/.test(value)) return { ok: false, site: null, short: false };
  const id = youtubeId(value);
  if (id) return { ok: true, provider: "youtube", id, url: `https://www.youtube.com/watch?v=${id}`, reel: false };
  return readUrl(value, 0);
}

/** Says, for the person who pasted it, why a link was not accepted and what to paste instead. */
export function videoLinkProblem(link: Extract<VideoLink, { ok: false }>): string {
  if (link.site === "facebook" && link.short) {
    return "This short Facebook link could not be opened from here. Open the video on facebook.com in a browser, copy the address from the address bar (it has /videos/, /watch or /reel/ in it) and paste that.";
  }
  if (link.site === "instagram" && link.short) {
    return "This Instagram share link could not be opened from here. Open the reel on instagram.com in a browser and copy the address from the address bar (it looks like instagram.com/reel/...).";
  }
  if (link.site === "facebook") {
    return "This Facebook link is not one video's own address. Open the video on Facebook and copy its address (it has /videos/, /watch or /reel/ in it).";
  }
  if (link.site === "instagram") {
    return "This Instagram link is not one reel or post. Open the reel on Instagram, choose Share, then Copy link, and paste that.";
  }
  if (link.site === "youtube") {
    return "This YouTube link is not one video. Open the video on YouTube and copy its address.";
  }
  return "This is not a YouTube, Instagram or Facebook link. Paste the address of the video from one of them.";
}

/** The player's details for a stored link (or a bare YouTube id). Null when the link is not one of the three. */
export function videoEmbed(link: string, ratio?: number | null): VideoEmbed | null {
  const parsed = parseVideoLink(link);
  if (!parsed.ok) return null;
  if (parsed.provider === "youtube") {
    return { provider: "youtube", url: parsed.url, embedUrl: `https://www.youtube-nocookie.com/embed/${parsed.id}?autoplay=1&rel=0&modestbranding=1` };
  }
  if (parsed.provider === "instagram") {
    return { provider: "instagram", url: parsed.url, embedUrl: `${parsed.url}embed/` };
  }
  return {
    provider: "facebook",
    url: parsed.url,
    embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(parsed.url)}&show_text=false`,
    ...(ratio && ratio > 0 ? { ratio } : {}),
    ...(parsed.reel ? { reel: true } : {}),
  };
}
