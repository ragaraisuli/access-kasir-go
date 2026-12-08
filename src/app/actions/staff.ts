"use server";

import { hashPassword } from "better-auth/crypto";
import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  authAccounts,
  authSessions,
  authUsers,
  storeMemberships,
  tenants,
  transactions,
} from "@/db/schema";
import { getStoreSessionContext } from "@/lib/session";

const MAX_STAFF = 10;

const createStaffSchema = z.object({
  name: z.string().trim().min(1, "Nama staff wajib diisi.").max(120),
  email: z.string().trim().email("Format email tidak valid.").max(320),
  password: z
    .string()
    .min(8, "Password minimal 8 karakter.")
    .max(128, "Password maksimal 128 karakter."),
});

const updateStaffSchema = z.object({
  membershipId: z.number().int().positive("Akun staff tidak valid."),
  name: z.string().trim().min(1, "Nama staff wajib diisi.").max(120),
  email: z.string().trim().email("Format email tidak valid.").max(320),
  isActive: z.boolean(),
});

const membershipIdSchema = z.number().int().positive("Akun staff tidak valid.");

export type StaffActionResult =
  | { success: true; message: string }
  | { success: false; message: string };

type OwnerTenantResult =
  | { tenantId: number }
  | { success: false; message: string };

function formText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

function isForeignKeyViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23503"
  );
}

async function getOwnerTenant(): Promise<OwnerTenantResult> {
  const session = await getStoreSessionContext();

  if (!session) {
    return {
      success: false as const,
      message: "Sesi berakhir. Silakan masuk kembali.",
    };
  }

  if (session.role !== "owner") {
    return {
      success: false as const,
      message: "Hanya Owner yang dapat mengelola akun staff.",
    };
  }

  return { tenantId: session.tenantId };
}

export async function createStaff(
  formData: FormData
): Promise<StaffActionResult> {
  const owner = await getOwnerTenant();
  if ("success" in owner) {
    return owner;
  }

  const parsed = createStaffSchema.safeParse({
    name: formText(formData, "name"),
    email: formText(formData, "email"),
    password: formText(formData, "password"),
  });

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Data staff tidak valid.",
    };
  }

  const email = parsed.data.email.toLowerCase();
  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(parsed.data.password);

  let result: "created" | "tenant-missing" | "email-exists" | "limit-reached";
  try {
    result = await db.transaction(async (tx) => {
      const [tenant] = await tx
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.id, owner.tenantId))
        .for("update")
        .limit(1);

      if (!tenant) {
        return "tenant-missing";
      }

      const [existingUser] = await tx
        .select({ id: authUsers.id })
        .from(authUsers)
        .where(eq(authUsers.email, email))
        .limit(1);

      if (existingUser) {
        return "email-exists";
      }

      const [staffCount] = await tx
        .select({ value: count() })
        .from(storeMemberships)
        .where(
          and(
            eq(storeMemberships.tenantId, owner.tenantId),
            eq(storeMemberships.role, "staff")
          )
        );

      if ((staffCount?.value ?? 0) >= MAX_STAFF) {
        return "limit-reached";
      }

      await tx.insert(authUsers).values({
        id: userId,
        name: parsed.data.name,
        email,
      });

      await tx.insert(authAccounts).values({
        id: crypto.randomUUID(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: passwordHash,
      });

      await tx.insert(storeMemberships).values({
        tenantId: owner.tenantId,
        userId,
        name: parsed.data.name,
        role: "staff",
      });

      return "created";
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        success: false,
        message: "Email tersebut sudah terdaftar. Gunakan email lain.",
      };
    }

    throw error;
  }

  if (result === "tenant-missing") {
    return { success: false, message: "Toko aktif tidak ditemukan." };
  }

  if (result === "email-exists") {
    return {
      success: false,
      message: "Email tersebut sudah terdaftar. Gunakan email lain.",
    };
  }

  if (result === "limit-reached") {
    return {
      success: false,
      message: "Toko sudah mencapai batas 10 akun staff.",
    };
  }

  revalidatePath("/staff");
  return { success: true, message: "Akun staff berhasil ditambahkan." };
}

export async function updateStaff(input: {
  membershipId: number;
  name: string;
  email: string;
  isActive: boolean;
}): Promise<StaffActionResult> {
  const owner = await getOwnerTenant();
  if ("success" in owner) {
    return owner;
  }

  const parsed = updateStaffSchema.safeParse({
    membershipId: input.membershipId,
    name: input.name,
    email: input.email,
    isActive: input.isActive,
  });

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Data staff tidak valid.",
    };
  }

  const normalizedEmail = parsed.data.email.toLowerCase();

  try {
    const result = await db.transaction(async (tx) => {
      const [tenant] = await tx
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.id, owner.tenantId))
        .for("update")
        .limit(1);

      if (!tenant) {
        return "missing" as const;
      }

      const [membership] = await tx
        .select({
          id: storeMemberships.id,
          userId: storeMemberships.userId,
        })
        .from(storeMemberships)
        .where(
          and(
            eq(storeMemberships.id, parsed.data.membershipId),
            eq(storeMemberships.tenantId, owner.tenantId),
            eq(storeMemberships.role, "staff")
          )
        )
        .for("update")
        .limit(1);

      if (!membership) {
        return "missing" as const;
      }

      const [duplicateEmail] = await tx
        .select({ id: authUsers.id })
        .from(authUsers)
        .where(eq(authUsers.email, normalizedEmail))
        .limit(1);

      if (duplicateEmail && duplicateEmail.id !== membership.userId) {
        return "email-exists" as const;
      }

      await tx
        .update(storeMemberships)
        .set({
          name: parsed.data.name,
          isActive: parsed.data.isActive,
        })
        .where(
          and(
            eq(storeMemberships.id, membership.id),
            eq(storeMemberships.tenantId, owner.tenantId),
            eq(storeMemberships.role, "staff")
          )
        );

      await tx
        .update(authUsers)
        .set({
          name: parsed.data.name,
          email: normalizedEmail,
        })
        .where(eq(authUsers.id, membership.userId));

      return "updated" as const;
    });

    if (result === "missing") {
      return { success: false, message: "Akun staff tidak ditemukan." };
    }

    if (result === "email-exists") {
      return {
        success: false,
        message: "Email tersebut sudah digunakan akun lain.",
      };
    }

    revalidatePath("/staff");
    return {
      success: true,
      message: "Data akun staff berhasil diperbarui.",
    };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        success: false,
        message: "Email tersebut sudah digunakan akun lain.",
      };
    }

    throw error;
  }
}

