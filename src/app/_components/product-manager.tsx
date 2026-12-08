"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import {
  adjustProductStock,
  createCategory,
  createProduct,
  deactivateProduct,
  deleteCategory,
  searchProducts,
  updateProduct,
} from "@/app/actions/products";
import {
  MAX_PRODUCT_IMAGE_BYTES,
  PRODUCT_IMAGE_MAX_EDGE,
  PRODUCT_IMAGE_TARGET_BYTES,
} from "@/lib/product-constants";
import type {
  ProductCategoryItem,
  ProductListItem,
} from "@/lib/product-types";

const fieldClassName =
  "mt-2 min-h-12 w-full rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-base text-[#5C0012] outline-none focus:border-[#5C0012] focus:ring-2 focus:ring-[#5C0012]/15";

const buttonClassName =
  "inline-flex min-h-12 items-center justify-center rounded-xl bg-[#5C0012] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#720018] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60";

type ProductManagerProps = {
  categories: ProductCategoryItem[];
  initialProducts: ProductListItem[];
  role: "owner" | "staff";
};

type Feedback = {
  kind: "error" | "success";
  message: string;
};

function FeedbackMessage({ feedback }: { feedback: Feedback | null }) {
  if (!feedback) {
    return null;
  }

  return (
    <p
      role={feedback.kind === "error" ? "alert" : "status"}
      aria-live="polite"
      className={`rounded-xl px-4 py-3 text-sm leading-5 ${
        feedback.kind === "error"
          ? "bg-red-50 text-red-800"
          : "bg-[#5C0012]/5 text-[#5C0012]"
      }`}
    >
      {feedback.message}
    </p>
  );
}

function formatRupiah(amount: number) {
  return new Intl.NumberFormat("id-ID").format(amount);
}

function getJakartaToday() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );
  return `${values.year}-${values.month}-${values.day}`;
}

function getExpirationStatus(expiredAt: string, today: string) {
  const [expiredYear, expiredMonth, expiredDay] = expiredAt
    .split("-")
    .map(Number);
  const [todayYear, todayMonth, todayDay] = today.split("-").map(Number);
  const remainingDays = Math.floor(
    (Date.UTC(expiredYear, expiredMonth - 1, expiredDay) -
      Date.UTC(todayYear, todayMonth - 1, todayDay)) /
      86_400_000
  );

  if (remainingDays < 0) {
    return { label: "Expired", className: "bg-red-50 text-red-800" };
  }

  if (remainingDays <= 7) {
    return {
      label: remainingDays === 0 ? "Hari ini" : `Sisa ${remainingDays} hari`,
      className: "bg-amber-50 text-amber-800",
    };
  }

  return { label: "Aman", className: "bg-emerald-50 text-emerald-800" };
}

