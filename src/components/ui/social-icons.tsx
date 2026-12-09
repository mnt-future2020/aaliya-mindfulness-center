import type { SVGProps } from "react";
import { LinkIcon } from "./icons";

/**
 * The marks of the networks the center links to.
 *
 * Each is drawn as a solid shape in the current colour, so a link can be any
 * size and any colour and the mark follows; `socialColor` gives the network's
 * own colour to set it on. A network we have no mark for (a
 * name typed in by hand in the panel) falls back to a plain link mark, so the
 * row never shows a gap.
 */
const base = { viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": true } as const;

function Instagram(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M12 2.2c3.2 0 3.6 0 4.9.07 1.17.05 1.8.25 2.23.41.56.22.96.48 1.38.9.42.42.68.82.9 1.38.16.42.36 1.06.41 2.23.06 1.27.07 1.65.07 4.86s-.01 3.6-.07 4.86c-.05 1.17-.25 1.8-.41 2.23-.22.56-.48.96-.9 1.38-.42.42-.82.68-1.38.9-.42.16-1.06.36-2.23.41-1.27.06-1.65.07-4.86.07s-3.6-.01-4.86-.07c-1.17-.05-1.8-.25-2.23-.41-.56-.22-.96-.48-1.38-.9a3.8 3.8 0 0 1-.9-1.38c-.16-.42-.36-1.06-.41-2.23C2.2 15.6 2.2 15.2 2.2 12s.01-3.6.07-4.86c.05-1.17.25-1.8.41-2.23.22-.56.48-.96.9-1.38.42-.42.82-.68 1.38-.9.42-.16 1.06-.36 2.23-.41C8.46 2.2 8.84 2.2 12 2.2Zm0 1.8c-3.14 0-3.5.01-4.74.07-1.14.05-1.76.24-2.17.4-.55.21-.94.47-1.35.88-.41.41-.67.8-.88 1.35-.16.41-.35 1.03-.4 2.17C2.4 9.9 2.4 10.26 2.4 12s.01 2.1.07 3.34c.05 1.14.24 1.76.4 2.17.21.55.47.94.88 1.35.41.41.8.67 1.35.88.41.16 1.03.35 2.17.4 1.24.06 1.6.07 4.73.07s3.5-.01 4.74-.07c1.14-.05 1.76-.24 2.17-.4.55-.21.94-.47 1.35-.88.41-.41.67-.8.88-1.35.16-.41.35-1.03.4-2.17.06-1.24.07-1.6.07-3.34s-.01-2.1-.07-3.34c-.05-1.14-.24-1.76-.4-2.17a3.6 3.6 0 0 0-.88-1.35 3.6 3.6 0 0 0-1.35-.88c-.41-.16-1.03-.35-2.17-.4C15.5 4.01 15.14 4 12 4Zm0 3.03a4.97 4.97 0 1 1 0 9.94 4.97 4.97 0 0 1 0-9.94Zm0 1.8a3.17 3.17 0 1 0 0 6.34 3.17 3.17 0 0 0 0-6.34Zm5.2-3.2a1.17 1.17 0 1 1 0 2.34 1.17 1.17 0 0 1 0-2.34Z" />
    </svg>
  );
}

function Facebook(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M13.5 21v-8h2.7l.4-3.1h-3.1V7.9c0-.9.25-1.5 1.55-1.5H16.7V3.63c-.29-.04-1.27-.13-2.4-.13-2.38 0-4.01 1.45-4.01 4.12V9.9H7.6V13h2.69v8h3.21Z" />
    </svg>
  );
}

function YouTube(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M21.6 7.2a2.5 2.5 0 0 0-1.76-1.77C18.27 5 12 5 12 5s-6.27 0-7.84.43A2.5 2.5 0 0 0 2.4 7.2C2 8.78 2 12 2 12s0 3.22.4 4.8a2.5 2.5 0 0 0 1.76 1.77C5.73 19 12 19 12 19s6.27 0 7.84-.43a2.5 2.5 0 0 0 1.76-1.77C22 15.22 22 12 22 12s0-3.22-.4-4.8ZM10 15.2V8.8l5.2 3.2-5.2 3.2Z" />
    </svg>
  );
}

