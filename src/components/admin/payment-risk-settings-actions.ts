"use server";

import { requireErpPermission } from "@/lib/erp-workspace-access";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import {
  DEFAULT_PAYMENT_RISK_SETTINGS,
  PAYMENT_RISK_SETTING_KEY,
  type PaymentRiskRankKey,
} from "@/lib/payment-risk";

const rankKeys: PaymentRiskRankKey[] = [
  "minimum",
  "medium",
  "high",
  "alarming",
];

export async function savePaymentRiskSettingsAction(formData: FormData) {
  await requireErpPermission("admin.settings");
  const errorUrl = (message: string) =>
    `/?module=admin&admin_tab=customers&error=${encodeURIComponent(message)}#payment-risk-settings`;
  const lookbackMonths = Number(formData.get("lookback_months"));
  const maximums = [
    Number(formData.get("minimum_max_days")),
    Number(formData.get("medium_max_days")),
    Number(formData.get("high_max_days")),
  ];
  const labels = rankKeys.map((key) =>
    String(formData.get(`${key}_label`) ?? "").trim(),
  );

  if (
    !Number.isInteger(lookbackMonths) ||
    lookbackMonths < 1 ||
    lookbackMonths > 120
  ) {
    redirect(errorUrl("Enter a whole-number lookback period from 1 to 120 months."));
  }
  if (labels.some((label) => !label)) {
    redirect(errorUrl("Enter a name for every payment risk rank."));
  }
  if (
    maximums.some((maximum) => !Number.isInteger(maximum) || maximum < 0) ||
    maximums[1] <= maximums[0] ||
    maximums[2] <= maximums[1]
  ) {
    redirect(
      errorUrl(
        "Rank maximum days must be non-negative whole numbers in increasing order.",
      ),
    );
  }

  const settingValue = {
    lookbackMonths,
    ranks: rankKeys.map((key, index) => ({
      key,
      label: labels[index],
      maxDelayDays: index < 3 ? maximums[index] : null,
    })),
  };
  const { error } = await createSupabaseUntypedAdminClient()
    .from("system_setting")
    .upsert(
      {
        category: "customer",
        default_value_json: DEFAULT_PAYMENT_RISK_SETTINGS,
        description:
          "Ranks customer payment risk using average days paid after invoice due dates.",
        setting_key: PAYMENT_RISK_SETTING_KEY,
        setting_label: "Customer Payment Risk",
        setting_value: settingValue,
        validation_json: { type: "object" },
        value_type: "json",
      },
      { onConflict: "setting_key" },
    );
  if (error) redirect(errorUrl(error.message));

  revalidatePath("/");
  redirect("/?module=admin&admin_tab=customers#payment-risk-settings");
}

