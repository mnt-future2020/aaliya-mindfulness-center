"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import Image from "@/components/ui/picture";
import { AnimatePresence, motion } from "motion/react";
import { useLenis } from "lenis/react";
import type { Video } from "@/types/content";
import { EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { VIDEO_PROVIDER_NAMES, videoEmbed } from "@/lib/video-source";
import { ArrowUpRight, CloseIcon } from "@/components/ui/icons";

const noopSubscribe = () => () => {};

type VideoLightboxProps = {
  /** The video to show, or null when closed. */
  video: Video | null;
  onClose: () => void;
};

const FRAME_SHADOW = "shadow-[0_40px_120px_-30px_rgb(0_0_0/0.7)]";
const FRAME_ALLOW = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen";

/**
 * An Instagram reel or post, in Instagram's own frame (the account's name above the
 * video, "View more on Instagram" below it). The frame tells the page how tall it
 * needs to be; it is given that height, or as much of it as the screen has, and
 * scrolls inside itself for the rest.
 */
function InstagramFrame({ src, title }: { src: string; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== "https://www.instagram.com" || event.source !== frame.current?.contentWindow) return;
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        const wanted = Number(data?.details?.height);
        if (data?.type === "MEASURE" && wanted >= 200 && wanted <= 2400) setHeight(Math.ceil(wanted));
      } catch {
        // not a message about size
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <div
      className={cn("mx-auto h-[min(var(--frame),var(--avail))] w-full flex-none overflow-hidden rounded-2xl bg-white lg:w-[25rem]", FRAME_SHADOW)}
      style={{ "--frame": height ? `${height}px` : "44.25rem" } as CSSProperties}
    >
      <iframe ref={frame} src={src} title={title} allow={FRAME_ALLOW} allowFullScreen className="block size-full" />
    </div>
  );
}

/**
 * Full-screen player. A video is a link to YouTube, Instagram or Facebook, never a
 * file kept by the site, and plays here in that site's own player (YouTube through
 * its privacy-enhanced address). Nothing is loaded from the other site until a
 * visitor opens a video. Entries with no link show their poster and say that none
 * is linked yet, so they never pretend to play.
 *
 * YouTube keeps the wide frame. An Instagram post, or a Facebook video taller than
 * it is wide, stands upright: on a wide screen its title and the Close button sit
 * beside it instead of under it, so the video gets the full height.
 */
export function VideoLightbox({ video, onClose }: VideoLightboxProps) {
  const lenis = useLenis();
  const closeButton = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  const isClient = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Close if the page is hidden or left while the player is open (routes are preserved, not unmounted).
  useLayoutEffect(() => () => onCloseRef.current(), []);

  useEffect(() => {
    if (!video) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    lenis?.stop();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus({ preventScroll: true });

    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onCloseRef.current();
    }
    window.addEventListener("keydown", handleKey);

    return () => {
      lenis?.start();
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKey);
      opener?.focus({ preventScroll: true });
    };
  }, [video, lenis]);

  if (!isClient) return null;

  // built-in sample entries carry a bare YouTube id; entries from the admin panel arrive with `embed`
  const embed = video ? (video.embed ?? (video.youtubeId ? videoEmbed(video.youtubeId) : null)) : null;
  // Facebook's player fills the width of its frame, so the frame takes the video's own shape
  const ratio = embed?.provider === "facebook" ? (embed.ratio ?? (embed.reel ? 9 / 16 : 16 / 9)) : null;
  const upright = embed?.provider === "instagram" || (ratio !== null && ratio < 1);

  return createPortal(
    <AnimatePresence>
      {video ? (
        <motion.div
          key="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={video.title}
          data-lenis-prevent
          className="fixed inset-0 z-[120] grid place-items-center p-4 sm:p-8"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45 }}
        >
          <button
            type="button"
            aria-label="Close video"
            tabIndex={-1}
            onClick={onClose}
            className="absolute inset-0 cursor-default bg-emerald-950/90 backdrop-blur-md"
          />

          <motion.div
            // --avail: the height left for the player once the padding, the title and the Close button have theirs
            className={cn(
              "relative w-full [--avail:calc(100dvh_-_13rem)] sm:[--avail:calc(100dvh_-_14rem)]",
              upright ? "max-w-[25rem] lg:flex lg:w-auto lg:max-w-none lg:items-end lg:gap-10 lg:[--avail:calc(100dvh_-_5rem)]" : "max-w-5xl",
            )}
            initial={{ y: 48, scale: 0.96 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 24, scale: 0.98 }}
            transition={{ duration: 0.8, ease: EASE_OUT }}
          >
            {embed?.provider === "instagram" ? (
              <InstagramFrame src={embed.embedUrl} title={video.title} />
            ) : embed?.provider === "facebook" && ratio ? (
              <div
                className={cn("relative mx-auto w-[min(100%,var(--wide))] flex-none overflow-hidden rounded-2xl bg-ink", upright && "lg:w-[var(--wide)]", FRAME_SHADOW)}
                style={{ aspectRatio: ratio, "--wide": `calc(min(var(--avail), 44rem) * ${ratio})` } as CSSProperties}
              >
                <iframe src={embed.embedUrl} title={video.title} allow={FRAME_ALLOW} allowFullScreen className="absolute inset-0 size-full" />
              </div>
            ) : (
              <div className={cn("relative aspect-video overflow-hidden rounded-2xl bg-ink", FRAME_SHADOW)}>
                {embed ? (
                  <iframe
                    src={embed.embedUrl}
                    title={video.title}
                    allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    allowFullScreen
                    className="absolute inset-0 size-full"
                  />
                ) : (
                  <>
                    <Image src={video.poster.src} alt="" fill sizes="(min-width: 1100px) 1024px, 100vw" className="object-cover" />
                    <div className="absolute inset-0 grid place-items-center bg-emerald-950/72 p-6 text-center">
                      <div className="max-w-md">
                        <span aria-hidden className="mx-auto block size-4 shape-leaf bg-leaf" />
                        <p className="mt-5 font-display text-3xl leading-tight text-white sm:text-4xl">
                          This video has not been linked yet.
                        </p>
                        <p className="mt-4 text-[0.95rem] leading-relaxed text-emerald-100/80">
                          Once a video is added to this entry from the admin panel, it will play here.
                        </p>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className={cn("mt-5 flex items-start justify-between gap-6 text-white", upright && "lg:mt-0 lg:w-72 lg:flex-none lg:flex-col lg:justify-end lg:gap-8")}>
              <div className="min-w-0">
                <p className="eyebrow text-emerald-200">
                  {video.category} · {video.duration}
                </p>
                <p className="mt-2 font-display text-2xl leading-tight sm:text-3xl">{video.title}</p>
                {embed && embed.provider !== "youtube" ? (
                  <a
                    href={embed.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm text-emerald-100/85 underline-offset-4 transition-colors duration-300 hover:text-white hover:underline"
                  >
                    Open on {VIDEO_PROVIDER_NAMES[embed.provider]}
                    <ArrowUpRight className="size-3.5" />
                  </a>
                ) : null}
              </div>
              <button
                ref={closeButton}
                type="button"
                onClick={onClose}
                className="group flex flex-none items-center gap-3 rounded-full border border-white/25 py-2 pl-5 pr-2 text-sm transition-colors duration-300 hover:border-white hover:bg-white hover:text-emerald-900"
              >
                Close
                <span className="grid size-9 place-items-center rounded-full bg-white/12 transition-colors duration-300 group-hover:bg-emerald-900/10">
                  <CloseIcon className="size-4" />
                </span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