export async function deleteStaff(
  membershipId: number
): Promise<StaffActionResult> {
  const owner = await getOwnerTenant();
  if ("success" in owner) {
    return owner;
  }

  const parsed = membershipIdSchema.safeParse(membershipId);
  if (!parsed.success) {
    return { success: false, message: "Akun staff tidak valid." };
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [tenant] = await tx
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.id, owner.tenantId))
        .for("update")
        .limit(1);

      if (!tenant) {
        return "missing" as const;
      }

      const [membership] = await tx
        .select({
          id: storeMemberships.id,
          userId: storeMemberships.userId,
        })
        .from(storeMemberships)
        .where(
          and(
            eq(storeMemberships.id, parsed.data),
            eq(storeMemberships.tenantId, owner.tenantId),
            eq(storeMemberships.role, "staff")
          )
        )
        .for("update")
        .limit(1);

      if (!membership) {
        return "missing" as const;
      }

      const [txCount] = await tx
        .select({ value: count() })
        .from(transactions)
        .where(eq(transactions.cashierUserId, membership.userId));

      if ((txCount?.value ?? 0) > 0) {
        return "has-transactions" as const;
      }

      await tx
        .delete(storeMemberships)
        .where(
          and(
            eq(storeMemberships.id, membership.id),
            eq(storeMemberships.tenantId, owner.tenantId),
            eq(storeMemberships.role, "staff")
          )
        );

      const [otherMemberships] = await tx
        .select({ value: count() })
        .from(storeMemberships)
        .where(eq(storeMemberships.userId, membership.userId));

      if ((otherMemberships?.value ?? 0) === 0) {
        await tx
          .delete(authSessions)
          .where(eq(authSessions.userId, membership.userId));
        await tx
          .delete(authAccounts)
          .where(eq(authAccounts.userId, membership.userId));
        await tx.delete(authUsers).where(eq(authUsers.id, membership.userId));
      }

      return "deleted" as const;
    });

    if (result === "missing") {
      return { success: false, message: "Akun staff tidak ditemukan." };
    }

    if (result === "has-transactions") {
      return {
        success: false,
        message:
          "Akun staff sudah memiliki riwayat transaksi sehingga tidak dapat dihapus. Gunakan tombol Nonaktifkan agar riwayat tetap aman.",
      };
    }

    revalidatePath("/staff");
    return { success: true, message: "Akun staff berhasil dihapus." };
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      return {
        success: false,
        message:
          "Akun staff terkait data lain sehingga tidak dapat dihapus. Silakan nonaktifkan akun.",
      };
    }

    throw error;
  }
}

export async function setStaffActive(
  membershipId: number,
  isActive: boolean
): Promise<StaffActionResult> {
  const owner = await getOwnerTenant();
  if ("success" in owner) {
    return owner;
  }

  const parsed = z
    .object({
      membershipId: z.number().int().positive(),
      isActive: z.boolean(),
    })
    .safeParse({ membershipId, isActive });

  if (!parsed.success) {
    return { success: false, message: "Akun staff tidak valid." };
  }

  const result = await db.transaction(async (tx) => {
    const [tenant] = await tx
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.id, owner.tenantId))
      .for("update")
      .limit(1);

    if (!tenant) {
      return "missing";
    }

    const [membership] = await tx
      .select({
        id: storeMemberships.id,
        isActive: storeMemberships.isActive,
      })
      .from(storeMemberships)
      .where(
        and(
          eq(storeMemberships.id, parsed.data.membershipId),
          eq(storeMemberships.tenantId, owner.tenantId),
          eq(storeMemberships.role, "staff")
        )
      )
      .for("update")
      .limit(1);

    if (!membership) {
      return "missing";
    }

    if (membership.isActive === parsed.data.isActive) {
      return "unchanged";
    }

    await tx
      .update(storeMemberships)
      .set({ isActive: parsed.data.isActive })
      .where(
        and(
          eq(storeMemberships.id, membership.id),
          eq(storeMemberships.tenantId, owner.tenantId),
          eq(storeMemberships.role, "staff")
        )
      );

    return "updated";
  });

  if (result === "missing") {
    return { success: false, message: "Akun staff tidak ditemukan." };
  }

  revalidatePath("/staff");
  return {
    success: true,
    message:
      result === "unchanged"
        ? `Akun staff sudah ${parsed.data.isActive ? "aktif" : "nonaktif"}.`
        : `Akun staff berhasil ${
            parsed.data.isActive ? "diaktifkan" : "dinonaktifkan"
          }.`,
  };
}