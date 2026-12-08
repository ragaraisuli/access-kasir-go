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
  categories,
  debts,
  members,
  pointLedgers,
  products,
  promos,
  transactionItems,
  transactions,
} from "@/db/schema";
import type {
  DashboardPeriod,
  DashboardSalesSummary,
  MonthlyTrendRow,
  PeakHourItem,
  ProductCapitalRow,
  ProductChartOption,
  ProfitabilityRow,
  ReportFilters,
  ReportPaymentMethod,
  SalesReportData,
  StockAlertItem,
  TransactionReceipt,
} from "@/lib/report-types";

const PAGE_SIZE = 50;

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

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

function getJakartaHourAndMonthYear(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const rawHour = Number(values.hour ?? 0);
  const hour = rawHour === 24 ? 0 : rawHour;
  return {
    year: Number(values.year),
    month: Number(values.month),
    hour,
  };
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

function makeEmptyMonthlyTrend(): MonthlyTrendRow[] {
  return MONTH_LABELS.map((monthLabel, index) => ({
    month: index + 1,
    monthLabel,
    totalAmount: 0,
    transactionCount: 0,
  }));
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
  const currentYear = Number(today.slice(0, 4));
  const fromDate =
    period === "today"
      ? today
      : period === "last7Days"
        ? shiftJakartaDate(today, -6)
        : `${today.slice(0, 7)}-01`;
  const rangeStart = jakartaDateBoundary(fromDate);
  const rangeEnd = jakartaDateBoundary(nextCalendarDate(today));

  const [
    groupedSummary,
    periodTransactions,
    allTenantTransactions,
    periodSoldItems,
    allSoldItems,
    activeProducts,
    openDebts,
  ] = await Promise.all([
    db
      .select({
        paymentMethod: transactions.paymentMethod,
        transactionCount: count(),
        totalAmount: sum(transactions.totalAmount),
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.tenantId, tenantId),
          gte(transactions.createdAt, rangeStart),
          lt(transactions.createdAt, rangeEnd)
        )
      )
      .groupBy(transactions.paymentMethod),
    db
      .select({
        id: transactions.id,
        createdAt: transactions.createdAt,
        subtotal: transactions.subtotal,
        totalAmount: transactions.totalAmount,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.tenantId, tenantId),
          gte(transactions.createdAt, rangeStart),
          lt(transactions.createdAt, rangeEnd)
        )
      ),
    db
      .select({
        id: transactions.id,
        createdAt: transactions.createdAt,
        totalAmount: transactions.totalAmount,
      })
      .from(transactions)
      .where(eq(transactions.tenantId, tenantId)),
    db
      .select({
        productId: transactionItems.productId,
        productName: transactionItems.productName,
        quantity: transactionItems.qty,
        unitPrice: transactionItems.unitPrice,
        costPrice: transactionItems.costPrice,
      })
      .from(transactionItems)
      .innerJoin(
        transactions,
        and(
          eq(transactionItems.transactionId, transactions.id),
          eq(transactions.tenantId, tenantId)
        )
      )
      .where(
        and(
          eq(transactionItems.tenantId, tenantId),
          gte(transactions.createdAt, rangeStart),
          lt(transactions.createdAt, rangeEnd)
        )
      ),
    db
      .select({
        productId: transactionItems.productId,
        productName: transactionItems.productName,
        quantity: transactionItems.qty,
        unitPrice: transactionItems.unitPrice,
        createdAt: transactions.createdAt,
      })
      .from(transactionItems)
      .innerJoin(
        transactions,
        and(
          eq(transactionItems.transactionId, transactions.id),
          eq(transactions.tenantId, tenantId)
        )
      )
      .where(eq(transactionItems.tenantId, tenantId)),
    db
      .select({
        id: products.id,
        name: products.name,
        categoryId: products.categoryId,
        categoryName: categories.name,
        stock: products.stock,
        costPrice: products.costPrice,
      })
      .from(products)
      .leftJoin(
        categories,
        and(
          eq(categories.id, products.categoryId),
          eq(categories.tenantId, tenantId)
        )
      )
      .where(and(eq(products.tenantId, tenantId), eq(products.isActive, true))),
    db
      .select({
        totalDebt: debts.totalDebt,
        paidAmount: debts.paidAmount,
        remainingAmount: debts.remainingAmount,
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

  const paymentMethods = makeEmptyPaymentMethods();
  for (const methodSummary of groupedSummary) {
    const method = methodSummary.paymentMethod as ReportPaymentMethod;
    paymentMethods[method] = {
      transactionCount: safeAggregateNumber(methodSummary.transactionCount),
      totalAmount: safeAggregateNumber(methodSummary.totalAmount),
    };
  }

  const transactionCount = Object.values(paymentMethods).reduce(
    (acc, method) => acc + method.transactionCount,
    0
  );
  const totalRevenue = periodTransactions.reduce(
    (acc, tx) => acc + safeAggregateNumber(tx.subtotal),
    0
  );
  const netRevenue = Object.values(paymentMethods).reduce(
    (acc, method) => acc + method.totalAmount,
    0
  );
  const unpaidDebtTotal = openDebts.reduce((acc, debt) => {
    const remaining =
      safeAggregateNumber(debt.remainingAmount) ||
      Math.max(
        0,
        safeAggregateNumber(debt.totalDebt) - safeAggregateNumber(debt.paidAmount)
      );
    return acc + remaining;
  }, 0);

  const hourBuckets = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, "0")}:00`,
    transactionCount: 0,
    totalAmount: 0,
  }));
  for (const tx of periodTransactions) {
    const { hour } = getJakartaHourAndMonthYear(tx.createdAt);
    hourBuckets[hour].transactionCount += 1;
    hourBuckets[hour].totalAmount += safeAggregateNumber(tx.totalAmount);
  }
  const peakHours: PeakHourItem[] = hourBuckets;

  const productMetaMap = new Map(
    activeProducts.map((product) => [
      product.id,
      {
        categoryId: product.categoryId,
        categoryName: product.categoryName ?? "Tanpa kategori",
        productName: product.name,
      },
    ])
  );

  let safeCount = 0;
  let lowCount = 0;
  let outCount = 0;
  const alerts: StockAlertItem[] = [];
  const capitalValuation: ProductCapitalRow[] = [];

  for (const product of activeProducts) {
    const stock = safeAggregateNumber(product.stock);
    const costPrice = safeAggregateNumber(product.costPrice);
    const categoryName = product.categoryName ?? "Tanpa kategori";

    capitalValuation.push({
      productId: product.id,
      productName: product.name,
      categoryName,
      stock,
      costPrice,
      assetValue: stock * costPrice,
    });

    if (stock === 0) {
      outCount += 1;
      alerts.push({
        productId: product.id,
        productName: product.name,
        categoryName,
        stock,
        status: "out",
      });
    } else if (stock <= 5) {
      lowCount += 1;
      alerts.push({
        productId: product.id,
        productName: product.name,
        categoryName,
        stock,
        status: "low",
      });
    } else {
      safeCount += 1;
    }
  }

  capitalValuation.sort((a, b) => b.assetValue - a.assetValue);
  alerts.sort(
    (a, b) =>
      a.stock - b.stock || a.productName.localeCompare(b.productName, "id-ID")
  );

  const profitMap = new Map<number, ProfitabilityRow>();
  for (const item of periodSoldItems) {
    const quantitySold = safeAggregateNumber(item.quantity);
    const revenue = safeAggregateNumber(item.unitPrice) * quantitySold;
    const costOfGoodsSold = safeAggregateNumber(item.costPrice) * quantitySold;
    const grossProfit = revenue - costOfGoodsSold;
    const meta = productMetaMap.get(item.productId);

    const existing = profitMap.get(item.productId);
    if (existing) {
      existing.quantitySold += quantitySold;
      existing.revenue += revenue;
      existing.costOfGoodsSold += costOfGoodsSold;
      existing.grossProfit += grossProfit;
    } else {
      profitMap.set(item.productId, {
        productId: item.productId,
        categoryId: meta?.categoryId ?? null,
        categoryName: meta?.categoryName ?? "Tanpa kategori",
        productName: meta?.productName ?? item.productName,
        quantitySold,
        revenue,
        costOfGoodsSold,
        grossProfit,
      });
    }
  }
  const profitability = Array.from(profitMap.values()).sort(
    (a, b) => b.grossProfit - a.grossProfit
  );

  const yearsSet = new Set<number>([currentYear]);
  const yearMonthlyMap = new Map<number, MonthlyTrendRow[]>();
  const getYearTrend = (year: number) => {
    yearsSet.add(year);
    let list = yearMonthlyMap.get(year);
    if (!list) {
      list = makeEmptyMonthlyTrend();
      yearMonthlyMap.set(year, list);
    }
    return list;
  };

  for (const tx of allTenantTransactions) {
    const { year, month } = getJakartaHourAndMonthYear(tx.createdAt);
    const trend = getYearTrend(year);
    trend[month - 1].totalAmount += safeAggregateNumber(tx.totalAmount);
    trend[month - 1].transactionCount += 1;
  }

  const productOptionsMap = new Map<number, ProductChartOption>();
  for (const product of activeProducts) {
    productOptionsMap.set(product.id, {
      productId: product.id,
      productName: product.name,
      categoryId: product.categoryId,
      categoryName: product.categoryName ?? "Tanpa kategori",
    });
  }

  const productYearSeriesMap = new Map<string, MonthlyTrendRow[]>();
  const getProductYearSeries = (year: number, productId: number) => {
    const key = `${year}:${productId}`;
    let series = productYearSeriesMap.get(key);
    if (!series) {
      series = makeEmptyMonthlyTrend();
      productYearSeriesMap.set(key, series);
    }
    return series;
  };

  for (const soldItem of allSoldItems) {
    const { year, month } = getJakartaHourAndMonthYear(soldItem.createdAt);
    yearsSet.add(year);
    const quantity = safeAggregateNumber(soldItem.quantity);
    const amount = safeAggregateNumber(soldItem.unitPrice) * quantity;

    if (!productOptionsMap.has(soldItem.productId)) {
      const meta = productMetaMap.get(soldItem.productId);
      productOptionsMap.set(soldItem.productId, {
        productId: soldItem.productId,
        productName: meta?.productName ?? soldItem.productName,
        categoryId: meta?.categoryId ?? null,
        categoryName: meta?.categoryName ?? "Tanpa kategori",
      });
    }

    const series = getProductYearSeries(year, soldItem.productId);
    series[month - 1].totalAmount += amount;
    series[month - 1].transactionCount += quantity;
  }

  const availableYears = Array.from(yearsSet).sort((a, b) => b - a);
  const selectedYear = availableYears.includes(currentYear)
    ? currentYear
    : availableYears[0];
  const monthlyTrend = getYearTrend(selectedYear);

  const productOptions = Array.from(productOptionsMap.values()).sort((a, b) =>
    a.productName.localeCompare(b.productName, "id-ID")
  );
  const productMonthlySeries: Record<string, MonthlyTrendRow[]> = {};
  for (const option of productOptions) {
    productMonthlySeries[String(option.productId)] = getProductYearSeries(
      selectedYear,
      option.productId
    );
  }

  return {
    period,
    transactionCount,
    totalRevenue,
    netRevenue,
    unpaidDebtTotal,
    productCount: activeProducts.length,
    paymentMethods,
    peakHours,
    capitalValuation,
    stockSummary: {
      safeCount,
      lowCount,
      outCount,
      alerts,
    },
    profitability,
    monthlyTrend,
    availableYears,
    selectedYear,
    productOptions,
    productMonthlySeries,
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
