"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Image from "@/components/ui/picture";
import { AnimatePresence, motion, type PanInfo, type Variants } from "motion/react";
import { useLenis } from "lenis/react";
import type { GalleryImage } from "@/types/content";
import { EASE_OUT } from "@/lib/motion";
import { ArrowLeft, ArrowRight, CloseIcon } from "@/components/ui/icons";
import { SampleTag } from "@/components/ui/sample-tag";
import { ratioOf } from "./justified";

const noopSubscribe = () => () => {};

/** The photograph in hand leaves towards the side it was sent, and the next one arrives from the other. */
const slide: Variants = {
  enter: (direction: number) => ({ opacity: 0, x: direction * 72, scale: 0.97 }),
  shown: { opacity: 1, x: 0, scale: 1 },
  exit: (direction: number) => ({ opacity: 0, x: direction * -72, scale: 0.97 }),
};

const SIZES = "(min-width: 1280px) 1200px, 100vw";

type PhotoLightboxProps = {
  /** The photographs that can be stepped through, in order. */
  photos: GalleryImage[];
  /** Which one is open, or null when closed. */
  index: number | null;
  onIndex: (index: number) => void;
  onClose: () => void;
};

/**
 * Full-screen viewer for the photo wall. The photograph is shown whole, at its
 * own proportions; the arrow keys, the two arrow buttons and a swipe step through
 * the rest, and Escape or the backdrop closes it.
 */
export function PhotoLightbox({ photos, index, onIndex, onClose }: PhotoLightboxProps) {
  const lenis = useLenis();
  const closeButton = useRef<HTMLButtonElement>(null);
  const [direction, setDirection] = useState(1);
  const isClient = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  const total = photos.length;
  const open = index !== null && index >= 0 && index < total;
  const photo = open ? photos[index] : null;

  const go = useCallback(
    (step: number) => {
      if (index === null || total < 2) return;
      setDirection(step);
      onIndex((index + step + total) % total);
    },
    [index, total, onIndex],
  );

  const goRef = useRef(go);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    goRef.current = go;
    onCloseRef.current = onClose;
  });

  // Close if the page is hidden or left while the viewer is open (routes are preserved, not unmounted).
  useLayoutEffect(() => () => onCloseRef.current(), []);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    lenis?.stop();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus({ preventScroll: true });

    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onCloseRef.current();
      else if (event.key === "ArrowRight") goRef.current(1);
      else if (event.key === "ArrowLeft") goRef.current(-1);
    }
    window.addEventListener("keydown", handleKey);

    return () => {
      lenis?.start();
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKey);
      opener?.focus({ preventScroll: true });
    };
  }, [open, lenis]);

  function handleDragEnd(_event: unknown, info: PanInfo) {
    if (info.offset.x < -70 || info.velocity.x < -500) go(1);
    else if (info.offset.x > 70 || info.velocity.x > 500) go(-1);
  }

  if (!isClient) return null;

  const several = total > 1;
  const ratio = photo ? ratioOfWhole(photo) : 1.5;
  const neighbours = photo && several && index !== null ? [photos[(index + 1) % total], photos[(index - 1 + total) % total]] : [];

  return createPortal(
    <AnimatePresence>
      {photo && index !== null ? (
        <motion.div
          key="photo-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={photo.title ? `Photo: ${photo.title}` : "Photo"}
          data-lenis-prevent
          className="fixed inset-0 z-[120] flex flex-col px-4 pb-5 pt-4 sm:px-8 sm:pb-7 sm:pt-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45 }}
        >
          <button
            type="button"
            aria-label="Close photo"
            tabIndex={-1}
            onClick={onClose}
            className="absolute inset-0 cursor-default bg-emerald-950/92 backdrop-blur-md"
          />

          <div className="relative flex flex-none items-center justify-between gap-6 text-white">
            <p className="eyebrow tabular-nums text-emerald-200" aria-live="polite">
              <span className="sr-only">Photo </span>
              {String(index + 1).padStart(2, "0")}
              <span aria-hidden className="mx-2 text-white/35">
                /
              </span>
              <span className="sr-only"> of </span>
              {String(total).padStart(2, "0")}
            </p>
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

          {/* The stage measures itself, so the frame can be as large as fits both ways. */}
          <div className="pointer-events-none relative my-4 flex min-h-0 flex-1 items-center justify-center sm:my-5" style={{ containerType: "size" }}>
            <AnimatePresence mode="popLayout" initial={false} custom={direction}>
              <motion.div
                key={photo.id}
                custom={direction}
                variants={slide}
                initial="enter"
                animate="shown"
                exit="exit"
                transition={{ duration: 0.6, ease: EASE_OUT }}
                drag={several ? "x" : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.2}
                dragSnapToOrigin
                onDragEnd={handleDragEnd}
                className="pointer-events-auto relative touch-pan-y overflow-hidden rounded-2xl bg-ink shadow-[0_40px_120px_-30px_rgb(0_0_0/0.7)]"
                style={{ aspectRatio: ratio, width: `min(100cqw, calc(100cqh * ${ratio.toFixed(4)}))` }}
              >
                <Image
                  src={photo.image.src}
                  alt={photo.image.alt || photo.title || "Gallery photo"}
                  fill
                  sizes={SIZES}
                  draggable={false}
                  className="select-none object-contain"
                />
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="relative mx-auto flex w-full max-w-3xl flex-none items-center gap-4 text-white">
            {several ? <StepButton label="Previous photo" onClick={() => go(-1)} icon={<ArrowLeft className="size-4" />} /> : null}
            <div className="min-w-0 flex-1 text-center">
              {photo.category || photo.sample ? (
                <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
                  {photo.category ? <span className="eyebrow text-emerald-200">{photo.category}</span> : null}
                  {photo.sample ? <SampleTag tone="light" /> : null}
                </p>
              ) : null}
              {photo.title ? <p className="mt-2 font-display text-[1.125rem] leading-snug sm:text-[1.375rem]">{photo.title}</p> : null}
            </div>
            {several ? <StepButton label="Next photo" onClick={() => go(1)} icon={<ArrowRight className="size-4" />} /> : null}
          </div>

          {/* The photographs either side are fetched ahead, so stepping to them is immediate. */}
          <div aria-hidden className="pointer-events-none absolute size-px overflow-hidden opacity-0">
            {neighbours.map((neighbour, position) => (
              <Image key={`${neighbour.id}-${position}`} src={neighbour.image.src} alt="" fill sizes={SIZES} loading="eager" />
            ))}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

/** A photograph's true proportions: the viewer shows it whole, however wide or tall. */
function ratioOfWhole(photo: GalleryImage): number {
  const { width, height } = photo.image;
  return width > 0 && height > 0 ? Math.min(3, Math.max(0.4, width / height)) : ratioOf(photo.image);
}

function StepButton({ label, onClick, icon }: { label: string; onClick: () => void; icon: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-12 flex-none place-items-center rounded-full border border-white/25 transition-colors duration-300 hover:border-white hover:bg-white hover:text-emerald-900"
    >
      {icon}
    </button>
  );
}
