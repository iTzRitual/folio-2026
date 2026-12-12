import { notFound } from "next/navigation";
import Home from "../../../page";
import { Study } from "../Study";

export default function FooterPreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Study><Home /></Study>;
}
