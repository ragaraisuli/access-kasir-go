"use server";

import { and, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { categories, products } from "@/db/schema";
import type {
  ProductActionResult,
  ProductListItem,
} from "@/lib/product-types";
import { deleteProductImage, ProductImageError, uploadProductImage } from "@/lib/storage";
import { requireOwnerSession, requireStoreSession } from "@/lib/session";

const MAX_INTEGER = 2_147_483_647;

const productFieldsSchema = z.object({
  name: z.string().trim().min(1, "Nama produk wajib diisi").max(120),
  barcode: z.string().trim().max(120, "Barcode maksimal 120 karakter"),
  sku: z.string().trim().max(80, "SKU maksimal 80 karakter"),
  categoryId: z.string(),
  costPrice: z.string().min(1, "Harga beli wajib diisi"),
  sellPrice: z.string().min(1, "Harga jual wajib diisi"),
  stock: z.string(),
  expiredAt: z.union([z.iso.date(), z.literal(""), z.null()]).optional(),
});

const categorySchema = z.object({
  name: z.string().trim().min(1, "Nama kategori wajib diisi").max(80),
});

function formText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function parseInteger(value: string) {
  if (!/^\d+$/.test(value)) {
    return null;
  }

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= MAX_INTEGER
    ? parsed
    : null;
}

function parseRupiah(value: string) {
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(value)) {
    return null;
  }

  return parseInteger(value.replace(/\./g, ""));
}

function parseProductFields(formData: FormData, stockDefault = "") {
  const parsed = productFieldsSchema.safeParse({
    name: formText(formData, "name"),
    barcode: formText(formData, "barcode"),
    sku: formText(formData, "sku"),
    categoryId: formText(formData, "categoryId"),
    costPrice: formText(formData, "costPrice"),
    sellPrice: formText(formData, "sellPrice"),
    stock: formData.has("stock")
      ? formText(formData, "stock")
      : stockDefault,
    expiredAt: formData.has("expiredAt")
      ? formData.get("expiredAt")
      : undefined,
  });

  if (!parsed.success) {
    return {
      success: false as const,
      message: parsed.error.issues[0]?.message ?? "Data produk tidak valid.",
    };
  }

  const costPrice = parseRupiah(parsed.data.costPrice);
  if (costPrice === null) {
    return {
      success: false as const,
      message: "Harga beli harus berupa Rupiah bulat yang valid.",
    };
  }

  const sellPrice = parseRupiah(parsed.data.sellPrice);
  if (sellPrice === null) {
    return {
      success: false as const,
      message: "Harga jual harus berupa Rupiah bulat yang valid.",
    };
  }

  const stock = parseInteger(parsed.data.stock);
  if (stock === null) {
    return {
      success: false as const,
      message: "Stok harus berupa bilangan bulat non-negatif.",
    };
  }

  const categoryId =
    parsed.data.categoryId === "" ? null : parseInteger(parsed.data.categoryId);
  if (parsed.data.categoryId !== "" && (!categoryId || categoryId < 1)) {
    return {
      success: false as const,
      message: "Kategori yang dipilih tidak valid.",
    };
  }

  return {
    success: true as const,
    data: {
      name: parsed.data.name,
      barcode: parsed.data.barcode || null,
      sku: parsed.data.sku || null,
      categoryId,
      costPrice,
      sellPrice,
      stock,
      expiredAt:
        parsed.data.expiredAt === "" ? null : parsed.data.expiredAt,
    },
  };
}

function getImageFile(formData: FormData): File | null {
  const value = formData.get("image");

  if (value === null || (typeof value === "string" && value === "")) {
    return null;
  }

  if (typeof value === "string") {
    throw new ProductImageError("File foto produk tidak valid.");
  }

  return value.size === 0 ? null : value;
}

function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

async function validateCategory(categoryId: number | null, tenantId: number) {
  if (categoryId === null) {
    return true;
  }

  const [category] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(
      and(
        eq(categories.id, categoryId),
        eq(categories.tenantId, tenantId),
        eq(categories.isActive, true)
      )
    )
    .limit(1);

  return Boolean(category);
}

async function removeUnusedUpload(url: string | null) {
  if (!url) {
    return;
  }

  try {
    await deleteProductImage(url);
  } catch {
    console.warn(
      "[products] An unused product image could not be removed from Blob storage."
    );
  }
}

