import { parseBodyDimensions } from "./product-body-dimensions";
import { isBulbBaseCode } from "./product-bulb-base";
import { isBulbCategory } from "./product-bulb-category";
import { normalizeInchLength } from "./product-hanging-length";
import type { ProductSpecSectionKey } from "./product-spec-workflow";

export type ProductSpecStatus = "Not started" | "In progress" | "Complete";
type SavedValues = Record<string, string>;

function savedYesNo(value: string | undefined): boolean | null {
  const answer = value?.trim().toLowerCase();
  if (["yes", "true", "included", "1"].includes(answer ?? "")) return true;
  if (["no", "false", "not included", "0"].includes(answer ?? "")) return false;
  return null;
}

function specStatus(hasEntries: boolean, meetsRequirements: boolean): ProductSpecStatus {
  if (!hasEntries) return "Not started";
  return meetsRequirements ? "Complete" : "In progress";
}

export function productSpecStatuses({ fields, body, hanging, otherValues }: {
  fields: Record<Exclude<ProductSpecSectionKey, "other">, SavedValues>;
  body: { width: number | null; depth: number | null; height: number | null; unit: string };
  hanging: {
    mountingType?: string | null;
    chainLength?: string | null;
    wireLength?: string | null;
    minHeight: number | null;
    maxHeight: number | null;
    hasOtherDetails: boolean;
  };
  otherValues: string[];
}): Record<ProductSpecSectionKey, ProductSpecStatus> {
  const hasValues = (values: SavedValues) => Object.values(values).some((value) => value.trim());
  const { electrical, led, safety } = fields;
  const { width, depth, height, unit } = body;
  const hasDimensions = width !== null || depth !== null || height !== null || hasValues(fields.dimensions);
  const { dimensions } = parseBodyDimensions({
    width: String(width ?? ""), depth: String(depth ?? ""), height: String(height ?? ""), unit,
  });

  const hasHanging = hasValues(fields.hanging) || hanging.hasOtherDetails || Boolean(
    hanging.mountingType?.trim() || hanging.chainLength?.trim() || hanging.wireLength?.trim()
    || hanging.minHeight !== null || hanging.maxHeight !== null,
  );
  const heights = [hanging.minHeight, hanging.maxHeight];
  const reviewsHeights = ["Chain Hung", "Rod Hung", "Cable Hung"].includes(hanging.mountingType ?? "");
  const validHeights = !reviewsHeights || (
    heights.every((value) => value === null || (Number.isFinite(value) && value >= 0))
    && (hanging.minHeight === null || hanging.maxHeight === null || hanging.minHeight <= hanging.maxHeight)
  );
  const validHanging = validHeights && normalizeInchLength(hanging.wireLength) !== undefined
    && (hanging.mountingType !== "Chain Hung" || normalizeInchLength(hanging.chainLength) !== undefined);
  const bulbBase = electrical.bulb_base?.trim();
  const integratedLed = savedYesNo(led.integrated_led);

  return {
    dimensions: specStatus(hasDimensions, dimensions !== null),
    electrical: specStatus(hasValues(electrical), isBulbCategory(electrical.bulb_category?.trim() ?? "")
      && savedYesNo(electrical.bulbs_included) !== null && (!bulbBase || isBulbBaseCode(bulbBase))),
    hanging: specStatus(hasHanging, validHanging),
    led: specStatus(hasValues(led), integratedLed === false || (integratedLed === true && savedYesNo(led.dimmable) !== null)),
    safety: specStatus(hasValues(safety), savedYesNo(safety.dry_rated) !== null && savedYesNo(safety.damp_rated) !== null),
    packing: specStatus(hasValues(fields.packing), true),
    other: specStatus(otherValues.some((value) => Boolean(value.trim())), true),
  };
}
