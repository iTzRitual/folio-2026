import { notFound } from "next/navigation";
import { folio2026 } from "@/components/ProjectPost/stories/folio2026";
import { Demo } from "../Demo";

export const metadata = {
  title: "Folio 2026 · Featured Projects",
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  return [{ slug: [] }, { slug: [folio2026.slug] }];
}

export default async function Page({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  if (slug.length > 1 || slug.length && slug[0] !== folio2026.slug) notFound();
  return <Demo story={folio2026} />;
}
