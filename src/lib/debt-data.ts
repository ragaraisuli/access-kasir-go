import "server-only";

import { and, count, desc, eq, ilike, or, sum } from "drizzle-orm";
import { db } from "@/db";
import { debts, debtPayments, transactions } from "@/db/schema";
import type {
  DebtFilters,
  DebtListData,
  DebtPaymentHistoryItem,
} from "@/lib/debt-types";

const PAGE_SIZE = 50;

function safeAggregateNumber(value: number | string | null) {
  const parsed = Number(value ?? 0);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error("Debt aggregate exceeded the supported integer range.");
  }
  return parsed;
}

export async function queryDebtList(
  tenantId: number,
  filters: DebtFilters
): Promise<DebtListData> {
  const conditions = [
    eq(debts.tenantId, tenantId),
    eq(debts.isActive, true),
  ];

  if (filters.status !== "all") {
    conditions.push(eq(debts.status, filters.status));
  }

  if (filters.search) {
    conditions.push(
      or(
        ilike(debts.customerName, `%${filters.search}%`),
        ilike(debts.customerNote, `%${filters.search}%`),
        ilike(transactions.shortCode, `%${filters.search}%`)
      )!
    );
  }

  const where = and(...conditions);
  const offset = (filters.page - 1) * PAGE_SIZE;

  const [rows, summaryRows] = await Promise.all([
    db
      .select({
        id: debts.id,
        transactionId: debts.transactionId,
        transactionCode: transactions.shortCode,
        transactionCreatedAt: transactions.createdAt,
        cashierName: transactions.cashierName,
        customerName: debts.customerName,
        customerNote: debts.customerNote,
        totalDebt: debts.totalDebt,
        paidAmount: debts.paidAmount,
        remainingAmount: debts.remainingAmount,
        status: debts.status,
        createdAt: debts.createdAt,
      })
      .from(debts)
      .innerJoin(
        transactions,
        and(
          eq(debts.tenantId, transactions.tenantId),
          eq(debts.transactionId, transactions.id),
          eq(transactions.paymentMethod, "debt")
        )
      )
      .where(where)
      .orderBy(desc(debts.createdAt), desc(debts.id))
      .limit(PAGE_SIZE + 1)
      .offset(offset),
    db
      .select({
        openDebtCount: count(),
        totalOutstanding: sum(debts.remainingAmount),
      })
      .from(debts)
      .where(
        and(
          eq(debts.tenantId, tenantId),
          eq(debts.isActive, true),
          eq(debts.status, "unpaid")
        )
      ),
  ]);

  const hasMore = rows.length > PAGE_SIZE;
  const [summary] = summaryRows;

  return {
    debts: rows.slice(0, PAGE_SIZE).map((debt) => ({
      ...debt,
      createdAt: debt.createdAt.toISOString(),
      transactionCreatedAt: debt.transactionCreatedAt.toISOString(),
    })),
    totalOutstanding: safeAggregateNumber(summary?.totalOutstanding ?? 0),
    openDebtCount: summary?.openDebtCount ?? 0,
    hasMore,
    page: filters.page,
  };
}

export async function queryDebtPaymentHistory(
  tenantId: number,
  debtId: number
): Promise<DebtPaymentHistoryItem[] | null> {
  const [debt] = await db
    .select({ id: debts.id })
    .from(debts)
    .where(
      and(
        eq(debts.id, debtId),
        eq(debts.tenantId, tenantId),
        eq(debts.isActive, true)
      )
    )
    .limit(1);

  if (!debt) {
    return null;
  }

  const payments = await db
    .select({
      id: debtPayments.id,
      amount: debtPayments.amount,
      paymentMethod: debtPayments.paymentMethod,
      recordedByName: debtPayments.recordedByName,
      createdAt: debtPayments.createdAt,
    })
    .from(debtPayments)
    .where(
      and(
        eq(debtPayments.tenantId, tenantId),
        eq(debtPayments.debtId, debt.id)
      )
    )
    .orderBy(desc(debtPayments.createdAt), desc(debtPayments.id));

  return payments.map((payment) => ({
    ...payment,
    createdAt: payment.createdAt.toISOString(),
  }));
}
