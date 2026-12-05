"use server";

import { randomBytes } from "node:crypto";
import {
  and,
  asc,
  eq,
  gte,
  inArray,
  sql,
} from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  categories,
  debts,
  members,
  pointLedgers,
  products,
  promos,
  tenants,
  transactionItems,
  transactions,
} from "@/db/schema";
import { calculateCheckoutPricing, CheckoutPricingError } from "@/lib/checkout-pricing";
import { requireStoreSession } from "@/lib/session";
import type {
  CheckoutInput,
  CheckoutPreview,
  CheckoutPreviewResult,
  CheckoutReceipt,
  CheckoutResult,
  PosCategory,
  PosMember,
  PosProduct,
  PosPromo,
} from "@/lib/pos-types";

const MAX_INTEGER = 2_147_483_647;

const checkoutItemsSchema = z
  .array(
    z.object({
      productId: z.number().int().positive(),
      quantity: z.number().int().min(1).max(100_000),
    })
  )
  .min(1)
  .max(100);

const pricingInputSchema = z.object({
  items: checkoutItemsSchema,
  paymentMethod: z.enum(["cash", "qris", "transfer", "debt"]),
  promoId: z.number().int().positive().nullable(),
  promoCode: z.string().trim().max(80),
  memberId: z.number().int().positive().nullable(),
  pointsToRedeem: z.number().int().min(0).max(MAX_INTEGER),
});

const checkoutSchema = pricingInputSchema.extend({
  idempotencyKey: z.uuid(),
  quotedTotal: z.number().int().min(0).max(MAX_INTEGER),
  cashReceived: z.number().int().min(0).max(MAX_INTEGER).nullable(),
  debtCustomerName: z.string().trim().max(120),
  debtCustomerPhone: z.string().trim().max(40),
  debtCustomerNote: z.string().trim().max(300),
});

class CheckoutFailure extends Error {}

