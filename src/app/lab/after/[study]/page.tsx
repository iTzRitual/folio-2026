import { notFound } from "next/navigation";
import { FrameMeter } from "../FrameMeter";
import { FrameSwitcher } from "@/components/FolioStudies/Frames/Switcher";
import { Edition } from "./Edition";
import { readEdition } from "./editions";

export const metadata = {
  title: "Folio 2026 · After hours",
  robots: { index: false, follow: false },
};

export default async function AfterHours({ params, searchParams }: PageProps<"/lab/after/[study]">) {
  if (process.env.NODE_ENV !== "development" && process.env.FOLIO_STUDIES !== "1") notFound();
  const { study } = await params;
  const query = await searchParams;
  const spec = readEdition(study, query.cut, query.camera);
  if (!spec) notFound();
  const measure = query.measure === "1";
  return (
    <>
      <Edition spec={spec} />
      {spec.frames && query.bare !== "1" && <FrameSwitcher />}
      {measure && <FrameMeter />}
    </>
  );
}
