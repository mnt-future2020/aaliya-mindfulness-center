import Link from "next/link";
import { cacheLife } from "next/cache";
import { getServices, getSite } from "@/lib/api";
import { mapLinkUrl, navigation } from "@/content/site";
import { Parallax } from "@/components/motion/parallax";
import { Reveal } from "@/components/motion/reveal";
import { PhoneIcon, PinIcon } from "@/components/ui/icons";
import { LogoLockup } from "@/components/ui/logo";
import { SocialIcon, socialColor } from "@/components/ui/social-icons";
import { BackToTop } from "./back-to-top";

async function currentYear() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

export async function Footer() {
  const [services, year, site] = await Promise.all([getServices(), currentYear(), getSite()]);

  return (
    <footer className="relative">
      {/* Light half: the logo as supplied, on white, with the site map.
          On a phone it is kept short: the logo beside the tagline, the two lists of links side by
          side, then the address with a button each for calling and for directions. */}
      <div className="bg-mist">
        <div className="shell grid grid-cols-[2fr_3fr] gap-x-6 gap-y-8 py-10 sm:gap-x-10 sm:gap-y-10 sm:py-12 md:grid-cols-12 lg:py-14">
          <Reveal className="col-span-2 flex items-center gap-5 sm:block md:col-span-12 lg:col-span-4">
            <Link href="/" aria-label={`${site.name}, home`} className="inline-block flex-none">
              <LogoLockup width={176} className="max-sm:!w-[6.25rem]" />
            </Link>
            <div className="min-w-0">
              <p className="max-w-xs font-display text-[1.25rem] leading-snug text-emerald-800 sm:mt-6 sm:text-2xl">
                {site.tagline}
              </p>
              {site.footer.description ? (
                <p className="mt-2.5 max-w-xs text-[0.92rem] leading-relaxed text-ink-soft sm:mt-4">{site.footer.description}</p>
              ) : null}
            </div>
          </Reveal>

          <Reveal className="md:col-span-3 lg:col-span-2" delay={0.05}>
            <h2 className="eyebrow text-ink-mute">Explore</h2>
            <ul className="mt-5 space-y-4 sm:mt-6 sm:space-y-3">
              {navigation.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="tap link-line pb-0.5 text-[0.98rem] text-ink-soft hover:text-ink">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal className="md:col-span-5 lg:col-span-3" delay={0.1}>
            <h2 className="eyebrow text-ink-mute">Services</h2>
            <ul className="mt-5 space-y-4 sm:mt-6 sm:space-y-3">
              {services.map((service) => (
                <li key={service.slug}>
                  <Link
                    href={`/#${service.slug}`}
                    className="tap link-line pb-0.5 text-[0.98rem] text-ink-soft hover:text-ink"
                  >
                    {service.title}
                  </Link>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal
            className="col-span-2 border-t border-ink/10 pt-8 sm:col-span-1 sm:border-0 sm:pt-0 md:col-span-4 lg:col-span-3"
            delay={0.15}
          >
            <h2 className="eyebrow text-ink-mute">Visit</h2>
            <address className="mt-5 space-y-4 text-[0.98rem] not-italic leading-relaxed text-ink-soft sm:mt-6">
              <p>
                {site.address.lines.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </p>

              {/* on a phone the two things a visitor does from here are one tap each */}
              <p className="grid grid-cols-2 gap-2.5 sm:hidden">
                <a
                  href={site.phone.href}
                  aria-label={`Call ${site.phone.display}`}
                  className="flex h-11 items-center justify-center gap-2 rounded-full bg-emerald-700 text-[0.9rem] font-medium text-white transition-colors duration-300 active:bg-emerald-800"
                >
                  <PhoneIcon className="size-4" />
                  Call us
                </a>
                <a
                  href={mapLinkUrl(site)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-11 items-center justify-center gap-2 rounded-full border border-emerald-700/35 bg-white/60 text-[0.9rem] font-medium text-emerald-800 transition-colors duration-300 active:bg-white"
                >
                  <PinIcon className="size-4" />
                  Directions
                </a>
              </p>

              <p className="max-sm:hidden">
                <a href={site.phone.href} className="tap link-line pb-0.5 text-ink">
                  {site.phone.display}
                </a>
              </p>
              {site.email ? (
                <p>
                  <a href={`mailto:${site.email}`} className="tap link-line pb-0.5 text-ink">
                    {site.email}
                  </a>
                </p>
              ) : null}
            </address>
            {site.socials.length > 0 ? (
              <ul className="mt-6 flex flex-wrap items-center gap-2.5">
                {site.socials.map((social) => (
                  <li key={social.href}>
                    <a
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={social.label}
                      title={social.label}
                      style={{ background: socialColor(social.label) }}
                      className="grid size-11 place-items-center rounded-full text-white shadow-[0_6px_16px_-8px_rgb(5_58_37/0.55)] transition-transform duration-300 ease-out-expo hover:-translate-y-0.5 hover:scale-[1.06] focus-visible:-translate-y-0.5 focus-visible:scale-[1.06]"
                    >
                      <SocialIcon name={social.label} className="size-[1.15rem]" />
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </Reveal>
        </div>
      </div>

      {/* Dark base: the name, tone on tone, rising out of the edge of the page. */}
      <div className="grain overflow-hidden bg-emerald-950 text-emerald-100">
        <div className="shell flex items-center justify-between gap-6 pt-6 text-[0.82rem] text-emerald-200/70 sm:pt-7">
          <p className="max-w-[12.5rem] leading-relaxed sm:max-w-none">
            © {year} {site.name}. All rights reserved.
          </p>
          <BackToTop />
        </div>
        <Parallax distance={-46} className="pointer-events-none select-none">
          <p
            aria-hidden
            className="-mb-[0.16em] mt-7 text-center font-wordmark text-[25.5vw] font-medium leading-[0.8] tracking-[0.06em] text-emerald-900"
          >
            AALIYA
          </p>
        </Parallax>
      </div>
    </footer>
  );
}
