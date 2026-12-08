export type ProductListItem = {
  id: number;
  name: string;
  barcode: string | null;
  sku: string | null;
  categoryId: number | null;
  categoryName: string | null;
  costPrice: number;
  sellPrice: number;
  stock: number;
  imageUrl: string | null;
  expiredAt: string | null;
};

export type ProductCategoryItem = {
  id: number;
  name: string;
};

export type ProductActionResult =
  | { success: true; message: string }
  | { success: false; message: string };
