import { SAMPLE_SECONDS } from "@/config/studyMeter";

export function frameSample() {
  const intervals: number[] = [];
  let start: number | undefined;
  let previous = 0;
  let low = Infinity;
  let high = 0;

  return (time: number, ratio: number) => {
    if (start === undefined) start = time;
    else if (time > previous) intervals.push(time - previous);
    previous = time;
    low = Math.min(low, ratio);
    high = Math.max(high, ratio);
    const elapsed = time - start;
    if (elapsed < SAMPLE_SECONDS * 1000) return SAMPLE_SECONDS - Math.floor(elapsed / 1000);

    intervals.sort((a, b) => a - b);
    return {
      rate: Math.round(intervals.length * 1000 / elapsed),
      p95: Math.round(intervals[Math.ceil(intervals.length * .95) - 1]),
      low, high,
    };
  };
}
