"use client";

import { useState } from "react";
import {
  designStylesForSuite,
  suitesForBrand,
  type DesignStyleOption,
  type StyleSuiteOption,
} from "@/lib/product-design-style";
import {
  ProductRelationshipFields,
  type ProductRelationshipOption,
} from "./product-relationship-fields";

type Option = { id: string; name: string };
type SubcategoryOption = Option & { product_category_id: string; is_active?: boolean };
type ProductTypeOption = Option & { product_subcategory_id: string; is_active?: boolean };

export function ProductClassificationFields({
  brands,
  categories,
  subcategories,
  productTypes,
  designStyles,
  initialBrandId = "",
  initialCategoryId = "",
  initialSubcategoryId = "",
  initialProductTypeId = "",
  initialCategoryName = "",
  initialDesignStyleId = "",
  initialSuiteId = "",
  relationshipOptions,
  suites,
}: {
  brands: Option[];
  categories: Option[];
  subcategories: SubcategoryOption[];
  productTypes: ProductTypeOption[];
  designStyles: DesignStyleOption[];
  initialBrandId?: string;
  initialCategoryId?: string;
  initialSubcategoryId?: string;
  initialProductTypeId?: string;
  initialCategoryName?: string;
  initialDesignStyleId?: string;
  initialSuiteId?: string;
  relationshipOptions?: ProductRelationshipOption[];
  suites: StyleSuiteOption[];
}) {
  const [brandId, setBrandId] = useState(initialBrandId);
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [subcategoryId, setSubcategoryId] = useState(initialSubcategoryId);
  const [productTypeId, setProductTypeId] = useState(initialProductTypeId);
  const [suiteId, setSuiteId] = useState(initialSuiteId);
  const [designStyleId, setDesignStyleId] = useState(initialDesignStyleId);
  const visibleSuites = suitesForBrand(suites, brandId, initialSuiteId);
  const visibleStyles = designStylesForSuite(designStyles, brandId, suiteId, initialDesignStyleId);
  const selectedSubcategory = subcategories.find((subcategory) => subcategory.id === subcategoryId);
  const isPartSubcategory = selectedSubcategory?.name.trim().toLowerCase() === "part";

  return (
    <>
      <label>
        Brand
        <select
          name="brand_id"
          onChange={(event) => {
            setBrandId(event.target.value);
            setSuiteId("");
            setDesignStyleId("");
          }}
          required
          value={brandId}
        >
          <option value="">Select brand</option>
          {brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
        </select>
      </label>
      <label>
        Product Category
        <select name="product_category_id" onChange={(event) => { setCategoryId(event.target.value); setSubcategoryId(""); setProductTypeId(""); }} value={categoryId}>
          <option value="">Not set</option>
          {initialCategoryId && !categories.some((category) => category.id === initialCategoryId) ? <option value={initialCategoryId}>{initialCategoryName || "Existing category"} (inactive)</option> : null}
          {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
      </label>
      <label>
        Subcategory
        <select disabled={!categoryId} name="product_subcategory_id" onChange={(event) => { setSubcategoryId(event.target.value); setProductTypeId(""); }} value={subcategoryId}>
          <option value="">Not set</option>
          {subcategories.filter((subcategory) => (subcategory.product_category_id === categoryId && subcategory.is_active !== false) || subcategory.id === initialSubcategoryId).map((subcategory) => <option key={subcategory.id} value={subcategory.id}>{subcategory.name}{subcategory.is_active === false ? " (inactive)" : ""}</option>)}
        </select>
      </label>
      <label>
        Product Type
        <select disabled={!subcategoryId} name="product_type_id" onChange={(event) => setProductTypeId(event.target.value)} value={productTypeId}>
          <option value="">Not set</option>
          {productTypes.filter((type) => (type.product_subcategory_id === subcategoryId && type.is_active !== false) || type.id === initialProductTypeId).map((type) => <option key={type.id} value={type.id}>{type.name}{type.is_active === false ? " (inactive)" : ""}</option>)}
        </select>
      </label>
      <label>
        Style / Suite
        <select
          disabled={!brandId}
          name="signature_suite_id"
          onChange={(event) => {
            setSuiteId(event.target.value);
            setDesignStyleId("");
          }}
          value={suiteId}
        >
          <option value="">Not set</option>
          {visibleSuites.map((suite) => <option key={suite.id} value={suite.id}>{suite.name}</option>)}
        </select>
      </label>
      <label>
        Design Style
        <select
          disabled={!suiteId}
          name="design_style_id"
          onChange={(event) => setDesignStyleId(event.target.value)}
          value={designStyleId}
        >
          <option value="">Not set</option>
          {visibleStyles.map((style) => <option key={style.id} value={style.id}>{style.name}</option>)}
        </select>
      </label>
      {relationshipOptions ? (
        <ProductRelationshipFields
          products={relationshipOptions}
          showRelatedProducts={false}
          showParentProduct={isPartSubcategory}
        />
      ) : null}
    </>
  );
}
