export type InspectionRequirement = { status: "required" | "excluded" | "unconfirmed"; reason?: string };
export type InspectionPlan = Record<string, InspectionRequirement>;
export type InspectionSpecFacts = { integratedLed?: boolean; dimmable?: boolean; mountingType?: string };
export type InspectionConfiguredPoint = { id: string; point_name: string; area_name?: string };

const ledPoints = new Set(["driver", "dimming test", "led flicker", "color temperature", "brightness", "power"]);
const chainPoints = new Set(["chain length", "chain strength"]);
const rodPoints = new Set(["rod quantity and length", "rod diameter"]);
const mountingTypes = new Set(["chain hung", "rod hung", "cable hung", "ceiling mounted / hardwired", "wall mounted / hardwired", "flush mounted", "semi-flush mounted"]);

function checkpoint(name: string) {
  return (name.match(/\(([^()]*)\)\s*$/)?.[1] ?? name).trim().toLowerCase();
}

export function inspectionRequirement(name: string, spec: InspectionSpecFacts, areaName?: string): InspectionRequirement {
  const point = checkpoint(name);
  if (areaName ? checkpoint(areaName) === "led inspection" : ledPoints.has(point)) {
    if (spec.integratedLed === false) return { status: "excluded", reason: "SKU specification lists Integrated LED as No." };
    if (spec.integratedLed === undefined) return { status: "unconfirmed", reason: "Integrated LED is unconfirmed in the SKU specification." };
    if (point === "dimming test") {
      if (spec.dimmable === false) return { status: "excluded", reason: "SKU specification lists Dimmable as No." };
      if (spec.dimmable === undefined) return { status: "unconfirmed", reason: "Dimmable is unconfirmed in the SKU specification." };
    }
  }
  const mounting = spec.mountingType?.trim().toLowerCase();
  if (mounting && mountingTypes.has(mounting)) {
    if ((chainPoints.has(point) && mounting !== "chain hung") || (rodPoints.has(point) && mounting !== "rod hung")) {
      return { status: "excluded", reason: `SKU suspension type is ${spec.mountingType}.` };
    }
  }
  return { status: "required" };
}

export function failureNeedsPhoto(round: { checkpoint_name: string; photo_required: boolean }) {
  return round.photo_required || ["carton drop test", "internal packaging secure"].includes(checkpoint(round.checkpoint_name));
}
