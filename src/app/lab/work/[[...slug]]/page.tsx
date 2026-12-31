import { redirect } from "next/navigation";
import { projectsData } from "@/data/content";
import { WorkPreview } from "../WorkPreview";

export const metadata = {
  title: "Featured Projects · Natan Mokrzycki",
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  return [{ slug: [] }, ...projectsData.map(({ slug }) => ({ slug: [slug] }))];
}

export default async function WorkPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  if (slug.length) redirect("/lab/work");
  return <WorkPreview />;
}
