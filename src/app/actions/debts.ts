"use server";

import { and, eq, gte, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { debts, debtPayments } from "@/db/schema";
import { queryDebtList, queryDebtPaymentHistory } from "@/lib/debt-data";
import { requireStoreSession } from "@/lib/session";

const MAX_INTEGER = 2_147_483_647;

const debtFiltersSchema = z.object({
  search: z.string().trim().max(100),
  status: z.enum(["all", "unpaid", "paid"]),
  page: z.number().int().min(1).max(10_000),
});

const paymentSchema = z.object({
  debtId: z.number().int().positive(),
  amount: z.number().int().positive().max(MAX_INTEGER),
  paymentMethod: z.enum(["cash", "qris", "transfer"]),
  idempotencyKey: z.uuid(),
});

export type DebtActionResult =
  | { success: true; message: string }
  | { success: false; message: string };

export type DebtListResult =
  | { success: true; data: Awaited<ReturnType<typeof queryDebtList>> }
  | { success: false; message: string };

export type DebtPaymentHistoryResult =
  | {
      success: true;
      payments: NonNullable<
        Awaited<ReturnType<typeof queryDebtPaymentHistory>>
      >;
    }
  | { success: false; message: string };

export async function getDebtList(input: unknown): Promise<DebtListResult> {
  const session = await requireStoreSession();
  const parsed = debtFiltersSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, message: "Filter utang tidak valid." };
  }

  const data = await queryDebtList(session.tenantId, parsed.data);
  return { success: true, data };
}

export async function getDebtPaymentHistory(
  input: unknown
): Promise<DebtPaymentHistoryResult> {
  const session = await requireStoreSession();
  const parsedId = z.number().int().positive().safeParse(input);

  if (!parsedId.success) {
    return { success: false, message: "Catatan utang tidak valid." };
  }

  const payments = await queryDebtPaymentHistory(
    session.tenantId,
    parsedId.data
  );

  if (!payments) {
    return { success: false, message: "Catatan utang tidak ditemukan." };
  }

  return { success: true, payments };
}

type PaymentMutation =
  | "debt-missing"
  | "already-settled"
  | "overpayment"
  | "idempotency-conflict"
  | "updated"
  | "duplicate";

export async function recordDebtPayment(
  input: unknown
): Promise<DebtActionResult> {
  const session = await requireStoreSession();
  const parsed = paymentSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message: "Nominal, metode, atau data pembayaran tidak valid.",
    };
  }

  const data = parsed.data;
  const outcome = await db.transaction(async (tx): Promise<PaymentMutation> => {
    const lockKey = `${session.tenantId}:debt-payment:${data.idempotencyKey}`;
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`
    );

    const [existingPayment] = await tx
      .select({
        debtId: debtPayments.debtId,
        amount: debtPayments.amount,
        paymentMethod: debtPayments.paymentMethod,
      })
      .from(debtPayments)
      .where(
        and(
          eq(debtPayments.tenantId, session.tenantId),
          eq(debtPayments.idempotencyKey, data.idempotencyKey)
        )
      )
      .limit(1);

    if (existingPayment) {
      return existingPayment.debtId === data.debtId &&
        existingPayment.amount === data.amount &&
        existingPayment.paymentMethod === data.paymentMethod
        ? "duplicate"
        : "idempotency-conflict";
    }

    const [debt] = await tx
      .select({
        id: debts.id,
        paidAmount: debts.paidAmount,
        remainingAmount: debts.remainingAmount,
        status: debts.status,
      })
      .from(debts)
      .where(
        and(
          eq(debts.id, data.debtId),
          eq(debts.tenantId, session.tenantId),
          eq(debts.isActive, true)
        )
      )
      .for("update")
      .limit(1);

    if (!debt) {
      return "debt-missing";
    }

    if (debt.status === "paid" || debt.remainingAmount === 0) {
      return "already-settled";
    }

    if (data.amount > debt.remainingAmount) {
      return "overpayment";
    }

    const nextPaidAmount = debt.paidAmount + data.amount;
    const nextRemainingAmount = debt.remainingAmount - data.amount;
    const [updatedDebt] = await tx
      .update(debts)
      .set({
        paidAmount: nextPaidAmount,
        remainingAmount: nextRemainingAmount,
        status: nextRemainingAmount === 0 ? "paid" : "unpaid",
      })
      .where(
        and(
          eq(debts.id, debt.id),
          eq(debts.tenantId, session.tenantId),
          eq(debts.isActive, true),
          eq(debts.status, "unpaid"),
          gte(debts.remainingAmount, data.amount)
        )
      )
      .returning({ id: debts.id });

    if (!updatedDebt) {
      return "overpayment";
    }

    await tx.insert(debtPayments).values({
      tenantId: session.tenantId,
      debtId: debt.id,
      amount: data.amount,
      recordedByName: session.name,
      paymentMethod: data.paymentMethod,
      idempotencyKey: data.idempotencyKey,
    });

    return "updated";
  });

  if (outcome === "debt-missing") {
    return { success: false, message: "Catatan utang tidak ditemukan." };
  }
  if (outcome === "already-settled") {
    return { success: false, message: "Utang ini sudah lunas." };
  }
  if (outcome === "overpayment") {
    return {
      success: false,
      message: "Nominal pembayaran melebihi sisa utang.",
    };
  }
  if (outcome === "idempotency-conflict") {
    return {
      success: false,
      message:
        "Permintaan pembayaran ini sudah digunakan untuk data berbeda. Muat ulang sebelum mencoba lagi.",
    };
  }

  revalidatePath("/debts");
  return {
    success: true,
    message:
      outcome === "duplicate"
        ? "Pembayaran ini sudah tercatat sebelumnya."
        : "Pembayaran berhasil dicatat.",
  };
}

export async function deactivateDebt(
  input: unknown
): Promise<DebtActionResult> {
  const session = await requireStoreSession();
  if (session.role !== "owner") {
    return {
      success: false,
      message: "Hanya Owner yang dapat menghapus catatan utang.",
    };
  }

  const parsedId = z.number().int().positive().safeParse(input);
  if (!parsedId.success) {
    return { success: false, message: "Catatan utang tidak valid." };
  }

  const outcome = await db.transaction(async (tx) => {
    const [debt] = await tx
      .select({ id: debts.id })
      .from(debts)
      .where(
        and(
          eq(debts.id, parsedId.data),
          eq(debts.tenantId, session.tenantId),
          eq(debts.isActive, true)
        )
      )
      .for("update")
      .limit(1);

    if (!debt) {
      return false;
    }

    await tx
      .update(debts)
      .set({ isActive: false })
      .where(
        and(
          eq(debts.id, debt.id),
          eq(debts.tenantId, session.tenantId),
          eq(debts.isActive, true)
        )
      );

    return true;
  });

  if (!outcome) {
    return { success: false, message: "Catatan utang tidak ditemukan." };
  }

  revalidatePath("/debts");
  return {
    success: true,
    message: "Catatan utang disembunyikan. Riwayat pembayaran tetap tersimpan.",
  };
}
