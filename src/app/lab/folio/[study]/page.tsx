import { notFound, redirect } from "next/navigation";
import { Study } from "./Study";
import { studyIds } from "./studies";

export const metadata = {
  title: "Folio 2026 · Studio",
  robots: { index: false, follow: false },
};

export default async function FolioLab({ params, searchParams }: PageProps<"/lab/folio/[study]">) {
  if (process.env.NODE_ENV !== "development" && process.env.FOLIO_STUDIES !== "1") notFound();

  const { study } = await params;
  const id = studyIds.find(candidate => candidate === study);
  if (!id) notFound();
  const query = await searchParams;
  if (query.gallery !== "cv") {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (typeof value === "string") next.set(key, value);
    }
    next.set("gallery", "cv");
    redirect(`/lab/folio/${id}?${next}`);
  }
  return <Study id={id} />;
}
