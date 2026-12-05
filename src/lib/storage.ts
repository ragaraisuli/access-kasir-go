import "server-only";

import { randomUUID } from "node:crypto";
import { del, put } from "@vercel/blob";
import { MAX_PRODUCT_IMAGE_BYTES } from "@/lib/product-constants";
import { MAX_STORE_LOGO_BYTES } from "@/lib/store-profile-constants";

const imageExtensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export class ProductImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProductImageError";
  }
}

function getBlobToken() {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();

  if (!token) {
    throw new ProductImageError(
      "Penyimpanan foto belum dikonfigurasi. Hubungi administrator."
    );
  }

  return token;
}

function hasValidSignature(buffer: Buffer, contentType: string) {
  if (contentType === "image/jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  if (contentType === "image/png") {
    return buffer.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
  }

  return (
    contentType === "image/webp" &&
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  );
}

async function uploadImage(
  file: File,
  tenantId: number,
  folder: "products" | "stores",
  maxBytes: number,
  description: string,
  maxSize: string
): Promise<string> {
  if (file.size === 0) {
    throw new ProductImageError(`Pilih ${description} yang valid.`);
  }

  if (file.size > maxBytes) {
    throw new ProductImageError(`Ukuran ${description} maksimal ${maxSize}.`);
  }

  if (
    file.type !== "image/jpeg" &&
    file.type !== "image/png" &&
    file.type !== "image/webp"
  ) {
    throw new ProductImageError(
      `Format ${description} harus JPG, PNG, atau WebP.`
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  if (!hasValidSignature(buffer, file.type)) {
    throw new ProductImageError("Isi file tidak sesuai dengan format gambar.");
  }

  const extension = imageExtensions[file.type as keyof typeof imageExtensions];
  const blob = await put(`${folder}/${tenantId}/${randomUUID()}.${extension}`, buffer, {
    access: "public",
    token: getBlobToken(),
    contentType: file.type,
  });

  return blob.url;
}

export function uploadProductImage(
  file: File,
  tenantId: number
): Promise<string> {
  return uploadImage(
    file,
    tenantId,
    "products",
    MAX_PRODUCT_IMAGE_BYTES,
    "foto produk",
    "5 MB"
  );
}

export function uploadStoreLogo(file: File, tenantId: number): Promise<string> {
  return uploadImage(
    file,
    tenantId,
    "stores",
    MAX_STORE_LOGO_BYTES,
    "logo toko",
    "1 MB"
  );
}

export async function deleteProductImage(url: string): Promise<void> {
  let parsedUrl: URL;

  try {
    parsedUrl = new URL(url);
  } catch {
    throw new ProductImageError("Alamat foto produk tidak valid.");
  }

  if (
    parsedUrl.protocol !== "https:" ||
    !parsedUrl.hostname.endsWith(".public.blob.vercel-storage.com")
  ) {
    throw new ProductImageError("Foto bukan berasal dari penyimpanan produk.");
  }

  await del(url, { token: getBlobToken() });
}

export async function deleteStoreLogo(
  url: string,
  tenantId: number
): Promise<void> {
  let parsedUrl: URL;

  try {
    parsedUrl = new URL(url);
  } catch {
    throw new ProductImageError("Alamat logo toko tidak valid.");
  }

  if (
    parsedUrl.protocol !== "https:" ||
    !parsedUrl.hostname.endsWith(".public.blob.vercel-storage.com") ||
    !parsedUrl.pathname.startsWith(`/stores/${tenantId}/`)
  ) {
    throw new ProductImageError(
      "Logo bukan berasal dari penyimpanan toko aktif."
    );
  }

  await del(url, { token: getBlobToken() });
}
