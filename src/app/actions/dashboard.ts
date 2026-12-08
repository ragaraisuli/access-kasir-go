"use server";

import { z } from "zod";
import { queryDashboardSalesSummary } from "@/lib/report-data";
import type { DashboardSalesSummary } from "@/lib/report-types";
import { requireOwnerSession } from "@/lib/session";

const dashboardPeriodSchema = z.enum(["today", "last7Days", "thisMonth"]);

export type DashboardSummaryResult =
  | {
      success: true;
      data: DashboardSalesSummary;
    }
  | { success: false; message: string };

export async function getDashboardSalesSummary(
  input: unknown
): Promise<DashboardSummaryResult> {
  const session = await requireOwnerSession();
  const parsedPeriod = dashboardPeriodSchema.safeParse(input);
  if (!parsedPeriod.success) {
    return { success: false, message: "Periode ringkasan tidak valid." };
  }

  const data = await queryDashboardSalesSummary(
    session.tenantId,
    parsedPeriod.data
  );
  return { success: true, data };
}