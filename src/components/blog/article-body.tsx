import { Fragment, type CSSProperties, type ReactNode } from "react";
import Image from "@/components/ui/picture";
import type { ArticleBlock, Inline } from "@/types/content";

/**
 * The text of an article, block by block. Articles are written in the admin
 * panel's editor; by the time they reach this component they are plain data
 * (see src/lib/rich-text.ts), so nothing here ever inserts raw HTML.
 *
 * Italic is the one place the site sets italics: only where the writer chose it
 * in the editor. It is applied inline because the site's stylesheet keeps
 * emphasis upright everywhere else.
 */

const ITALIC: CSSProperties = { fontStyle: "italic" };
const LINK = "text-emerald-700 underline decoration-emerald-600/40 underline-offset-[0.2em] transition-colors hover:text-emerald-800 hover:decoration-emerald-700";

function inline(part: Inline, key: number): ReactNode {
  if (part.text === "\n") return <br key={key} />;
  let node: ReactNode = part.text;
  if (part.bold) node = <strong className="font-semibold text-ink">{node}</strong>;
  if (part.italic) node = <em style={ITALIC}>{node}</em>;
  if (part.underline) node = <u className="underline-offset-[0.2em]">{node}</u>;
  if (part.href) {
    const external = /^https?:\/\//i.test(part.href);
    node = (
      <a href={part.href} className={LINK} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        {node}
      </a>
    );
  }
  return <Fragment key={key}>{node}</Fragment>;
}

function Text({ text, inlines }: { text: string; inlines?: Inline[] }) {
  return inlines?.length ? <>{inlines.map(inline)}</> : <>{text}</>;
}

const alignClass = (align?: "left" | "center" | "right") => (align === "center" ? "text-center" : align === "right" ? "text-right" : undefined);

export function ArticleBody({ blocks }: { blocks: ArticleBlock[] }) {
  return (
    <>
      {blocks.map((block, index) => {
        switch (block.type) {
          case "h2":
            return (
              <h2 key={index} className={alignClass(block.align)}>
                {block.text}
              </h2>
            );
          case "h3":
            return (
              <h3 key={index} className={`!mt-[2em] font-display text-[1.25rem] font-semibold leading-snug text-ink md:text-[1.375rem] lg:text-[1.5rem] ${alignClass(block.align) ?? ""}`}>
                {block.text}
              </h3>
            );
          case "quote":
            return (
              <blockquote key={index}>
                <Text text={block.text} inlines={block.inlines} />
              </blockquote>
            );
          case "list": {
            const items = block.items.map((item, position) => (
              <li key={position} className={block.ordered ? "!pl-1.5 before:hidden" : undefined}>
                <Text text={item} inlines={block.rich?.[position]} />
              </li>
            ));
            return block.ordered ? (
              <ol key={index} className="grid list-decimal gap-[0.9em] pl-6 marker:font-semibold marker:text-emerald-700">
                {items}
              </ol>
            ) : (
              <ul key={index}>{items}</ul>
            );
          }
          case "image":
            return (
              <figure key={index} className="!my-[2.4em]">
                <Image
                  src={block.image.src}
                  alt={block.image.alt}
                  width={block.image.width}
                  height={block.image.height}
                  sizes="(min-width: 1024px) 56vw, 92vw"
                  className="h-auto w-full rounded-[1.25rem] bg-emerald-100"
                />
                {block.caption ? <figcaption className="mt-3 text-[0.9rem] leading-relaxed text-ink-mute">{block.caption}</figcaption> : null}
              </figure>
            );
          default:
            return (
              <p key={index} className={alignClass(block.align)}>
                <Text text={block.text} inlines={block.inlines} />
              </p>
            );
        }
      })}
    </>
  );
}
