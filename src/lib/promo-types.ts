export type PromoDiscountType = "percentage" | "fixed";
export type PromoPaymentMethod = "all" | "cash" | "qris" | "transfer" | "debt";

export type PromoListItem = {
  id: number;
  name: string;
  discountType: PromoDiscountType;
  discountValue: number;
  targetProductId: number | null;
  targetProductName: string | null;
  paymentMethod: PromoPaymentMethod;
  code: string | null;
  isActive: boolean;
};

export type PromoProductOption = {
  id: number;
  name: string;
};

export type PromoInput = {
  name: string;
  discountType: PromoDiscountType;
  discountValue: number;
  targetProductId: number | null;
  paymentMethod: PromoPaymentMethod;
  code: string | null;
};
