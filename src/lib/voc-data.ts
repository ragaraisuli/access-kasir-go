import "server-only";

import { and, avg, count, desc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { feedbacks, tenants } from "@/db/schema";
import type {
  FeedbackEntry,
  PublicFeedbackTenant,
  VocFilters,
  VocManagementData,
} from "@/lib/voc-types";

const PAGE_SIZE = 50;

function safeCount(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error("Jumlah ulasan melebihi batas nilai yang didukung.");
  }
  return value;
}

function buildVocWhere(tenantId: number, filters: VocFilters) {
  const conditions = [eq(feedbacks.tenantId, tenantId)];
  if (filters.status !== "all") {
    conditions.push(eq(feedbacks.status, filters.status));
  }
  if (filters.category !== "all") {
    conditions.push(eq(feedbacks.category, filters.category));
  }
  if (filters.search) {
    conditions.push(
      or(
        ilike(feedbacks.customerName, `%${filters.search}%`),
        ilike(feedbacks.customerPhone, `%${filters.search}%`),
        ilike(feedbacks.message, `%${filters.search}%`)
      )!
    );
  }
  return and(...conditions);
}

export async function queryVocManagementData(
  tenantId: number,
  filters: VocFilters
): Promise<VocManagementData> {
  const [tenantRows, [summary], feedbackRows] = await Promise.all([
    db
      .select({ publicFeedbackToken: tenants.publicFeedbackToken })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1),
    db
      .select({
        totalReviews: count(),
        averageRating: avg(feedbacks.rating),
      })
      .from(feedbacks)
      .where(eq(feedbacks.tenantId, tenantId)),
    db
      .select({
        id: feedbacks.id,
        customerName: feedbacks.customerName,
        customerPhone: feedbacks.customerPhone,
        rating: feedbacks.rating,
        category: feedbacks.category,
        message: feedbacks.message,
        status: feedbacks.status,
        followUpNote: feedbacks.followUpNote,
        createdAt: feedbacks.createdAt,
      })
      .from(feedbacks)
      .where(buildVocWhere(tenantId, filters))
      .orderBy(desc(feedbacks.createdAt), desc(feedbacks.id))
      .limit(PAGE_SIZE + 1)
      .offset((filters.page - 1) * PAGE_SIZE),
  ]);
  const average = Number(summary?.averageRating ?? 0);
  if (!Number.isFinite(average) || average < 0 || average > 5) {
    throw new Error("Nilai rata-rata ulasan tidak valid.");
  }
  const averageRating = Math.round(average * 10) / 10;
  const hasMore = feedbackRows.length > PAGE_SIZE;
  const rows: FeedbackEntry[] = feedbackRows
    .slice(0, PAGE_SIZE)
    .map((feedback) => ({
      ...feedback,
      createdAt: feedback.createdAt.toISOString(),
    }));

  return {
    publicFeedbackToken: tenantRows[0]?.publicFeedbackToken ?? null,
    totalReviews: safeCount(summary?.totalReviews ?? 0),
    averageRating,
    satisfactionPercentage: Math.round((average / 5) * 1000) / 10,
    feedbacks: rows,
    hasMore,
    page: filters.page,
  };
}

export async function queryPublicFeedbackTenant(
  token: string
): Promise<PublicFeedbackTenant | null> {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) {
    return null;
  }

  const [tenant] = await db
    .select({ name: tenants.name })
    .from(tenants)
    .where(eq(tenants.publicFeedbackToken, token))
    .limit(1);

  return tenant ?? null;
}
