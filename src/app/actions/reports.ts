"use server";

import { z } from "zod";
import { requireStoreSession } from "@/lib/session";
import {
  querySalesReport,
  queryTransactionReceipt,
} from "@/lib/report-data";

const reportFiltersSchema = z.object({
  fromDate: z.iso.date(),
  toDate: z.iso.date(),
  paymentMethod: z.enum(["all", "cash", "qris", "transfer", "debt"]),
  search: z.string().trim().max(80),
  page: z.number().int().min(1).max(10_000),
});

export type SalesReportResult =
  | {
      success: true;
      data: Awaited<ReturnType<typeof querySalesReport>>;
    }
  | { success: false; message: string };

export type TransactionReceiptResult =
  | {
      success: true;
      receipt: NonNullable<
        Awaited<ReturnType<typeof queryTransactionReceipt>>
      >;
    }
  | { success: false; message: string };

export async function getSalesReport(
  input: unknown
): Promise<SalesReportResult> {
  const session = await requireStoreSession();
  const parsed = reportFiltersSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, message: "Filter laporan tidak valid." };
  }

  if (parsed.data.fromDate > parsed.data.toDate) {
    return {
      success: false,
      message: "Tanggal awal tidak boleh melewati tanggal akhir.",
    };
  }

  const data = await querySalesReport(
    session.tenantId,
    session.role,
    parsed.data
  );
  return { success: true, data };
}

export async function getTransactionReceipt(
  input: unknown
): Promise<TransactionReceiptResult> {
  const session = await requireStoreSession();
  const parsedId = z.number().int().positive().safeParse(input);

  if (!parsedId.success) {
    return { success: false, message: "Transaksi tidak valid." };
  }

  const receipt = await queryTransactionReceipt(
    session.tenantId,
    parsedId.data
  );

  if (!receipt) {
    return { success: false, message: "Transaksi tidak ditemukan." };
  }

  return { success: true, receipt };
}
