import { notFound } from "next/navigation";
import Home from "../../page";

export const metadata = {
  title: "Pętle przewijania · Folio 2026",
  robots: { index: false, follow: false },
};

export default function LoopLab() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Home />;
}
