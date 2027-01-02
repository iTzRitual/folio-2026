import { headerContent } from "@/data/content";

const timeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: headerContent.timeZone,
  hour12: false,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

const offsetFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: headerContent.timeZone,
  timeZoneName: "shortOffset",
});

export function readClock(now: Date) {
  const offset = offsetFormatter
    .formatToParts(now)
    .find((part) => part.type === "timeZoneName")?.value;

  return `${timeFormatter.format(now)} ${offset?.includes("+2") ? "CEST" : "CET"}`;
}
