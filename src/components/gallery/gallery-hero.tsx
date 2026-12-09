"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Image from "@/components/ui/picture";
import { motion, useInView } from "motion/react";
import type { GalleryImage, Video } from "@/types/content";
import { EASE_OUT } from "@/lib/motion";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";
import { ArrowDown, PlayIcon } from "@/components/ui/icons";

const delay = (seconds: number) => ({ "--d": `${seconds.toFixed(2)}s` }) as CSSProperties;
const plural = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`;
const distinct = (names: string[]) => new Set(names.filter(Boolean)).size;

/** Seconds between one picture on the sheet changing and the next. */
const TURN_SECONDS = 2.6;

type GalleryHeroProps = {
  photos: GalleryImage[];
  videos: Video[];
  /** Eyebrow and page heading, rendered by the page. */
  header: ReactNode;
  lede: string;
};

/**
 * Opens the Gallery page with its two sections side by side, each as a frame
 * that leads to it: a sheet of photographs whose pictures change one at a time,
 * and a still from the films with the play mark on it.
 */
export function GalleryHero({ photos, videos, header, lede }: GalleryHeroProps) {
  // the featured film has the large frame in the Videos section, so the door shows another
  const still = videos.find((video) => !video.featured) ?? videos[0];
  const both = photos.length > 0 && videos.length > 0;
  const frame = cn(
    "relative block overflow-hidden rounded-[1.5rem] bg-emerald-100 sm:rounded-[2rem] lg:h-[clamp(19rem,46vh,28rem)] lg:rounded-[2.5rem]",
    both ? "aspect-[4/5] sm:aspect-[4/3] lg:aspect-auto" : "aspect-[4/3] sm:aspect-[21/9] lg:aspect-auto",
  );

  return (
    <section className="relative overflow-clip bg-paper pt-32 lg:pt-36">
      <div className="shell">
        <div className="flex items-end justify-between gap-x-10">
          <div>{header}</div>
          <p className="lede intro-fade hidden max-w-[22rem] flex-none pb-2 text-ink-soft lg:block" style={delay(0.5)}>
            {lede}
          </p>
        </div>
        <p className="lede intro-fade mt-6 max-w-xl text-ink-soft lg:hidden" style={delay(0.5)}>
          {lede}
        </p>

        {photos.length || videos.length ? (
          <nav aria-label="Gallery sections" className="mt-8 grid grid-cols-2 gap-x-3 sm:gap-x-6 lg:mt-9 lg:grid-cols-12 lg:gap-x-8">
            {photos.length ? (
              <Door
                href="#photos"
                name="Photos"
                count={plural(photos.length, "photo", "photos")}
                detail={plural(distinct(photos.map((photo) => photo.category)), "album", "albums")}
                className={both ? "lg:col-span-7" : "col-span-2 lg:col-span-12"}
                order={0}
              >
                <span className={cn(frame, "intro-clip")} style={delay(0.45)}>
                  <ContactSheet photos={photos} />
                  <Label>Photos</Label>
                </span>
              </Door>
            ) : null}

            {still ? (
              <Door
                href="#videos"
                name="Videos"
                count={plural(videos.length, "video", "videos")}
                detail={plural(distinct(videos.map((video) => video.category)), "topic", "topics")}
                className={both ? "lg:col-span-5" : "col-span-2 lg:col-span-12"}
                order={1}
              >
                <span className={cn(frame, "intro-clip")} style={delay(0.55)}>
                  <span className="intro-zoom absolute inset-0" style={delay(0.55)}>
                    <Image
                      src={still.poster.src}
                      alt=""
                      fill
                      preload
                      sizes={both ? "(min-width: 1024px) 40vw, 47vw" : "94vw"}
                      className="object-cover transition-transform duration-[1600ms] ease-out-expo group-hover:scale-[1.05]"
                    />
                  </span>
                  <span aria-hidden className="absolute inset-0 bg-emerald-950/25 transition-colors duration-700 group-hover:bg-emerald-950/40" />
                  <span aria-hidden className="absolute inset-0 grid place-items-center">
                    <span className="relative grid size-12 place-items-center rounded-full bg-white text-emerald-800 transition-transform duration-700 ease-out-expo group-hover:scale-110 sm:size-20">
                      <span className="absolute inset-0 animate-ripple rounded-full border border-white/70" />
                      <PlayIcon className="size-4 translate-x-0.5 sm:size-6" />
                    </span>
                  </span>
                  <Label>Videos</Label>
                </span>
              </Door>
            ) : null}
          </nav>
        ) : (
          <p className="intro-fade mt-10 font-display text-2xl text-ink-mute" style={delay(0.5)}>
            Photographs and videos will appear here soon.
          </p>
        )}
      </div>
    </section>
  );
}

function Label({ children }: { children: string }) {
  return (
    <span className="eyebrow absolute left-3 top-3 rounded-full bg-white px-3 py-1.5 text-emerald-900 sm:left-6 sm:top-6 sm:px-3.5 sm:py-2 lg:left-8 lg:top-8">
      {children}
    </span>
  );
}

type DoorProps = {
  href: string;
  name: string;
  count: string;
  detail: string;
  className?: string;
  order: number;
  /** The picture frame. */
  children: ReactNode;
};

/** One of the two ways in: a frame, and under it the section's name, what it holds and the way down to it. */
function Door({ href, name, count, detail, className, order, children }: DoorProps) {
  return (
    <a href={href} data-cursor="Browse" aria-label={`${name}: ${count}`} className={cn("group block", className)}>
      {children}
      <span className="intro-fade flex items-center gap-3 border-b border-ink/12 py-3.5 sm:gap-4 sm:py-4" style={delay(0.7 + order * 0.08)}>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-[1.25rem] leading-tight text-ink transition-colors duration-500 group-hover:text-emerald-700 sm:text-[1.375rem]">
            {name}
          </span>
          <span className="mt-1 block text-[0.8rem] tabular-nums text-ink-mute">
            {count}
            <span className="max-sm:hidden"> · {detail}</span>
          </span>
        </span>
        <span
          aria-hidden
          className="grid size-9 flex-none place-items-center rounded-full text-ink-mute shadow-[inset_0_0_0_1px_rgb(13_21_18/0.16)] transition-[background-color,color,box-shadow] duration-500 group-hover:bg-emerald-700 group-hover:text-white group-hover:shadow-none sm:size-10"
        >
          <ArrowDown className="size-3.5 transition-transform duration-500 ease-out-expo group-hover:translate-y-0.5 sm:size-4" />
        </span>
      </span>
    </a>
  );
}

/** Up to three places on the sheet: one large, two small. */
const PLACES = [
  ["col-span-3 row-span-2"],
  ["col-span-3 row-span-2 sm:col-span-2", "max-sm:hidden sm:col-span-1 sm:row-span-2"],
  ["col-span-3 row-span-2 sm:col-span-2", "max-sm:hidden sm:col-span-1", "max-sm:hidden sm:col-span-1"],
] as const;

/**
 * A sheet of photographs in one frame. Each place has its own run of pictures
 * and they take turns to change, so the sheet is never still for long and never
 * shows the same photograph twice at once. On a phone only the large place shows.
 */
function ContactSheet({ photos }: { photos: GalleryImage[] }) {
  const reduce = useReducedMotion();
  const sheet = useRef<HTMLSpanElement>(null);
  const inView = useInView(sheet, { amount: 0.2 });
  const [turn, setTurn] = useState(0);

  const places = useMemo(() => {
    // a place on the sheet is wider than it is tall, so pictures of that shape are used first
    const wide = photos.filter((photo) => photo.image.width >= photo.image.height);
    const tall = photos.filter((photo) => photo.image.width < photo.image.height);
    const pool = [...wide, ...tall].slice(0, 9);
    const count = Math.min(3, pool.length);
    return Array.from({ length: count }, (_, place) => pool.filter((_, position) => position % count === place));
  }, [photos]);

  const count = places.length;
  const moving = !reduce && inView && places.some((run) => run.length > 1);

  useEffect(() => {
    if (!moving) return;
    const timer = window.setInterval(() => setTurn((current) => current + 1), TURN_SECONDS * 1000);
    return () => window.clearInterval(timer);
  }, [moving]);

  return (
    <span ref={sheet} className="intro-zoom absolute inset-0 block" style={delay(0.45)}>
      <span className="grid size-full grid-cols-3 grid-rows-2 gap-1 bg-paper transition-transform duration-[1600ms] ease-out-expo group-hover:scale-[1.03] sm:gap-1.5">
        {places.map((run, place) => {
          // how many times this place has changed: each tick of the clock belongs to one place in turn
          const changes = run.length > 1 ? Math.floor((turn - place - 1 + count) / count) : 0;
          // Three layers: the picture before stays whole underneath while the one in turn arrives over it,
          // so the frame never shows through; the one after waits on top, unseen, already fetched.
          const steps = run.length > 1 ? [changes - 1, changes, changes + 1].filter((step) => step >= 0) : [0];
          return (
            <span key={place} className={cn("relative isolate block overflow-hidden bg-emerald-100", PLACES[count - 1][place])}>
              {steps.map((step) => {
                const photo = run[step % run.length];
                return (
                  <motion.span
                    key={`${photo.id}-${step}`}
                    className="absolute inset-0 block"
                    initial={false}
                    animate={step > changes ? { opacity: 0, scale: 1.1 } : { opacity: 1, scale: 1 }}
                    transition={{ duration: 1.5, ease: EASE_OUT }}
                  >
                    <Image
                      src={photo.image.src}
                      alt=""
                      fill
                      preload={step === 0 && place === 0}
                      sizes={place === 0 ? "(min-width: 1024px) 40vw, 47vw" : "(min-width: 1024px) 20vw, 16vw"}
                      className="object-cover"
                    />
                  </motion.span>
                );
              })}
            </span>
          );
        })}
      </span>
    </span>
  );
}
