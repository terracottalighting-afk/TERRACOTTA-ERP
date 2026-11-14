type BoxWeight = { gross_weight?: unknown; weight_unit?: unknown };

export function totalGrossWeightLb(boxes: BoxWeight[]): number | null {
  if (!boxes.length) return null;
  let total = 0;
  for (const box of boxes) {
    if (box.gross_weight === null || box.gross_weight === undefined || box.gross_weight === "") return null;
    const weight = Number(box.gross_weight);
    const unit = String(box.weight_unit ?? "lb");
    if (!Number.isFinite(weight) || weight < 0 || (unit !== "lb" && unit !== "kg")) return null;
    total += unit === "kg" ? weight * 2.2046226218 : weight;
  }
  return Math.round(total * 100) / 100;
}
