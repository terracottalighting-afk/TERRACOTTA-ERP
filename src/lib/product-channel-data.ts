export type ProductChannelData = {
  base_item_number: string | null;
  short_description: string | null;
  compatible_items: string | null;
  warranty: string | null;
  prop_65: boolean | null;
  shipping_method: string | null;
  marketing_video_url: string | null;
  customer_service_video_url: string | null;
  spec_sheet_url: string | null;
  keywords: string | null;
  country_of_origin: string | null;
  outdoor: boolean | null;
  sloped_ceiling_compatible: boolean | null;
  glass_description: string | null;
  shade_description: string | null;
  backplate_dimension: string | null;
  max_height_in: number | null;
  min_height_in: number | null;
  interior_placement_description: string | null;
  interior_styles_pairing: string | null;
  best_rooms_to_place: string | null;
  ideal_ceiling_heights: string | null;
};

export const CHANNEL_DATA_SECTIONS = ["catalog", "media", "shipping", "fixture", "placement"] as const;
export type ChannelDataSection = typeof CHANNEL_DATA_SECTIONS[number];

export function isChannelDataSection(value: string): value is ChannelDataSection {
  return CHANNEL_DATA_SECTIONS.some((section) => section === value);
}

export function parseChannelDataSectionFields(section: ChannelDataSection, formData: FormData): { fields: Partial<ProductChannelData>; error: string | null } {
  const textValue = (key: string) => String(formData.get(key) ?? "").trim() || null;
  const booleanValue = (key: string) => formData.get(key) === "yes" ? true : formData.get(key) === "no" ? false : null;
  switch (section) {
    case "catalog":
      return { fields: {
        base_item_number: textValue("base_item_number"),
        short_description: textValue("short_description"),
        keywords: textValue("keywords"),
        compatible_items: textValue("compatible_items")?.split(",").map((sku) => sku.trim()).filter(Boolean).join(", ") || null,
      }, error: null };
    case "media": {
      const fields: Partial<ProductChannelData> = {};
      for (const [key, label] of [
        ["marketing_video_url", "Marketing Video URL"],
        ["customer_service_video_url", "Customer Service Video URL"],
      ] as const) {
        try {
          fields[key] = normalizeOptionalWebUrl(textValue(key));
        } catch {
          return { fields: {}, error: `${label} must be a valid web address.` };
        }
      }
      return { fields, error: null };
    }
    case "shipping":
      return { fields: { shipping_method: textValue("shipping_method"), country_of_origin: textValue("country_of_origin"), warranty: textValue("warranty"), prop_65: booleanValue("prop_65") }, error: null };
    case "fixture": {
      const minText = textValue("min_height_in");
      const maxText = textValue("max_height_in");
      const minHeight = minText === null ? null : Number(minText);
      const maxHeight = maxText === null ? null : Number(maxText);
      if ([minHeight, maxHeight].some((value) => value !== null && (!Number.isFinite(value) || value < 0)) ||
          (minHeight !== null && maxHeight !== null && minHeight > maxHeight)) {
        return { fields: {}, error: "Enter valid heights; minimum cannot exceed maximum." };
      }
      return { fields: {
        outdoor: booleanValue("outdoor"), glass_description: textValue("glass_description"), shade_description: textValue("shade_description"),
        backplate_dimension: textValue("backplate_dimension"), min_height_in: minHeight, max_height_in: maxHeight,
      }, error: null };
    }
    case "placement":
      return { fields: {
        interior_placement_description: textValue("interior_placement_description"), interior_styles_pairing: textValue("interior_styles_pairing"),
        best_rooms_to_place: textValue("best_rooms_to_place"), ideal_ceiling_heights: textValue("ideal_ceiling_heights"),
      }, error: null };
  }
}

export type ChannelDocument = {
  document_type: string;
  display_name: string | null;
  file_id: string;
  original_file_name: string;
  uploaded_at: string;
};

type ChannelImage = {
  image_category: string;
  is_default_thumbnail: boolean;
  original_file_name: string;
};

export function channelImageFileLists(images: ChannelImage[]) {
  const stock = images.filter((image) => image.image_category === "stock");
  const primary = stock.find((image) => image.is_default_thumbnail) ?? stock[0];
  const stockNames = primary
    ? [`${primary.original_file_name} (Primary)`, ...stock.filter((image) => image !== primary).map((image) => image.original_file_name)]
    : [];
  return {
    stock: stockNames,
    detail: images.filter((image) => image.image_category === "detail").map((image) => image.original_file_name),
    lifestyle: images.filter((image) => image.image_category === "lifestyle").map((image) => image.original_file_name),
  };
}

export function channelImageFileNames(images: ChannelImage[]) {
  const { stock, detail, lifestyle } = channelImageFileLists(images);
  return { stock: stock.join(", ") || null, detail: detail.join(", ") || null, lifestyle: lifestyle.join(", ") || null };
}

export function latestSpecSheetDocument<T extends ChannelDocument>(documents: T[]): T | null {
  const sheets = documents.filter((document) => document.document_type === "spec_sheet");
  if (!sheets.length) return null;
  return sheets.reduce((current, document) =>
    document.uploaded_at > current.uploaded_at ||
      (document.uploaded_at === current.uploaded_at && document.display_name && !current.display_name)
      ? document : current,
  );
}

const specSheetPath = "/api/product-spec-sheet/";
const fileIdPattern = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

export function specSheetFileHref(fileId: string) {
  return `${specSheetPath}${fileId}`;
}

export function specSheetFileId(href: string) {
  const id = href.startsWith(specSheetPath) ? href.slice(specSheetPath.length) : "";
  return fileIdPattern.test(id) ? id : null;
}

export type SelectedSpecSheet =
  | { kind: "file"; fileId: string; name: string; href: string; downloadHref: string }
  | { kind: "external"; name: string; href: string };

export type SpecSheetUpdateResult = { sheet: SelectedSpecSheet | null } | { error: string };

export function selectedSpecSheet(documents: ChannelDocument[], storedUrl: string | null | undefined): SelectedSpecSheet | null {
  // A null URL lets older products use their latest uploaded sheet. An empty URL is an explicit removal.
  if (storedUrl === "") return null;
  const fileId = storedUrl ? specSheetFileId(storedUrl) : null;
  if (storedUrl && !fileId) {
    if (storedUrl.startsWith(specSheetPath)) return null;
    try {
      const href = normalizeOptionalWebUrl(storedUrl);
      return href ? { kind: "external", name: "External spec sheet", href } : null;
    } catch {
      return null;
    }
  }
  const file = fileId ? documents.find((item) => item.file_id === fileId && item.document_type === "spec_sheet")
    : latestSpecSheetDocument(documents);
  if (!file || !specSheetFileId(specSheetFileHref(file.file_id))) return null;
  const href = specSheetFileHref(file.file_id);
  return { kind: "file", fileId: file.file_id, name: file.original_file_name, href, downloadHref: `${href}?download=1` };
}

export function latestSpecSheetName(documents: ChannelDocument[]): string | null {
  const latest = latestSpecSheetDocument(documents);
  if (!latest) return null;
  return latest.display_name?.trim() || latest.original_file_name;
}

export function normalizeOptionalWebUrl(value: string | null): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const url = new URL(candidate);
  if (!["http:", "https:"].includes(url.protocol) || !url.hostname.includes(".") || /\s/.test(trimmed)) {
    throw new Error("Enter a valid web address.");
  }
  return url.toString();
}
