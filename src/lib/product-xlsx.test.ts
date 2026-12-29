import assert from "node:assert/strict";
import { describe, it } from "node:test";
import ExcelJS from "exceljs";
import { createProductsXlsx, parseProductsXlsx } from "./product-xlsx";
import { PRODUCT_CSV_HEADERS } from "./product-csv";

describe("createProductsXlsx", () => {
  it("writes a valid workbook with separate columns and numeric price/stock cells", async () => {
    const output = await createProductsXlsx([
      {
        sku: "SKU-1",
        name: "Kopi",
        category: "Minuman",
        buyPrice: 12_500,
        sellPrice: 18_000,
        stock: 7,
        expiredAt: "2027-01-30",
        isActive: true,
      },
    ]);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(output);
    const worksheet = workbook.getWorksheet("Products");
    assert.ok(worksheet);
    assert.deepEqual(
      Array.from({ length: 8 }, (_, index) =>
        worksheet.getRow(1).getCell(index + 1).value
      ),
      [
        "sku",
        "name",
        "category",
        "buy_price",
        "sell_price",
        "stock",
        "expired_at",
        "status",
      ]
    );
    assert.deepEqual(
      Array.from({ length: 8 }, (_, index) =>
        worksheet.getRow(2).getCell(index + 1).value
      ),
      [
        "SKU-1",
        "Kopi",
        "Minuman",
        12_500,
        18_000,
        7,
        "2027-01-30",
        "active",
      ]
    );
    assert.equal(worksheet.getCell("D2").type, ExcelJS.ValueType.Number);
    assert.equal(worksheet.getCell("E2").type, ExcelJS.ValueType.Number);
    assert.equal(worksheet.getCell("F2").type, ExcelJS.ValueType.Number);
  });

  it("parses the first sheet and validates XLSX rows with worksheet line numbers", async () => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Products");
    worksheet.addRow([...PRODUCT_CSV_HEADERS]);
    worksheet.addRow([
      "SKU-1",
      "Kopi",
      "Minuman",
      12_500,
      18_000,
      7,
      "2026-12-31",
      "active",
    ]);
    worksheet.addRow([
      "SKU-2",
      "Produk invalid",
      "",
      -1,
      100,
      1.5,
      "2026-02-30",
      "active",
    ]);
    const output = await workbook.xlsx.writeBuffer();
    const preview = await parseProductsXlsx(new Uint8Array(output));

    assert.equal(preview.rowCount, 2);
    assert.equal(preview.canImport, true);
    assert.equal(preview.rows.length, 1);
    assert.equal(preview.rows[0]?.row, 2);
    assert.equal(preview.rows[0]?.buy_price, 12_500);
    assert.equal(preview.errors[0]?.row, 3);
    assert.match(preview.errors[0]?.message ?? "", /Harga beli/);
  });
});
