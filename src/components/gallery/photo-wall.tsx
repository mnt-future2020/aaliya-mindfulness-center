"use client";

import { useMemo, useState, type CSSProperties } from "react";
import Image from "@/components/ui/picture";
import { motion } from "motion/react";
import type { GalleryImage } from "@/types/content";
import { EASE_OUT, VIEWPORT } from "@/lib/motion";
import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { FilterChips } from "@/components/ui/filter-chips";
import { SampleTag } from "@/components/ui/sample-tag";
import { layoutWall, pageEnds, ratioOf } from "./justified";
import { PhotoLightbox } from "./photo-lightbox";

const countLabel = (total: number) => `${total} ${total === 1 ? "photo" : "photos"}`;
const percent = (fraction: number) => `${(fraction * 100).toFixed(2)}%`;

/** The page shell stops growing at 94rem; inside its padding that leaves about this much for the wall. */
const WALL_MAX_PX = 1352;

type Entry = { photo: GalleryImage; index: number };

type PhotoWallProps = {
  photos: GalleryImage[];
  /** Album names, in the order to offer them. */
  albums: string[];
};

/**
 * The Gallery's photographs: a wall of full rows, every picture at its own
 * proportions, filtered by album. A photograph opens in the full-screen viewer,
 * which steps through the rest of the album.
 */
export function PhotoWall({ photos, albums }: PhotoWallProps) {
  const [album, setAlbum] = useState<string | null>(null);
  const [steps, setSteps] = useState(1);
  const [open, setOpen] = useState<number | null>(null);

  const list = useMemo(() => (album ? photos.filter((photo) => photo.category === album) : photos), [photos, album]);
  const ends = useMemo(() => pageEnds(list.length), [list.length]);
  const shown = ends[Math.min(steps, ends.length) - 1] ?? 0;

  // Each step is laid out by itself, so the rows already on the page stay as they are when more arrive.
  const rows = useMemo(
    () =>
      ends.slice(0, steps).flatMap((end, step) => {
        const start = step ? ends[step - 1] : 0;
        const entries: Entry[] = list.slice(start, end).map((photo, offset) => ({ photo, index: start + offset }));
        return layoutWall(entries, (entry) => ratioOf(entry.photo.image));
      }),
    [list, ends, steps],
  );

  // One mark for the section while every photograph is a stand-in; once real ones are mixed in, the stand-ins carry it themselves.
  const allSample = list.length > 0 && list.every((photo) => photo.sample);

  function choose(next: string | null) {
    setAlbum(next);
    setSteps(1);
  }

  return (
    <section id="photos" className="scroll-mt-20 bg-paper pb-[clamp(3.5rem,7vw,6rem)] pt-[clamp(3.5rem,6vw,6rem)]">
      <div className="shell">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
          <Reveal className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <h2 className="display-lg text-ink">
              Photo <em className="text-emerald-600">gallery</em>
            </h2>
            <p aria-live="polite" className="eyebrow tabular-nums text-ink-mute">
              {countLabel(list.length)}
              {album ? <span className="sr-only"> in {album}</span> : null}
            </p>
            {allSample ? <SampleTag label="Sample photos" className="self-center" /> : null}
          </Reveal>
          {albums.length > 1 ? (
            <Reveal delay={0.1}>
              <FilterChips options={albums} value={album} onChange={choose} label="Filter photos by album" />
            </Reveal>
          ) : null}
        </div>

        {/* Keyed by album, so a new choice arrives with the same rise as the first. */}
        <div key={album ?? "all"} className="mt-9 flex flex-col gap-2 md:gap-3 lg:mt-11">
          {rows.map((row, rowIndex) => {
            let order = 0;
            return (
              <div
                key={rowIndex}
                className="flex flex-col gap-2 md:max-w-[var(--span)] md:flex-row md:gap-3"
                style={{ "--span": percent(row.span) } as CSSProperties}
              >
                {row.groups.map((group, groupIndex) => (
                  <div
                    key={groupIndex}
                    className="flex min-w-0 gap-2 max-md:max-w-[var(--span)] md:flex-[var(--grow)_1_0%] md:gap-3"
                    style={{ "--span": percent(group.span), "--grow": group.ratio.toFixed(4) } as CSSProperties}
                  >
                    {group.items.map(({ item, ratio }) => {
                      const wide = (ratio / row.ratio) * row.span;
                      const narrow = (ratio / group.ratio) * group.span;
                      return (
                        <Tile
                          key={item.photo.id}
                          photo={item.photo}
                          ratio={ratio}
                          order={order++}
                          tagged={item.photo.sample && !allSample}
                          sizes={`(min-width: 1504px) ${Math.ceil(wide * WALL_MAX_PX)}px, (min-width: 768px) ${Math.ceil(wide * 94)}vw, ${Math.ceil(narrow * 94)}vw`}
                          onOpen={() => setOpen(item.index)}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            );
          })}
        </div>

        {shown < list.length ? (
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 lg:mt-10">
            <Button variant="outline" icon={false} onClick={() => setSteps((current) => current + 1)}>
              Show more photos
            </Button>
            <p className="text-[0.85rem] tabular-nums text-ink-mute">
              Showing {shown} of {list.length}
            </p>
          </div>
        ) : null}
      </div>

      <PhotoLightbox photos={list} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
    </section>
  );
}

type TileProps = {
  photo: GalleryImage;
  /** Width divided by height, as the wall lays it out. */
  ratio: number;
  /** Place in its row, for the rise to run left to right. */
  order: number;
  tagged: boolean;
  sizes: string;
  onOpen: () => void;
};

function Tile({ photo, ratio, order, tagged, sizes, onOpen }: TileProps) {
  const name = photo.title || photo.image.alt;
  return (
    <motion.button
      type="button"
      onClick={onOpen}
      data-cursor="View"
      aria-label={name ? `View photo: ${name}` : "View photo"}
      className="group relative block min-w-0 overflow-hidden rounded-xl bg-emerald-100 text-left md:rounded-2xl"
      style={{ flex: `${ratio.toFixed(4)} 1 0%` }}
      initial={{ opacity: 0, y: 32 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT}
      transition={{ duration: 0.9, ease: EASE_OUT, delay: order * 0.07 }}
    >
      {/* Gives the tile its height from its width; the row then levels every tile in it. */}
      <span aria-hidden className="block" style={{ paddingBottom: percent(1 / ratio) }} />
      <Image
        src={photo.image.src}
        alt=""
        fill
        sizes={sizes}
        className="object-cover transition-transform duration-[1400ms] ease-out-expo group-hover:scale-[1.05]"
      />
      <span
        aria-hidden
        className="absolute inset-0 bg-linear-to-t from-emerald-950/75 via-emerald-950/5 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100 group-focus-visible:opacity-100"
      />
      {tagged ? (
        <span className="absolute left-3 top-3">
          <SampleTag tone="light" />
        </span>
      ) : null}
      {photo.title ? (
        <span className="absolute inset-x-4 bottom-3.5 translate-y-2 truncate text-[0.9rem] font-medium text-white opacity-0 transition-[opacity,translate] duration-500 ease-out-expo group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
          {photo.title}
        </span>
      ) : null}
    </motion.button>
  );
}
