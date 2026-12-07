import Link from "next/link";
import { PartEditBreadcrumb, ProductBreadcrumb } from "./product-breadcrumb";
import type { ProductEditReturn, ProductTab } from "@/lib/product-navigation";

export function ProductEditHeader({ product, title, destination, breadcrumb, partHref }: {
  product: { id: string; sku: string; name: string };
  title: string;
  destination?: { href: string; label: string };
  breadcrumb?: { current?: string; section?: ProductTab; listState?: string; warehouseReturn?: string };
  partHref?: string;
}) {
  return (
    <header className="record-hero product-editor-header">
      <div>
        {partHref ? <PartEditBreadcrumb partHref={partHref} sku={product.sku} current={title} />
          : breadcrumb ? <ProductBreadcrumb {...breadcrumb} current={breadcrumb.current ?? title} product={product} /> : null}
        {destination && !partHref ? <Link className="subtle-link" href={destination.href}>Back to {destination.label}</Link> : null}
        <div className="record-title-row"><h2>{title}</h2></div>
        <p>{product.sku} · {product.name}</p>
      </div>
    </header>
  );
}

export function ProductEditReturnFields({ context }: { context: ProductEditReturn }) {
  return (
    <>
      {context.listState ? <input name="product_list" type="hidden" value={context.listState} /> : null}
      {context.tab ? <input name="product_return_tab" type="hidden" value={context.tab} /> : null}
      {context.warehouseReturn ? <input name="warehouse_return" type="hidden" value={context.warehouseReturn} /> : null}
    </>
  );
}
