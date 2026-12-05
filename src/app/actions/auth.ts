"use server";

import { randomBytes } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { db } from "@/db";
import {
  authAccounts,
  authUsers,
  storeMemberships,
  tenants,
} from "@/db/schema";

const signUpStoreSchema = z.object({
  storeName: z.string().trim().min(1, "Nama toko wajib diisi").max(120),
  ownerName: z.string().trim().min(1, "Nama pemilik wajib diisi").max(120),
  email: z.string().trim().email("Email tidak valid").max(320),
  password: z.string().min(8, "Password minimal 8 karakter").max(128),
});

export type SignUpStoreResult =
  | { success: true }
  | { success: false; error: string };

export async function signUpStore(
  formData: FormData
): Promise<SignUpStoreResult> {
  const parsed = signUpStoreSchema.safeParse({
    storeName: formData.get("storeName"),
    ownerName: formData.get("ownerName"),
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data pendaftaran tidak valid",
    };
  }

  const { storeName, ownerName, password } = parsed.data;
  const email = parsed.data.email.toLowerCase();
  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(password);

  await db.transaction(async (tx) => {
    const [tenant] = await tx
      .insert(tenants)
      .values({
        name: storeName,
        publicFeedbackToken: randomBytes(32).toString("base64url"),
      })
      .returning({ id: tenants.id });

    if (!tenant) {
      throw new Error("Failed to create store");
    }

    await tx.insert(authUsers).values({
      id: userId,
      name: ownerName,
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
      tenantId: tenant.id,
      userId,
      name: ownerName,
      role: "owner",
    });
  });

  return { success: true };
}
