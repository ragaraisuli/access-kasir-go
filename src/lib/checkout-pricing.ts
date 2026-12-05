import type { CheckoutInput } from "@/lib/pos-types";
import type { PromoDiscountType, PromoPaymentMethod } from "@/lib/promo-types";

const MAX_INTEGER = 2_147_483_647;

export type CheckoutPricingItem = {
  productId: number;
  sellPrice: number;
  quantity: number;
};

export type CheckoutPricingPromo = {
  id: number;
  name: string;
  discountType: PromoDiscountType;
  discountValue: number;
  targetProductId: number | null;
  paymentMethod: PromoPaymentMethod;
};

export type CheckoutPricingMember = {
  id: number;
  name: string;
  totalPoints: number;
};

export type CheckoutPricingSettings = {
  pointsPerAmount: number;
  pointsEarned: number;
  pointValueRupiah: number;
};

export type CheckoutPricing = {
  subtotal: number;
  promoDiscount: number;
  pointsDiscount: number;
  totalAmount: number;
  pointsRedeemed: number;
  pointsEarned: number;
  promoId: number | null;
  memberId: number | null;
};

export class CheckoutPricingError extends Error {}

function assertIntegerAmount(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_INTEGER) {
    throw new CheckoutPricingError(`${label} melebihi batas nilai Rupiah.`);
  }
}

export function calculateCheckoutPricing({
  items,
  paymentMethod,
  promo,
  member,
  settings,
  pointsToRedeem,
}: {
  items: CheckoutPricingItem[];
  paymentMethod: CheckoutInput["paymentMethod"];
  promo: CheckoutPricingPromo | null;
  member: CheckoutPricingMember | null;
  settings: CheckoutPricingSettings;
  pointsToRedeem: number;
}): CheckoutPricing {
  let subtotal = 0;
  for (const item of items) {
    assertIntegerAmount(item.sellPrice * item.quantity, "Subtotal produk");
    subtotal += item.sellPrice * item.quantity;
    assertIntegerAmount(subtotal, "Subtotal transaksi");
  }

  let promoDiscount = 0;
  if (promo) {
    if (
      promo.paymentMethod !== "all" &&
      promo.paymentMethod !== paymentMethod
    ) {
      throw new CheckoutPricingError(
        "Promo tidak berlaku untuk metode pembayaran yang dipilih."
      );
    }

    const eligibleSubtotal =
      promo.targetProductId === null
        ? subtotal
        : items
            .filter((item) => item.productId === promo.targetProductId)
            .reduce(
              (total, item) => total + item.sellPrice * item.quantity,
              0
            );

    if (eligibleSubtotal === 0) {
      throw new CheckoutPricingError(
        "Produk yang menjadi target promo tidak ada di keranjang."
      );
    }

    if (promo.discountType === "percentage") {
      if (promo.discountValue < 1 || promo.discountValue > 100) {
        throw new CheckoutPricingError("Nilai promo persentase tidak valid.");
      }
      promoDiscount = Math.floor(
        (eligibleSubtotal * promo.discountValue) / 100
      );
    } else {
      if (
        !Number.isSafeInteger(promo.discountValue) ||
        promo.discountValue < 1
      ) {
        throw new CheckoutPricingError("Nilai promo nominal tidak valid.");
      }
      promoDiscount = Math.min(promo.discountValue, eligibleSubtotal);
    }
  }

  if (pointsToRedeem > 0 && paymentMethod === "debt") {
    throw new CheckoutPricingError(
      "Poin tidak dapat digunakan pada transaksi utang."
    );
  }

  if (pointsToRedeem > 0 && !member) {
    throw new CheckoutPricingError(
      "Pilih member terlebih dahulu untuk menukar poin."
    );
  }

  if (member && pointsToRedeem > member.totalPoints) {
    throw new CheckoutPricingError("Saldo poin member tidak mencukupi.");
  }

  if (
    !Number.isSafeInteger(settings.pointsPerAmount) ||
    settings.pointsPerAmount <= 0 ||
    !Number.isSafeInteger(settings.pointsEarned) ||
    settings.pointsEarned <= 0 ||
    !Number.isSafeInteger(settings.pointValueRupiah) ||
    settings.pointValueRupiah <= 0
  ) {
    throw new CheckoutPricingError(
      "Pengaturan poin toko belum valid. Hubungi Owner."
    );
  }

  const remainingAfterPromo = subtotal - promoDiscount;
  const pointsDiscount = pointsToRedeem * settings.pointValueRupiah;
  assertIntegerAmount(pointsDiscount, "Potongan poin");

  if (pointsDiscount > remainingAfterPromo) {
    throw new CheckoutPricingError(
      "Nilai poin yang ditukar tidak boleh melebihi sisa total belanja."
    );
  }

  const totalAmount = remainingAfterPromo - pointsDiscount;
  if (paymentMethod === "debt" && totalAmount <= 0) {
    throw new CheckoutPricingError(
      "Total transaksi utang harus lebih dari Rp0."
    );
  }

  const pointsEarned =
    member && paymentMethod !== "debt"
      ? Math.floor(totalAmount / settings.pointsPerAmount) *
        settings.pointsEarned
      : 0;
  assertIntegerAmount(pointsEarned, "Poin yang didapat");
  if (member) {
    assertIntegerAmount(
      member.totalPoints - pointsToRedeem + pointsEarned,
      "Saldo poin member"
    );
  }

  return {
    subtotal,
    promoDiscount,
    pointsDiscount,
    totalAmount,
    pointsRedeemed: pointsToRedeem,
    pointsEarned,
    promoId: promo?.id ?? null,
    memberId: member?.id ?? null,
  };
}
