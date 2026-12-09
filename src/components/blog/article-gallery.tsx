"use client";

import { useState, type CSSProperties } from "react";
import Image from "@/components/ui/picture";
import { motion } from "motion/react";
import type { GalleryImage, ImageAsset } from "@/types/content";
import { EASE_OUT, VIEWPORT } from "@/lib/motion";
import { PhotoLightbox } from "@/components/gallery/photo-lightbox";

/** Width divided by height. Only used to share out a row: the picture itself is always drawn at its true shape. */
function ratioOf(image: ImageAsset): number {
  const ratio = image.width > 0 && image.height > 0 ? image.width / image.height : 1.5;
  return Math.min(3, Math.max(0.4, ratio));
}

/** Pictures side by side share one height, so the wider their shapes add up to, the lower the row. Past this a row is too low to read. */
const ROW_MAX = 3.3;

/** Sets the pictures in rows, in the order given: a row takes pictures until one more would make it too low. */
function rowsOf(ratios: number[]): number[][] {
  const rows: number[][] = [];
  let total = 0;
  ratios.forEach((ratio, index) => {
    const row = rows[rows.length - 1];
    if (row && total + ratio <= ROW_MAX) {
      row.push(index);
      total += ratio;
    } else {
      rows.push([index]);
      total = ratio;
    }
  });
  return rows;
}

/**
 * The pictures added to an article in the admin panel (up to three), under its text.
 *
 * Nothing is cropped: every picture is drawn whole, at its own shape, whether it is
 * wide, square or tall. Side by side they are given widths that bring them to one
 * height; on a phone each has the full width. A picture opens full-screen when chosen.
 */
export function ArticleGallery({ images }: { images: ImageAsset[] }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!images.length) return null;

  const ratios = images.map(ratioOf);
  const rows = rowsOf(ratios);
  const photos: GalleryImage[] = images.map((image, index) => ({ id: `${index}-${image.src}`, title: image.alt, category: "", image, sample: false }));

  return (
    <section aria-label="Pictures" className="!mt-[2.8em]">
      <div className="eyebrow flex items-center gap-3 text-emerald-700">
        <span aria-hidden className="size-2.5 shape-leaf bg-emerald-600" />
        {images.length === 1 ? "Picture" : "Pictures"}
      </div>

      <div className="mt-5 grid gap-3 sm:gap-4">
        {rows.map((row) => {
          const total = row.reduce((sum, index) => sum + ratios[index], 0);
          return (
            // a row never grows taller than 34rem: beyond that it is held narrower, and centred
            <div
              key={row[0]}
              className="mx-auto flex w-full flex-col items-center gap-3 sm:max-w-[calc(34rem*var(--row))] sm:flex-row sm:items-start sm:gap-4"
              style={{ "--row": total.toFixed(4) } as CSSProperties}
            >
              {row.map((index, place) => {
                const image = images[index];
                return (
                  <motion.button
                    key={index}
                    type="button"
                    onClick={() => setOpen(index)}
                    data-cursor="View"
                    aria-label={image.alt ? `View picture: ${image.alt}` : `View picture ${index + 1} of ${images.length}`}
                    className="group block w-full min-w-0 cursor-zoom-in overflow-hidden rounded-[1.25rem] bg-emerald-100 transition-shadow duration-500 hover:shadow-[0_24px_60px_-28px_rgb(5_58_37/0.55)] max-sm:max-w-[calc(34rem*var(--shape))] sm:[flex:var(--grow)_1_0%]"
                    // --grow is --shape scaled up: shares that add up to less than 1 would leave part of the row empty
                    style={{ "--shape": ratios[index].toFixed(4), "--grow": (ratios[index] * 100).toFixed(2) } as CSSProperties}
                    initial={{ opacity: 0, y: 28 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={VIEWPORT}
                    transition={{ duration: 0.9, ease: EASE_OUT, delay: place * 0.08 }}
                  >
                    {/* width and height give the true shape; `h-auto w-full` keeps it, so the whole picture shows */}
                    <Image
                      src={image.src}
                      alt={image.alt}
                      width={image.width}
                      height={image.height}
                      sizes="(min-width: 1024px) 56vw, 92vw"
                      className="block h-auto w-full"
                    />
                  </motion.button>
                );
              })}
            </div>
          );
        })}
      </div>

      <PhotoLightbox photos={photos} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
    </section>
  );
}
