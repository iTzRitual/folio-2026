export function drawDockLabel(
  context: CanvasRenderingContext2D,
  label: string,
  centerX: number,
  areaWidth: number,
  { fontSize, height, arrowHeight, tooltipY, stroke }: ReturnType<typeof dockLabelMetrics> & { tooltipY: number },
) {
  const paddingX = fontSize * 0.55;
  const arrowWidth = fontSize * 0.58;

  context.save();
  context.font = `400 ${fontSize}px Arial`;
  const width = context.measureText(label).width + paddingX * 2;
  const tooltipX = Math.max(2, Math.min(centerX - width / 2, areaWidth - width - 2));
  const radius = height * 0.2;

  context.fillStyle = "#2d2d2f";
  context.strokeStyle = "#080808";
  context.lineWidth = stroke;
  context.beginPath();
  context.moveTo(centerX - arrowWidth / 2, tooltipY + height - radius / 3);
  context.lineTo(centerX, tooltipY + height + arrowHeight);
  context.lineTo(centerX + arrowWidth / 2, tooltipY + height - radius / 3);
  context.closePath();
  context.fill();
  context.stroke();

  context.beginPath();
  context.roundRect(tooltipX, tooltipY, width, height, radius);
  context.fill();
  context.stroke();

  context.fillStyle = "#f5f5f7";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(label, tooltipX + width / 2, tooltipY + height / 2 + fontSize * 0.03);
  context.restore();
}

export function dockLabelMetrics(fontSize: number) {
  const height = fontSize + 2 * (fontSize * 0.32);
  return { fontSize, height, arrowHeight: fontSize * 0.35, stroke: Math.max(1, height * 0.045) };
}