function ExpirationBadge({
  expiredAt,
  today,
}: {
  expiredAt: string;
  today: string;
}) {
  const status = getExpirationStatus(expiredAt, today);

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`}
    >
      {status.label}
    </span>
  );
}

function CurrencyInput({
  initialValue = 0,
  label,
  name,
}: {
  initialValue?: number;
  label: string;
  name: string;
}) {
  const [digits, setDigits] = useState(
    initialValue > 0 ? String(initialValue) : ""
  );

  return (
    <label className="block text-sm font-semibold text-[#5C0012]">
      {label}
      <span className="mt-2 flex min-h-12 items-center rounded-xl border border-[#5C0012]/20 bg-white focus-within:border-[#5C0012] focus-within:ring-2 focus-within:ring-[#5C0012]/15">
        <span className="pl-4 text-sm text-[#5C0012]/60">Rp</span>
        <input
          className="min-w-0 flex-1 bg-transparent px-3 py-3 text-base text-[#5C0012] outline-none"
          type="text"
          name={name}
          inputMode="numeric"
          autoComplete="off"
          required
          value={digits ? formatRupiah(Number(digits)) : ""}
          onChange={(event) =>
            setDigits(event.currentTarget.value.replace(/\D/g, ""))
          }
          aria-label={`${label} dalam Rupiah`}
        />
      </span>
    </label>
  );
}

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
          reject(new Error("Gambar tidak dapat dikompres."));
        }
      },
      "image/webp",
      quality
    );
  });
}

async function compressProductImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);

  try {
    const scale = Math.min(
      1,
      PRODUCT_IMAGE_MAX_EDGE / Math.max(bitmap.width, bitmap.height)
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
        throw new Error("Peramban tidak mendukung kompresi gambar.");
      }

      context.drawImage(bitmap, 0, 0, width, height);
      compressed = await getCanvasBlob(canvas, quality);

      if (
        compressed.size <= PRODUCT_IMAGE_TARGET_BYTES ||
        (width <= 320 && height <= 320)
      ) {
        break;
      }

      if (quality > 0.5) {
        quality = Math.max(0.5, quality - 0.1);
      } else {
        width = Math.max(320, Math.round(width * 0.85));
        height = Math.max(320, Math.round(height * 0.85));
        quality = 0.82;
      }
    }

    if (!compressed) {
      throw new Error("Gambar tidak dapat dikompres.");
    }

    return new File([compressed], "product-image.webp", {
      type: "image/webp",
      lastModified: Date.now(),
    });
  } finally {
    bitmap.close();
  }
}

function ProductForm({
  categories,
  mode,
  onCancel,
  onComplete,
  product,
}: {
  categories: ProductCategoryItem[];
  mode: "create" | "edit";
  onCancel?: () => void;
  onComplete: (message: string) => void;
  product?: ProductListItem;
}) {
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    setPending(true);
    setFeedback(null);

    try {
      const formData = new FormData(event.currentTarget);
      const image = formData.get("image");

      if (image instanceof File && image.size > 0) {
        if (image.size > MAX_PRODUCT_IMAGE_BYTES) {
          setFeedback({
            kind: "error",
            message: "Ukuran foto produk maksimal 5 MB sebelum dikompres.",
          });
          return;
        }

        if (
          image.type !== "image/jpeg" &&
          image.type !== "image/png" &&
          image.type !== "image/webp"
        ) {
          setFeedback({
            kind: "error",
            message: "Format foto harus JPG, PNG, atau WebP.",
          });
          return;
        }

        const compressedImage = await compressProductImage(image);
        formData.set("image", compressedImage, compressedImage.name);
      }

      const result =
        mode === "create"
          ? await createProduct(formData)
          : await updateProduct(formData);

      if (!result.success) {
        setFeedback({ kind: "error", message: result.message });
        return;
      }

      onComplete(result.message);
    } catch {
      setFeedback({
        kind: "error",
        message:
          "Produk belum berhasil disimpan. Periksa koneksi dan coba lagi.",
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      {mode === "edit" && product ? (
        <input type="hidden" name="id" value={product.id} />
      ) : null}

      <FeedbackMessage feedback={feedback} />

      <label className="block text-sm font-semibold text-[#5C0012]">
        Nama produk
        <input
          className={fieldClassName}
          type="text"
          name="name"
          autoComplete="off"
          required
          maxLength={120}
          defaultValue={product?.name ?? ""}
          placeholder="Contoh: Kopi susu"
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-[#5C0012]">
          Barcode
          <input
            className={fieldClassName}
            type="text"
            name="barcode"
            autoComplete="off"
            maxLength={120}
            defaultValue={product?.barcode ?? ""}
            placeholder="Scan atau ketik barcode"
          />
        </label>

        <label className="block text-sm font-semibold text-[#5C0012]">
          SKU (opsional)
          <input
            className={fieldClassName}
            type="text"
            name="sku"
            autoComplete="off"
            maxLength={80}
            defaultValue={product?.sku ?? ""}
            placeholder="Kode produk"
          />
        </label>
      </div>

      <label className="block text-sm font-semibold text-[#5C0012]">
        Kategori
        <select
          className={fieldClassName}
          name="categoryId"
          defaultValue={product?.categoryId ?? ""}
        >
          <option value="">Tanpa kategori</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-sm font-semibold text-[#5C0012]">
        Tanggal expired (opsional)
        <input
          className={fieldClassName}
          type="date"
          name="expiredAt"
          defaultValue={product?.expiredAt ?? ""}
        />
        <span className="mt-1 block text-xs font-normal text-[#5C0012]/60">
          Boleh dikosongkan jika produk tidak memiliki tanggal expired.
        </span>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <CurrencyInput
          key={`cost-${product?.id ?? "new"}`}
          name="costPrice"
          label="Harga beli"
          initialValue={product?.costPrice}
        />
        <CurrencyInput
          key={`sell-${product?.id ?? "new"}`}
          name="sellPrice"
          label="Harga jual"
          initialValue={product?.sellPrice}
        />
      </div>

      {mode === "create" ? (
        <label className="block text-sm font-semibold text-[#5C0012]">
          Stok awal
          <input
            className={fieldClassName}
            type="number"
            name="stock"
            min="0"
            max="2147483647"
            step="1"
            inputMode="numeric"
            required
            defaultValue="0"
          />
        </label>
      ) : null}

      <label className="block text-sm font-semibold text-[#5C0012]">
        Foto produk (opsional, maks. 5 MB)
        <input
          className={`${fieldClassName} file:mr-3 file:rounded-lg file:border-0 file:bg-[#5C0012]/5 file:px-3 file:py-2 file:font-semibold file:text-[#5C0012]`}
          type="file"
          name="image"
          accept="image/jpeg,image/png,image/webp"
        />
        <span className="mt-1 block text-xs font-normal text-[#5C0012]/60">
          Foto dikompres di perangkat sebelum diunggah.
        </span>
      </label>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#5C0012]/20 px-4 py-3 text-sm font-semibold text-[#5C0012] hover:bg-[#5C0012]/5 disabled:opacity-60"
          >
            Batal
          </button>
        ) : null}
        <button className={buttonClassName} type="submit" disabled={pending}>
          {pending
            ? "Menyimpan..."
            : mode === "create"
              ? "Simpan produk baru"
              : "Simpan perubahan"}
        </button>
      </div>
    </form>
  );
}

