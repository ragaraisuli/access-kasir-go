"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { updateStoreProfile } from "@/app/actions/store-profile";
import {
  MAX_STORE_LOGO_BYTES,
  MAX_STORE_LOGO_SOURCE_BYTES,
  STORE_LOGO_MAX_EDGE,
} from "@/lib/store-profile-constants";

type StoreProfile = {
  name: string;
  address: string | null;
  phone: string | null;
  logoUrl: string | null;
  paperSize: string;
  savedPrinterName: string | null;
};

type StoreProfileFormProps = {
  profile: StoreProfile;
};

type FormFeedback = {
  kind: "error" | "success";
  message: string;
};

const fieldClassName =
  "mt-2 min-h-12 w-full rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-base text-[#5C0012] outline-none placeholder:text-[#5C0012]/40 focus:border-[#5C0012] focus:ring-2 focus:ring-[#5C0012]/15 disabled:opacity-60";

const buttonClassName =
  "inline-flex min-h-12 items-center justify-center rounded-xl bg-[#5C0012] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#720018] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60";

function getCanvasBlob(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Logo tidak dapat dikompres."));
        }
      },
      "image/webp",
      quality
    );
  });
}

async function compressStoreLogo(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(
      1,
      STORE_LOGO_MAX_EDGE / Math.max(bitmap.width, bitmap.height)
    );
    let width = Math.max(1, Math.round(bitmap.width * scale));
    let height = Math.max(1, Math.round(bitmap.height * scale));
    let quality = 0.82;
    let compressed: Blob | null = null;
    const canvas = document.createElement("canvas");

    for (let attempt = 0; attempt < 12; attempt += 1) {
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("Peramban tidak mendukung kompresi logo.");
      }

      context.drawImage(bitmap, 0, 0, width, height);
      compressed = await getCanvasBlob(canvas, quality);
      if (compressed.size <= MAX_STORE_LOGO_BYTES) {
        break;
      }

      if (quality > 0.5) {
        quality = Math.max(0.5, quality - 0.1);
      } else {
        width = Math.max(1, Math.round(width * 0.8));
        height = Math.max(1, Math.round(height * 0.8));
        quality = 0.82;
      }
    }

    if (!compressed || compressed.size > MAX_STORE_LOGO_BYTES) {
      throw new Error("Logo tidak dapat diperkecil hingga maksimal 1 MB.");
    }

    return new File([compressed], "logo-toko.webp", {
      type: "image/webp",
      lastModified: Date.now(),
    });
  } finally {
    bitmap.close();
  }
}

function ProfileFeedback({ feedback }: { feedback: FormFeedback | null }) {
  if (!feedback) {
    return null;
  }

  return (
    <p
      role={feedback.kind === "error" ? "alert" : "status"}
      aria-live="polite"
      className={`rounded-xl px-4 py-3 text-sm ${
        feedback.kind === "error"
          ? "bg-red-50 text-red-800"
          : "bg-emerald-50 text-emerald-800"
      }`}
    >
      {feedback.message}
    </p>
  );
}