export async function searchProducts(searchTerm: string): Promise<ProductListItem[]> {
  const session = await requireStoreSession();
  const parsedTerm = z.string().trim().max(100).safeParse(searchTerm);

  if (!parsedTerm.success) {
    throw new Error("Pencarian maksimal 100 karakter.");
  }

  const term = parsedTerm.data;
  const whereClause = term
    ? and(
        eq(products.tenantId, session.tenantId),
        eq(products.isActive, true),
        or(
          ilike(products.name, `%${term}%`),
          ilike(products.sku, `%${term}%`),
          ilike(products.barcode, `%${term}%`)
        )
      )
    : and(
        eq(products.tenantId, session.tenantId),
        eq(products.isActive, true)
      );

  return db
    .select({
      id: products.id,
      name: products.name,
      barcode: products.barcode,
      sku: products.sku,
      categoryId: products.categoryId,
      categoryName: categories.name,
      costPrice: products.costPrice,
      sellPrice: products.sellPrice,
      stock: products.stock,
      imageUrl: products.imageUrl,
      expiredAt: products.expiredAt,
    })
    .from(products)
    .leftJoin(
      categories,
      and(
        eq(products.tenantId, categories.tenantId),
        eq(products.categoryId, categories.id)
      )
    )
    .where(whereClause)
    .orderBy(products.name)
    .limit(1000);
}

export async function createCategory(
  formData: FormData
): Promise<ProductActionResult> {
  const session = await requireStoreSession();
  const parsed = categorySchema.safeParse({
    name: formText(formData, "name"),
  });

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Nama kategori tidak valid.",
    };
  }

  try {
    await db.insert(categories).values({
      tenantId: session.tenantId,
      name: parsed.data.name,
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { success: false, message: "Nama kategori sudah digunakan." };
    }

    throw error;
  }

  revalidatePath("/products");
  return { success: true, message: "Kategori berhasil ditambahkan." };
}

export async function deleteCategory(
  categoryId: number
): Promise<ProductActionResult> {
  const session = await requireOwnerSession();
  const parsedId = z.number().int().positive().safeParse(categoryId);

  if (!parsedId.success) {
    return { success: false, message: "Kategori tidak valid." };
  }

  const result = await db.transaction(async (tx) => {
    const [category] = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(
        and(
          eq(categories.id, parsedId.data),
          eq(categories.tenantId, session.tenantId)
        )
      )
      .for("update")
      .limit(1);

    if (!category) {
      return "missing";
    }

    const [product] = await tx
      .select({ id: products.id })
      .from(products)
      .where(
        and(
          eq(products.tenantId, session.tenantId),
          eq(products.categoryId, category.id)
        )
      )
      .limit(1);

    if (product) {
      return "in-use";
    }

    await tx
      .delete(categories)
      .where(
        and(
          eq(categories.id, category.id),
          eq(categories.tenantId, session.tenantId)
        )
      );

    return "deleted";
  });

  if (result === "missing") {
    return { success: false, message: "Kategori tidak ditemukan." };
  }

  if (result === "in-use") {
    return {
      success: false,
      message:
        "Kategori masih terhubung dengan produk atau riwayat. Pindahkan produknya terlebih dahulu.",
    };
  }

  revalidatePath("/products");
  return { success: true, message: "Kategori berhasil dihapus." };
}

export async function createProduct(
  formData: FormData
): Promise<ProductActionResult> {
  const session = await requireStoreSession();
  const parsed = parseProductFields(formData);

  if (!parsed.success) {
    return parsed;
  }

  const categoryIsValid = await validateCategory(
    parsed.data.categoryId,
    session.tenantId
  );
  if (!categoryIsValid) {
    return { success: false, message: "Kategori tidak ditemukan atau nonaktif." };
  }

  let imageFile: File | null;
  try {
    imageFile = getImageFile(formData);
  } catch (error) {
    if (error instanceof ProductImageError) {
      return { success: false, message: error.message };
    }
    throw error;
  }

  let imageUrl: string | null = null;
  if (imageFile) {
    try {
      imageUrl = await uploadProductImage(imageFile, session.tenantId);
    } catch (error) {
      if (error instanceof ProductImageError) {
        return { success: false, message: error.message };
      }
      throw error;
    }
  }

  try {
    await db.insert(products).values({
      ...parsed.data,
      expiredAt: parsed.data.expiredAt ?? null,
      tenantId: session.tenantId,
      imageUrl,
    });
  } catch (error) {
    await removeUnusedUpload(imageUrl);

    if (isUniqueViolation(error)) {
      return {
        success: false,
        message: "SKU atau barcode sudah digunakan di toko ini.",
      };
    }

    throw error;
  }

  revalidatePath("/products");
  return { success: true, message: "Produk berhasil ditambahkan." };
}

