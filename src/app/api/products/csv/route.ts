import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { categories, products } from "@/db/schema";
import { getStoreSessionContext } from "@/lib/session";
import {
  MAX_PRODUCT_IMPORT_BYTES,
  MAX_PRODUCT_CSV_ROWS,
  PRODUCT_CSV_HEADERS,
  productCsvImportRowSchema,
} from "@/lib/product-csv";
import type {
  ProductCsvImportRow,
  ProductCsvImportSummary,
  ProductCsvRowError,
} from "@/lib/product-csv";
import {
  createProductsXlsx,
  parseProductsXlsx,
} from "@/lib/product-xlsx";

const MAX_IMPORT_BODY_BYTES = 2_000_000;

const importRequestSchema = z
  .object({
    rows: z.array(z.unknown()).max(MAX_PRODUCT_CSV_ROWS),
  })
  .strict();

class CsvRequestError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

async function readJsonBody(request: Request): Promise<unknown> {
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > MAX_IMPORT_BODY_BYTES) {
    throw new CsvRequestError("Ukuran data import melebihi batas.", 413);
  }

  const reader = request.body?.getReader();
  if (!reader) {
    throw new CsvRequestError("Data import tidak ditemukan.", 400);
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      totalBytes += value.byteLength;
      if (totalBytes > MAX_IMPORT_BODY_BYTES) {
        await reader.cancel();
        throw new CsvRequestError("Ukuran data import melebihi batas.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new CsvRequestError("Data import harus berupa UTF-8 yang valid.", 400);
  }

  try {
    const body: unknown = JSON.parse(text);
    return body;
  } catch {
    throw new CsvRequestError("Format data import tidak valid.", 400);
  }
}

function csvCell(value: string | number) {
  const rawValue = String(value);
  const safeValue =
    typeof value === "string" &&
    (/^[\t\r\n ]*[=+\-@]/.test(rawValue) || rawValue.startsWith("'"))
      ? `'${rawValue}`
      : rawValue;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

function getRowNumber(value: unknown, fallback: number) {
  if (
    typeof value === "object" &&
    value !== null &&
    "row" in value &&
    typeof value.row === "number" &&
    Number.isInteger(value.row) &&
    value.row > 0
  ) {
    return value.row;
  }
  return fallback;
}

function getRowValidationMessage(error: z.ZodError) {
  return error.issues.map((issue) => issue.message).join(" ");
}

function normalizeCategoryName(name: string) {
  return name.trim().toLowerCase();
}

async function getOwnerSession() {
  const session = await getStoreSessionContext();
  if (!session) {
    return {
      response: Response.json(
        { error: "Autentikasi diperlukan." },
        { status: 401 }
      ),
    };
  }
  if (session.role !== "owner") {
    return {
      response: Response.json(
        { error: "Aksi ini hanya tersedia untuk Owner." },
        { status: 403 }
      ),
    };
  }
  return { session };
}

export async function GET(request: Request) {
  const authResult = await getOwnerSession();
  if ("response" in authResult) {
    return authResult.response;
  }

  const url = new URL(request.url);
  const format = url.searchParams.get("format") ?? "csv";
  if (format !== "csv" && format !== "xlsx" && format !== "template") {
    return Response.json(
      { error: "Format export harus csv atau xlsx." },
      { status: 400 }
    );
  }

  if (format === "template") {
    const workbookBuffer = await createProductsXlsx([]);
    return new Response(new Uint8Array(workbookBuffer), {
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        "Content-Disposition":
          'attachment; filename="products-template.xlsx"',
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    });
  }

  const search = url.searchParams.get("search")?.trim() ?? "";
  if (search.length > 100) {
    return Response.json(
      { error: "Pencarian maksimal 100 karakter." },
      { status: 400 }
    );
  }

  const categoryIdValue = url.searchParams.get("categoryId");
  let categoryId: number | null = null;
  if (categoryIdValue !== null) {
    if (!/^[1-9]\d*$/.test(categoryIdValue)) {
      return Response.json(
        { error: "Filter kategori tidak valid." },
        { status: 400 }
      );
    }
    categoryId = Number(categoryIdValue);
    if (!Number.isSafeInteger(categoryId) || categoryId > 2_147_483_647) {
      return Response.json(
        { error: "Filter kategori tidak valid." },
        { status: 400 }
      );
    }
  }

  const conditions = [eq(products.tenantId, authResult.session.tenantId)];
  if (categoryId !== null) {
    conditions.push(eq(products.categoryId, categoryId));
  }
  if (search) {
    const searchCondition = or(
      ilike(products.name, `%${search}%`),
      ilike(products.sku, `%${search}%`),
      ilike(products.barcode, `%${search}%`)
    );
    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  const rows = await db
    .select({
      sku: products.sku,
      name: products.name,
      category: categories.name,
      buyPrice: products.costPrice,
      sellPrice: products.sellPrice,
      stock: products.stock,
      expiredAt: products.expiredAt,
      isActive: products.isActive,
    })
    .from(products)
    .leftJoin(
      categories,
      and(
        eq(products.tenantId, categories.tenantId),
        eq(products.categoryId, categories.id)
      )
    )
    .where(and(...conditions))
    .orderBy(asc(products.name), asc(products.id));

  if (format === "xlsx") {
    const workbookBuffer = await createProductsXlsx(rows);
    return new Response(new Uint8Array(workbookBuffer), {
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        "Content-Disposition": 'attachment; filename="products.xlsx"',
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    });
  }

  const lines = [
    PRODUCT_CSV_HEADERS.join(","),
    ...rows.map((product) =>
      [
        product.sku ?? "",
        product.name,
        product.category ?? "",
        product.buyPrice,
        product.sellPrice,
        product.stock,
        product.expiredAt ?? "",
        product.isActive ? "active" : "inactive",
      ]
        .map(csvCell)
        .join(",")
    ),
  ];

  return new Response(`\uFEFF${lines.join("\r\n")}\r\n`, {
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      "Content-Disposition": 'attachment; filename="products.csv"',
      "Content-Type": "text/csv; charset=utf-8",
    },
  });
}

export async function POST(request: Request) {
  const authResult = await getOwnerSession();
  if ("response" in authResult) {
    return authResult.response;
  }

  if (request.headers.get("content-type")?.includes("multipart/form-data")) {
    const contentLength = request.headers.get("content-length");
    if (contentLength && Number(contentLength) > MAX_IMPORT_BODY_BYTES) {
      return Response.json(
        { error: "Ukuran file import melebihi batas." },
        { status: 413 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return Response.json(
        { error: "Pilih file XLSX yang akan diperiksa." },
        { status: 400 }
      );
    }
    if (
      file.size > MAX_PRODUCT_IMPORT_BYTES ||
      !file.name.toLowerCase().endsWith(".xlsx")
    ) {
      return Response.json(
        { error: "File harus berformat XLSX dan berukuran maksimal 1 MB." },
        { status: 400 }
      );
    }

    let preview;
    try {
      preview = await parseProductsXlsx(await file.arrayBuffer());
    } catch {
      return Response.json(
        { error: "File XLSX tidak valid atau tidak dapat dibaca." },
        { status: 400 }
      );
    }

    const skuValues = preview.rows.flatMap((row) =>
      row.sku ? [row.sku] : []
    );
    const existingSkuRows =
      skuValues.length > 0
        ? await db
            .select({ sku: products.sku })
            .from(products)
            .where(
              and(
                eq(products.tenantId, authResult.session.tenantId),
                inArray(products.sku, skuValues)
              )
            )
        : [];
    const existingSkus = new Set(
      existingSkuRows.flatMap((row) => (row.sku ? [row.sku] : []))
    );
    const updated = preview.rows.filter(
      (row) => row.sku && existingSkus.has(row.sku)
    ).length;

    return Response.json({
      ...preview,
      inserted: preview.rows.length - updated,
      updated,
    });
  }

  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    if (error instanceof CsvRequestError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }

  const parsedRequest = importRequestSchema.safeParse(body);
  if (!parsedRequest.success) {
    return Response.json(
      {
        error: `Data import harus berisi maksimal ${MAX_PRODUCT_CSV_ROWS} baris.`,
      },
      { status: 400 }
    );
  }

  const errors: ProductCsvRowError[] = [];
  const rows: ProductCsvImportRow[] = [];
  const seenSkus = new Set<string>();

  for (const [index, rawRow] of parsedRequest.data.rows.entries()) {
    const rowNumber = getRowNumber(rawRow, index + 2);
    const parsedRow = productCsvImportRowSchema.safeParse(rawRow);
    if (!parsedRow.success) {
      errors.push({
        row: rowNumber,
        message: getRowValidationMessage(parsedRow.error),
      });
      continue;
    }

    if (parsedRow.data.sku && seenSkus.has(parsedRow.data.sku)) {
      errors.push({
        row: parsedRow.data.row,
        message: `SKU "${parsedRow.data.sku}" muncul lebih dari sekali di file.`,
      });
      continue;
    }

    if (parsedRow.data.sku) {
      seenSkus.add(parsedRow.data.sku);
    }
    rows.push(parsedRow.data);
  }

  const emptySummary: ProductCsvImportSummary = {
    inserted: 0,
    updated: 0,
    createdCategories: 0,
    errors,
  };
  if (rows.length === 0) {
    return Response.json(emptySummary);
  }

  const summary = await db.transaction(async (tx) => {
    const categoryNames = new Map<string, string>();
    for (const row of rows) {
      if (row.category) {
        const normalized = normalizeCategoryName(row.category);
        if (!categoryNames.has(normalized)) {
          categoryNames.set(normalized, row.category);
        }
      }
    }

    const normalizedCategoryNames = [...categoryNames.keys()];
    let createdCategories = 0;
    let categoryMatches =
      normalizedCategoryNames.length > 0
        ? await tx
            .select({
              id: categories.id,
              name: categories.name,
              isActive: categories.isActive,
            })
            .from(categories)
            .where(
              and(
                eq(categories.tenantId, authResult.session.tenantId),
                inArray(
                  sql`lower(${categories.name})`,
                  normalizedCategoryNames
                )
              )
            )
            .orderBy(desc(categories.isActive), asc(categories.id))
        : [];

    const matchedCategoryNames = new Set(
      categoryMatches.map((category) =>
        normalizeCategoryName(category.name)
      )
    );
    const missingCategories = [...categoryNames.entries()]
      .filter(([normalized]) => !matchedCategoryNames.has(normalized))
      .map(([, name]) => ({
        tenantId: authResult.session.tenantId,
        name,
      }));

    if (missingCategories.length > 0) {
      const insertedCategories = await tx
        .insert(categories)
        .values(missingCategories)
        .onConflictDoNothing()
        .returning({ id: categories.id });
      createdCategories = insertedCategories.length;

      categoryMatches = await tx
        .select({
          id: categories.id,
          name: categories.name,
          isActive: categories.isActive,
        })
        .from(categories)
        .where(
          and(
            eq(categories.tenantId, authResult.session.tenantId),
            inArray(sql`lower(${categories.name})`, normalizedCategoryNames)
          )
        )
        .orderBy(desc(categories.isActive), asc(categories.id));
    }

    const categoryByName = new Map<
      string,
      { id: number; isActive: boolean }
    >();
    for (const category of categoryMatches) {
      const normalized = normalizeCategoryName(category.name);
      if (!categoryByName.has(normalized)) {
        categoryByName.set(normalized, {
          id: category.id,
          isActive: category.isActive,
        });
      }
    }

    const inactiveCategoryIds = [
      ...new Set(
        rows.flatMap((row) => {
          if (!row.category) {
            return [];
          }
          const category = categoryByName.get(
            normalizeCategoryName(row.category)
          );
          return category && !category.isActive ? [category.id] : [];
        })
      ),
    ];
    if (inactiveCategoryIds.length > 0) {
      await tx
        .update(categories)
        .set({ isActive: true })
        .where(
          and(
            eq(categories.tenantId, authResult.session.tenantId),
            inArray(categories.id, inactiveCategoryIds)
          )
        );
    }

    const productsToImport = rows.flatMap((row) => {
      const category = row.category
        ? categoryByName.get(normalizeCategoryName(row.category))
        : null;
      if (row.category && !category) {
        errors.push({
          row: row.row,
          message: `Kategori "${row.category}" tidak dapat dibuat atau ditemukan.`,
        });
        return [];
      }

      return [
        {
          tenantId: authResult.session.tenantId,
          categoryId: category?.id ?? null,
          name: row.name,
          sku: row.sku || null,
          costPrice: row.buy_price,
          sellPrice: row.sell_price,
          stock: row.stock,
          expiredAt: row.expired_at || null,
          isActive: row.status === "active",
        },
      ];
    });

    const productsWithSku = productsToImport.filter(
      (product) => product.sku !== null
    );
    const productsWithoutSku = productsToImport.filter(
      (product) => product.sku === null
    );
    const skuValues = productsWithSku.flatMap((product) =>
      product.sku ? [product.sku] : []
    );
    const existingSkuRows =
      skuValues.length > 0
        ? await tx
            .select({ sku: products.sku })
            .from(products)
            .where(
              and(
                eq(products.tenantId, authResult.session.tenantId),
                inArray(products.sku, skuValues)
              )
            )
        : [];
    const existingSkus = new Set(
      existingSkuRows.flatMap((product) => (product.sku ? [product.sku] : []))
    );

    let inserted = 0;
    let updated = 0;
    if (productsWithoutSku.length > 0) {
      const createdProducts = await tx
        .insert(products)
        .values(productsWithoutSku)
        .returning({ id: products.id });
      inserted += createdProducts.length;
    }
    if (productsWithSku.length > 0) {
      const upsertedProducts = await tx
        .insert(products)
        .values(productsWithSku)
        .onConflictDoUpdate({
          target: [products.tenantId, products.sku],
          set: {
            name: sql`excluded.name`,
            categoryId: sql`excluded.category_id`,
            costPrice: sql`excluded.cost_price`,
            sellPrice: sql`excluded.sell_price`,
            stock: sql`excluded.stock`,
            expiredAt: sql`excluded.expired_at`,
            isActive: sql`excluded.is_active`,
          },
        })
        .returning({ sku: products.sku });

      for (const product of upsertedProducts) {
        if (product.sku && existingSkus.has(product.sku)) {
          updated += 1;
        } else {
          inserted += 1;
        }
      }
    }

    return { inserted, updated, createdCategories, errors };
  });

  revalidatePath("/products");
  return Response.json(summary);
}
