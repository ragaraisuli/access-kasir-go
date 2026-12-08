"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { products, promos } from "@/db/schema";
import { queryPromoManagerData } from "@/lib/promo-data";
import { requireOwnerSession } from "@/lib/session";

const MAX_INTEGER = 2_147_483_647;

const promoInputSchema = z
  .object({
    name: z.string().trim().min(1, "Nama promo wajib diisi.").max(120),
    discountType: z.enum(["percentage", "fixed"]),
    discountValue: z.number().int().min(1).max(MAX_INTEGER),
    targetProductId: z.number().int().positive().nullable(),
    paymentMethod: z.enum(["all", "cash", "qris", "transfer", "debt"]),
    code: z.string().trim().max(80).nullable(),
  })
  .superRefine((promo, context) => {
    if (
      promo.discountType === "percentage" &&
      promo.discountValue > 100
    ) {
      context.addIssue({
        code: "custom",
        message: "Diskon persentase harus antara 1% dan 100%.",
        path: ["discountValue"],
      });
    }
  })
  .transform((promo) => ({
    ...promo,
    code: promo.code ? promo.code.toUpperCase() : null,
  }));

export type PromoActionResult =
  | { success: true; message: string }
  | { success: false; message: string };

export type PromoListResult =
  | {
      success: true;
      data: Awaited<ReturnType<typeof queryPromoManagerData>>;
    }
  | { success: false; message: string };

function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

function isForeignKeyViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23503"
  );
}

async function validateTargetProduct(
  tenantId: number,
  targetProductId: number | null
) {
  if (targetProductId === null) {
    return true;
  }

  const [product] = await db
    .select({ id: products.id })
    .from(products)
    .where(
      and(
        eq(products.id, targetProductId),
        eq(products.tenantId, tenantId),
        eq(products.isActive, true)
      )
    )
    .limit(1);

  return Boolean(product);
}

export async function getPromoList(): Promise<PromoListResult> {
  const session = await requireOwnerSession();
  const data = await queryPromoManagerData(session.tenantId);
  return { success: true, data };
}

export async function createPromo(
  input: unknown
): Promise<PromoActionResult> {
  const session = await requireOwnerSession();
  const parsed = promoInputSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Data promo tidak valid.",
    };
  }

  if (
    !(await validateTargetProduct(
      session.tenantId,
      parsed.data.targetProductId
    ))
  ) {
    return {
      success: false,
      message: "Produk target tidak aktif atau tidak ditemukan.",
    };
  }

  try {
    await db.insert(promos).values({
      tenantId: session.tenantId,
      ...parsed.data,
      code: parsed.data.code || null,
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        success: false,
        message: "Kode promo sudah digunakan di toko ini.",
      };
    }
    throw error;
  }

  revalidatePath("/promos");
  revalidatePath("/pos");
  return { success: true, message: "Promo berhasil ditambahkan." };
}

export async function updatePromo(
  id: unknown,
  input: unknown
): Promise<PromoActionResult> {
  const session = await requireOwnerSession();
  const parsedId = z.number().int().positive().safeParse(id);
  if (!parsedId.success) {
    return { success: false, message: "Promo tidak valid." };
  }

  const parsed = promoInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Data promo tidak valid.",
    };
  }

  if (
    !(await validateTargetProduct(
      session.tenantId,
      parsed.data.targetProductId
    ))
  ) {
    return {
      success: false,
      message: "Produk target tidak aktif atau tidak ditemukan.",
    };
  }

  try {
    const [updated] = await db
      .update(promos)
      .set({ ...parsed.data, code: parsed.data.code || null })
      .where(
        and(
          eq(promos.id, parsedId.data),
          eq(promos.tenantId, session.tenantId)
        )
      )
      .returning({ id: promos.id });

    if (!updated) {
      return { success: false, message: "Promo tidak ditemukan." };
    }
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        success: false,
        message: "Kode promo sudah digunakan di toko ini.",
      };
    }
    throw error;
  }

  revalidatePath("/promos");
  revalidatePath("/pos");
  return { success: true, message: "Promo berhasil diperbarui." };
}

export async function setPromoActive(
  id: unknown,
  isActive: unknown
): Promise<PromoActionResult> {
  const session = await requireOwnerSession();
  const parsed = z
    .object({
      id: z.number().int().positive(),
      isActive: z.boolean(),
    })
    .safeParse({ id, isActive });

  if (!parsed.success) {
    return { success: false, message: "Status promo tidak valid." };
  }

  const [updated] = await db
    .update(promos)
    .set({ isActive: parsed.data.isActive })
    .where(
      and(
        eq(promos.id, parsed.data.id),
        eq(promos.tenantId, session.tenantId)
      )
    )
    .returning({ id: promos.id });

  if (!updated) {
    return { success: false, message: "Promo tidak ditemukan." };
  }

  revalidatePath("/promos");
  revalidatePath("/pos");
  return {
    success: true,
    message: `Promo berhasil ${
      parsed.data.isActive ? "diaktifkan" : "dinonaktifkan"
    }.`,
  };
}

export async function deletePromo(id: unknown): Promise<PromoActionResult> {
  const session = await requireOwnerSession();
  const parsedId = z.number().int().positive().safeParse(id);

  if (!parsedId.success) {
    return { success: false, message: "Promo tidak valid." };
  }

  try {
    const [deleted] = await db
      .delete(promos)
      .where(
        and(
          eq(promos.id, parsedId.data),
          eq(promos.tenantId, session.tenantId)
        )
      )
      .returning({ id: promos.id, name: promos.name });

    if (!deleted) {
      return { success: false, message: "Promo tidak ditemukan." };
    }
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      return {
        success: false,
        message:
          "Promo sudah pernah dipakai pada transaksi sehingga tidak dapat dihapus. Silakan nonaktifkan promo saja.",
      };
    }
    throw error;
  }

  revalidatePath("/promos");
  revalidatePath("/pos");
  return {
    success: true,
    message: "Promo berhasil dihapus dari daftar.",
  };
}