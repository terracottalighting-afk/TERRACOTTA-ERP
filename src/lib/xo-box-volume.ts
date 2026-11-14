type BoxVolume = { inch_volume?: unknown };

export function totalCubicFeet(boxes: BoxVolume[]): number | null {
  if (!boxes.length) return null;
  let cubicInches = 0;
  for (const box of boxes) {
    if (box.inch_volume === null || box.inch_volume === undefined || box.inch_volume === "") return null;
    const volume = Number(box.inch_volume);
    if (!Number.isFinite(volume) || volume < 0) return null;
    cubicInches += volume;
  }
  return Math.round((cubicInches / 1728) * 1000) / 1000;
}
