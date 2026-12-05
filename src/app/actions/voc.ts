"use server";

import { randomBytes } from "node:crypto";
import { and, count, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { feedbacks, tenants } from "@/db/schema";
import { queryVocManagementData } from "@/lib/voc-data";
import { requireOwnerSession } from "@/lib/session";
import { feedbackCategories } from "@/lib/voc-types";
import type { FeedbackStatus } from "@/lib/voc-types";

const feedbackStatusSchema = z.enum(["new", "in_progress", "resolved"]);
const feedbackCategorySchema = z.enum(feedbackCategories);
const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{40,64}$/);

const vocFiltersSchema = z.object({
  status: z.enum(["all", "new", "in_progress", "resolved"]),
  category: z.enum(["all", ...feedbackCategories]),
  search: z.string().trim().max(120),
  page: z.number().int().min(1).max(10_000),
});

const publicFeedbackSchema = z.object({
  customerName: z.string().trim().min(1, "Nama wajib diisi.").max(120),
  customerPhone: z.string().trim().max(40).nullable(),
  rating: z.number().int().min(1).max(5),
  category: feedbackCategorySchema,
  message: z.string().trim().min(3, "Kritik atau saran minimal 3 karakter.").max(2000),
  companyWebsite: z.string().max(200),
});

const updateFeedbackSchema = z.object({
  id: z.number().int().positive().max(2_147_483_647),
  status: feedbackStatusSchema,
  followUpNote: z.string().trim().max(2000),
});

export type VocManagerResult =
  | {
      success: true;
      data: Awaited<ReturnType<typeof queryVocManagementData>>;
    }
  | { success: false; message: string };

export type VocActionResult =
  | { success: true; message: string }
  | { success: false; message: string };

export type FeedbackTokenResult =
  | { success: true; token: string }
  | { success: false; message: string };

export type PublicFeedbackResult =
  | { success: true; message: string }
  | { success: false; message: string };

export async function getVocManagerData(
  input: unknown
): Promise<VocManagerResult> {
  const session = await requireOwnerSession();
  const parsedFilters = vocFiltersSchema.safeParse(input);
  if (!parsedFilters.success) {
    return { success: false, message: "Filter ulasan tidak valid." };
  }

  const data = await queryVocManagementData(
    session.tenantId,
    parsedFilters.data
  );
  return { success: true, data };
}

export async function updateVocEntry(
  input: unknown
): Promise<VocActionResult> {
  const session = await requireOwnerSession();
  const parsed = updateFeedbackSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Data tindak lanjut tidak valid.",
    };
  }

  const result = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ status: feedbacks.status })
      .from(feedbacks)
      .where(
        and(
          eq(feedbacks.id, parsed.data.id),
          eq(feedbacks.tenantId, session.tenantId)
        )
      )
      .limit(1)
      .for("update");

    if (!existing) {
      return { success: false as const, message: "Ulasan tidak ditemukan." };
    }

    if (!isValidStatusTransition(existing.status, parsed.data.status)) {
      return {
        success: false as const,
        message: "Status selesai tidak dapat dibuka kembali.",
      };
    }

    const [updated] = await tx
      .update(feedbacks)
      .set({
        status: parsed.data.status,
        followUpNote: parsed.data.followUpNote || null,
      })
      .where(
        and(
          eq(feedbacks.id, parsed.data.id),
          eq(feedbacks.tenantId, session.tenantId)
        )
      )
      .returning({ id: feedbacks.id });

    if (!updated) {
      return {
        success: false as const,
        message: "Ulasan tidak dapat diperbarui.",
      };
    }

    return { success: true as const, message: "Tindak lanjut ulasan tersimpan." };
  });

  if (result.success) {
    revalidatePath("/voc");
  }
  return result;
}

function isValidStatusTransition(
  current: FeedbackStatus,
  next: FeedbackStatus
) {
  if (current === next) {
    return true;
  }
  return (
    (current === "new" &&
      (next === "in_progress" || next === "resolved")) ||
    (current === "in_progress" && next === "resolved")
  );
}

function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

export async function getOrCreatePublicFeedbackToken(): Promise<FeedbackTokenResult> {
  const session = await requireOwnerSession();
  const [tenant] = await db
    .select({ publicFeedbackToken: tenants.publicFeedbackToken })
    .from(tenants)
    .where(eq(tenants.id, session.tenantId))
    .limit(1);

  if (!tenant) {
    return { success: false, message: "Toko aktif tidak ditemukan." };
  }
  if (tenant.publicFeedbackToken) {
    return { success: true, token: tenant.publicFeedbackToken };
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const token = randomBytes(32).toString("base64url");
    try {
      const [updated] = await db
        .update(tenants)
        .set({ publicFeedbackToken: token })
        .where(
          and(
            eq(tenants.id, session.tenantId),
            isNull(tenants.publicFeedbackToken)
          )
        )
        .returning({ publicFeedbackToken: tenants.publicFeedbackToken });

      if (updated?.publicFeedbackToken) {
        revalidatePath("/voc");
        return { success: true, token: updated.publicFeedbackToken };
      }

      const [concurrentToken] = await db
        .select({ publicFeedbackToken: tenants.publicFeedbackToken })
        .from(tenants)
        .where(eq(tenants.id, session.tenantId))
        .limit(1);
      if (concurrentToken?.publicFeedbackToken) {
        return { success: true, token: concurrentToken.publicFeedbackToken };
      }
    } catch (error) {
      if (!isUniqueViolation(error) || attempt === 2) {
        throw error;
      }
    }
  }

  return {
    success: false,
    message: "Tautan ulasan belum dapat dibuat. Silakan coba lagi.",
  };
}

export async function submitPublicFeedback(
  tokenInput: unknown,
  input: unknown
): Promise<PublicFeedbackResult> {
  const parsedToken = tokenSchema.safeParse(tokenInput);
  if (!parsedToken.success) {
    return { success: false, message: "Tautan ulasan tidak valid." };
  }

  const parsed = publicFeedbackSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Data ulasan tidak valid.",
    };
  }
  if (parsed.data.companyWebsite.trim()) {
    return { success: false, message: "Formulir tidak valid." };
  }

  const [tenant] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.publicFeedbackToken, parsedToken.data))
    .limit(1);
  if (!tenant) {
    return { success: false, message: "Tautan ulasan tidak ditemukan." };
  }

  const submitted = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`voc-feedback:${tenant.id}`}, 0))`
    );

    const [recent] = await tx
      .select({ count: count() })
      .from(feedbacks)
      .where(
        and(
          eq(feedbacks.tenantId, tenant.id),
          sql`${feedbacks.createdAt} >= now() - interval '1 minute'`
        )
      );
    if ((recent?.count ?? 0) >= 30) {
      return false;
    }

    await tx.insert(feedbacks).values({
      tenantId: tenant.id,
      customerName: parsed.data.customerName,
      customerPhone: parsed.data.customerPhone || null,
      rating: parsed.data.rating,
      category: parsed.data.category,
      message: parsed.data.message,
    });
    return true;
  });

  if (!submitted) {
    return {
      success: false,
      message: "Terlalu banyak ulasan dalam waktu singkat. Coba lagi sebentar.",
    };
  }

  return {
    success: true,
    message: "Terima kasih. Kritik dan saran Anda berhasil dikirim.",
  };
}
