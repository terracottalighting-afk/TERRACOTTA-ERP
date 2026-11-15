export const PAYMENT_RISK_SETTING_KEY = "customer_payment_risk";

export type PaymentRiskRankKey =
  | "minimum"
  | "medium"
  | "high"
  | "alarming";

export type PaymentRiskRankSetting = {
  key: PaymentRiskRankKey;
  label: string;
  maxDelayDays: number | null;
};

export type PaymentRiskSettings = {
  lookbackMonths: number;
  ranks: PaymentRiskRankSetting[];
};

export type PaymentRiskPaymentHistory = {
  dueDate: string;
  finalPaymentDate: string;
};

export const DEFAULT_PAYMENT_RISK_SETTINGS: PaymentRiskSettings = {
  lookbackMonths: 12,
  ranks: [
    { key: "minimum", label: "Minimum", maxDelayDays: 10 },
    { key: "medium", label: "Medium", maxDelayDays: 30 },
    { key: "high", label: "High", maxDelayDays: 60 },
    { key: "alarming", label: "Alarming", maxDelayDays: null },
  ],
};

const rankKeys: PaymentRiskRankKey[] = [
  "minimum",
  "medium",
  "high",
  "alarming",
];

export function configuredPaymentRiskSettings(
  value: unknown,
): PaymentRiskSettings {
  const candidate =
    value && typeof value === "object"
      ? (value as {
          lookbackMonths?: unknown;
          ranks?: unknown;
        })
      : {};
  const lookbackMonths = Number(candidate.lookbackMonths);
  const candidateRanks = Array.isArray(candidate.ranks)
    ? candidate.ranks
    : [];
  const ranks = rankKeys.map((key, index) => {
    const fallback = DEFAULT_PAYMENT_RISK_SETTINGS.ranks[index];
    const rank = candidateRanks.find(
      (item) =>
        item &&
        typeof item === "object" &&
        (item as { key?: unknown }).key === key,
    ) as { label?: unknown; maxDelayDays?: unknown } | undefined;
    const label = String(rank?.label ?? "").trim() || fallback.label;
    const maxDelayDays = Number(rank?.maxDelayDays);
    return {
      key,
      label,
      maxDelayDays:
        key === "alarming" ||
        !Number.isInteger(maxDelayDays) ||
        maxDelayDays < 0
          ? fallback.maxDelayDays
          : maxDelayDays,
    };
  });
  const finiteMaximums = ranks
    .slice(0, 3)
    .map((rank) => rank.maxDelayDays as number);
  const hasIncreasingMaximums = finiteMaximums.every(
    (maximum, index) => index === 0 || maximum > finiteMaximums[index - 1],
  );

  return {
    lookbackMonths:
      Number.isInteger(lookbackMonths) &&
      lookbackMonths >= 1 &&
      lookbackMonths <= 120
        ? lookbackMonths
        : DEFAULT_PAYMENT_RISK_SETTINGS.lookbackMonths,
    ranks: hasIncreasingMaximums
      ? ranks
      : DEFAULT_PAYMENT_RISK_SETTINGS.ranks.map((rank, index) => ({
          ...rank,
          label: ranks[index].label,
        })),
  };
}

function isoDateDayNumber(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function lookbackStartDate(today: string, months: number) {
  const [year, month, day] = today.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCMonth(date.getUTCMonth() - months);
  return date.toISOString().slice(0, 10);
}

export function paymentRiskSummary(
  history: PaymentRiskPaymentHistory[],
  settings: PaymentRiskSettings,
  today = new Date().toISOString().slice(0, 10),
) {
  const cutoff = lookbackStartDate(today, settings.lookbackMonths);
  const delays = history.flatMap((entry) => {
    if (entry.finalPaymentDate < cutoff || entry.finalPaymentDate > today) {
      return [];
    }
    const dueDay = isoDateDayNumber(entry.dueDate);
    const paidDay = isoDateDayNumber(entry.finalPaymentDate);
    return dueDay === null || paidDay === null
      ? []
      : [Math.max(0, paidDay - dueDay)];
  });

  if (!delays.length) {
    return {
      averageDelayDays: null,
      invoiceCount: 0,
      rank: { key: "not_rated" as const, label: "Not Rated" },
    };
  }

  const averageDelayDays =
    Math.round(
      (delays.reduce((sum, delay) => sum + delay, 0) / delays.length) * 10,
    ) / 10;
  const rank =
    settings.ranks.find(
      (item) =>
        item.maxDelayDays === null || averageDelayDays <= item.maxDelayDays,
    ) ?? settings.ranks[settings.ranks.length - 1];

  return { averageDelayDays, invoiceCount: delays.length, rank };
}

