import { notFound } from "next/navigation";
import { Edition } from "./Edition";
import { editions } from "./editions";

export const metadata = {
  title: "Folio 2026 · After hours",
  robots: { index: false, follow: false },
};

export default async function AfterHours({ params }: PageProps<"/lab/after/[study]">) {
  if (process.env.NODE_ENV !== "development" && process.env.FOLIO_STUDIES !== "1") notFound();
  const { study } = await params;
  const id = editions.find(edition => edition === study);
  if (!id) notFound();
  return <Edition id={id} />;
}
