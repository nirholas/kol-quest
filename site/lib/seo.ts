import type { Metadata } from "next";

/**
 * Per-page metadata with a self-referencing canonical and matching Open Graph
 * and Twitter tags. Without this, a page that sets only `title` and
 * `description` inherits the home page's Open Graph title and description.
 *
 * `title` is the page-specific part only: the root layout's title template
 * appends " | KolQuest".
 */
export function pageMetadata(opts: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  const { title, description, path } = opts;
  const shareTitle = `${title} | KolQuest`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: "KolQuest",
      title: shareTitle,
      description,
      url: path,
      images: [{ url: "/api/og", width: 1200, height: 630, alt: "KolQuest" }],
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description,
      images: ["/api/og"],
    },
  };
}