export async function updateProduct(
  formData: FormData
): Promise<ProductActionResult> {
  const session = await requireOwnerSession();
  const parsedId = z.number().int().positive().safeParse(
    parseInteger(formText(formData, "id"))
  );

  if (!parsedId.success) {
    return { success: false, message: "Produk tidak valid." };
  }

  const parsed = parseProductFields(formData, "0");

  if (!parsed.success) {
    return parsed;
  }

  const categoryIsValid = await validateCategory(
    parsed.data.categoryId,
    session.tenantId
  );
  if (!categoryIsValid) {
    return { success: false, message: "Kategori tidak ditemukan atau nonaktif." };
  }

  const [existingProduct] = await db
    .select({ imageUrl: products.imageUrl })
    .from(products)
    .where(
      and(
        eq(products.id, parsedId.data),
        eq(products.tenantId, session.tenantId),
        eq(products.isActive, true)
      )
    )
    .limit(1);

  if (!existingProduct) {
    return { success: false, message: "Produk tidak ditemukan atau nonaktif." };
  }

  let imageFile: File | null;
  try {
    imageFile = getImageFile(formData);
  } catch (error) {
    if (error instanceof ProductImageError) {
      return { success: false, message: error.message };
    }
    throw error;
  }

  let newImageUrl: string | null = null;
  if (imageFile) {
    try {
      newImageUrl = await uploadProductImage(imageFile, session.tenantId);
    } catch (error) {
      if (error instanceof ProductImageError) {
        return { success: false, message: error.message };
      }
      throw error;
    }
  }

  let updatedProduct: { id: number } | undefined;
  try {
    [updatedProduct] = await db
      .update(products)
      .set({
        name: parsed.data.name,
        barcode: parsed.data.barcode,
        sku: parsed.data.sku,
        categoryId: parsed.data.categoryId,
        costPrice: parsed.data.costPrice,
        sellPrice: parsed.data.sellPrice,
        ...(parsed.data.expiredAt !== undefined
          ? { expiredAt: parsed.data.expiredAt }
          : {}),
        ...(newImageUrl ? { imageUrl: newImageUrl } : {}),
      })
      .where(
        and(
          eq(products.id, parsedId.data),
          eq(products.tenantId, session.tenantId),
          eq(products.isActive, true)
        )
      )
      .returning({ id: products.id });
  } catch (error) {
    await removeUnusedUpload(newImageUrl);

    if (isUniqueViolation(error)) {
      return {
        success: false,
        message: "SKU atau barcode sudah digunakan di toko ini.",
      };
    }

    throw error;
  }

  if (!updatedProduct) {
    await removeUnusedUpload(newImageUrl);
    return { success: false, message: "Produk tidak ditemukan atau nonaktif." };
  }

  if (newImageUrl && existingProduct.imageUrl) {
    try {
      await deleteProductImage(existingProduct.imageUrl);
    } catch {
      console.warn("[products] The previous product image could not be removed.");
    }
  }

  revalidatePath("/products");
  return {
    success: true,
    message:
      newImageUrl && existingProduct.imageUrl
        ? "Produk diperbarui. Foto lama mungkin masih tersimpan."
        : "Produk berhasil diperbarui.",
  };
}

export async function adjustProductStock(input: {
  productId: number;
  quantity: number;
  direction: "increase" | "decrease";
}): Promise<ProductActionResult> {
  const session = await requireStoreSession();
  const parsed = z
    .object({
      productId: z.number().int().positive(),
      quantity: z.number().int().positive().max(MAX_INTEGER),
      direction: z.enum(["increase", "decrease"]),
    })
    .safeParse(input);

  if (!parsed.success) {
    return { success: false, message: "Jumlah penyesuaian stok tidak valid." };
  }

  if (parsed.data.direction === "decrease" && session.role !== "owner") {
    return {
      success: false,
      message: "Hanya Owner yang dapat mengurangi stok.",
    };
  }

  const delta =
    parsed.data.direction === "increase"
      ? parsed.data.quantity
      : -parsed.data.quantity;
  const updatedStock = sql<number>`${products.stock} + ${delta}`;

  const [updatedProduct] = await db
    .update(products)
    .set({ stock: updatedStock })
    .where(
      and(
        eq(products.id, parsed.data.productId),
        eq(products.tenantId, session.tenantId),
        eq(products.isActive, true),
        gte(updatedStock, 0),
        lte(updatedStock, MAX_INTEGER)
      )
    )
    .returning({ id: products.id });

  if (!updatedProduct) {
    const [product] = await db
      .select({ id: products.id })
      .from(products)
      .where(
        and(
          eq(products.id, parsed.data.productId),
          eq(products.tenantId, session.tenantId),
          eq(products.isActive, true)
        )
      )
      .limit(1);

    if (!product) {
      return { success: false, message: "Produk tidak ditemukan atau nonaktif." };
    }

    return {
      success: false,
      message:
        parsed.data.direction === "decrease"
          ? "Stok tidak cukup untuk dikurangi."
          : "Jumlah stok melebihi batas maksimum.",
    };
  }

  revalidatePath("/products");
  return { success: true, message: "Stok berhasil diperbarui." };
}

export async function deactivateProduct(
  productId: number
): Promise<ProductActionResult> {
  const session = await requireOwnerSession();
  const parsedId = z.number().int().positive().safeParse(productId);

  if (!parsedId.success) {
    return { success: false, message: "Produk tidak valid." };
  }

  const [product] = await db
    .update(products)
    .set({ isActive: false })
    .where(
      and(
        eq(products.id, parsedId.data),
        eq(products.tenantId, session.tenantId),
        eq(products.isActive, true)
      )
    )
    .returning({ id: products.id });

  if (!product) {
    return { success: false, message: "Produk tidak ditemukan atau nonaktif." };
  }

  revalidatePath("/products");
  return { success: true, message: "Produk berhasil dinonaktifkan." };
}
