type BoxDimensions = { box_width?: unknown; box_length?: unknown; box_height?: unknown };

export function box2Dimensions(boxes: BoxDimensions[]): string | null {
  const box = boxes[1];
  if (!box) return null;
  const dimensions = [box.box_width, box.box_length, box.box_height].map((value) => {
    if (value === null || value === undefined || value === "") return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : null;
  });
  return dimensions.some((value) => value === null)
    ? null
    : dimensions.map((value) => `${value}"`).join(" x ");
}