function LinkedIn(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M6.94 5.5a1.94 1.94 0 1 1-3.88 0 1.94 1.94 0 0 1 3.88 0ZM3.3 20.5h3.4V9.2H3.3v11.3Zm6.1-11.3h3.26v1.55h.05c.45-.86 1.56-1.77 3.22-1.77 3.44 0 4.07 2.27 4.07 5.21v6.31h-3.4v-5.6c0-1.33-.02-3.05-1.86-3.05-1.86 0-2.14 1.45-2.14 2.95v5.7H9.4V9.2Z" />
    </svg>
  );
}

function X(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M17.2 3h3.3l-7.2 8.23L21.8 21h-6.63l-5.2-6.79L4.03 21H.72l7.7-8.8L.5 3h6.8l4.7 6.21L17.2 3Zm-1.16 16h1.83L6.05 4.9H4.08L16.04 19Z" />
    </svg>
  );
}

function WhatsApp(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M12.04 2c-5.5 0-9.96 4.46-9.96 9.96 0 1.76.46 3.48 1.34 5L2 22l5.17-1.35a9.9 9.9 0 0 0 4.87 1.26h.01c5.5 0 9.96-4.46 9.96-9.96 0-2.66-1.04-5.16-2.92-7.04A9.9 9.9 0 0 0 12.04 2Zm0 1.8c2.18 0 4.23.85 5.77 2.4a8.1 8.1 0 0 1 2.39 5.77c0 4.5-3.66 8.16-8.16 8.16a8.1 8.1 0 0 1-4.15-1.14l-.3-.18-3.07.8.82-3-.19-.31a8.1 8.1 0 0 1-1.25-4.33c0-4.5 3.66-8.17 8.14-8.17Zm-3.1 4.1c-.16 0-.42.06-.64.3-.22.24-.85.83-.85 2.02 0 1.19.87 2.34.99 2.5.12.16 1.7 2.6 4.14 3.64.58.25 1.03.4 1.38.51.58.19 1.11.16 1.53.1.47-.07 1.44-.59 1.64-1.16.2-.57.2-1.05.14-1.16-.06-.1-.22-.16-.46-.28-.24-.12-1.44-.71-1.66-.79-.22-.08-.39-.12-.55.12-.16.24-.63.79-.77.95-.14.16-.28.18-.52.06-.24-.12-1.03-.38-1.96-1.21-.72-.65-1.21-1.45-1.35-1.69-.14-.24-.02-.37.1-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.32-.75-1.8-.19-.46-.38-.4-.52-.41h-.47Z" />
    </svg>
  );
}

const MARKS: Record<string, (props: SVGProps<SVGSVGElement>) => React.JSX.Element> = {
  instagram: Instagram,
  facebook: Facebook,
  youtube: YouTube,
  linkedin: LinkedIn,
  x: X,
  twitter: X,
  whatsapp: WhatsApp,
};

/**
 * Each network's own colour, as a CSS background for the tile its mark sits on
 * (the mark itself is drawn in white). Instagram's is its gradient.
 */
const COLORS: Record<string, string> = {
  instagram: "radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285aeb 90%)",
  facebook: "#1877f2",
  youtube: "#ff0000",
  linkedin: "#0a66c2",
  x: "#000000",
  twitter: "#000000",
  whatsapp: "#25d366",
};

/** The colour of a network, found by its name; the site's own green when we have none. */
export function socialColor(name: string) {
  return COLORS[name.trim().toLowerCase()] ?? "var(--color-emerald-700)";
}

/** The mark for a network, found by its name; a plain link mark when we have none. */
export function SocialIcon({ name, ...props }: { name: string } & SVGProps<SVGSVGElement>) {
  const Mark = MARKS[name.trim().toLowerCase()];
  return Mark ? <Mark {...props} /> : <LinkIcon {...props} />;
}

export function hasSocialIcon(name: string) {
  return name.trim().toLowerCase() in MARKS;
}
