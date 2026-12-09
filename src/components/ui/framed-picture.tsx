import { ViewTransition, type CSSProperties } from "react";
import Image from "@/components/ui/picture";
import type { ImageAsset } from "@/types/content";
import { cn } from "@/lib/utils";

/** How much of a picture a frame may cut away. Past this, the picture is shown whole instead. */
const MAX_CUT = 0.3;

/**
 * Whether a frame would cut too much off a picture taller than itself.
 * `frame` is the frame's width divided by its height. `maxCut` is the share of
 * the picture the frame may take: less for a frame that is not a plain
 * rectangle, whose shape takes the corners as well.
 */
export function isTallFor(image: ImageAsset, frame: number, maxCut = MAX_CUT) {
  if (!(image.width > 0 && image.height > 0)) return false;
  return image.width / image.height < frame * (1 - maxCut);
}

type FramedPictureProps = {
  image: ImageAsset;
  /** The frame's width divided by its height. Where it changes with the screen, its narrowest. */
  frame: number;
  sizes: string;
  /** Replaces the picture's own description, e.g. "" where a caption beside it says the same. */
  alt?: string;
  /** Shared-element name, so the picture travels to the page it leads to. */
  transition?: string;
  preload?: boolean;
  loading?: "eager" | "lazy";
  /** Grows a little while the pointer is over the link around it (the link carries `group`). */
  hover?: boolean;
  /**
   * Shows the picture whole or not, where the caller has judged it (see `isTallFor`). Otherwise judged here.
   * `true` is for places where a picture must never be cut, whatever its shape (the portfolio).
   */
  whole?: boolean;
};

/**
 * A picture in a frame of fixed proportion. The frame is the parent element,
 * which must be `relative` and `overflow-hidden`.
 *
 * A picture close to the frame's proportion fills it, and the little that
 * overflows is cropped. A picture much taller than the frame (a newspaper
 * cutting, a poster, a phone photograph) would lose its top and bottom that
 * way, so it is shown whole, standing on a soft, blurred copy of itself.
 *
 * Shown whole, the picture is as large as the frame lets it be at its own
 * proportion: as tall as the frame if it is the narrower of the two, as wide
 * as the frame if it is the wider.
 */
export function FramedPicture({
  image,
  frame,
  sizes,
  alt = image.alt,
  transition,
  preload,
  loading,
  hover,
  whole = isTallFor(image, frame),
}: FramedPictureProps) {
  const motion = hover && "transition-transform duration-[1500ms] ease-out-expo";

  const picture = whole ? (
    <Image
      src={image.src}
      alt={alt}
      width={image.width}
      height={image.height}
      sizes={sizes}
      preload={preload}
      loading={loading}
      // the space around it is a size container (below): 100cqw by 100cqh is the room there is
      style={{ "--shape": (image.width / image.height).toFixed(4) } as CSSProperties}
      className={cn(
        "h-auto w-[min(100cqw,calc(100cqh*var(--shape)))] max-w-none flex-none rounded-[0.6rem] shadow-[0_18px_40px_-18px_rgb(5_58_37/0.55)]",
        motion,
        hover && "group-hover:scale-[1.03]",
      )}
    />
  ) : (
    <Image
      src={image.src}
      alt={alt}
      fill
      sizes={sizes}
      preload={preload}
      loading={loading}
      className={cn("object-cover", motion, hover && "group-hover:scale-[1.06]")}
    />
  );

  const named = transition ? (
    <ViewTransition name={transition} share="morph" default="none">
      {picture}
    </ViewTransition>
  ) : (
    picture
  );

  if (!whole) return named;

  return (
    <>
      {/* the ground: the same picture, small, enlarged and blurred, so the frame is filled in the picture's own colours */}
      <Image src={image.src} alt="" aria-hidden fill sizes="96px" className="scale-150 object-cover blur-3xl" />
      <span aria-hidden className="absolute inset-0 bg-emerald-950/15" />
      <span className="absolute inset-0 p-[4%]">
        <span className="flex size-full items-center justify-center [container-type:size]">{named}</span>
      </span>
    </>
  );
}
