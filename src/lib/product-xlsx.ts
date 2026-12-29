import ExcelJS from "exceljs";
import {
  MAX_PRODUCT_CSV_ROWS,
  PRODUCT_CSV_HEADERS,
  productCsvImportRowSchema,
} from "@/lib/product-csv";
import type {
  ProductCsvImportRow,
  ProductCsvRowError,
} from "@/lib/product-csv";

const MAX_INTEGER = 2_147_483_647;

export type ProductSpreadsheetRow = {
  sku: string | null;
  name: string;
  category: string | null;
  buyPrice: number;
  sellPrice: number;
  stock: number;
  expiredAt: string | null;
  isActive: boolean;
};

export type ProductXlsxPreview = {
  rows: ProductCsvImportRow[];
  errors: ProductCsvRowError[];
  rowCount: number;
  canImport: boolean;
};

function getCellText(value: ExcelJS.CellValue) {
  if (value === null || value === undefined) {
    return "";
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  if (typeof value === "object" && "richText" in value) {
    return value.richText.map((item) => item.text).join("");
  }
  return "";
}

function getInteger(value: ExcelJS.CellValue) {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 && value <= MAX_INTEGER
      ? value
      : null;
  }
  const text = getCellText(value).trim();
  if (!/^\d+$/.test(text)) {
    return null;
  }
  const number = Number(text);
  return Number.isSafeInteger(number) && number <= MAX_INTEGER ? number : null;
}

function getDateText(value: ExcelJS.CellValue) {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return getCellText(value).trim();
}

function getValidationMessage(error: { issues: { path: PropertyKey[]; message: string }[] }) {
  const messages = error.issues.map((issue) => {
    const field = issue.path[0];
    if (field === "name") return "Nama produk wajib diisi (maks. 120 karakter).";
    if (field === "sku") return "SKU maksimal 80 karakter.";
    if (field === "category") return "Nama kategori maksimal 80 karakter.";
    if (field === "expired_at") return "Tanggal kedaluwarsa harus YYYY-MM-DD.";
    if (field === "status") return "Status harus active atau inactive.";
    if (field === "buy_price") return "Harga beli harus bilangan Rupiah bulat non-negatif.";
    if (field === "sell_price") return "Harga jual harus bilangan Rupiah bulat non-negatif.";
    if (field === "stock") return "Stok harus bilangan bulat non-negatif.";
    return "Data produk tidak valid.";
  });
  return messages.join(" ");
}

