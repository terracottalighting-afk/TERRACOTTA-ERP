import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright-core";

const baseUrl = process.env.ERP_TEST_BASE_URL;

test("category deactivation checks dependencies and submits only after confirmation", {
  skip: !baseUrl && "Set ERP_TEST_BASE_URL to a running ERP instance with an active product category",
  timeout: 60_000,
}, async () => {
  const browser = await chromium.launch({ executablePath: process.env.ERP_TEST_BROWSER_PATH });
  try {
    const page = await browser.newPage({ serviceWorkers: "block" });
    const submissions = [];
    // Capture the browser payload while preventing any writes to the ERP.
    await page.route("**/*", async (route) => {
      const request = route.request();
      if (["GET", "HEAD", "OPTIONS"].includes(request.method())) return route.continue();
      submissions.push(request);
      await route.abort();
    });

    const url = new URL("/?module=admin&admin_tab=products", baseUrl);
    const response = await page.goto(url.href, { waitUntil: "load" });
    assert.equal(response?.status(), 200);
    const row = page.getByRole("region", { name: "Product Categories table" }).getByRole("row")
      .filter({ has: page.getByRole("button", { name: "Deactivate", exact: true }) }).first();
    const name = await row.getByRole("cell").nth(1).textContent();
    const id = await row.locator('input[name="configuration_id"]').getAttribute("value");
    assert.ok(name && id);
    const trigger = row.getByRole("button", { name: "Deactivate", exact: true });
    const dialog = page.getByRole("dialog", { name: `Deactivate ${name}?` });

    await trigger.click();
    await dialog.waitFor();
    const message = await dialog.innerText();
    assert.match(message, /Existing products keep their category/);
    assert.match(message, /removed from the standard Product Category choices for new assignments/);
    assert.match(message, /\d+ linked product records?, \d+ subcategor(?:y|ies), and \d+ child categor(?:y|ies)/);
    assert.equal(submissions.length, 0);
    assert.equal(await dialog.getByRole("button", { name: "Cancel" }).evaluate((button) => button === document.activeElement), true);

    await dialog.getByRole("button", { name: "Cancel" }).click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await trigger.evaluate((button) => button === document.activeElement), true);
    await trigger.click();
    await dialog.waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(submissions.length, 0);
    assert.equal(await row.getByText("Active", { exact: true }).count(), 1);

    await trigger.click();
    const [request] = await Promise.all([
      page.waitForRequest((request) => request.method() === "POST" && request.url() === url.href),
      dialog.getByRole("button", { name: "Confirm Deactivation", exact: true }).click(),
    ]);
    await request.response();
    assert.equal(submissions.length, 1);
    const payload = await new Response(request.postDataBuffer(), {
      headers: { "content-type": request.headers()["content-type"] },
    }).formData();
    const fields = [...payload.entries()];
    assert.deepEqual(fields.filter(([key]) => key.endsWith("configuration_type")).map(([, value]) => value), ["category"]);
    assert.deepEqual(fields.filter(([key]) => key.endsWith("configuration_id")).map(([, value]) => value), [id]);
  } finally {
    await browser.close();
  }
});
