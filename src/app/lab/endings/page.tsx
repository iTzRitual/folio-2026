import { notFound } from "next/navigation";
import { Comparison } from "../footer/Comparison";
import { studies } from "./studies";

export default function EndingLab() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Comparison studies={studies.slice(0,3)} />;
}
