import assert from "node:assert/strict";
import test from "node:test";
import { primaryFirstStockImages } from "./src/lib/xo-stock-images.ts";

test("places the primary stocking image before the other sorted images", () => {
  const images = [
    { file: "first.jpg", is_default_thumbnail: false },
    { file: "primary.jpg", is_default_thumbnail: true },
    { file: "third.jpg", is_default_thumbnail: false },
    { file: "fourth.jpg", is_default_thumbnail: false },
  ];
  assert.deepEqual(primaryFirstStockImages(images).map((image) => image.file), ["primary.jpg", "first.jpg", "third.jpg", "fourth.jpg"]);
  assert.deepEqual(primaryFirstStockImages([]), []);
});
