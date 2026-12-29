import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseProductCsv,
  PRODUCT_CSV_HEADERS,
} from "./product-csv";

const header = PRODUCT_CSV_HEADERS.join(",");

describe("parseProductCsv", () => {
  it("parses BOM, quoted commas, escaped quotes, and CRLF rows", () => {
    const preview = parseProductCsv(
      `\uFEFF${header}\r\nSKU-1,"Kopi, ""Arabica""",Minuman,12500,18000,4,2026-12-31,ACTIVE\r\n`
    );

    assert.equal(preview.canImport, true);
    assert.equal(preview.rowCount, 1);
    assert.deepEqual(preview.errors, []);
    assert.deepEqual(preview.rows[0], {
      row: 2,
      sku: "SKU-1",
      name: 'Kopi, "Arabica"',
      category: "Minuman",
      buy_price: 12_500,
      sell_price: 18_000,
      stock: 4,
      expired_at: "2026-12-31",
      status: "active",
    });
  });

  it("reports invalid values and duplicate SKUs with source row numbers", () => {
    const preview = parseProductCsv(
      `${header}\nSKU-1,Produk A,,100,200,1,,active\nSKU-1,Produk B,,100,200,1,,active\nSKU-2,Produk C,,100,not-price,1,,active`
    );

    assert.deepEqual(
      preview.rows.map((row) => row.name),
      ["Produk A"]
    );
    assert.deepEqual(
      preview.errors.map((error) => error.row),
      [3, 4]
    );
    assert.equal(preview.canImport, true);
  });

  it("rejects incomplete or unexpected headers before importing", () => {
    const preview = parseProductCsv(
      "sku,name,category,buy_price,sell_price,stock,expired_at,photo"
    );

    assert.equal(preview.canImport, false);
    assert.equal(preview.rows.length, 0);
    assert.equal(preview.errors[0]?.row, 1);
  });

  it("reports malformed quotes and CSV files without product rows", () => {
    const malformed = parseProductCsv(
      `${header}\n, "Nama",,0,0,0,,active`
    );
    assert.equal(malformed.rows.length, 0);
    assert.equal(malformed.errors[0]?.row, 2);

    const empty = parseProductCsv(header);
    assert.equal(empty.canImport, false);
    assert.match(empty.errors[0]?.message ?? "", /tidak berisi baris produk/);
  });

  it("removes the spreadsheet formula guard when parsing exported text", () => {
    const preview = parseProductCsv(
      `${header}\n"'=SUM(1,1)","'=SUM(1,1)",,0,0,0,,active`
    );

    assert.equal(preview.rows[0]?.sku, "=SUM(1,1)");
    assert.equal(preview.rows[0]?.name, "=SUM(1,1)");
  });
});