function makeShortCode() {
  const date = new Date();
  const datePart = [
    String(date.getFullYear()).slice(-2),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("");

  return `POS${datePart}${randomBytes(5).toString("hex").toUpperCase()}`;
}

function formatReceiptCode(shortCode: string) {
  return `#${shortCode.replace(/[^A-Z0-9]/gi, "").slice(-6).toUpperCase()}`;
}

function verifyPromoCode(
  promo: { code: string | null } | undefined,
  promoCode: string
) {
  if (!promo) {
    if (promoCode) {
      throw new CheckoutFailure("Pilih promo yang sesuai dengan kode tersebut.");
    }
    return;
  }

  const normalizedCode = promoCode.trim().toUpperCase();
  if (promo.code && promo.code !== normalizedCode) {
    throw new CheckoutFailure("Kode promo tidak sesuai.");
  }
  if (!promo.code && normalizedCode) {
    throw new CheckoutFailure("Promo ini tidak memerlukan kode.");
  }
}

function collectQuantities(items: CheckoutInput["items"]) {
  const quantities = new Map<number, number>();
  for (const item of items) {
    const quantity = (quantities.get(item.productId) ?? 0) + item.quantity;
    if (!Number.isSafeInteger(quantity) || quantity > MAX_INTEGER) {
      throw new CheckoutFailure("Jumlah produk terlalu besar.");
    }
    quantities.set(item.productId, quantity);
  }
  return quantities;
}

export async function getPosCatalog(): Promise<{
  products: PosProduct[];
  categories: PosCategory[];
  activePromos: PosPromo[];
}> {
  const session = await requireStoreSession();

  const [productRows, categoryRows, promoRows] = await Promise.all([
    db
      .select({
        id: products.id,
        name: products.name,
        barcode: products.barcode,
        sku: products.sku,
        categoryId: products.categoryId,
        categoryName: categories.name,
        sellPrice: products.sellPrice,
        stock: products.stock,
        imageUrl: products.imageUrl,
      })
      .from(products)
      .leftJoin(
        categories,
        and(
          eq(products.tenantId, categories.tenantId),
          eq(products.categoryId, categories.id)
        )
      )
      .where(
        and(
          eq(products.tenantId, session.tenantId),
          eq(products.isActive, true)
        )
      )
      .orderBy(asc(products.name))
      .limit(1000),
    db
      .select({ id: categories.id, name: categories.name })
      .from(categories)
      .where(
        and(
          eq(categories.tenantId, session.tenantId),
          eq(categories.isActive, true)
        )
      )
      .orderBy(asc(categories.name)),
    db
      .select({
        id: promos.id,
        name: promos.name,
        discountType: promos.discountType,
        discountValue: promos.discountValue,
        targetProductId: promos.targetProductId,
        targetProductName: products.name,
        paymentMethod: promos.paymentMethod,
        code: promos.code,
      })
      .from(promos)
      .leftJoin(
        products,
        and(
          eq(promos.tenantId, products.tenantId),
          eq(promos.targetProductId, products.id)
        )
      )
      .where(
        and(
          eq(promos.tenantId, session.tenantId),
          eq(promos.isActive, true)
        )
      )
      .orderBy(asc(promos.name))
      .limit(1000),
  ]);

  return {
    products: productRows,
    categories: categoryRows,
    activePromos: promoRows,
  };
}

export async function searchPosMembers(
  query: unknown
): Promise<
  | { success: true; members: PosMember[] }
  | { success: false; message: string }
> {
  const session = await requireStoreSession();
  const parsed = z.string().trim().min(1).max(100).safeParse(query);
  if (!parsed.success) {
    return { success: false, message: "Masukkan nama atau nomor HP member." };
  }

  const pattern = `%${parsed.data}%`;
  const memberRows = await db
    .select({
      id: members.id,
      name: members.name,
      phone: members.phone,
      totalPoints: members.totalPoints,
    })
    .from(members)
    .where(
      and(
        eq(members.tenantId, session.tenantId),
        eq(members.isActive, true),
        sql`(${members.name} ILIKE ${pattern} OR ${members.phone} ILIKE ${pattern})`
      )
    )
    .orderBy(asc(members.name))
    .limit(10);

  return { success: true, members: memberRows };
}

export async function previewCheckoutSale(
  input: unknown
): Promise<CheckoutPreviewResult> {
  const session = await requireStoreSession();
  const parsed = pricingInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Data transaksi tidak valid.",
    };
  }

  const data = parsed.data;
  let quantities: Map<number, number>;
  try {
    quantities = collectQuantities(data.items);
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof CheckoutFailure
          ? error.message
          : "Jumlah produk tidak valid.",
    };
  }
  const productIds = [...quantities.keys()].sort((a, b) => a - b);
  const [productRows, promoRows, memberRows, tenantRows] = await Promise.all([
    db
      .select({
        id: products.id,
        name: products.name,
        sellPrice: products.sellPrice,
        stock: products.stock,
      })
      .from(products)
      .where(
        and(
          eq(products.tenantId, session.tenantId),
          inArray(products.id, productIds),
          eq(products.isActive, true)
        )
      ),
    data.promoId === null
      ? Promise.resolve([])
      : db
          .select({
            id: promos.id,
            name: promos.name,
            discountType: promos.discountType,
            discountValue: promos.discountValue,
            targetProductId: promos.targetProductId,
            paymentMethod: promos.paymentMethod,
            code: promos.code,
          })
          .from(promos)
          .where(
            and(
              eq(promos.id, data.promoId),
              eq(promos.tenantId, session.tenantId),
              eq(promos.isActive, true)
            )
          )
          .limit(1),
    data.memberId === null
      ? Promise.resolve([])
      : db
          .select({
            id: members.id,
            name: members.name,
            totalPoints: members.totalPoints,
          })
          .from(members)
          .where(
            and(
              eq(members.id, data.memberId),
              eq(members.tenantId, session.tenantId),
              eq(members.isActive, true)
            )
          )
          .limit(1),
    db
      .select({
        pointsPerAmount: tenants.pointsPerAmount,
        pointsEarned: tenants.pointsEarned,
        pointValueRupiah: tenants.pointValueRupiah,
      })
      .from(tenants)
      .where(eq(tenants.id, session.tenantId))
      .limit(1),
  ]);

  if (productRows.length !== productIds.length) {
    return {
      success: false,
      message: "Sebagian produk tidak lagi aktif. Muat ulang katalog.",
    };
  }
  for (const product of productRows) {
    const quantity = quantities.get(product.id);
    if (quantity !== undefined && product.stock < quantity) {
      return {
        success: false,
        message: `Stok ${product.name} tidak mencukupi. Tersedia ${product.stock}.`,
      };
    }
  }

  const promo = promoRows[0];
  const member = memberRows[0];
  const settings = tenantRows[0];
  try {
    verifyPromoCode(promo, data.promoCode);
    if (data.promoId !== null && !promo) {
      throw new CheckoutFailure("Promo tidak aktif atau tidak ditemukan.");
    }
    if (data.memberId !== null && !member) {
      throw new CheckoutFailure("Member aktif tidak ditemukan.");
    }
    if (!settings) {
      throw new CheckoutFailure("Pengaturan toko tidak ditemukan.");
    }

    const pricing = calculateCheckoutPricing({
      items: productRows.map((product) => ({
        productId: product.id,
        sellPrice: product.sellPrice,
        quantity: quantities.get(product.id) ?? 0,
      })),
      paymentMethod: data.paymentMethod,
      promo: promo ?? null,
      member: member ?? null,
      settings,
      pointsToRedeem: data.pointsToRedeem,
    });

    const preview: CheckoutPreview = {
      ...pricing,
      memberName: member?.name ?? null,
      availablePoints: member?.totalPoints ?? 0,
      productPrices: productRows.map((product) => ({
        productId: product.id,
        sellPrice: product.sellPrice,
      })),
    };
    return { success: true, pricing: preview };
  } catch (error) {
    if (error instanceof CheckoutFailure || error instanceof CheckoutPricingError) {
      return { success: false, message: error.message };
    }
    throw error;
  }
}

