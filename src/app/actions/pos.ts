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
  products,
  transactionItems,
  transactions,
} from "@/db/schema";
import { requireStoreSession } from "@/lib/session";
import type {
  CheckoutInput,
  CheckoutReceipt,
  CheckoutResult,
  PosCategory,
  PosProduct,
} from "@/lib/pos-types";

const MAX_INTEGER = 2_147_483_647;

const checkoutSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(100_000),
      })
    )
    .min(1)
    .max(100),
  idempotencyKey: z.uuid(),
  paymentMethod: z.enum(["cash", "qris", "transfer", "debt"]),
  discountAmount: z.number().int().min(0).max(MAX_INTEGER),
  cashReceived: z.number().int().min(0).max(MAX_INTEGER).nullable(),
  debtCustomerName: z.string().trim().max(120),
  debtCustomerPhone: z.string().trim().max(40),
  debtCustomerNote: z.string().trim().max(300),
});

class CheckoutFailure extends Error {}

function isIntegerTotal(value: number) {
  return Number.isSafeInteger(value) && value >= 0 && value <= MAX_INTEGER;
}

function makeShortCode() {
  const date = new Date();
  const datePart = [
    String(date.getFullYear()).slice(-2),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("");

  return `POS${datePart}${randomBytes(5).toString("hex").toUpperCase()}`;
}

export async function getPosCatalog(): Promise<{
  products: PosProduct[];
  categories: PosCategory[];
}> {
  const session = await requireStoreSession();

  const [productRows, categoryRows] = await Promise.all([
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
  ]);

  return { products: productRows, categories: categoryRows };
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
  if (data.discountAmount > 0 && session.role !== "owner") {
    return {
      success: false,
      message: "Diskon hanya dapat diberikan oleh Owner.",
    };
  }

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

  const quantities = new Map<number, number>();
  for (const item of data.items) {
    const quantity = (quantities.get(item.productId) ?? 0) + item.quantity;
    if (!Number.isSafeInteger(quantity) || quantity > MAX_INTEGER) {
      return { success: false, message: "Jumlah produk terlalu besar." };
    }
    quantities.set(item.productId, quantity);
  }

  try {
    const result = await db.transaction(async (tx) => {
      const lockKey = `${session.tenantId}:${data.idempotencyKey}`;
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`
      );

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

        return {
          shortCode: existing.shortCode,
          cashierName: existing.cashierName,
          createdAt: existing.createdAt.toISOString(),
          paymentMethod: existing.paymentMethod,
          status: existing.status,
          subtotal: existing.subtotal,
          discountAmount: existing.promoDiscount,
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

      let subtotal = 0;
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

        const lineTotal = product.sellPrice * quantity;
        if (!isIntegerTotal(lineTotal) || !isIntegerTotal(subtotal + lineTotal)) {
          throw new CheckoutFailure("Total transaksi melebihi batas Rupiah.");
        }

        subtotal += lineTotal;
      }

      if (data.discountAmount > subtotal) {
        throw new CheckoutFailure("Diskon tidak boleh melebihi subtotal.");
      }

      const totalAmount = subtotal - data.discountAmount;
      if (data.paymentMethod === "debt" && totalAmount <= 0) {
        throw new CheckoutFailure(
          "Total transaksi utang harus lebih dari Rp0."
        );
      }

      const cashReceived =
        data.paymentMethod === "cash" ? data.cashReceived ?? 0 : 0;
      if (data.paymentMethod === "cash" && cashReceived < totalAmount) {
        throw new CheckoutFailure("Uang yang diterima belum mencukupi.");
      }

      const cashChange =
        data.paymentMethod === "cash" ? cashReceived - totalAmount : 0;
      const shortCode = makeShortCode();
      const status = data.paymentMethod === "debt" ? "unpaid" : "paid";

      const [transaction] = await tx
        .insert(transactions)
        .values({
          tenantId: session.tenantId,
          shortCode,
          cashierUserId: session.userId,
          cashierName: session.name,
          paymentMethod: data.paymentMethod,
          subtotal,
          promoDiscount: data.discountAmount,
          totalAmount,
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
          totalDebt: totalAmount,
          paidAmount: 0,
          remainingAmount: totalAmount,
          status: "unpaid",
        });
      }

      const receipt: CheckoutReceipt = {
        shortCode,
        cashierName: session.name,
        createdAt: transaction.createdAt.toISOString(),
        paymentMethod: data.paymentMethod,
        status,
        subtotal,
        discountAmount: data.discountAmount,
        totalAmount,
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
    return { success: true, receipt: result };
  } catch (error) {
    if (error instanceof CheckoutFailure) {
      return { success: false, message: error.message };
    }

    throw error;
  }
}
