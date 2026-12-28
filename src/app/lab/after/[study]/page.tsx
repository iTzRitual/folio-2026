import { notFound } from "next/navigation";
import { FrameMeter } from "../FrameMeter";
import { Edition } from "./Edition";
import { readEdition } from "./editions";

export const metadata = {
  title: "Folio 2026 · After hours",
  robots: { index: false, follow: false },
};

export default async function AfterHours({ params, searchParams }: PageProps<"/lab/after/[study]">) {
  if (process.env.NODE_ENV !== "development" && process.env.FOLIO_STUDIES !== "1") notFound();
  const { study } = await params;
  const spec = readEdition(study);
  if (!spec) notFound();
  const measure = (await searchParams).measure === "1";
  return <><Edition spec={spec} />{measure && <FrameMeter />}</>;
}
