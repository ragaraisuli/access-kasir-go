import { z } from "zod";

export const MAX_PRODUCT_IMPORT_BYTES = 1_000_000;
export const MAX_PRODUCT_CSV_ROWS = 1_000;
export const PRODUCT_CSV_HEADERS = [
  "sku",
  "name",
  "category",
  "buy_price",
  "sell_price",
  "stock",
  "expired_at",
  "status",
] as const;

const MAX_INTEGER = 2_147_483_647;

export const productCsvImportRowSchema = z
  .object({
    row: z.number().int().positive(),
    sku: z.string().trim().max(80),
    name: z.string().trim().min(1).max(120),
    category: z.string().trim().max(80),
    buy_price: z.number().int().min(0).max(MAX_INTEGER),
    sell_price: z.number().int().min(0).max(MAX_INTEGER),
    stock: z.number().int().min(0).max(MAX_INTEGER),
    expired_at: z.string().refine(
      (value) => value === "" || z.iso.date().safeParse(value).success
    ),
    status: z.enum(["active", "inactive"]),
  })
  .strict();

export const productCsvImportSummarySchema = z.object({
  inserted: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
  createdCategories: z.number().int().nonnegative(),
  errors: z.array(
    z.object({
      row: z.number().int().nonnegative(),
      message: z.string(),
    })
  ),
});

export const productCsvImportPreviewSchema = z.object({
  rows: z.array(productCsvImportRowSchema),
  errors: z.array(
    z.object({
      row: z.number().int().nonnegative(),
      message: z.string(),
    })
  ),
  rowCount: z.number().int().nonnegative(),
  canImport: z.boolean(),
  inserted: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
});

export type ProductCsvImportRow = z.infer<typeof productCsvImportRowSchema>;
export type ProductCsvImportPreview = z.infer<
  typeof productCsvImportPreviewSchema
>;
export type ProductCsvImportSummary = z.infer<
  typeof productCsvImportSummarySchema
>;
export type ProductCsvRowError = ProductCsvImportSummary["errors"][number];
export type ProductCsvPreview = {
  rows: ProductCsvImportRow[];
  errors: ProductCsvRowError[];
  rowCount: number;
  canImport: boolean;
};

type CsvRecord = {
  row: number;
  cells: string[];
  invalid: boolean;
};

function readCsvRecords(source: string) {
  const records: CsvRecord[] = [];
  const errors: ProductCsvRowError[] = [];
  let cells: string[] = [];
  let field = "";
  let inQuotes = false;
  let afterQuote = false;
  let invalid = false;
  let line = 1;
  let recordStartLine = 1;

  function finishRecord() {
    cells.push(field);
    if (cells.some((cell) => cell.trim() !== "")) {
      records.push({ row: recordStartLine, cells, invalid });
      if (invalid) {
        errors.push({
          row: recordStartLine,
          message: "Format tanda kutip CSV tidak valid.",
        });
      }
    }
    cells = [];
    field = "";
    afterQuote = false;
    invalid = false;
  }

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];

    if (inQuotes) {
      if (character === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
          afterQuote = true;
        }
      } else if (character === "\r" || character === "\n") {
        field += "\n";
        if (character === "\r" && source[index + 1] === "\n") {
          index += 1;
        }
        line += 1;
      } else {
        field += character;
      }
      continue;
    }

    if (afterQuote) {
      if (character === "," || character === "\r" || character === "\n") {
        afterQuote = false;
      } else if (/\s/.test(character)) {
        continue;
      } else {
        invalid = true;
        afterQuote = false;
        field += character;
        continue;
      }
    }

    if (character === '"' && field.length === 0) {
      inQuotes = true;
    } else if (character === '"') {
      invalid = true;
      field += character;
    } else if (character === ",") {
      cells.push(field);
      field = "";
    } else if (character === "\r" || character === "\n") {
      finishRecord();
      if (character === "\r" && source[index + 1] === "\n") {
        index += 1;
      }
      line += 1;
      recordStartLine = line;
    } else {
      field += character;
    }
  }

  if (inQuotes) {
    errors.push({
      row: recordStartLine,
      message: "Tanda kutip CSV belum ditutup.",
    });
  } else if (field.length > 0 || cells.length > 0 || invalid) {
    finishRecord();
  }

  return { records, errors };
}

function parseIntegerCell(value: string) {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed <= MAX_INTEGER
    ? parsed
    : null;
}

function unescapeSpreadsheetText(value: string) {
  if (value.startsWith("''")) {
    return value.slice(1);
  }
  return /^'[\s]*[=+\-@]/.test(value) ? value.slice(1) : value;
}

function getIssueMessage(error: z.ZodError) {
  return error.issues
    .map((issue) => {
      const field = issue.path[0];
      if (field === "name") return "Nama produk wajib diisi (maks. 120 karakter).";
      if (field === "sku") return "SKU maksimal 80 karakter.";
      if (field === "category") return "Nama kategori maksimal 80 karakter.";
      if (field === "expired_at") return "Tanggal kedaluwarsa harus YYYY-MM-DD.";
      if (field === "status") return "Status harus active atau inactive.";
      if (field === "buy_price") return "Harga beli harus bilangan Rupiah bulat yang valid.";
      if (field === "sell_price") return "Harga jual harus bilangan Rupiah bulat yang valid.";
      if (field === "stock") return "Stok harus bilangan bulat non-negatif.";
      return "Data produk tidak valid.";
    })
    .join(" ");
}