export async function parseProductsXlsx(
  input: ArrayBuffer | Uint8Array
): Promise<ProductXlsxPreview> {
  const workbook = new ExcelJS.Workbook();
  const bytes = input instanceof ArrayBuffer ? new Uint8Array(input) : input;
  const workbookBuffer = new Uint8Array(bytes);
  await workbook.xlsx.load(
    workbookBuffer.buffer as Parameters<typeof workbook.xlsx.load>[0]
  );
  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    return {
      rows: [],
      errors: [{ row: 1, message: "Workbook tidak memiliki sheet." }],
      rowCount: 0,
      canImport: false,
    };
  }

  const headerRow = worksheet.getRow(1);
  const headerEntries: Array<{ name: string; column: number }> = [];
  for (let column = 1; column <= worksheet.columnCount; column += 1) {
    const name = getCellText(headerRow.getCell(column).value)
      .trim()
      .toLowerCase();
    if (name) {
      headerEntries.push({ name, column });
    }
  }
  const actualHeaders = headerEntries.map((entry) => entry.name);
  const allowedHeaders = new Set<string>(PRODUCT_CSV_HEADERS);
  const missingHeaders = PRODUCT_CSV_HEADERS.filter(
    (header) => !actualHeaders.includes(header)
  );
  const unknownHeaders = actualHeaders.filter(
    (header) => !allowedHeaders.has(header)
  );
  if (
    missingHeaders.length > 0 ||
    unknownHeaders.length > 0 ||
    new Set(actualHeaders).size !== actualHeaders.length ||
    actualHeaders.length !== PRODUCT_CSV_HEADERS.length
  ) {
    return {
      rows: [],
      errors: [
        {
          row: 1,
          message: "Header harus berisi satu kali setiap kolom template XLSX.",
        },
      ],
      rowCount: Math.max(worksheet.rowCount - 1, 0),
      canImport: false,
    };
  }

  const columnIndex = new Map(
    headerEntries.map((entry) => [entry.name, entry.column])
  );
  const rows: ProductCsvImportRow[] = [];
  const errors: ProductCsvRowError[] = [];
  const seenSkus = new Set<string>();
  const records = [];
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const worksheetRow = worksheet.getRow(rowNumber);
    const cellValues = actualHeaders.map((header) => {
      const column = columnIndex.get(header);
      return column === undefined ? null : worksheetRow.getCell(column).value;
    });
    if (cellValues.every((value) => getCellText(value).trim() === "")) {
      continue;
    }
    records.push({ rowNumber, worksheetRow });
  }

  const rowCount = records.length;
  if (rowCount === 0) {
    errors.push({
      row: 2,
      message: "Workbook tidak berisi baris produk.",
    });
  }

  for (const [index, record] of records.entries()) {
    if (index >= MAX_PRODUCT_CSV_ROWS) {
      if (index === MAX_PRODUCT_CSV_ROWS) {
        errors.push({
          row: record.rowNumber,
          message: `Maksimal ${MAX_PRODUCT_CSV_ROWS} baris produk per file.`,
        });
      }
      continue;
    }

    const cell = (header: (typeof PRODUCT_CSV_HEADERS)[number]) => {
      const column = columnIndex.get(header);
      return column === undefined
        ? null
        : record.worksheetRow.getCell(column).value;
    };
    const numberErrors: string[] = [];
    const integer = (header: "buy_price" | "sell_price" | "stock") => {
      const value = getInteger(cell(header));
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
      row: record.rowNumber,
      sku: getCellText(cell("sku")).trim(),
      name: getCellText(cell("name")).trim(),
      category: getCellText(cell("category")).trim(),
      buy_price: integer("buy_price"),
      sell_price: integer("sell_price"),
      stock: integer("stock"),
      expired_at: getDateText(cell("expired_at")),
      status: getCellText(cell("status")).trim().toLowerCase(),
    };

    if (numberErrors.length > 0) {
      errors.push({ row: record.rowNumber, message: numberErrors.join(" ") });
      continue;
    }
    const parsedRow = productCsvImportRowSchema.safeParse(candidate);
    if (!parsedRow.success) {
      errors.push({
        row: record.rowNumber,
        message: getValidationMessage(parsedRow.error),
      });
      continue;
    }
    if (parsedRow.data.sku && seenSkus.has(parsedRow.data.sku)) {
      errors.push({
        row: record.rowNumber,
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
    errors,
    rowCount,
    canImport: rowCount <= MAX_PRODUCT_CSV_ROWS && rows.length > 0,
  };
}

export async function createProductsXlsx(rows: ProductSpreadsheetRow[]) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Products");
  worksheet.columns = [
    { header: "sku", key: "sku", width: 20 },
    { header: "name", key: "name", width: 32 },
    { header: "category", key: "category", width: 24 },
    { header: "buy_price", key: "buy_price", width: 16 },
    { header: "sell_price", key: "sell_price", width: 16 },
    { header: "stock", key: "stock", width: 12 },
    { header: "expired_at", key: "expired_at", width: 16 },
    { header: "status", key: "status", width: 14 },
  ];
  worksheet.addRows(
    rows.map((product) => ({
      sku: product.sku ?? "",
      name: product.name,
      category: product.category ?? "",
      buy_price: product.buyPrice,
      sell_price: product.sellPrice,
      stock: product.stock,
      expired_at: product.expiredAt ?? "",
      status: product.isActive ? "active" : "inactive",
    }))
  );
  return workbook.xlsx.writeBuffer();
}
