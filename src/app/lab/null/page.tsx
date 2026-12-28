import { notFound } from "next/navigation";

export const metadata = {
  title: "NULL_ lab · Folio 2026",
  robots: { index: false, follow: false },
};

export default async function NullLab() {
  if (process.env.NODE_ENV === "development") {
    const { Laboratory } = await import("./Laboratory");
    return <Laboratory />;
  }
  return notFound();
}
