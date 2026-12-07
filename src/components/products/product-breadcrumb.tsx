import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";
import { PRODUCT_DETAIL_TABS, productDetailHref, productListHref, type ProductTab } from "@/lib/product-navigation";

export function PartEditBreadcrumb({ partHref, sku, current }: { partHref: string; sku: string; current: string }) {
  return (
    <ErpBreadcrumb className="part-edit-breadcrumb">
      <li><Link href="/">ERP Dashboard</Link></li>
      <li><span aria-hidden="true">›</span><Link href="/?module=product-parts">Parts List</Link></li>
      <li><span aria-hidden="true">›</span><Link href={partHref}>{sku}</Link></li>
      <li><span aria-hidden="true">›</span><span aria-current="page">{current}</span></li>
    </ErpBreadcrumb>
  );
}

export function ProductBreadcrumb({ product, listState, section, current, warehouseReturn }: {
  product: { id: string; sku: string };
  listState?: string;
  section?: ProductTab;
  current?: string;
  warehouseReturn?: string;
}) {
  const sectionLabel = PRODUCT_DETAIL_TABS.find((item) => item.key === section)?.label;

  return (
    <ErpBreadcrumb>
      <li><Link href="/">ERP Dashboard</Link></li>
      <li><span aria-hidden="true">›</span><Link href={productListHref(listState)}>Products</Link></li>
      <li>
        <span aria-hidden="true">›</span>
        {current ? <Link href={productDetailHref(product.id, listState, warehouseReturn ? section : undefined, warehouseReturn)}>{product.sku}</Link> : <span aria-current="page">{product.sku}</span>}
      </li>
      {sectionLabel ? (
        <li><span aria-hidden="true">›</span><Link href={productDetailHref(product.id, listState, section, warehouseReturn)}>{sectionLabel}</Link></li>
      ) : null}
      {current ? <li><span aria-hidden="true">›</span><span aria-current="page">{current}</span></li> : null}
    </ErpBreadcrumb>
  );
}
