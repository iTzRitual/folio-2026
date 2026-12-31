import { redirect } from "next/navigation";
import { caseStudies } from "@/data/content";
import Home from "../../page";

export function generateStaticParams() {
    return caseStudies.map(({ slug }) => ({ slug }));
}

export default async function ProjectPage({
    params,
}: {
    params: Promise<{ slug: string }>;
}) {
    const { slug } = await params;
    if (slug === "galactic-reborn-litepaper") redirect("/projects/galactic-reborn");
    if (!caseStudies.some((project) => project.slug === slug)) redirect("/");
    return <Home />;
}
