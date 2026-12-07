"use client";

import { useState } from "react";
import { productCategoryLabel } from "@/lib/formatters";

type Category = { id: string; name: string };
type Subcategory = { id: string; name: string; product_category_id: string; is_active: boolean };

export function ProductCategorySubcategoryFilter({
  categories,
  subcategories,
  initialCategoryId,
  initialSubcategoryId,
}: {
  categories: Category[];
  subcategories: Subcategory[];
  initialCategoryId?: string;
  initialSubcategoryId?: string;
}) {
  const [categoryId, setCategoryId] = useState(initialCategoryId ?? "");
  const [subcategoryId, setSubcategoryId] = useState(initialSubcategoryId ?? "");
  const choices = subcategories.filter((item) => item.is_active && item.product_category_id === categoryId);

  return <>
    <label>
      Category
      <select name="product_category" value={categoryId} onChange={(event) => {
        setCategoryId(event.target.value);
        setSubcategoryId("");
      }}>
        <option value="">All categories</option>
        {categories.map((category) => <option key={category.id} value={category.id}>{productCategoryLabel(category.name)}</option>)}
      </select>
    </label>
    <label>
      Sub-category
      <select name="product_subcategory" value={subcategoryId} disabled={!categoryId} onChange={(event) => setSubcategoryId(event.target.value)}>
        <option value="">{categoryId ? "All sub-categories" : "Select a category first"}</option>
        {choices.map((item) => <option key={item.id} value={item.id}>{productCategoryLabel(item.name)}</option>)}
      </select>
    </label>
  </>;
}
