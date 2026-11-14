import { z } from "zod";

const rodSchema = z.object({
  length_in: z.number().positive(),
  quantity: z.number().int().positive(),
  diameter_in: z.number().positive().optional(),
});

export type HangingRod = z.infer<typeof rodSchema>;

export function parseHangingRods(value: unknown): HangingRod[] {
  const result = z.array(rodSchema).safeParse(value);
  return result.success ? result.data : [];
}

export function hangingRodLabel(rods: HangingRod[]): string | null {
  return rods.length
    ? rods.map((rod, index) => `Rod ${index + 1}: ${rod.length_in} in x ${rod.quantity}`).join("; ")
    : null;
}

export function hangingRodDiameterLabel(rods: HangingRod[]): string | null {
  return rods.some((rod) => rod.diameter_in !== undefined)
    ? rods.map((rod, index) => `Rod ${index + 1}: ${rod.diameter_in === undefined ? "Not set" : `${rod.diameter_in} in`}`).join("; ")
    : null;
}

export function sharedRodDiameter(rods: HangingRod[]): number | null {
  if (!rods.length || rods.some((rod) => rod.diameter_in === undefined)) return null;
  const diameter = rods[0].diameter_in;
  return rods.every((rod) => rod.diameter_in === diameter) ? diameter ?? null : null;
}
