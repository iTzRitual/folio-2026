import { notFound } from "next/navigation";
import { projectsData } from "@/data/content";
import { WorkPreview } from "../WorkPreview";

type WorkPageProps = { params: Promise<{ slug?: string[] }> };

export async function generateMetadata({ params }: WorkPageProps) {
  const { slug = [] } = await params;
  const project = projectsData.find(item => item.slug === slug[0]);
  return {
    title: (project?.title ?? "Featured Projects") + " · Natan Mokrzycki",
    robots: { index: false, follow: false },
  };
}

export function generateStaticParams() {
  return [{ slug: [] }, ...projectsData.map(({ slug }) => ({ slug: [slug] }))];
}

export default async function WorkPage({ params }: WorkPageProps) {
  const { slug = [] } = await params;
  if (slug.length > 1 || (slug.length && !projectsData.some(item => item.slug === slug[0]))) notFound();
  return <WorkPreview initialSlug={slug[0]} />;
}
