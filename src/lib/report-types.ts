export type ReportPaymentMethod = "cash" | "qris" | "transfer" | "debt";

export type ReportFilters = {
  fromDate: string;
  toDate: string;
  paymentMethod: "all" | ReportPaymentMethod;
  search: string;
  page: number;
};

export type DashboardPeriod = "today" | "last7Days" | "thisMonth";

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

export type DashboardSalesSummary = {
  period: DashboardPeriod;
  transactionCount: number;
  totalRevenue: number;
  paymentMethods: Record<ReportPaymentMethod, PaymentMethodSummary>;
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
