export type SupportCase = { id: string; customerId: string; customerName: string; requestDate: string; status: string };
export type SupportItem = { id: string; rgaId: string; productId: string; sku: string; name: string; brandId: string;
  quantity: number; unitPrice: number; discountPercent: number; currency: string };
export type SupportMemo = { id: string; rgaId: string; brandId: string; amount: number; currency: string };
export type SupportMemoLine = { memoId: string; rgaLineId: string | null; productId: string | null; amount: number };
export type SupportReplacement = { rgaId: string; productId: string; pieces: number };
export type SupportSource = { cases: SupportCase[]; items: SupportItem[]; memos: SupportMemo[];
  memoLines: SupportMemoLine[]; replacements: SupportReplacement[] };
export type SupportMetrics = { rgas: number; resolved: number; open: number; rgaValue: { currency: string; amount: number }[];
  creditMemos: number; creditAmount: { currency: string; amount: number }[]; replacementPieces: number };
export type SupportRow = { id: string; name: string; metrics: SupportMetrics };
export type SupportSummary = { metrics: SupportMetrics; products: SupportRow[]; customers: SupportRow[] };

type Accumulator = { rgaIds: Set<string>; resolvedIds: Set<string>; openIds: Set<string>; memoIds: Set<string>;
  rgaValue: Map<string, number>; creditAmount: Map<string, number>; replacementPieces: number };
const openStatuses = new Set(["pending_review", "authorized", "awaiting_return", "received", "awaiting_credit_memo"]);
const resolvedStatuses = new Set(["resolved", "closed"]);

function accumulator(): Accumulator { return { rgaIds: new Set(), resolvedIds: new Set(), openIds: new Set(), memoIds: new Set(),
  rgaValue: new Map(), creditAmount: new Map(), replacementPieces: 0 }; }
function addMoney(target: Map<string, number>, currency: string, amount: number) {
  target.set(currency, (target.get(currency) ?? 0) + amount);
}
function addCase(target: Accumulator, claim: SupportCase) {
  target.rgaIds.add(claim.id);
  if (resolvedStatuses.has(claim.status)) target.resolvedIds.add(claim.id);
  if (openStatuses.has(claim.status)) target.openIds.add(claim.id);
}
function amounts(values: Map<string, number>) {
  return [...values].map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}
function finish(target: Accumulator): SupportMetrics {
  return { rgas: target.rgaIds.size, resolved: target.resolvedIds.size, open: target.openIds.size,
    rgaValue: amounts(target.rgaValue), creditMemos: target.memoIds.size,
    creditAmount: amounts(target.creditAmount), replacementPieces: target.replacementPieces };
}

export function summarizeCustomerSupport(source: SupportSource, from: string, to: string, brandId = ""): SupportSummary {
  const linesByRga = new Map<string, SupportItem[]>();
  for (const item of source.items) {
    const group = linesByRga.get(item.rgaId) ?? [];
    group.push(item);
    linesByRga.set(item.rgaId, group);
  }
  const selected = source.cases.filter((claim) => claim.requestDate >= from && claim.requestDate <= to &&
    (openStatuses.has(claim.status) || resolvedStatuses.has(claim.status)) &&
    (!brandId || (linesByRga.get(claim.id) ?? []).some((item) => item.brandId === brandId)));
  const caseById = new Map(selected.map((claim) => [claim.id, claim]));
  const selectedItems = source.items.filter((item) => caseById.has(item.rgaId) && (!brandId || item.brandId === brandId));
  const itemById = new Map(selectedItems.map((item) => [item.id, item]));
  const itemByRgaProduct = new Map(selectedItems.map((item) => [`${item.rgaId}:${item.productId}`, item]));
  const productGroups = new Map<string, { name: string; target: Accumulator }>();
  const customerGroups = new Map<string, { name: string; target: Accumulator }>();
  const total = accumulator();
  function product(item: SupportItem) {
    const group = productGroups.get(item.productId) ?? { name: item.sku, target: accumulator() };
    productGroups.set(item.productId, group);
    return group.target;
  }
  function customer(claim: SupportCase) {
    const group = customerGroups.get(claim.customerId) ?? { name: claim.customerName, target: accumulator() };
    customerGroups.set(claim.customerId, group);
    return group.target;
  }
  for (const claim of selected) {
    addCase(total, claim);
    addCase(customer(claim), claim);
  }
  for (const item of selectedItems) {
    const claim = caseById.get(item.rgaId)!;
    const value = item.quantity * item.unitPrice * (1 - item.discountPercent / 100);
    const sku = product(item);
    addCase(sku, claim);
    addMoney(sku.rgaValue, item.currency, value);
    addMoney(customer(claim).rgaValue, item.currency, value);
    addMoney(total.rgaValue, item.currency, value);
  }
  const memoLinesByMemo = new Map<string, SupportMemoLine[]>();
  for (const line of source.memoLines) {
    const group = memoLinesByMemo.get(line.memoId) ?? [];
    group.push(line);
    memoLinesByMemo.set(line.memoId, group);
  }
  for (const memo of source.memos) {
    const claim = caseById.get(memo.rgaId);
    if (!claim || (brandId && memo.brandId !== brandId)) continue;
    for (const target of [total, customer(claim)]) {
      target.memoIds.add(memo.id);
      addMoney(target.creditAmount, memo.currency, memo.amount);
    }
    for (const line of memoLinesByMemo.get(memo.id) ?? []) {
      const item = itemById.get(line.rgaLineId ?? "") ?? itemByRgaProduct.get(`${memo.rgaId}:${line.productId ?? ""}`);
      if (!item) continue;
      const sku = product(item);
      sku.memoIds.add(memo.id);
      addMoney(sku.creditAmount, memo.currency, line.amount);
    }
  }
  for (const replacement of source.replacements) {
    const claim = caseById.get(replacement.rgaId);
    const item = itemByRgaProduct.get(`${replacement.rgaId}:${replacement.productId}`);
    if (!claim || !item || replacement.pieces <= 0) continue;
    total.replacementPieces += replacement.pieces;
    customer(claim).replacementPieces += replacement.pieces;
    product(item).replacementPieces += replacement.pieces;
  }
  const toRows = (groups: Map<string, { name: string; target: Accumulator }>): SupportRow[] =>
    [...groups].map(([id, group]) => ({ id, name: group.name, metrics: finish(group.target) }))
      .sort((a, b) => b.metrics.rgas - a.metrics.rgas || a.name.localeCompare(b.name));
  return { metrics: finish(total), products: toRows(productGroups), customers: toRows(customerGroups) };
}
