import { notFound } from "next/navigation";
import Home from "../../../page";
import { Finale } from "../Finale";

export default function EndingPreview() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Finale><Home /></Finale>;
}
