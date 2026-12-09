import "server-only";
import type { BestSellersData } from "@/lib/best-sellers-data";

export type BestSellersPdfOptions = { includePieces: boolean; includeAmount: boolean };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

export async function generateBestSellersPdf(data: BestSellersData, from: string, to: string, territory: string, brand: string, sort: "pieces" | "amount", options: BestSellersPdfOptions) {
  const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: data.currency });
  const columnCount = 3 + Number(options.includePieces) + Number(options.includeAmount);
  const rows = data.rows.map((item, index) => `<tr><td>${index + 1}</td><td>${escapeHtml(item.sku)}</td><td>${escapeHtml(item.name)}</td>${options.includePieces ? `<td class="num">${item.pieces.toLocaleString("en-US")}</td>` : ""}${options.includeAmount ? `<td class="num">${data.mixedCurrencies ? "—" : escapeHtml(currency.format(item.amount))}</td>` : ""}</tr>`).join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body { color: #172b3d; font: 12px Arial, sans-serif; margin: 28px; }
    h1 { color: #08766f; font-size: 24px; margin-bottom: 8px; }
    .meta { color: #526276; margin-bottom: 20px; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border-bottom: 1px solid #d5dce2; padding: 9px 7px; text-align: left; }
    th { background: #eef7f5; color: #173d3b; }
    .num { text-align: right; white-space: nowrap; }
    .note { color: #526276; font-size: 10px; margin-top: 18px; }
  </style></head><body><h1>Top 15 Best Sellers</h1><p class="meta">${escapeHtml(from)} through ${escapeHtml(to)} · ${escapeHtml(brand)} · ${escapeHtml(territory)} · Ranked by net ${sort === "amount" && !data.mixedCurrencies ? "sales amount" : "pieces sold"}</p>
  ${data.mixedCurrencies && options.includeAmount ? "<p>Multiple currencies: amounts are hidden and ranking uses pieces.</p>" : ""}
  <table><thead><tr><th>Rank</th><th>SKU</th><th>Product</th>${options.includePieces ? '<th class="num">Net pieces</th>' : ""}${options.includeAmount ? '<th class="num">Net amount</th>' : ""}</tr></thead><tbody>${rows || `<tr><td colspan="${columnCount}">No qualifying sales in this period.</td></tr>`}</tbody></table>
  <p class="note">Issued invoices from regular orders, less posted product credits. Display orders excluded. Returns reduce pieces and amount; other product credits reduce amount only.${data.unlinkedCredits ? " Unlinked credit lines excluded." : ""}</p></body></html>`;
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({
    channel: process.env.ERP_CHROME_EXECUTABLE ? undefined : "chrome",
    executablePath: process.env.ERP_CHROME_EXECUTABLE || undefined,
    headless: true,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    return await page.pdf({ format: "Letter", printBackground: true });
  } finally {
    await browser.close();
  }
}
