export type StyleSuiteOption = {
  id: string;
  name: string;
  brand_id: string | null;
  is_active: boolean;
};

export type DesignStyleOption = StyleSuiteOption & {
  signature_suite_id: string | null;
};

export function suitesForBrand(
  suites: StyleSuiteOption[],
  brandId: string,
  selectedId = "",
) {
  return suites.filter(
    (suite) => suite.brand_id === brandId && (suite.is_active || suite.id === selectedId),
  );
}

export function designStylesForSuite(
  styles: DesignStyleOption[],
  brandId: string,
  suiteId: string,
  selectedId = "",
) {
  return styles.filter(
    (style) =>
      style.brand_id === brandId &&
      style.signature_suite_id === suiteId &&
      (style.is_active || style.id === selectedId),
  );
}
