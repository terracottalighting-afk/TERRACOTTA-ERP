"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createContext, useContext, useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import { productDetailHref, productEditHref, type ProductEditReturn } from "@/lib/product-navigation";

const sections = {
  profile: { label: "Profile", module: "edit-product-profile" },
  pricing: { label: "Pricing / Finish", module: "edit-product-pricing-finishes" },
  content: { label: "Product Content", module: "edit-product-description" },
  specs: { label: "Specs", module: "edit-product-specs", options: { spec_section: "dimensions" } },
  packing: { label: "Packing / Boxes", module: "add-product-box" },
  images: { label: "Images", module: "edit-product-images" },
  inventory: { label: "Inventory", module: "edit-product-inventory" },
  parts: { label: "Parts", module: "edit-product-parts", options: { part_action: "add" } },
  documents: { label: "Documents", module: "edit-product-documents" },
  channel: { label: "Channel Data", module: "edit-product-channel-data", options: { channel_section: "catalog" } },
  related: { label: "Related Products", module: "edit-product-related-products" },
  vendors: { label: "Vendors", module: "edit-product-vendors", options: { vendor_action: "add" } },
  done: { label: "Review Product", module: "products" },
} satisfies Record<string, { label: string; module: string; options?: Record<string, string> }>;

export type ProductSetupStep = keyof typeof sections;

const stages: { label: string; steps: ProductSetupStep[]; progress: ProductSetupStep[] }[] = [
  { label: "Profile", steps: ["profile"], progress: ["profile"] },
  { label: "Product Details", steps: ["pricing", "content", "specs", "packing", "images"], progress: ["pricing", "content", "specs", "packing", "images"] },
  { label: "Stock & Parts", steps: ["inventory", "parts"], progress: ["inventory", "parts"] },
  { label: "Sales & Review", steps: ["documents", "channel", "related", "vendors", "done"], progress: ["documents", "channel", "vendors"] },
];

const marketingMaterialsSetup = createContext(false);
const fixtureSetupSteps = new Set<ProductSetupStep>(["pricing", "specs", "packing"]);

export function ProductSetupCategoryProvider({ marketingMaterials, children }: { marketingMaterials: boolean; children: ReactNode }) {
  return <marketingMaterialsSetup.Provider value={marketingMaterials}>{children}</marketingMaterialsSetup.Provider>;
}

const progressEvent = "product-setup-progress";
const emptyProgress = () => "";

function subscribeProgress(callback: () => void) {
  window.addEventListener(progressEvent, callback);
  return () => window.removeEventListener(progressEvent, callback);
}

function readProgress(key: string) {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function sectionHref(step: ProductSetupStep, productId: string, context: ProductEditReturn) {
  if (step === "done") return productDetailHref(productId, context.listState, undefined, context.warehouseReturn);
  const section: { module: string; options?: Record<string, string> } = sections[step];
  return productEditHref(section.module, productId, context, { ...section.options, setup: "product" });
}

export function ProductSetupGuide({ currentStep, productId, returnContext = {} }: {
  currentStep: ProductSetupStep;
  productId?: string;
  returnContext?: ProductEditReturn;
}) {
  const searchParams = useSearchParams();
  const marketingMaterials = useContext(marketingMaterialsSetup);
  const completion = searchParams.get("setup_completed");
  const storageKey = `product-setup:${productId}`;
  const progress = useSyncExternalStore(subscribeProgress, () => productId ? readProgress(storageKey) : "", emptyProgress);

  useLayoutEffect(() => {
    if (!productId || !completion || !Object.hasOwn(sections, completion)) return;
    const previousProgress = readProgress(storageKey);
    const completed = new Set(previousProgress.split(",").filter(Boolean));
    completed.add(completion);
    const nextProgress = [...completed].join(",");
    if (nextProgress === previousProgress) return;
    try {
      sessionStorage.setItem(storageKey, nextProgress);
      window.dispatchEvent(new Event(progressEvent));
    } catch {
      // The current URL still identifies the completed step if storage is unavailable.
    }
  }, [completion, productId, storageKey]);

  const completed = new Set(progress.split(","));
  if (productId && completion) completed.add(completion);
  if (productId) completed.add("profile");
  const visibleStages = marketingMaterials ? stages.map((stage) => ({
    ...stage,
    steps: stage.steps.filter((step) => !fixtureSetupSteps.has(step)),
    progress: stage.progress.filter((step) => !fixtureSetupSteps.has(step)),
  })) : stages;
  const activeStage = visibleStages.find((stage) => stage.steps.includes(currentStep));

  return (
    <section className="product-setup-guide" aria-label="Product Setup">
      <h3>Product Setup</h3>
      <nav aria-label="Product setup stages">
        <ol className="product-setup-stages">
          {visibleStages.map((stage) => {
            const current = stage === activeStage;
            const status = current ? "Current" : !productId ? "Unavailable"
              : stage.progress.every((step) => completed.has(step)) ? "Completed" : "Available";
            const content = <><strong>{stage.label}</strong><small>{status}</small></>;
            return (
              <li key={stage.label} data-status={status.toLowerCase()}>
                {productId && !current ? (
                  <Link href={sectionHref(stage.steps[0], productId, returnContext)}>{content}</Link>
                ) : (
                  <span aria-current={current ? "step" : undefined} aria-disabled={!current || undefined}>{content}</span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      {productId && activeStage && activeStage.steps.length > 1 ? (
        <nav className="product-setup-sections" aria-label={`${activeStage.label} sections`}>
          {activeStage.steps.map((step) => step === currentStep ? (
            <span aria-current="page" key={step}>{sections[step].label}</span>
          ) : (
            <Link href={sectionHref(step, productId, returnContext)} key={step}>{sections[step].label}</Link>
          ))}
        </nav>
      ) : null}
      {productId && !activeStage?.steps.includes("done") ? <Link className="text-action" href={sectionHref("done", productId, returnContext)}>Review Product</Link> : null}
    </section>
  );
}
