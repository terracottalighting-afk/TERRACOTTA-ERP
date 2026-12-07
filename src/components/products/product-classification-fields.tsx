"use client";

import { useId, useState, type ReactNode } from "react";
import { productTaxonomyDisplayLabel } from "@/lib/formatters";
import { isRelatedProductPart } from "@/lib/product-related-products";
import { isMarketingMaterialsCategory } from "@/lib/product-setup-category";
import { useNewProductField } from "./add-product-form-fields";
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
type SubcategoryOption = Option & { product_category_id: string; subcategory_code?: string; is_active?: boolean };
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
  initialSubcategoryName = "",
  initialProductTypeId = "",
  initialProductTypeName = "",
  initialCategoryName = "",
  initialDesignStyleId = "",
  initialSuiteId = "",
  partProfile = false,
  fixtureFields,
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
  initialSubcategoryName?: string;
  initialProductTypeId?: string;
  initialProductTypeName?: string;
  initialCategoryName?: string;
  initialDesignStyleId?: string;
  initialSuiteId?: string;
  partProfile?: boolean;
  fixtureFields?: ReactNode;
  relationshipOptions?: ProductRelationshipOption[];
  suites: StyleSuiteOption[];
}) {
  const [brandId, setBrandId] = useState(initialBrandId);
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [subcategoryId, setSubcategoryId] = useState(initialSubcategoryId);
  const [productTypeId, setProductTypeId] = useState(initialProductTypeId);
  const [suiteId, setSuiteId] = useState(initialSuiteId);
  const [designStyleId, setDesignStyleId] = useState(initialDesignStyleId);
  const helpId = useId();
  const brandField = useNewProductField("brand_id");
  const subcategoryField = useNewProductField("product_subcategory_id", `${helpId}-subcategory`);
  const typeField = useNewProductField("product_type_id", `${helpId}-type`);
  const suiteField = useNewProductField("signature_suite_id");
  const styleField = useNewProductField("design_style_id");
  const visibleSubcategories = subcategories.filter((option) =>
    (partProfile ? isRelatedProductPart({ sku: "", product_subcategory: option }) : option.product_category_id === categoryId) &&
    (option.is_active !== false || (option.id === initialSubcategoryId && option.id === subcategoryId)),
  );
  const visibleProductTypes = productTypes.filter((option) =>
    option.product_subcategory_id === subcategoryId &&
    (option.is_active !== false || (option.id === initialProductTypeId && option.id === productTypeId)),
  );
  const savedSubcategoryUnavailable = Boolean(subcategoryId && !visibleSubcategories.some((option) => option.id === subcategoryId));
  const savedProductTypeUnavailable = Boolean(productTypeId && !visibleProductTypes.some((option) => option.id === productTypeId));
  const subcategoryHelp = !categoryId ? "Select a product category first."
    : !visibleSubcategories.length ? "No subcategories are configured for this category."
    : "Choose the product family within the category, such as Chandelier.";
  const productTypeHelp = partProfile
    ? !subcategoryId ? "Select a Part Category first."
      : !visibleProductTypes.length ? "No product types are configured for this part category."
      : "Choose the replacement part type, such as Shade or Replacement Glass."
    : !categoryId ? "Select a product category and subcategory first."
    : !subcategoryId ? "Select a subcategory first."
    : !visibleProductTypes.length ? "No product types are configured for this subcategory."
    : "Choose a more specific type within the family, such as Linear Chandeliers.";
  const visibleSuites = suitesForBrand(suites, brandId, initialSuiteId);
  const visibleStyles = designStylesForSuite(designStyles, brandId, suiteId, initialDesignStyleId);
  const selectedSubcategory = subcategories.find((subcategory) => subcategory.id === subcategoryId);
  const isPartSubcategory = selectedSubcategory?.name.trim().toLowerCase() === "part";
  const marketingMaterials = !partProfile && isMarketingMaterialsCategory(
    categories.find((category) => category.id === categoryId)?.name ?? (categoryId === initialCategoryId ? initialCategoryName : ""),
  );

  return (
    <>
      <div>
        <label>
          <span>Brand{brandField.inCreateForm ? <span aria-hidden="true"> *</span> : null}</span>
          <select
            {...brandField.props}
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
        {brandField.feedback}
      </div>
      {partProfile ? <input name="product_category_id" type="hidden" value={categoryId} /> : (
      <div className="product-taxonomy-field" data-marketing-materials={marketingMaterials || undefined}>
        <label>
          Product Category
          <select aria-describedby={`${helpId}-category`} name="product_category_id" onChange={(event) => { setCategoryId(event.target.value); setSubcategoryId(""); setProductTypeId(""); }} value={categoryId}>
            <option value="">Not set</option>
            {categoryId && categoryId === initialCategoryId && !categories.some((category) => category.id === initialCategoryId) ? <option value={initialCategoryId}>{productTaxonomyDisplayLabel(initialCategoryName || "Existing category")} (inactive)</option> : null}
            {categories.map((category) => <option key={category.id} value={category.id}>{productTaxonomyDisplayLabel(category.name)}</option>)}
          </select>
        </label>
        <p className="field-help product-profile-field-help" id={`${helpId}-category`}>{marketingMaterials
          ? "Use Marketing Materials for items such as catalogs, brochures, and samples."
          : "Choose a broad group, such as Indoor Fixtures."}</p>
      </div>
      )}
      <div className="product-taxonomy-field">
        <label>
          {partProfile ? "Part Category" : "Subcategory"}
          <select {...subcategoryField.props} disabled={!subcategoryId && ((!partProfile && !categoryId) || !visibleSubcategories.length)} name="product_subcategory_id" onChange={(event) => {
            const next = event.target.value;
            if (partProfile) setCategoryId(visibleSubcategories.find((option) => option.id === next)?.product_category_id ?? initialCategoryId);
            setSubcategoryId(next);
            setProductTypeId("");
          }} value={subcategoryId}>
            <option value="">Not set</option>
            {savedSubcategoryUnavailable ? <option value={subcategoryId}>{productTaxonomyDisplayLabel(initialSubcategoryName || "Existing subcategory")} (saved)</option> : null}
            {visibleSubcategories.map((subcategory) => <option key={subcategory.id} value={subcategory.id}>{productTaxonomyDisplayLabel(subcategory.name)}{subcategory.is_active === false ? " (inactive)" : ""}</option>)}
          </select>
        </label>
        {subcategoryField.feedback}
        <p className="field-help product-profile-field-help" id={`${helpId}-subcategory`}>{partProfile
          ? "Choose a category for replacement parts, such as Fixture Part."
          : marketingMaterials && visibleSubcategories.length
            ? "Choose a group for this material, such as catalogs or promotional materials."
            : subcategoryHelp}</p>
      </div>
      <div className="product-taxonomy-field">
        <label id="product-type">
          Product Type
          <select {...typeField.props} disabled={!productTypeId && (!subcategoryId || !visibleProductTypes.length)} name="product_type_id" onChange={(event) => setProductTypeId(event.target.value)} value={productTypeId}>
            <option value="">Not set</option>
            {savedProductTypeUnavailable ? <option value={productTypeId}>{productTaxonomyDisplayLabel(initialProductTypeName || "Existing product type")} (saved)</option> : null}
            {visibleProductTypes.map((type) => <option key={type.id} value={type.id}>{productTaxonomyDisplayLabel(type.name)}{type.is_active === false ? " (inactive)" : ""}</option>)}
          </select>
        </label>
        {typeField.feedback}
        <p className="field-help product-profile-field-help" id={`${helpId}-type`}>{marketingMaterials && visibleProductTypes.length
          ? "Choose the specific type, such as Catalog Book or Brochure."
          : productTypeHelp}</p>
      </div>
      {!partProfile && !marketingMaterials ? <>
      <div>
        <label>
          Style / Suite
          <select
            {...suiteField.props}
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
        {suiteField.feedback}
      </div>
      <div>
        <label>
          Design Style
          <select
            {...styleField.props}
            disabled={!suiteId}
            name="design_style_id"
            onChange={(event) => setDesignStyleId(event.target.value)}
            value={designStyleId}
          >
            <option value="">Not set</option>
            {visibleStyles.map((style) => <option key={style.id} value={style.id}>{style.name}</option>)}
          </select>
        </label>
        {styleField.feedback}
      </div>
      </> : null}
      {relationshipOptions ? (
        <ProductRelationshipFields
          products={relationshipOptions}
          showRelatedProducts={false}
          showParentProduct={isPartSubcategory}
        />
      ) : null}
      {!marketingMaterials ? fixtureFields : null}
    </>
  );
}