export function StoreProfileForm({ profile }: StoreProfileFormProps) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<FormFeedback | null>(null);
  const [pending, setPending] = useState(false);
  const [removeLogo, setRemoveLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }

    setPending(true);
    setFeedback(null);
    try {
      const formData = new FormData(event.currentTarget);
      const logo = formData.get("logo");

      if (logo instanceof File && logo.size > 0) {
        if (logo.size > MAX_STORE_LOGO_SOURCE_BYTES) {
          setFeedback({
            kind: "error",
            message: "Ukuran logo sebelum dikompres maksimal 5 MB.",
          });
          return;
        }
        if (
          logo.type !== "image/jpeg" &&
          logo.type !== "image/png" &&
          logo.type !== "image/webp"
        ) {
          setFeedback({
            kind: "error",
            message: "Format logo harus JPG, PNG, atau WebP.",
          });
          return;
        }

        const compressedLogo = await compressStoreLogo(logo);
        formData.set("logo", compressedLogo, compressedLogo.name);
      }

      const result = await updateStoreProfile(formData);
      if (!result.success) {
        setFeedback({ kind: "error", message: result.message });
        return;
      }

      setFeedback({ kind: "success", message: result.message });
      setRemoveLogo(false);
      if (logoInputRef.current) {
        logoInputRef.current.value = "";
      }
      router.refresh();
    } catch {
      setFeedback({
        kind: "error",
        message:
          "Profil belum berhasil disimpan. Periksa koneksi lalu coba lagi.",
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="space-y-6" onSubmit={handleSubmit}>
      <ProfileFeedback feedback={feedback} />

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold">Identitas toko</h2>
        <p className="mt-1 text-sm leading-6 text-[#5C0012]/70">
          Informasi ini digunakan pada profil toko dan kepala struk.
        </p>

        <div className="mt-5 grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="space-y-4">
            <label className="block text-sm font-semibold">
              Nama toko
              <input
                className={fieldClassName}
                name="name"
                type="text"
                required
                maxLength={120}
                defaultValue={profile.name}
                autoComplete="organization"
                disabled={pending}
                placeholder="Nama yang tampil di struk"
              />
            </label>

            <label className="block text-sm font-semibold">
              Alamat toko
              <textarea
                className={`${fieldClassName} min-h-24 resize-y`}
                name="address"
                maxLength={500}
                defaultValue={profile.address ?? ""}
                autoComplete="street-address"
                disabled={pending}
                placeholder="Alamat toko (opsional)"
              />
            </label>

            <label className="block text-sm font-semibold">
              Nomor HP toko
              <input
                className={fieldClassName}
                name="phone"
                type="tel"
                inputMode="tel"
                maxLength={40}
                defaultValue={profile.phone ?? ""}
                autoComplete="tel"
                disabled={pending}
                placeholder="Contoh: 081234567890"
              />
            </label>
          </div>

          <div className="sm:w-52">
            <p className="text-sm font-semibold">Logo toko</p>
            <div className="mt-2 grid aspect-square w-36 place-items-center overflow-hidden rounded-2xl border border-dashed border-[#5C0012]/20 bg-[#F5F2ED] sm:w-48">
              {profile.logoUrl ? (
                <Image
                  src={profile.logoUrl}
                  alt={`Logo ${profile.name}`}
                  width={192}
                  height={192}
                  className="h-full w-full object-contain p-3"
                />
              ) : (
                <span className="px-4 text-center text-sm text-[#5C0012]/55">
                  Belum ada logo
                </span>
              )}
            </div>
            <label className="mt-4 block text-sm font-semibold">
              Ganti logo
              <input
                className={`${fieldClassName} file:mr-3 file:rounded-lg file:border-0 file:bg-[#5C0012]/5 file:px-3 file:py-2 file:font-semibold file:text-[#5C0012]`}
                type="file"
                name="logo"
                ref={logoInputRef}
                accept="image/jpeg,image/png,image/webp"
                disabled={pending}
                onChange={(event) => {
                  if (event.currentTarget.files?.length) {
                    setRemoveLogo(false);
                  }
                }}
              />
              <span className="mt-1 block text-xs font-normal text-[#5C0012]/60">
                JPG, PNG, atau WebP. Otomatis diubah menjadi maksimal 512 px
                dan 1 MB.
              </span>
            </label>
            {profile.logoUrl ? (
              <label className="mt-3 flex items-start gap-2 text-sm font-medium">
                <input
                  className="mt-1 accent-[#5C0012]"
                  type="checkbox"
                  name="removeLogo"
                  value="true"
                  checked={removeLogo}
                  disabled={pending}
                  onChange={(event) => {
                    setRemoveLogo(event.currentTarget.checked);
                    if (event.currentTarget.checked && logoInputRef.current) {
                      logoInputRef.current.value = "";
                    }
                  }}
                />
                Hapus logo saat ini
              </label>
            ) : null}
          </div>
        </div>
      </section>

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold">Pengaturan struk dan printer</h2>
        <p className="mt-1 text-sm leading-6 text-[#5C0012]/70">
          Pilih lebar kertas untuk tata letak struk. Penyambungan Bluetooth dan
          uji cetak memerlukan jembatan native Capacitor.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold">
            Ukuran kertas
            <select
              className={fieldClassName}
              name="paperSize"
              defaultValue={profile.paperSize}
              disabled={pending}
            >
              <option value="58mm">58 mm</option>
              <option value="80mm">80 mm</option>
            </select>
          </label>

          <label className="block text-sm font-semibold">
            Nama printer tersimpan (opsional)
            <input
              className={fieldClassName}
              name="savedPrinterName"
              type="text"
              maxLength={120}
              defaultValue={profile.savedPrinterName ?? ""}
              disabled={pending}
              placeholder="Nama printer Bluetooth"
            />
          </label>
        </div>
      </section>

      <div className="flex justify-end">
        <button className={buttonClassName} type="submit" disabled={pending}>
          {pending ? "Menyimpan..." : "Simpan profil toko"}
        </button>
      </div>
    </form>
  );
}
