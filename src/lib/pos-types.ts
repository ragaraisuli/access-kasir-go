import type { CheckoutPricing } from "@/lib/checkout-pricing";
import type { PromoDiscountType, PromoPaymentMethod } from "@/lib/promo-types";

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

export type PosMember = {
  id: number;
  name: string;
  phone: string;
  totalPoints: number;
};

export type PosPromo = {
  id: number;
  name: string;
  discountType: PromoDiscountType;
  discountValue: number;
  targetProductId: number | null;
  targetProductName: string | null;
  paymentMethod: PromoPaymentMethod;
  code: string | null;
};

export type PosCategory = {
  id: number;
  name: string;
};

export type CheckoutInput = {
  items: Array<{ productId: number; quantity: number }>;
  idempotencyKey: string;
  paymentMethod: "cash" | "qris" | "transfer" | "debt";
  promoId: number | null;
  promoCode: string;
  memberId: number | null;
  pointsToRedeem: number;
  quotedTotal: number;
  cashReceived: number | null;
  debtCustomerName: string;
  debtCustomerPhone: string;
  debtCustomerNote: string;
};

export type CheckoutReceipt = {
  shortCode: string;
  store: {
    name: string;
    address: string | null;
    phone: string | null;
    logoUrl: string | null;
    publicFeedbackToken: string | null;
  };
  cashierName: string;
  createdAt: string;
  paymentMethod: CheckoutInput["paymentMethod"];
  status: "paid" | "unpaid";
  subtotal: number;
  promoDiscount: number;
  pointsDiscount: number;
  pointsRedeemed: number;
  pointsEarned: number;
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

export type CheckoutPreview = CheckoutPricing & {
  memberName: string | null;
  availablePoints: number;
  productPrices: Array<{ productId: number; sellPrice: number }>;
};

export type CheckoutPreviewResult =
  | { success: true; pricing: CheckoutPreview }
  | { success: false; message: string };

export type CheckoutResult =
  | { success: true; receipt: CheckoutReceipt }
  | { success: false; message: string };
