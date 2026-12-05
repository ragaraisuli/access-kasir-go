export type DebtStatusFilter = "all" | "unpaid" | "paid";
export type DebtPaymentMethod = "cash" | "qris" | "transfer";

export type DebtFilters = {
  search: string;
  status: DebtStatusFilter;
  page: number;
};

export type DebtListItem = {
  id: number;
  transactionId: number;
  transactionCode: string;
  transactionCreatedAt: string;
  cashierName: string;
  customerName: string;
  customerNote: string | null;
  totalDebt: number;
  paidAmount: number;
  remainingAmount: number;
  status: "unpaid" | "paid";
  createdAt: string;
};

export type DebtPaymentHistoryItem = {
  id: number;
  amount: number;
  paymentMethod: DebtPaymentMethod | null;
  recordedByName: string;
  createdAt: string;
};

export type DebtListData = {
  debts: DebtListItem[];
  totalOutstanding: number;
  openDebtCount: number;
  hasMore: boolean;
  page: number;
};
