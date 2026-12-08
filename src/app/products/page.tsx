import { Suspense } from "react";
import { and, asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { AppShell } from "@/app/_components/app-shell";
import { ProductManager } from "@/app/_components/product-manager";
import { db } from "@/db";
import { categories, products } from "@/db/schema";
import { getStoreSessionContext } from "@/lib/session";

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#F5F2ED] px-4 text-[#5C0012]">
          <p role="status">Memuat produk...</p>
        </main>
      }
    >
      <ProductsContent />
    </Suspense>
  );
}

async function ProductsContent() {
  const storeSession = await getStoreSessionContext();

  if (!storeSession) {
    redirect("/login");
  }

  const [productRows, categoryRows] = await Promise.all([
    db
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
      .where(
        and(
          eq(products.tenantId, storeSession.tenantId),
          eq(products.isActive, true)
        )
      )
      .orderBy(asc(products.name))
      .limit(1000),
    db
      .select({
        id: categories.id,
        name: categories.name,
      })
      .from(categories)
      .where(
        and(
          eq(categories.tenantId, storeSession.tenantId),
          eq(categories.isActive, true)
        )
      )
      .orderBy(asc(categories.name)),
  ]);

  return (
    <AppShell role={storeSession.role} storeName={storeSession.name}>
      <ProductManager
        categories={categoryRows}
        initialProducts={productRows}
        role={storeSession.role}
      />
    </AppShell>
  );
}
