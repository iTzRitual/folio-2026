import { notFound } from "next/navigation";
import { projectStories } from "@/components/ProjectPost/stories";
import { Demo } from "../Demo";

export const metadata = {
  title: "Folio 2026 · Featured Projects",
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  return [{ slug: [] }, ...projectStories.map(story => ({ slug: [story.slug] }))];
}

export default async function Page({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  if (slug.length > 1 || (slug.length && !projectStories.some(story => story.slug === slug[0]))) notFound();
  return <Demo stories={projectStories} />;
}