export function parseProductCsv(source: string): ProductCsvPreview {
  const parsedRecords = readCsvRecords(source.replace(/^\uFEFF/, ""));
  const errors = [...parsedRecords.errors];
  const [headerRecord, ...dataRecords] = parsedRecords.records;

  if (!headerRecord) {
    return {
      rows: [],
      errors: [{ row: 1, message: "File CSV tidak berisi header." }],
      rowCount: 0,
      canImport: false,
    };
  }

  if (headerRecord.invalid) {
    return {
      rows: [],
      errors,
      rowCount: dataRecords.length,
      canImport: false,
    };
  }

  const headers = headerRecord.cells.map((cell) => cell.trim().toLowerCase());
  const allowedHeaders = new Set<string>(PRODUCT_CSV_HEADERS);
  const missingHeaders = PRODUCT_CSV_HEADERS.filter(
    (header) => !headers.includes(header)
  );
  const unknownHeaders = headers.filter((header) => !allowedHeaders.has(header));

  if (
    missingHeaders.length > 0 ||
    unknownHeaders.length > 0 ||
    new Set(headers).size !== headers.length
  ) {
    errors.push({
      row: headerRecord.row,
      message: "Header harus berisi satu kali setiap kolom template CSV.",
    });
    return {
      rows: [],
      errors: errors.sort((left, right) => left.row - right.row),
      rowCount: dataRecords.length,
      canImport: false,
    };
  }

  const columnIndex = new Map(headers.map((header, index) => [header, index]));
  const rows: ProductCsvImportRow[] = [];
  const seenSkus = new Set<string>();
  const rowCount = dataRecords.length;
  const exceededRowLimit = rowCount > MAX_PRODUCT_CSV_ROWS;
  if (rowCount === 0 && errors.length === 0) {
    errors.push({
      row: headerRecord.row + 1,
      message: "CSV tidak berisi baris produk.",
    });
  }

  for (const [index, record] of dataRecords.entries()) {
    if (index >= MAX_PRODUCT_CSV_ROWS) {
      if (index === MAX_PRODUCT_CSV_ROWS) {
        errors.push({
          row: record.row,
          message: `Maksimal ${MAX_PRODUCT_CSV_ROWS} baris produk per file.`,
        });
      }
      continue;
    }

    if (record.invalid) {
      continue;
    }

    if (record.cells.length !== headers.length) {
      errors.push({
        row: record.row,
        message: "Jumlah kolom tidak sesuai dengan header CSV.",
      });
      continue;
    }

    const valueFor = (header: (typeof PRODUCT_CSV_HEADERS)[number]) => {
      const index = columnIndex.get(header);
      return index === undefined ? "" : (record.cells[index] ?? "");
    };
    const numberErrors: string[] = [];
    const parseNumber = (header: "buy_price" | "sell_price" | "stock") => {
      const value = parseIntegerCell(valueFor(header));
      if (value === null) {
        numberErrors.push(
          header === "buy_price"
            ? "Harga beli harus bilangan Rupiah bulat non-negatif."
            : header === "sell_price"
              ? "Harga jual harus bilangan Rupiah bulat non-negatif."
              : "Stok harus bilangan bulat non-negatif."
        );
        return 0;
      }
      return value;
    };

    const candidate = {
      row: record.row,
      sku: unescapeSpreadsheetText(valueFor("sku")).trim(),
      name: unescapeSpreadsheetText(valueFor("name")).trim(),
      category: unescapeSpreadsheetText(valueFor("category")).trim(),
      buy_price: parseNumber("buy_price"),
      sell_price: parseNumber("sell_price"),
      stock: parseNumber("stock"),
      expired_at: valueFor("expired_at").trim(),
      status: valueFor("status").trim().toLowerCase(),
    };

    if (numberErrors.length > 0) {
      errors.push({ row: record.row, message: numberErrors.join(" ") });
      continue;
    }

    const parsedRow = productCsvImportRowSchema.safeParse(candidate);
    if (!parsedRow.success) {
      errors.push({
        row: record.row,
        message: getIssueMessage(parsedRow.error),
      });
      continue;
    }

    if (parsedRow.data.sku && seenSkus.has(parsedRow.data.sku)) {
      errors.push({
        row: record.row,
        message: `SKU "${parsedRow.data.sku}" muncul lebih dari sekali di file.`,
      });
      continue;
    }

    if (parsedRow.data.sku) {
      seenSkus.add(parsedRow.data.sku);
    }
    rows.push(parsedRow.data);
  }

  return {
    rows,
    errors: errors.sort((left, right) => left.row - right.row),
    rowCount,
    canImport: !exceededRowLimit && rows.length > 0,
  };
}

export const PRODUCT_CSV_TEMPLATE =
  `\uFEFF${PRODUCT_CSV_HEADERS.join(",")}\n` +
  ",Contoh produk,,0,0,0,,active\n";
