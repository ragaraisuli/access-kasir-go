import "server-only";

import {
  and,
  count,
  desc,
  eq,
  gte,
  ilike,
  lt,
  or,
  sum,
} from "drizzle-orm";
import { db } from "@/db";
import {
  debts,
  members,
  pointLedgers,
  promos,
  transactionItems,
  transactions,
} from "@/db/schema";
import type {
  DashboardPeriod,
  DashboardSalesSummary,
  ReportFilters,
  ReportPaymentMethod,
  SalesReportData,
  TransactionReceipt,
} from "@/lib/report-types";

const PAGE_SIZE = 50;

function nextCalendarDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1))
    .toISOString()
    .slice(0, 10);
}

function jakartaDateBoundary(date: string) {
  return new Date(`${date}T00:00:00+07:00`);
}

function getJakartaDate(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function getDefaultReportFilters(): ReportFilters {
  const today = getJakartaDate(new Date());
  return {
    fromDate: `${today.slice(0, 7)}-01`,
    toDate: today,
    paymentMethod: "all",
    search: "",
    page: 1,
  };
}

function getReportWhere(tenantId: number, filters: ReportFilters) {
  const conditions = [
    eq(transactions.tenantId, tenantId),
    gte(transactions.createdAt, jakartaDateBoundary(filters.fromDate)),
    lt(transactions.createdAt, jakartaDateBoundary(nextCalendarDate(filters.toDate))),
  ];

  if (filters.paymentMethod !== "all") {
    conditions.push(
      eq(transactions.paymentMethod, filters.paymentMethod)
    );
  }

  if (filters.search) {
    conditions.push(
      or(
        ilike(transactions.shortCode, `%${filters.search}%`),
        ilike(debts.customerName, `%${filters.search}%`),
        ilike(debts.customerNote, `%${filters.search}%`),
        ilike(members.name, `%${filters.search}%`),
        ilike(members.phone, `%${filters.search}%`)
      )!
    );
  }

  return and(...conditions);
}

function safeAggregateNumber(value: number | string | null) {
  const parsed = Number(value ?? 0);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error("Sales report aggregate exceeded the supported integer range.");
  }
  return parsed;
}

function makeEmptyPaymentMethods() {
  return {
    cash: { transactionCount: 0, totalAmount: 0 },
    qris: { transactionCount: 0, totalAmount: 0 },
    transfer: { transactionCount: 0, totalAmount: 0 },
    debt: { transactionCount: 0, totalAmount: 0 },
  };
}

export async function querySalesReport(
  tenantId: number,
  filters: ReportFilters
): Promise<SalesReportData> {
  const where = getReportWhere(tenantId, filters);
  const offset = (filters.page - 1) * PAGE_SIZE;

  const resultRows = await db
    .select({
      id: transactions.id,
      shortCode: transactions.shortCode,
      createdAt: transactions.createdAt,
      cashierName: transactions.cashierName,
      debtCustomerName: debts.customerName,
      memberName: members.name,
      paymentMethod: transactions.paymentMethod,
      status: transactions.status,
      totalAmount: transactions.totalAmount,
    })
    .from(transactions)
    .leftJoin(
      debts,
      and(
        eq(debts.tenantId, transactions.tenantId),
        eq(debts.transactionId, transactions.id)
      )
    )
    .leftJoin(
      members,
      and(
        eq(members.tenantId, transactions.tenantId),
        eq(members.id, transactions.memberId)
      )
    )
    .where(where)
    .orderBy(desc(transactions.createdAt), desc(transactions.id))
    .limit(PAGE_SIZE + 1)
    .offset(offset);

  const hasMore = resultRows.length > PAGE_SIZE;
  const rows = resultRows.slice(0, PAGE_SIZE).map((transaction) => {
    const {
      createdAt,
      debtCustomerName,
      memberName,
      ...row
    } = transaction;
    return {
      ...row,
      customerName: debtCustomerName ?? memberName,
      createdAt: createdAt.toISOString(),
    };
  });

  return { rows, hasMore, page: filters.page };
}