export function ProductManager({
  categories,
  initialProducts,
  role,
}: ProductManagerProps) {
  const router = useRouter();
  const [searchResults, setSearchResults] = useState<ProductListItem[] | null>(
    null
  );
  const products = searchResults ?? initialProducts;
  const [query, setQuery] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [searchPending, setSearchPending] = useState(false);
  const [categoryPending, setCategoryPending] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createFormKey, setCreateFormKey] = useState(0);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [stockQuantities, setStockQuantities] = useState<
    Record<number, string>
  >({});
  const jakartaToday = getJakartaToday();
  const [pendingProductId, setPendingProductId] = useState<number | null>(null);

  const selectedCategory =
    categories.find((category) => String(category.id) === selectedCategoryId) ??
    null;

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearchPending(true);
    setFeedback(null);

    try {
      setSearchResults(await searchProducts(query));
    } catch {
      setFeedback({
        kind: "error",
        message: "Pencarian gagal. Periksa koneksi lalu coba lagi.",
      });
    } finally {
      setSearchPending(false);
    }
  }

  async function handleCreateCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (categoryPending) {
      return;
    }

    setCategoryPending(true);
    setFeedback(null);

    try {
      const formData = new FormData(event.currentTarget);
      const result = await createCategory(formData);
      setFeedback({
        kind: result.success ? "success" : "error",
        message: result.message,
      });
      if (result.success) {
        setSearchResults(null);
        setCategoryName("");
        router.refresh();
      }
    } catch {
      setFeedback({
        kind: "error",
        message: "Kategori belum berhasil ditambahkan.",
      });
    } finally {
      setCategoryPending(false);
    }
  }

  async function handleDeleteCategory(category: ProductCategoryItem) {
    if (
      categoryPending ||
      !window.confirm(`Hapus kategori "${category.name}"?`)
    ) {
      return;
    }

    setCategoryPending(true);
    setFeedback(null);

    try {
      const result = await deleteCategory(category.id);
      setFeedback({
        kind: result.success ? "success" : "error",
        message: result.message,
      });
      if (result.success) {
        setSelectedCategoryId((current) =>
          current === String(category.id) ? "" : current
        );
        setSearchResults(null);
        router.refresh();
      }
    } catch {
      setFeedback({
        kind: "error",
        message: "Kategori belum berhasil dihapus.",
      });
    } finally {
      setCategoryPending(false);
    }
  }

  async function handleStockAdjustment(
    productId: number,
    direction: "increase" | "decrease"
  ) {
    if (pendingProductId !== null) {
      return;
    }

    const quantity = Number(stockQuantities[productId]);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      setFeedback({
        kind: "error",
        message: "Masukkan jumlah stok berupa bilangan bulat lebih dari nol.",
      });
      return;
    }

    setPendingProductId(productId);
    setFeedback(null);

    try {
      const result = await adjustProductStock({
        productId,
        quantity,
        direction,
      });
      setFeedback({
        kind: result.success ? "success" : "error",
        message: result.message,
      });
      if (result.success) {
        setSearchResults(null);
        setStockQuantities((current) => ({ ...current, [productId]: "" }));
        router.refresh();
      }
    } catch {
      setFeedback({
        kind: "error",
        message: "Stok belum berhasil diperbarui.",
      });
    } finally {
      setPendingProductId(null);
    }
  }

  async function handleDeactivateProduct(product: ProductListItem) {
    if (
      pendingProductId !== null ||
      !window.confirm(
        `Nonaktifkan produk "${product.name}"? Data riwayat tetap disimpan.`
      )
    ) {
      return;
    }

    setPendingProductId(product.id);
    setFeedback(null);

    try {
      const result = await deactivateProduct(product.id);
      setFeedback({
        kind: result.success ? "success" : "error",
        message: result.message,
      });
      if (result.success) {
        setSearchResults(null);
        router.refresh();
      }
    } catch {
      setFeedback({
        kind: "error",
        message: "Produk belum berhasil dinonaktifkan.",
      });
    } finally {
      setPendingProductId(null);
    }
  }

  function handleProductSaved(message: string, mode: "create" | "edit") {
    setFeedback({ kind: "success", message });
    if (mode === "create") {
      setCreateFormKey((key) => key + 1);
      setIsCreateOpen(false);
    } else {
      setEditingProductId(null);
    }
    setSearchResults(null);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/65">
          Operasional toko
        </p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Kelola Produk</h1>
        <p className="mt-2 text-sm leading-6 text-[#5C0012]/75">
          Cari produk, kelola kategori, harga, foto, dan stok toko.
        </p>
      </header>

      <FeedbackMessage feedback={feedback} />

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold">Cari produk</h2>
        <form
          className="mt-4 flex flex-col gap-3 sm:flex-row"
          onSubmit={handleSearch}
        >
          <label className="sr-only" htmlFor="product-search">
            Cari nama, SKU, atau barcode
          </label>
          <input
            id="product-search"
            className={`${fieldClassName} mt-0 flex-1`}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            maxLength={100}
            placeholder="Nama produk, SKU, atau barcode"
          />
          <button
            className={buttonClassName}
            type="submit"
            disabled={searchPending}
          >
            {searchPending ? "Mencari..." : "Cari produk"}
          </button>
        </form>
      </section>

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold">Kategori</h2>
        <form
          className="mt-4 flex flex-col gap-3 sm:flex-row"
          onSubmit={handleCreateCategory}
        >
          <label className="sr-only" htmlFor="new-category-name">
            Nama kategori baru
          </label>
          <input
            id="new-category-name"
            className={`${fieldClassName} mt-0 flex-1`}
            type="text"
            name="name"
            value={categoryName}
            onChange={(event) => setCategoryName(event.currentTarget.value)}
            maxLength={80}
            required
            placeholder="Nama kategori baru"
          />
          <button
            className={buttonClassName}
            type="submit"
            disabled={categoryPending}
          >
            {categoryPending ? "Menyimpan..." : "Tambah kategori"}
          </button>
        </form>

        {categories.length > 0 ? (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="block flex-1 text-sm font-semibold text-[#5C0012]">
              Daftar kategori ({categories.length})
              <select
                aria-label="Daftar kategori tersimpan"
                className={fieldClassName}
                value={selectedCategoryId}
                onChange={(event) =>
                  setSelectedCategoryId(event.currentTarget.value)
                }
              >
                <option value="">Pilih kategori untuk melihat / menghapus</option>
                {categories.map((category) => (
                  <option key={category.id} value={String(category.id)}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>

            {role === "owner" && selectedCategory ? (
              <button
                type="button"
                onClick={() => handleDeleteCategory(selectedCategory)}
                disabled={categoryPending}
                className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Hapus kategori
              </button>
            ) : null}
          </div>
        ) : (
          <p className="mt-4 text-sm text-[#5C0012]/65">
            Belum ada kategori. Produk tetap dapat disimpan tanpa kategori.
          </p>
        )}
      </section>

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Tambah produk baru</h2>
            <p className="mt-1 text-xs text-[#5C0012]/65">
              Klik tombol untuk membuka form input produk baru.
            </p>
          </div>
          <button
            type="button"
            aria-expanded={isCreateOpen}
            onClick={() => setIsCreateOpen((open) => !open)}
            className={
              isCreateOpen
                ? "inline-flex min-h-12 items-center justify-center rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-sm font-semibold text-[#5C0012] hover:bg-[#5C0012]/5"
                : buttonClassName
            }
          >
            {isCreateOpen ? "Tutup form" : "Tambah produk baru"}
          </button>
        </div>

        {isCreateOpen ? (
          <div className="mt-5 border-t border-[#5C0012]/10 pt-5">
            <ProductForm
              key={createFormKey}
              mode="create"
              categories={categories}
              onCancel={() => setIsCreateOpen(false)}
              onComplete={(message) => handleProductSaved(message, "create")}
            />
          </div>
        ) : null}
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Produk aktif</h2>
            <p className="mt-1 text-sm text-[#5C0012]/65">
              {products.length} produk ditampilkan
            </p>
          </div>
        </div>

        {products.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#5C0012]/20 bg-white/60 p-8 text-center text-sm text-[#5C0012]/70">
            Produk tidak ditemukan. Coba kata kunci lain atau tambahkan produk
            baru.
          </div>
        ) : (
          <ul className="space-y-4">
            {products.map((product) => (
              <li
                key={product.id}
                className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-6"
              >
                <div className="flex flex-col gap-4 sm:flex-row">
                  {product.imageUrl ? (
                    <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-[#F5F2ED]">
                      <Image
                        src={product.imageUrl}
                        alt={`Foto ${product.name}`}
                        fill
                        sizes="96px"
                        className="object-cover"
                      />
                    </div>
                  ) : null}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-bold">{product.name}</h3>
                          {product.expiredAt ? (
                            <ExpirationBadge
                              expiredAt={product.expiredAt}
                              today={jakartaToday}
                            />
                          ) : null}
                        </div>
                        <p className="mt-1 text-sm text-[#5C0012]/65">
                          {product.categoryName ?? "Tanpa kategori"}
                          {product.sku ? ` · SKU ${product.sku}` : ""}
                          {product.barcode ? ` · Barcode ${product.barcode}` : ""}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#5C0012]/5 px-3 py-1.5 text-sm font-semibold">
                        Stok {product.stock}
                      </span>
                    </div>

                    <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:max-w-md">
                      <div>
                        <dt className="text-[#5C0012]/60">Harga beli</dt>
                        <dd className="mt-0.5 font-semibold">
                          Rp {formatRupiah(product.costPrice)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#5C0012]/60">Harga jual</dt>
                        <dd className="mt-0.5 font-semibold">
                          Rp {formatRupiah(product.sellPrice)}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-5 flex flex-col gap-3 border-t border-[#5C0012]/10 pt-4 sm:flex-row sm:items-end">
                      <label className="block flex-1 text-sm font-semibold text-[#5C0012] sm:max-w-48">
                        Jumlah penyesuaian
                        <input
                          className={`${fieldClassName} mt-2`}
                          type="number"
                          min="1"
                          max="2147483647"
                          step="1"
                          inputMode="numeric"
                          value={stockQuantities[product.id] ?? ""}
                          onChange={(event) => {
                            const quantity = event.currentTarget.value;
                            setStockQuantities((current) => ({
                              ...current,
                              [product.id]: quantity,
                            }));
                          }}
                        />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleStockAdjustment(product.id, "increase")
                          }
                          disabled={pendingProductId !== null}
                          className={buttonClassName}
                        >
                          Tambah stok
                        </button>
                        {role === "owner" ? (
                          <button
                            type="button"
                            onClick={() =>
                              handleStockAdjustment(product.id, "decrease")
                            }
                            disabled={pendingProductId !== null}
                            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#5C0012]/20 px-4 py-3 text-sm font-semibold text-[#5C0012] hover:bg-[#5C0012]/5 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            Kurangi stok
                          </button>
                        ) : null}
                        {role === "owner" ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingProductId((id) =>
                                  id === product.id ? null : product.id
                                )
                              }
                              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#5C0012]/20 px-4 py-3 text-sm font-semibold text-[#5C0012] hover:bg-[#5C0012]/5"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeactivateProduct(product)}
                              disabled={pendingProductId !== null}
                              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Nonaktifkan
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>

                    {editingProductId === product.id && role === "owner" ? (
                      <div className="mt-5 rounded-2xl border border-[#5C0012]/10 bg-[#F5F2ED]/60 p-4 sm:p-5">
                        <h4 className="mb-4 font-bold">Edit data produk</h4>
                        <ProductForm
                          key={`edit-${product.id}`}
                          mode="edit"
                          product={product}
                          categories={categories}
                          onCancel={() => setEditingProductId(null)}
                          onComplete={(message) =>
                            handleProductSaved(message, "edit")
                          }
                        />
                      </div>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}