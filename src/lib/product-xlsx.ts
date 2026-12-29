import ExcelJS from "exceljs";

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
