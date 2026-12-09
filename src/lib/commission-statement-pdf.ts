import "server-only";

import type { loadCommissionStatement } from "@/lib/commission-statement";
import { commissionStatementStatusLabel, money } from "@/lib/formatters";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}

export async function generateCommissionStatementPdf(data: NonNullable<Awaited<ReturnType<typeof loadCommissionStatement>>>) {
  const { statement, agency, rows, total, isPaid, statementDate, creditAppliedTextByInvoiceId } = data;
  const details = [
    ["Statement Date", statementDate],
    ["Payment Status", isPaid ? "Paid" : "Not paid"],
    ...(isPaid ? [["Payment Date", statement.payment_date]] : []),
    ["Payment Method", isPaid ? statement.payment_type.toUpperCase() : "Not paid"],
    ["Payment Reference", isPaid ? statement.payment_reference ?? "Not set" : "Not paid"],
    ["Commission Total", money(total)],
  ];
  const detailsHtml = details.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("");
  const rowsHtml = rows.map(([invoiceId, row]) => `<tr>
    <td>${escapeHtml(row.invoice?.invoice_number ?? "Invoice not found")}</td>
    <td>${escapeHtml(row.purchaseOrder)}</td>
    <td>${escapeHtml(row.invoice?.customer_name_snapshot ?? "Not set")}</td>
    <td class="number">${money(Number(row.invoice?.total_amount ?? 0))}</td>
    <td>${escapeHtml(creditAppliedTextByInvoiceId.get(invoiceId) ?? "")}</td>
    <td class="number">${money(row.adjustedBase)}</td>
    <td class="number">${[...row.rates].map((rate) => `${rate}%`).join(", ")}</td>
    <td class="number">${money(row.commission)}</td>
  </tr>`).join("");
  const invoiceSection = rows.length ? `<table>
    <colgroup><col style="width:20%"><col style="width:9%"><col style="width:15%"><col style="width:9%"><col style="width:10%"><col style="width:13%"><col style="width:12%"><col style="width:12%"></colgroup>
    <thead><tr><th>Invoice</th><th>PO #</th><th>Customer</th><th>Invoice Amount</th><th>Credit Applied</th><th>Adjusted Commission Base</th><th>Commission Rate</th><th>Commission</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
    <tfoot><tr><th colspan="7">Statement Total</th><td class="number">${money(total)}</td></tr></tfoot>
  </table>` : "<p>No invoices are included in this statement.</p>";

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Commission Statement ${escapeHtml(statement.commission_payment_number)}</title><style>
    @page { size: Letter; margin: 0.55in; }
    body { margin: 0; color: #182932; font: 11px/1.45 Arial, sans-serif; }
    header { padding-bottom: 14px; border-bottom: 2px solid #08766f; }
    h1 { margin: 0; font-size: 25px; color: #08766f; }
    h2 { margin: 18px 0 6px; font-size: 14px; break-after: avoid; }
    .identity { margin: 4px 0 0; font-size: 13px; }
    dl { margin: 0; break-inside: avoid; }
    dl div { display: grid; grid-template-columns: 125px 1fr; padding-block: 3px; }
    dt { color: #4b5d66; }
    dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
    table { border-collapse: collapse; table-layout: fixed; width: 100%; }
    thead { display: table-header-group; }
    tfoot { display: table-row-group; font-weight: 700; background: #eef7f5; }
    tr { break-inside: avoid; }
    th, td { text-align: left; border-bottom: 1px solid #d5dce2; padding: 6px 5px; vertical-align: top; overflow-wrap: anywhere; }
    th { background: #eef7f5; color: #173d3b; overflow-wrap: normal; }
    .number { text-align: right; }
  </style></head><body>
    <header><h1>Commission Statement</h1><p class="identity">${escapeHtml(statement.commission_payment_number)} | ${escapeHtml(agency?.name ?? "Sales Agency")} | ${escapeHtml(commissionStatementStatusLabel(statement.status))}</p></header>
    <h2>Statement Details</h2><dl>${detailsHtml}</dl>
    ${statement.status === "voided" && statement.void_reason ? `<p>Void reason: ${escapeHtml(statement.void_reason)}</p>` : ""}
    <h2>Included Invoices</h2>${invoiceSection}
  </body></html>`;

  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({
    channel: process.env.ERP_CHROME_EXECUTABLE ? undefined : "chrome",
    executablePath: process.env.ERP_CHROME_EXECUTABLE || undefined,
    headless: true,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(html);
    return await page.pdf({ format: "Letter", printBackground: true, preferCSSPageSize: true });
  } finally {
    await browser.close();
  }
}