export async function checkoutSale(input: unknown): Promise<CheckoutResult> {
  const session = await requireStoreSession();
  const parsed = checkoutSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Data transaksi tidak valid.",
    };
  }

  const data: CheckoutInput = parsed.data;
  if (data.paymentMethod === "cash") {
    if (data.cashReceived === null) {
      return {
        success: false,
        message: "Masukkan jumlah uang tunai yang diterima.",
      };
    }
  } else if (data.cashReceived !== null && data.cashReceived !== 0) {
    return {
      success: false,
      message: "Jumlah uang tunai hanya berlaku untuk pembayaran tunai.",
    };
  }

  if (data.paymentMethod === "debt" && !data.debtCustomerName.trim()) {
    return {
      success: false,
      message: "Nama pelanggan wajib diisi untuk transaksi utang.",
    };
  }

  let quantities: Map<number, number>;
  try {
    quantities = collectQuantities(data.items);
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof CheckoutFailure
          ? error.message
          : "Jumlah produk tidak valid.",
    };
  }

  try {
    const result = await db.transaction(async (tx) => {
      const lockKey = `${session.tenantId}:${data.idempotencyKey}`;
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`
      );

      const [tenant] = await tx
        .select({
          name: tenants.name,
          address: tenants.address,
          phone: tenants.phone,
          logoUrl: tenants.logoUrl,
          publicFeedbackToken: tenants.publicFeedbackToken,
          pointsPerAmount: tenants.pointsPerAmount,
          pointsEarned: tenants.pointsEarned,
          pointValueRupiah: tenants.pointValueRupiah,
        })
        .from(tenants)
        .where(eq(tenants.id, session.tenantId))
        .limit(1);

      if (!tenant) {
        throw new CheckoutFailure("Toko aktif tidak ditemukan.");
      }

      const store = {
        name: tenant.name,
        address: tenant.address,
        phone: tenant.phone,
        logoUrl: tenant.logoUrl,
        publicFeedbackToken: tenant.publicFeedbackToken,
      };

      const [existing] = await tx
        .select({
          id: transactions.id,
          shortCode: transactions.shortCode,
          cashierName: transactions.cashierName,
          createdAt: transactions.createdAt,
          paymentMethod: transactions.paymentMethod,
          status: transactions.status,
          subtotal: transactions.subtotal,
          promoDiscount: transactions.promoDiscount,
          pointsDiscount: transactions.pointsDiscount,
          pointsRedeemed: transactions.pointsRedeemed,
          totalAmount: transactions.totalAmount,
          cashReceived: transactions.cashReceived,
          cashChange: transactions.cashChange,
        })
        .from(transactions)
        .where(
          and(
            eq(transactions.tenantId, session.tenantId),
            eq(transactions.idempotencyKey, data.idempotencyKey)
          )
        )
        .limit(1);

      if (existing) {
        const savedItems = await tx
          .select({
            productName: transactionItems.productName,
            quantity: transactionItems.qty,
            unitPrice: transactionItems.unitPrice,
          })
          .from(transactionItems)
          .where(
            and(
              eq(transactionItems.tenantId, session.tenantId),
              eq(transactionItems.transactionId, existing.id)
            )
          )
          .orderBy(asc(transactionItems.id));
        const [existingDebt] = await tx
          .select({ customerName: debts.customerName })
          .from(debts)
          .where(
            and(
              eq(debts.tenantId, session.tenantId),
              eq(debts.transactionId, existing.id)
            )
          )
          .limit(1);
        const pointEntries = await tx
          .select({ pointsDelta: pointLedgers.pointsDelta })
          .from(pointLedgers)
          .where(
            and(
              eq(pointLedgers.tenantId, session.tenantId),
              eq(pointLedgers.transactionId, existing.id)
            )
          );

        return {
          shortCode: formatReceiptCode(existing.shortCode),
          store,
          cashierName: existing.cashierName,
          createdAt: existing.createdAt.toISOString(),
          paymentMethod: existing.paymentMethod,
          status: existing.status,
          subtotal: existing.subtotal,
          promoDiscount: existing.promoDiscount,
          pointsDiscount: existing.pointsDiscount,
          pointsRedeemed: existing.pointsRedeemed,
          pointsEarned: pointEntries.reduce(
            (total, entry) =>
              entry.pointsDelta > 0 ? total + entry.pointsDelta : total,
            0
          ),
          totalAmount: existing.totalAmount,
          cashReceived: existing.cashReceived,
          cashChange: existing.cashChange,
          debtCustomerName: existingDebt?.customerName ?? null,
          items: savedItems.map((item) => ({
            ...item,
            lineTotal: item.unitPrice * item.quantity,
          })),
        } satisfies CheckoutReceipt;
      }

      const productIds = [...quantities.keys()].sort((a, b) => a - b);
      const lockedProducts = await tx
        .select({
          id: products.id,
          name: products.name,
          sellPrice: products.sellPrice,
          costPrice: products.costPrice,
          stock: products.stock,
          isActive: products.isActive,
        })
        .from(products)
        .where(
          and(
            eq(products.tenantId, session.tenantId),
            inArray(products.id, productIds),
            eq(products.isActive, true)
          )
        )
        .orderBy(asc(products.id))
        .for("update");

      if (lockedProducts.length !== productIds.length) {
        throw new CheckoutFailure(
          "Sebagian produk tidak lagi aktif. Muat ulang katalog sebelum membayar."
        );
      }

      for (const product of lockedProducts) {
        const quantity = quantities.get(product.id);
        if (quantity === undefined) {
          throw new Error("Checkout product aggregation invariant failed.");
        }

        if (product.stock < quantity) {
          throw new CheckoutFailure(
            `Stok ${product.name} tidak mencukupi. Tersedia ${product.stock}.`
          );
        }
      }

      const promoRows =
        data.promoId === null
          ? []
          : await tx
              .select({
                id: promos.id,
                name: promos.name,
                discountType: promos.discountType,
                discountValue: promos.discountValue,
                targetProductId: promos.targetProductId,
                paymentMethod: promos.paymentMethod,
                code: promos.code,
              })
              .from(promos)
              .where(
                and(
                  eq(promos.id, data.promoId),
                  eq(promos.tenantId, session.tenantId),
                  eq(promos.isActive, true)
                )
              )
              .limit(1)
              .for("update");
      const memberRows =
        data.memberId === null
          ? []
          : await tx
              .select({
                id: members.id,
                name: members.name,
                totalPoints: members.totalPoints,
              })
              .from(members)
              .where(
                and(
                  eq(members.id, data.memberId),
                  eq(members.tenantId, session.tenantId),
                  eq(members.isActive, true)
                )
              )
              .limit(1)
              .for("update");
      const promo = promoRows[0];
      const member = memberRows[0];
      const settings = tenant;
      verifyPromoCode(promo, data.promoCode);
      if (data.promoId !== null && !promo) {
        throw new CheckoutFailure("Promo tidak aktif atau tidak ditemukan.");
      }
      if (data.memberId !== null && !member) {
        throw new CheckoutFailure("Member aktif tidak ditemukan.");
      }
      if (!settings) {
        throw new CheckoutFailure("Pengaturan toko tidak ditemukan.");
      }

      const pricing = calculateCheckoutPricing({
        items: lockedProducts.map((product) => ({
          productId: product.id,
          sellPrice: product.sellPrice,
          quantity: quantities.get(product.id) ?? 0,
        })),
        paymentMethod: data.paymentMethod,
        promo: promo ?? null,
        member: member ?? null,
        settings,
        pointsToRedeem: data.pointsToRedeem,
      });

      if (data.quotedTotal !== pricing.totalAmount) {
        throw new CheckoutFailure(
          "Total berubah sejak harga terakhir diperbarui. Periksa total terbaru sebelum membayar."
        );
      }

      const cashReceived =
        data.paymentMethod === "cash" ? data.cashReceived ?? 0 : 0;
      if (data.paymentMethod === "cash" && cashReceived < pricing.totalAmount) {
        throw new CheckoutFailure("Uang yang diterima belum mencukupi.");
      }

      const cashChange =
        data.paymentMethod === "cash"
          ? cashReceived - pricing.totalAmount
          : 0;
      const shortCode = makeShortCode();
      const status = data.paymentMethod === "debt" ? "unpaid" : "paid";

      const [transaction] = await tx
        .insert(transactions)
        .values({
          tenantId: session.tenantId,
          shortCode,
          cashierUserId: session.userId,
          cashierName: session.name,
          memberId: pricing.memberId,
          promoId: pricing.promoId,
          paymentMethod: data.paymentMethod,
          subtotal: pricing.subtotal,
          promoDiscount: pricing.promoDiscount,
          pointsDiscount: pricing.pointsDiscount,
          pointsRedeemed: pricing.pointsRedeemed,
          totalAmount: pricing.totalAmount,
          cashReceived,
          cashChange,
          status,
          idempotencyKey: data.idempotencyKey,
        })
        .returning({ id: transactions.id, createdAt: transactions.createdAt });

      await tx.insert(transactionItems).values(
        lockedProducts.map((product) => ({
          tenantId: session.tenantId,
          transactionId: transaction.id,
          productId: product.id,
          productName: product.name,
          unitPrice: product.sellPrice,
          costPrice: product.costPrice,
          qty: quantities.get(product.id) ?? 0,
        }))
      );

      for (const product of lockedProducts) {
        const quantity = quantities.get(product.id);
        if (quantity === undefined) {
          throw new Error("Checkout stock update invariant failed.");
        }

        const updated = await tx
          .update(products)
          .set({ stock: sql`${products.stock} - ${quantity}` })
          .where(
            and(
              eq(products.id, product.id),
              eq(products.tenantId, session.tenantId),
              eq(products.isActive, true),
              gte(products.stock, quantity)
            )
          )
          .returning({ id: products.id });

        if (updated.length !== 1) {
          throw new CheckoutFailure(
            `Stok ${product.name} berubah. Periksa jumlah sebelum membayar lagi.`
          );
        }
      }

      if (member && pricing.pointsRedeemed + pricing.pointsEarned > 0) {
        const newBalance =
          member.totalPoints - pricing.pointsRedeemed + pricing.pointsEarned;
        const [updatedMember] = await tx
          .update(members)
          .set({ totalPoints: newBalance })
          .where(
            and(
              eq(members.id, member.id),
              eq(members.tenantId, session.tenantId),
              eq(members.isActive, true)
            )
          )
          .returning({ id: members.id });
        if (!updatedMember) {
          throw new CheckoutFailure(
            "Saldo poin member berubah. Periksa kembali sebelum membayar."
          );
        }

        const ledgerEntries = [];
        if (pricing.pointsRedeemed > 0) {
          ledgerEntries.push({
            tenantId: session.tenantId,
            memberId: member.id,
            transactionId: transaction.id,
            pointsDelta: -pricing.pointsRedeemed,
            description: `Penukaran poin pada transaksi ${shortCode}`,
          });
        }
        if (pricing.pointsEarned > 0) {
          ledgerEntries.push({
            tenantId: session.tenantId,
            memberId: member.id,
            transactionId: transaction.id,
            pointsDelta: pricing.pointsEarned,
            description: `Poin dari transaksi ${shortCode}`,
          });
        }
        await tx.insert(pointLedgers).values(ledgerEntries);
      }

      if (data.paymentMethod === "debt") {
        const noteParts = [
          data.debtCustomerPhone ? `No. HP: ${data.debtCustomerPhone}` : "",
          data.debtCustomerNote,
        ].filter(Boolean);

        await tx.insert(debts).values({
          tenantId: session.tenantId,
          transactionId: transaction.id,
          customerName: data.debtCustomerName.trim(),
          customerNote: noteParts.length > 0 ? noteParts.join(" | ") : null,
          totalDebt: pricing.totalAmount,
          paidAmount: 0,
          remainingAmount: pricing.totalAmount,
          status: "unpaid",
        });
      }

      const receipt: CheckoutReceipt = {
        shortCode: formatReceiptCode(shortCode),
        store,
        cashierName: session.name,
        createdAt: transaction.createdAt.toISOString(),
        paymentMethod: data.paymentMethod,
        status,
        subtotal: pricing.subtotal,
        promoDiscount: pricing.promoDiscount,
        pointsDiscount: pricing.pointsDiscount,
        pointsRedeemed: pricing.pointsRedeemed,
        pointsEarned: pricing.pointsEarned,
        totalAmount: pricing.totalAmount,
        cashReceived,
        cashChange,
        debtCustomerName:
          data.paymentMethod === "debt" ? data.debtCustomerName.trim() : null,
        items: lockedProducts.map((product) => {
          const quantity = quantities.get(product.id) ?? 0;
          return {
            productName: product.name,
            quantity,
            unitPrice: product.sellPrice,
            lineTotal: product.sellPrice * quantity,
          };
        }),
      };

      return receipt;
    });

    revalidatePath("/pos");
    revalidatePath("/members");
    revalidatePath("/reports");
    return { success: true, receipt: result };
  } catch (error) {
    if (error instanceof CheckoutFailure || error instanceof CheckoutPricingError) {
      return { success: false, message: error.message };
    }

    throw error;
  }
}
