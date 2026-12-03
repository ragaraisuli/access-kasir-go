export type PosProduct = {
  id: number;
  name: string;
  barcode: string | null;
  sku: string | null;
  categoryId: number | null;
  categoryName: string | null;
  sellPrice: number;
  stock: number;
  imageUrl: string | null;
};

export type PosCategory = {
  id: number;
  name: string;
};

export type CheckoutInput = {
  items: Array<{ productId: number; quantity: number }>;
  idempotencyKey: string;
  paymentMethod: "cash" | "qris" | "transfer" | "debt";
  discountAmount: number;
  cashReceived: number | null;
  debtCustomerName: string;
  debtCustomerPhone: string;
  debtCustomerNote: string;
};

export type CheckoutReceipt = {
  shortCode: string;
  cashierName: string;
  createdAt: string;
  paymentMethod: CheckoutInput["paymentMethod"];
  status: "paid" | "unpaid";
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  cashReceived: number;
  cashChange: number;
  debtCustomerName: string | null;
  items: Array<{
    productName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
};

export type CheckoutResult =
  | { success: true; receipt: CheckoutReceipt }
  | { success: false; message: string };
