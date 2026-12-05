import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { products, promos } from "@/db/schema";
import type { PromoListItem, PromoProductOption } from "@/lib/promo-types";

export async function queryPromoManagerData(tenantId: number): Promise<{
  promos: PromoListItem[];
  products: PromoProductOption[];
}> {
  const [promoRows, productRows] = await Promise.all([
    db
      .select({
        id: promos.id,
        name: promos.name,
        discountType: promos.discountType,
        discountValue: promos.discountValue,
        targetProductId: promos.targetProductId,
        targetProductName: products.name,
        paymentMethod: promos.paymentMethod,
        code: promos.code,
        isActive: promos.isActive,
      })
      .from(promos)
      .leftJoin(
        products,
        and(
          eq(promos.tenantId, products.tenantId),
          eq(promos.targetProductId, products.id)
        )
      )
      .where(eq(promos.tenantId, tenantId))
      .orderBy(asc(promos.name))
      .limit(1000),
    db
      .select({ id: products.id, name: products.name })
      .from(products)
      .where(
        and(eq(products.tenantId, tenantId), eq(products.isActive, true))
      )
      .orderBy(asc(products.name))
      .limit(1000),
  ]);

  return { promos: promoRows, products: productRows };
}
