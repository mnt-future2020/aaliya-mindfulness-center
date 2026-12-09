import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPost, getPosts, getRelatedPosts, getSite } from "@/lib/api";
import { shareImages } from "@/lib/seo";
import { formatDate } from "@/lib/utils";
import { ArticleBody } from "@/components/blog/article-body";
import { ArticleGallery } from "@/components/blog/article-gallery";
import { CopyLink, ReadingProgress } from "@/components/blog/article-tools";
import { PostCard } from "@/components/blog/post-card";
import { CallToAction } from "@/components/layout/call-to-action";
import { PageTransition } from "@/components/layout/page-transition";
import { IntroHeading } from "@/components/motion/intro-heading";
import { Reveal } from "@/components/motion/reveal";
import { SplitHeading } from "@/components/motion/split-heading";
import { Eyebrow } from "@/components/ui/eyebrow";
import { FramedPicture } from "@/components/ui/framed-picture";
import { ArrowLeft } from "@/components/ui/icons";
import { SampleTag } from "@/components/ui/sample-tag";

/**
 * These pages read the slug from the URL, so they render per address rather
 * than from a shared shell. Links to them prefetch the whole page instead
 * (see `prefetch` on the cards), which keeps navigation immediate and lets
 * the cover image morph across the route change.
 */
export const instant = false;

export async function generateStaticParams() {
  const posts = await getPosts();
  return posts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: PageProps<"/blogs/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) return { title: "Article not found" };

  const title = post.seo?.title ?? post.title;
  const description = post.seo?.description ?? post.excerpt;
  return {
    title,
    description,
    alternates: { canonical: `/blogs/${post.slug}` },
    openGraph: {
      type: "article",
      title,
      description,
      publishedTime: post.date,
      url: `/blogs/${post.slug}`,
      images: shareImages(post.seo?.image ?? post.cover),
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

const delay = (seconds: number) => ({ "--d": `${seconds}s` }) as CSSProperties;

export default async function BlogPostPage({ params }: PageProps<"/blogs/[slug]">) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();

  const [related, site] = await Promise.all([getRelatedPosts(post.slug, 3), getSite()]);

  return (
    <PageTransition>
      <article>
        {/* ---------------------------------------------------------------- header */}
        <header className="relative border-b border-ink/10 bg-paper pb-10 pt-32 lg:pb-14 lg:pt-36">
          <div className="shell grid items-center gap-x-10 gap-y-9 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <Link
                href="/blogs"
                className="intro-fade tap group inline-flex items-center gap-3 text-[0.9rem] font-medium text-ink-soft transition-colors hover:text-emerald-700"
              >
                <ArrowLeft className="size-4 transition-transform duration-500 ease-out-expo group-hover:-translate-x-1.5" />
                All articles
              </Link>

              <p className="eyebrow intro-fade mt-9 flex flex-wrap items-center gap-x-3 gap-y-2 text-emerald-700" style={delay(0.05)}>
                <span aria-hidden className="size-2.5 shape-leaf bg-emerald-600" />
                {post.category}
                <span className="text-ink-mute">{formatDate(post.date)}</span>
                <span className="text-ink-mute">{post.readMinutes} min read</span>
                {post.sample ? <SampleTag label="Sample article" /> : null}
              </p>
              <IntroHeading text={post.title} delay={0.12} stagger={0.045} className="display-lg mt-7 text-ink" />
              <p className="lede intro-fade mt-7 max-w-2xl text-ink-soft" style={delay(0.6)}>
                {post.excerpt}
              </p>
            </div>

            {/* The cover: a small frame beside the title on a wide screen, under it on a narrow one.
                A tall cover (a newspaper cutting, a poster) is shown whole in it, not cut to the frame. */}
            <div className="lg:col-span-4 lg:col-start-9">
              <div className="relative aspect-[4/3] overflow-hidden rounded-[1.75rem] bg-emerald-100 sm:aspect-[16/9] lg:aspect-square lg:rounded-[2.25rem]">
                <FramedPicture
                  image={post.cover}
                  frame={1}
                  sizes="(min-width: 1024px) 30vw, 100vw"
                  transition={`post-${post.slug}`}
                  preload
                />
              </div>
            </div>
          </div>
        </header>

        {/* ---------------------------------------------------------------- body */}
        <div className="shell grid gap-x-12 gap-y-10 pb-16 pt-12 lg:grid-cols-12 lg:pb-24 lg:pt-16">
          <aside className="lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-6 border-b border-ink/12 pb-8 lg:sticky lg:top-32 lg:block lg:border-b-0 lg:pb-0">
              <div>
                <p className="eyebrow text-ink-mute">Written by</p>
                <p className="mt-2.5 font-display text-[1.45rem] leading-tight text-ink">{post.author || site.name}</p>
              </div>
              <div className="lg:mt-8">
                <CopyLink />
              </div>
            </div>
          </aside>

          <ReadingProgress className="prose-amc lg:col-span-7 lg:col-start-5">
            <ArticleBody blocks={post.body} />
            {post.gallery?.length ? <ArticleGallery images={post.gallery} /> : null}

            <div className="!mt-14 rounded-2xl bg-mist p-6 sm:p-8">
              <p className="!text-[0.92rem] !leading-relaxed">
                This article offers general information about mental well-being. It is not a diagnosis or a
                substitute for professional care. If you are struggling, please speak with a qualified mental
                health professional.
              </p>
            </div>
          </ReadingProgress>
        </div>
      </article>

      {/* ---------------------------------------------------------------- related */}
      {related.length > 0 ? (
        <section className="section-y border-t border-ink/10 bg-paper">
          <div className="shell">
            <Reveal>
              <Eyebrow>Keep reading</Eyebrow>
            </Reveal>
            <SplitHeading text={"Related *articles*"} className="display-lg mt-5 text-ink" />
            <div className="mt-12 grid gap-x-10 gap-y-14 md:grid-cols-2 lg:grid-cols-3">
              {related.map((item, index) => (
                <Reveal key={item.slug} delay={index * 0.08}>
                  <PostCard post={item} sizes="(min-width: 1024px) 30vw, (min-width: 768px) 46vw, 94vw" />
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <CallToAction heading={"Reading helps.\n*Talking helps more.*"} />
    </PageTransition>
  );
}
