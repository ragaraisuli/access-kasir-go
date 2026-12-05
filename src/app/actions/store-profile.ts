"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { getStoreSessionContext } from "@/lib/session";
import {
  deleteStoreLogo,
  ProductImageError,
  uploadStoreLogo,
} from "@/lib/storage";

const profileSchema = z.object({
  name: z.string().trim().min(1, "Nama toko wajib diisi.").max(120),
  address: z.string().trim().max(500, "Alamat maksimal 500 karakter."),
  phone: z
    .string()
    .trim()
    .max(40, "Nomor telepon maksimal 40 karakter.")
    .refine(
      (value) => !value || /^[+\d().\-\s]+$/.test(value),
      "Format nomor telepon tidak valid."
    ),
  paperSize: z.enum(["58mm", "80mm"]),
  savedPrinterName: z
    .string()
    .trim()
    .max(120, "Nama printer maksimal 120 karakter."),
});

export type StoreProfileActionResult =
  | { success: true; message: string }
  | { success: false; message: string };

type OwnerTenantResult =
  | { tenantId: number }
  | { success: false; message: string };

function formText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function getLogoFile(formData: FormData): File | null {
  const value = formData.get("logo");
  if (value === null || (typeof value === "string" && value === "")) {
    return null;
  }
  if (!(value instanceof File)) {
    throw new ProductImageError("File logo tidak valid.");
  }
  return value.size > 0 ? value : null;
}

async function getOwnerTenant(): Promise<OwnerTenantResult> {
  const session = await getStoreSessionContext();
  if (!session) {
    return {
      success: false,
      message: "Sesi berakhir. Silakan masuk kembali.",
    };
  }
  if (session.role !== "owner") {
    return {
      success: false,
      message: "Hanya Owner yang dapat mengubah profil toko.",
    };
  }
  return { tenantId: session.tenantId };
}

async function removeUnusedLogo(url: string | null, tenantId: number) {
  if (!url) {
    return;
  }
  try {
    await deleteStoreLogo(url, tenantId);
  } catch {
    console.warn("[store-profile] Logo yang belum terpakai gagal dihapus.");
  }
}

export async function updateStoreProfile(
  formData: FormData
): Promise<StoreProfileActionResult> {
  const owner = await getOwnerTenant();
  if ("success" in owner) {
    return owner;
  }

  const parsed = profileSchema.safeParse({
    name: formText(formData, "name"),
    address: formText(formData, "address"),
    phone: formText(formData, "phone"),
    paperSize: formText(formData, "paperSize"),
    savedPrinterName: formText(formData, "savedPrinterName"),
  });
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Data profil toko tidak valid.",
    };
  }

  const removeLogoInput = formData.get("removeLogo");
  if (removeLogoInput !== null && removeLogoInput !== "true") {
    return { success: false, message: "Pilihan logo tidak valid." };
  }
  const removeLogo = removeLogoInput === "true";

  let logoFile: File | null;
  try {
    logoFile = getLogoFile(formData);
  } catch (error) {
    if (error instanceof ProductImageError) {
      return { success: false, message: error.message };
    }
    throw error;
  }
  if (removeLogo && logoFile) {
    return {
      success: false,
      message: "Pilih logo baru atau hapus logo saat ini, bukan keduanya.",
    };
  }

  let newLogoUrl: string | null = null;
  if (logoFile) {
    try {
      newLogoUrl = await uploadStoreLogo(logoFile, owner.tenantId);
    } catch (error) {
      if (error instanceof ProductImageError) {
        return { success: false, message: error.message };
      }
      throw error;
    }
  }

  let result: { previousLogoUrl: string | null } | null;
  try {
    result = await db.transaction(async (tx) => {
      const [tenant] = await tx
        .select({ logoUrl: tenants.logoUrl })
        .from(tenants)
        .where(eq(tenants.id, owner.tenantId))
        .for("update")
        .limit(1);
      if (!tenant) {
        return null;
      }

      const logoChanged = Boolean(newLogoUrl) || removeLogo;
      const [updated] = await tx
        .update(tenants)
        .set({
          name: parsed.data.name,
          address: parsed.data.address || null,
          phone: parsed.data.phone || null,
          paperSize: parsed.data.paperSize,
          savedPrinterName: parsed.data.savedPrinterName || null,
          ...(logoChanged ? { logoUrl: newLogoUrl } : {}),
        })
        .where(eq(tenants.id, owner.tenantId))
        .returning({ id: tenants.id });
      if (!updated) {
        return null;
      }

      return { previousLogoUrl: tenant.logoUrl };
    });
  } catch (error) {
    await removeUnusedLogo(newLogoUrl, owner.tenantId);
    throw error;
  }

  if (!result) {
    await removeUnusedLogo(newLogoUrl, owner.tenantId);
    return { success: false, message: "Toko aktif tidak ditemukan." };
  }

  let oldLogoRemovalFailed = false;
  const logoChanged = Boolean(newLogoUrl) || removeLogo;
  if (
    logoChanged &&
    result.previousLogoUrl &&
    result.previousLogoUrl !== newLogoUrl
  ) {
    try {
      await deleteStoreLogo(result.previousLogoUrl, owner.tenantId);
    } catch {
      console.warn("[store-profile] Logo lama gagal dihapus.");
      oldLogoRemovalFailed = true;
    }
  }

  revalidatePath("/store-profile");
  return {
    success: true,
    message: oldLogoRemovalFailed
      ? "Profil toko tersimpan, tetapi logo lama belum terhapus dari penyimpanan."
      : "Profil toko berhasil disimpan.",
  };
}
