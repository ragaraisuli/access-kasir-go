import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculateCheckoutPricing } from "./checkout-pricing";

const settings = {
  pointsPerAmount: 5_000,
  pointsEarned: 1,
  pointValueRupiah: 100,
};

describe("calculateCheckoutPricing", () => {
  it("stacks an eligible promo and point redemption before earning new points", () => {
    const pricing = calculateCheckoutPricing({
      items: [{ productId: 7, sellPrice: 10_000, quantity: 2 }],
      paymentMethod: "cash",
      promo: {
        id: 3,
        name: "Diskon",
        discountType: "percentage",
        discountValue: 15,
        targetProductId: null,
        paymentMethod: "all",
      },
      member: { id: 2, name: "Member", totalPoints: 20 },
      settings,
      pointsToRedeem: 10,
    });

    assert.equal(pricing.subtotal, 20_000);
    assert.equal(pricing.promoDiscount, 3_000);
    assert.equal(pricing.pointsDiscount, 1_000);
    assert.equal(pricing.totalAmount, 16_000);
    assert.equal(pricing.pointsEarned, 3);
  });

  it("rejects point redemption for debt and awards no points on debt", () => {
    assert.throws(
      () =>
        calculateCheckoutPricing({
          items: [{ productId: 7, sellPrice: 10_000, quantity: 1 }],
          paymentMethod: "debt",
          promo: null,
          member: { id: 2, name: "Member", totalPoints: 20 },
          settings,
          pointsToRedeem: 1,
        }),
      /Poin tidak dapat digunakan pada transaksi utang/
    );

    const pricing = calculateCheckoutPricing({
      items: [{ productId: 7, sellPrice: 10_000, quantity: 1 }],
      paymentMethod: "debt",
      promo: null,
      member: { id: 2, name: "Member", totalPoints: 20 },
      settings,
      pointsToRedeem: 0,
    });
    assert.equal(pricing.pointsEarned, 0);
  });
});
