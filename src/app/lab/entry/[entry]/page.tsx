import { notFound, redirect } from "next/navigation";
import { Entry } from "./Entry";
import { entries } from "./entries";

export const metadata = {
  title: "Folio 2026 · Loading",
  robots: { index: false, follow: false },
};

export default async function OpeningLab({ params, searchParams }: PageProps<"/lab/entry/[entry]">) {
  if (process.env.NODE_ENV !== "development" && process.env.FOLIO_STUDIES !== "1") notFound();

  const { entry } = await params;
  const id = entries.find(candidate => candidate === entry);
  if (!id) notFound();
  if ((await searchParams).gallery !== "cv") redirect(`/lab/entry/${id}?gallery=cv`);
  return <Entry id={id} />;
}
