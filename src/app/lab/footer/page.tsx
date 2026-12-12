import { notFound } from "next/navigation";
import { Comparison } from "./Comparison";

export default function FooterLabPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Comparison />;
}
