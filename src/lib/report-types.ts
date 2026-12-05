export type ReportPaymentMethod = "cash" | "qris" | "transfer" | "debt";

export type ReportFilters = {
  fromDate: string;
  toDate: string;
  paymentMethod: "all" | ReportPaymentMethod;
  search: string;
  page: number;
};

export type SalesReportRow = {
  id: number;
  shortCode: string;
  createdAt: string;
  cashierName: string;
  paymentMethod: ReportPaymentMethod;
  status: "paid" | "unpaid";
  totalAmount: number;
};

export type PaymentMethodSummary = {
  transactionCount: number;
  totalAmount: number;
};

export type SalesReportSummary = {
  transactionCount: number;
  totalRevenue: number;
  paymentMethods: Record<ReportPaymentMethod, PaymentMethodSummary>;
};

export type SalesReportData = {
  rows: SalesReportRow[];
  hasMore: boolean;
  page: number;
  summary: SalesReportSummary | null;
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
