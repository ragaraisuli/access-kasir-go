"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { members, tenants } from "@/db/schema";
import { queryMemberList } from "@/lib/member-data";
import { requireStoreSession } from "@/lib/session";

const MAX_INTEGER = 2_147_483_647;

const memberFiltersSchema = z.object({
  search: z.string().trim().max(100),
  status: z.enum(["all", "active", "inactive"]),
  page: z.number().int().min(1).max(10_000),
});

const memberFieldsSchema = z.object({
  name: z.string().trim().min(1, "Nama member wajib diisi.").max(120),
  phone: z.string().trim().min(1, "Nomor HP wajib diisi.").max(40),
});

const memberIdSchema = z.number().int().positive();

export type MemberActionResult =
  | { success: true; message: string }
  | { success: false; message: string };

export type MemberListResult =
  | { success: true; data: Awaited<ReturnType<typeof queryMemberList>> }
  | { success: false; message: string };

export async function getMemberList(input: unknown): Promise<MemberListResult> {
  const session = await requireStoreSession();
  const parsed = memberFiltersSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, message: "Filter member tidak valid." };
  }

  const data = await queryMemberList(
    session.tenantId,
    session.role,
    parsed.data
  );
  return { success: true, data };
}

export async function createMember(input: unknown): Promise<MemberActionResult> {
  const session = await requireStoreSession();
  const parsed = memberFieldsSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Data member tidak valid.",
    };
  }

  await db.insert(members).values({
    tenantId: session.tenantId,
    name: parsed.data.name,
    phone: parsed.data.phone,
    totalPoints: 0,
  });

  revalidatePath("/members");
  return { success: true, message: "Member berhasil ditambahkan." };
}

export async function updateMember(input: unknown): Promise<MemberActionResult> {
  const session = await requireStoreSession();
  if (session.role !== "owner") {
    return {
      success: false,
      message: "Hanya Owner yang dapat mengubah data member.",
    };
  }

  const parsed = z
    .object({
      id: memberIdSchema,
      name: z.string().trim().min(1, "Nama member wajib diisi.").max(120),
      phone: z.string().trim().min(1, "Nomor HP wajib diisi.").max(40),
    })
    .safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Data member tidak valid.",
    };
  }

  const [updated] = await db
    .update(members)
    .set({ name: parsed.data.name, phone: parsed.data.phone })
    .where(
      and(
        eq(members.id, parsed.data.id),
        eq(members.tenantId, session.tenantId)
      )
    )
    .returning({ id: members.id });

  if (!updated) {
    return { success: false, message: "Member tidak ditemukan." };
  }

  revalidatePath("/members");
  return { success: true, message: "Data member berhasil diperbarui." };
}

export async function setMemberActive(
  input: unknown
): Promise<MemberActionResult> {
  const session = await requireStoreSession();
  if (session.role !== "owner") {
    return {
      success: false,
      message: "Hanya Owner yang dapat mengubah status member.",
    };
  }

  const parsed = z
    .object({
      id: memberIdSchema,
      isActive: z.boolean(),
    })
    .safeParse(input);

  if (!parsed.success) {
    return { success: false, message: "Status member tidak valid." };
  }

  const [updated] = await db
    .update(members)
    .set({ isActive: parsed.data.isActive })
    .where(
      and(
        eq(members.id, parsed.data.id),
        eq(members.tenantId, session.tenantId)
      )
    )
    .returning({ id: members.id });

  if (!updated) {
    return { success: false, message: "Member tidak ditemukan." };
  }

  revalidatePath("/members");
  return {
    success: true,
    message: `Member berhasil ${
      parsed.data.isActive ? "diaktifkan" : "dinonaktifkan"
    }.`,
  };
}

export async function updateMemberPointSettings(
  input: unknown
): Promise<MemberActionResult> {
  const session = await requireStoreSession();
  if (session.role !== "owner") {
    return {
      success: false,
      message: "Hanya Owner yang dapat mengatur poin toko.",
    };
  }

  const parsed = z
    .object({
      pointsPerAmount: z.number().int().min(1).max(MAX_INTEGER),
      pointsEarned: z.number().int().min(1).max(MAX_INTEGER),
      pointValueRupiah: z.number().int().min(1).max(MAX_INTEGER),
    })
    .safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message: "Pengaturan poin harus berupa bilangan bulat positif.",
    };
  }

  const [updated] = await db
    .update(tenants)
    .set(parsed.data)
    .where(eq(tenants.id, session.tenantId))
    .returning({ id: tenants.id });

  if (!updated) {
    return { success: false, message: "Toko aktif tidak ditemukan." };
  }

  revalidatePath("/members");
  revalidatePath("/pos");
  return { success: true, message: "Pengaturan poin berhasil disimpan." };
}
