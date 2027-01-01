export const arrowOutline = [
  [-.29, -.23], [.183, .243], [-.175, .243], [-.175, .318], [.315, .318],
  [.315, -.172], [.24, -.172], [.24, .187], [-.233, -.287],
] as const;

export function captionSpan(title: number, em: number, height: number, row?: { inset: number; width: number }) {
  return row ? Math.max((row.inset + row.width) / height, title + em) : title;
}
