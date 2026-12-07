const maxImageSizeMb = 25;
export const productImageMaxBytes = maxImageSizeMb * 1024 * 1024;

const imageFormats = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/gif": [".gif"],
  "image/bmp": [".bmp"],
  "image/tiff": [".tif", ".tiff"],
};

export const productImageAccept = Object.entries(imageFormats)
  .flatMap(([mime, extensions]) => [mime, ...extensions]).join(",");
const formatsLabel = "JPG, PNG, WEBP, GIF, BMP, or TIFF";
export const productImageUploadHelp = `${formatsLabel}. Maximum ${maxImageSizeMb} MB per file.`;

export function productImageFileType(file: File) {
  const extension = file.name.toLowerCase().match(/\.[^.]+$/)?.[0];
  return Object.entries(imageFormats).find(([mime, extensions]) =>
    file.type === mime || ((!file.type || file.type === "application/octet-stream") && extension && extensions.includes(extension))
  )?.[0];
}

export function validateProductImageFile(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.name) return "Choose an image to upload.";
  if (!file.size) return "This image file is empty. Choose a different file.";
  if (!productImageFileType(file)) return `Unsupported image format. Choose ${formatsLabel}.`;
  if (file.size > productImageMaxBytes) return `Image exceeds the ${maxImageSizeMb} MB limit. Choose a smaller file.`;
  return null;
}

export type ProductImageUploadState = { error: string | null };
export type ProductImageUploadAction = (state: ProductImageUploadState, formData: FormData) => Promise<ProductImageUploadState>;