export async function queryDashboardSalesSummary(
  tenantId: number,
  period: DashboardPeriod
): Promise<DashboardSalesSummary> {
  const today = getJakartaDate(new Date());
  const fromDate =
    period === "today"
      ? today
      : period === "last7Days"
        ? shiftJakartaDate(today, -6)
        : `${today.slice(0, 7)}-01`;
  const groupedSummary = await db
    .select({
      paymentMethod: transactions.paymentMethod,
      transactionCount: count(),
      totalAmount: sum(transactions.totalAmount),
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.tenantId, tenantId),
        gte(transactions.createdAt, jakartaDateBoundary(fromDate)),
        lt(
          transactions.createdAt,
          jakartaDateBoundary(nextCalendarDate(today))
        )
      )
    )
    .groupBy(transactions.paymentMethod);
  const paymentMethods = makeEmptyPaymentMethods();

  for (const methodSummary of groupedSummary) {
    const method = methodSummary.paymentMethod as ReportPaymentMethod;
    paymentMethods[method] = {
      transactionCount: safeAggregateNumber(methodSummary.transactionCount),
      totalAmount: safeAggregateNumber(methodSummary.totalAmount),
    };
  }

  return {
    period,
    transactionCount: Object.values(paymentMethods).reduce(
      (total, method) => total + method.transactionCount,
      0
    ),
    totalRevenue: Object.values(paymentMethods).reduce(
      (total, method) => total + method.totalAmount,
      0
    ),
    paymentMethods,
  };
}

function shiftJakartaDate(date: string, days: number) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

export async function queryTransactionReceipt(
  tenantId: number,
  transactionId: number
): Promise<TransactionReceipt | null> {
  const [transaction] = await db
    .select({
      id: transactions.id,
      shortCode: transactions.shortCode,
      createdAt: transactions.createdAt,
      cashierName: transactions.cashierName,
      paymentMethod: transactions.paymentMethod,
      status: transactions.status,
      subtotal: transactions.subtotal,
      promoDiscount: transactions.promoDiscount,
      promoName: promos.name,
      memberName: members.name,
      pointsRedeemed: transactions.pointsRedeemed,
      pointsDiscount: transactions.pointsDiscount,
      totalAmount: transactions.totalAmount,
      cashReceived: transactions.cashReceived,
      cashChange: transactions.cashChange,
    })
    .from(transactions)
    .leftJoin(
      promos,
      and(
        eq(promos.tenantId, transactions.tenantId),
        eq(promos.id, transactions.promoId)
      )
    )
    .leftJoin(
      members,
      and(
        eq(members.tenantId, transactions.tenantId),
        eq(members.id, transactions.memberId)
      )
    )
    .where(
      and(
        eq(transactions.id, transactionId),
        eq(transactions.tenantId, tenantId)
      )
    )
    .limit(1);

  if (!transaction) {
    return null;
  }

  const [items, pointEntries] = await Promise.all([
    db
    .select({
      id: transactionItems.id,
      productName: transactionItems.productName,
      quantity: transactionItems.qty,
      unitPrice: transactionItems.unitPrice,
    })
    .from(transactionItems)
    .where(
      and(
        eq(transactionItems.tenantId, tenantId),
        eq(transactionItems.transactionId, transaction.id)
      )
    )
    .orderBy(transactionItems.id),
    db
      .select({ pointsDelta: pointLedgers.pointsDelta })
      .from(pointLedgers)
      .where(
        and(
          eq(pointLedgers.tenantId, tenantId),
          eq(pointLedgers.transactionId, transaction.id)
        )
      ),
  ]);
  const pointsEarned = pointEntries.reduce(
    (total, entry) =>
      entry.pointsDelta > 0 ? total + entry.pointsDelta : total,
    0
  );
  if (!Number.isSafeInteger(pointsEarned)) {
    throw new Error("Transaction point total exceeded the supported integer range.");
  }

  return {
    ...transaction,
    pointsEarned,
    createdAt: transaction.createdAt.toISOString(),
    items: items.map((item) => ({
      ...item,
      lineTotal: item.unitPrice * item.quantity,
    })),
  };
}
