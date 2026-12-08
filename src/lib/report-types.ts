export type ReportPaymentMethod = "cash" | "qris" | "transfer" | "debt";

export type ReportFilters = {
  fromDate: string;
  toDate: string;
  paymentMethod: "all" | ReportPaymentMethod;
  search: string;
  page: number;
};

export type DashboardPeriod = "today" | "last7Days" | "thisMonth";

export type ExpirationAlertItem = {
  productId: number;
  productName: string;
  stock: number;
  expiredAt: string;
  daysUntilExpiration: number;
};

export type SalesReportRow = {
  id: number;
  shortCode: string;
  createdAt: string;
  cashierName: string;
  customerName: string | null;
  paymentMethod: ReportPaymentMethod;
  status: "paid" | "unpaid";
  totalAmount: number;
};

export type PaymentMethodSummary = {
  transactionCount: number;
  totalAmount: number;
};

export type PeakHourItem = {
  hour: number;
  label: string;
  transactionCount: number;
  totalAmount: number;
};

export type ProductCapitalRow = {
  productId: number;
  productName: string;
  categoryName: string;
  stock: number;
  costPrice: number;
  assetValue: number;
  expiredAt: string | null;
};

export type StockAlertItem = {
  productId: number;
  productName: string;
  categoryName: string;
  stock: number;
  status: "low" | "out";
  expiredAt: string | null;
};

export type StockSummary = {
  safeCount: number;
  lowCount: number;
  outCount: number;
  alerts: StockAlertItem[];
};

export type ProfitabilityRow = {
  productId: number;
  categoryId: number | null;
  categoryName: string;
  productName: string;
  expiredAt: string | null;
  quantitySold: number;
  revenue: number;
  costOfGoodsSold: number;
  grossProfit: number;
};

export type MonthlyTrendRow = {
  month: number;
  monthLabel: string;
  totalAmount: number;
  transactionCount: number;
};

export type ProductYearlyMatrixRow = {
  productId: number;
  productName: string;
  categoryId: number | null;
  categoryName: string;
  expiredAt: string | null;
  monthlyQuantities: number[]; // panjang 12 (Jan - Des) dalam pcs
  yearlyTotalQty: number;
};

export type ProductChartOption = {
  productId: number;
  productName: string;
  categoryId: number | null;
  categoryName: string;
  expiredAt: string | null;
};

export type DashboardSalesSummary = {
  period: DashboardPeriod;
  transactionCount: number;
  totalRevenue: number;
  netRevenue: number;
  unpaidDebtTotal: number;
  productCount: number;
  paymentMethods: Record<ReportPaymentMethod, PaymentMethodSummary>;
  peakHours: PeakHourItem[];
  capitalValuation: ProductCapitalRow[];
  stockSummary: StockSummary;
  expirationAlerts: ExpirationAlertItem[];
  profitability: ProfitabilityRow[];
  availableYears: number[];
  selectedYear: number;
  productOptions: ProductChartOption[];
  yearlyProductMatrixByYear: Record<string, ProductYearlyMatrixRow[]>;
};

export type SalesReportData = {
  rows: SalesReportRow[];
  hasMore: boolean;
  page: number;
};

export type TransactionReceipt = {
  id: number;
  shortCode: string;
  createdAt: string;
  cashierName: string;
  paymentMethod: ReportPaymentMethod;
  status: "paid" | "unpaid";
  subtotal: number;
  promoDiscount: number;
  promoName: string | null;
  memberName: string | null;
  pointsRedeemed: number;
  pointsEarned: number;
  pointsDiscount: number;
  totalAmount: number;
  cashReceived: number;
  cashChange: number;
  items: Array<{
    id: number;
    productName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
};