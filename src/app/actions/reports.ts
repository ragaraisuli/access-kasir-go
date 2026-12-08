"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  debtPayments,
  debts,
  members,
  pointLedgers,
  products,
  transactionItems,
  transactions,
} from "@/db/schema";
import {
  querySalesReport,
  queryTransactionReceipt,
} from "@/lib/report-data";
import { requireStoreSession } from "@/lib/session";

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

export type DeleteTransactionResult =
  | { success: true; message: string }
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

export async function deleteTransaction(
  input: unknown
): Promise<DeleteTransactionResult> {
  const session = await requireStoreSession();

  if (session.role !== "owner") {
    return {
      success: false,
      message: "Hanya akun Owner yang dapat menghapus riwayat transaksi.",
    };
  }

  const parsedId = z.number().int().positive().safeParse(input);
  if (!parsedId.success) {
    return {
      success: false,
      message: "ID transaksi tidak valid.",
    };
  }

  const result = await db.transaction(async (tx) => {
    const [target] = await tx
      .select({
        id: transactions.id,
        shortCode: transactions.shortCode,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.id, parsedId.data),
          eq(transactions.tenantId, session.tenantId)
        )
      )
      .for("update")
      .limit(1);

    if (!target) {
      return "missing" as const;
    }

    const items = await tx
      .select({
        productId: transactionItems.productId,
        qty: transactionItems.qty,
      })
      .from(transactionItems)
      .where(
        and(
          eq(transactionItems.tenantId, session.tenantId),
          eq(transactionItems.transactionId, target.id)
        )
      );

    for (const item of items) {
      await tx
        .update(products)
        .set({
          stock: sql`${products.stock} + ${item.qty}`,
        })
        .where(
          and(
            eq(products.id, item.productId),
            eq(products.tenantId, session.tenantId)
          )
        );
    }

    const [linkedDebt] = await tx
      .select({ id: debts.id })
      .from(debts)
      .where(
        and(
          eq(debts.tenantId, session.tenantId),
          eq(debts.transactionId, target.id)
        )
      )
      .limit(1);

    if (linkedDebt) {
      await tx
        .delete(debtPayments)
        .where(
          and(
            eq(debtPayments.tenantId, session.tenantId),
            eq(debtPayments.debtId, linkedDebt.id)
          )
        );

      await tx
        .delete(debts)
        .where(
          and(
            eq(debts.tenantId, session.tenantId),
            eq(debts.id, linkedDebt.id)
          )
        );
    }

    const ledgerEntries = await tx
      .select({
        memberId: pointLedgers.memberId,
        pointsDelta: pointLedgers.pointsDelta,
      })
      .from(pointLedgers)
      .where(
        and(
          eq(pointLedgers.tenantId, session.tenantId),
          eq(pointLedgers.transactionId, target.id)
        )
      );

    for (const entry of ledgerEntries) {
      await tx
        .update(members)
        .set({
          totalPoints: sql`GREATEST(0, ${members.totalPoints} - ${entry.pointsDelta})`,
        })
        .where(
          and(
            eq(members.id, entry.memberId),
            eq(members.tenantId, session.tenantId)
          )
        );
    }

    if (ledgerEntries.length > 0) {
      await tx
        .delete(pointLedgers)
        .where(
          and(
            eq(pointLedgers.tenantId, session.tenantId),
            eq(pointLedgers.transactionId, target.id)
          )
        );
    }

    await tx
      .delete(transactions)
      .where(
        and(
          eq(transactions.id, target.id),
          eq(transactions.tenantId, session.tenantId)
        )
      );

    return target.shortCode;
  });

  if (result === "missing") {
    return {
      success: false,
      message: "Transaksi tidak ditemukan atau sudah dihapus.",
    };
  }

  revalidatePath("/reports");
  revalidatePath("/dashboard");
  revalidatePath("/debts");
  revalidatePath("/members");
  revalidatePath("/products");
  revalidatePath("/pos");

  return {
    success: true,
    message: `Riwayat transaksi ${result} berhasil dihapus dan stok/saldo terkait telah disesuaikan.`,
  };
}