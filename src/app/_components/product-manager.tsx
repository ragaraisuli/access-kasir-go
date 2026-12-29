"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { flushSync } from "react-dom";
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
import {
  MAX_PRODUCT_IMPORT_BYTES,
  productCsvImportPreviewSchema,
  productCsvImportSummarySchema,
} from "@/lib/product-csv";
import type {
  ProductCsvImportPreview,
  ProductCsvRowError,
  ProductCsvImportSummary,
} from "@/lib/product-csv";

const fieldClassName =
  "mt-2 min-h-12 w-full rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-base text-[#5C0012] outline-none focus:border-[#5C0012] focus:ring-2 focus:ring-[#5C0012]/15";

const buttonClassName =
  "inline-flex min-h-12 items-center justify-center rounded-xl bg-[#5C0012] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#720018] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60";

const compactButtonClassName =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-[#5C0012]/20 bg-white px-3 py-2 text-xs font-semibold text-[#5C0012] transition-colors hover:bg-[#5C0012]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm";

type ProductManagerProps = {
  categories: ProductCategoryItem[];
  initialProducts: ProductListItem[];
  role: "owner" | "staff";
};

type Feedback = {
  kind: "error" | "success";
  message: string;
};

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => unknown;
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

function getApiErrorMessage(payload: unknown, fallback: string) {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "string"
  ) {
    return payload.error;
  }
  return fallback;
}

function downloadFile(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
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
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [createFormKey, setCreateFormKey] = useState(0);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [stockQuantities, setStockQuantities] = useState<
    Record<number, string>
  >({});
  const [stockAdjustmentDirection, setStockAdjustmentDirection] = useState<
    "increase" | "decrease"
  >("increase");
  const jakartaToday = getJakartaToday();
  const [pendingProductId, setPendingProductId] = useState<number | null>(null);
  const [activeProductSnapshot, setActiveProductSnapshot] =
    useState<ProductListItem | null>(null);
  const [importPreview, setImportPreview] =
    useState<ProductCsvImportPreview | null>(null);
  const [importSummary, setImportSummary] =
    useState<ProductCsvImportSummary | null>(null);
  const [importErrorMessage, setImportErrorMessage] = useState<string | null>(
    null
  );
  const [importFileName, setImportFileName] = useState("");
  const [importParsing, setImportParsing] = useState(false);
  const [importSubmitting, setImportSubmitting] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<"xlsx" | null>(null);
  const productDetailsRef = useRef<HTMLDivElement>(null);
  const productDetailsTriggerRef = useRef<HTMLButtonElement>(null);
  const importDialogRef = useRef<HTMLDivElement>(null);
  const importTriggerRef = useRef<HTMLButtonElement>(null);

  const selectedCategory =
    categories.find((category) => String(category.id) === selectedCategoryId) ??
    null;
  const activeProduct = activeProductSnapshot
    ? products.find((product) => product.id === activeProductSnapshot.id) ??
      activeProductSnapshot
    : null;
  const activeProductId = activeProductSnapshot?.id;
  const importErrors: ProductCsvRowError[] = [
    ...(importPreview?.errors ?? []),
    ...(importSummary?.errors ?? []),
  ];

  const transitionProductDetails = useCallback((
    product: ProductListItem | null,
    trigger?: HTMLButtonElement
  ) => {
    if (trigger) {
      productDetailsTriggerRef.current = trigger;
    }

    const update = () =>
      flushSync(() => {
        setActiveProductSnapshot(product);
        setEditingProductId(null);
        if (product) {
          setStockAdjustmentDirection("increase");
        }
      });
    const transitionDocument = document as ViewTransitionDocument;

    if (
      typeof transitionDocument.startViewTransition === "function" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      try {
        transitionDocument.startViewTransition(update);
      } catch (error) {
        if (error instanceof DOMException && error.name === "InvalidStateError") {
          update();
        } else {
          throw error;
        }
      }
    } else {
      update();
    }
  }, []);

  const closeProductDetails = useCallback(() => {
    transitionProductDetails(null);
  }, [transitionProductDetails]);

  useEffect(() => {
    const isProductDetailsOpen = activeProductId !== undefined;
    if (!isProductDetailsOpen && !isImportOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const bodyPaddingRight =
      Number.parseFloat(window.getComputedStyle(document.body).paddingRight) ||
      0;
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${
        bodyPaddingRight + scrollbarWidth
      }px`;
    }

    const panel = isProductDetailsOpen
      ? productDetailsRef.current
      : importDialogRef.current;
    panel?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (isProductDetailsOpen) {
          closeProductDetails();
        } else {
          setIsImportOpen(false);
        }
        return;
      }

      if (event.key !== "Tab" || !panel) {
        return;
      }

      const focusableElements = panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (!firstElement || !lastElement) {
        event.preventDefault();
        panel.focus();
      } else if (
        event.shiftKey &&
        (document.activeElement === firstElement ||
          document.activeElement === panel)
      ) {
        event.preventDefault();
        lastElement.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === lastElement ||
          document.activeElement === panel)
      ) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      const trigger = isProductDetailsOpen
        ? productDetailsTriggerRef.current
        : importTriggerRef.current;
      if (trigger?.isConnected) {
        trigger.focus();
      }
    };
  }, [activeProductId, closeProductDetails, isImportOpen]);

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

  async function handleExportProducts() {
    setExportingFormat("xlsx");
    setFeedback(null);

    try {
      const params = new URLSearchParams();
      params.set("format", "xlsx");
      if (query.trim()) {
        params.set("search", query.trim());
      }
      const response = await fetch(`/api/products/csv?${params.toString()}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        throw new Error(
          getApiErrorMessage(payload, "Produk belum berhasil diekspor.")
        );
      }

      downloadFile(await response.blob(), "products.xlsx");
      setFeedback({
        kind: "success",
        message: "Produk berhasil diekspor sebagai XLSX.",
      });
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Produk belum berhasil diekspor.",
      });
    } finally {
      setExportingFormat(null);
    }
  }

  function openProductImport(trigger: HTMLButtonElement) {
    importTriggerRef.current = trigger;
    setImportPreview(null);
    setImportSummary(null);
    setImportErrorMessage(null);
    setImportFileName("");
    setIsImportOpen(true);
  }

  async function handleXlsxFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) {
      return;
    }

    setImportFileName(file.name);
    setImportPreview(null);
    setImportSummary(null);
    setImportErrorMessage(null);
    if (
      file.size > MAX_PRODUCT_IMPORT_BYTES ||
      !file.name.toLowerCase().endsWith(".xlsx")
    ) {
      setImportErrorMessage(
        "Pilih file XLSX dengan ukuran maksimal 1 MB."
      );
      return;
    }

    setImportParsing(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/products/csv", {
        method: "POST",
        body: formData,
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          getApiErrorMessage(payload, "File XLSX belum berhasil divalidasi.")
        );
      }

      const preview = productCsvImportPreviewSchema.safeParse(payload);
      if (!preview.success) {
        throw new Error("Respons validasi XLSX tidak valid.");
      }
      setImportPreview(preview.data);
    } catch (error) {
      setImportErrorMessage(
        error instanceof Error
          ? error.message
          : "File XLSX belum berhasil divalidasi."
      );
    } finally {
      setImportParsing(false);
    }
  }

  async function handleConfirmXlsxImport() {
    if (!importPreview?.canImport || importSubmitting) {
      return;
    }

    setImportSubmitting(true);
    setImportErrorMessage(null);
    try {
      const response = await fetch("/api/products/csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: importPreview.rows }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          getApiErrorMessage(payload, "Import XLSX belum berhasil.")
        );
      }

      const summary = productCsvImportSummarySchema.safeParse(payload);
      if (!summary.success) {
        throw new Error("Respons import XLSX tidak valid.");
      }

      setImportSummary(summary.data);
      setSearchResults(null);
      router.refresh();
    } catch (error) {
      setImportErrorMessage(
        error instanceof Error ? error.message : "Import XLSX belum berhasil."
      );
    } finally {
      setImportSubmitting(false);
    }
  }

  async function handleDownloadXlsxTemplate() {
    try {
      const response = await fetch("/api/products/csv?format=template", {
        cache: "no-store",
      });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        throw new Error(
          getApiErrorMessage(payload, "Template XLSX belum berhasil diunduh.")
        );
      }
      downloadFile(await response.blob(), "products-template.xlsx");
    } catch (error) {
      setImportErrorMessage(
        error instanceof Error
          ? error.message
          : "Template XLSX belum berhasil diunduh."
      );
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
        if (activeProductSnapshot?.id === product.id) {
          closeProductDetails();
        }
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

      {activeProduct || isImportOpen ? null : (
        <FeedbackMessage feedback={feedback} />
      )}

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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold">Kategori</h2>
            <p className="mt-1 text-sm text-[#5C0012]/65">
              {categories.length} kategori tersimpan
            </p>
          </div>
          <button
            type="button"
            aria-expanded={isCategoryOpen}
            aria-controls="category-management-panel"
            onClick={() => setIsCategoryOpen((open) => !open)}
            className={
              isCategoryOpen
                ? "inline-flex min-h-12 shrink-0 items-center justify-center rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-sm font-semibold text-[#5C0012] hover:bg-[#5C0012]/5"
                : buttonClassName
            }
          >
            {isCategoryOpen ? "Tutup kategori" : "Kelola kategori"}
          </button>
        </div>

        {isCategoryOpen ? (
          <div
            id="category-management-panel"
            className="mt-5 border-t border-[#5C0012]/10 pt-5"
          >
            <form
              className="flex flex-col gap-3 sm:flex-row"
              onSubmit={handleCreateCategory}
            >
              <label className="sr-only" htmlFor="new-category-name">
                Nama kategori baru
              </label>
              <input
                id="new-category-name"
                className={`${fieldClassName} mt-0 min-w-0 flex-1`}
                type="text"
                name="name"
                value={categoryName}
                onChange={(event) => setCategoryName(event.currentTarget.value)}
                maxLength={80}
                required
                placeholder="Nama kategori baru"
              />
              <button
                className={`${buttonClassName} w-full sm:w-auto`}
                type="submit"
                disabled={categoryPending}
              >
                {categoryPending ? "Menyimpan..." : "Tambah kategori"}
              </button>
            </form>

            {categories.length > 0 ? (
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                <label className="block min-w-0 flex-1 text-sm font-semibold text-[#5C0012]">
                  Daftar kategori ({categories.length})
                  <select
                    aria-label="Daftar kategori tersimpan"
                    className={fieldClassName}
                    value={selectedCategoryId}
                    onChange={(event) =>
                      setSelectedCategoryId(event.currentTarget.value)
                    }
                  >
                    <option value="">
                      Pilih kategori untuk melihat / menghapus
                    </option>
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
                    className="inline-flex min-h-12 w-full shrink-0 items-center justify-center rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                  >
                    Hapus kategori
                  </button>
                ) : null}
              </div>
            ) : (
              <p className="mt-4 text-sm leading-6 text-[#5C0012]/65">
                Belum ada kategori. Produk tetap dapat disimpan tanpa kategori.
              </p>
            )}
          </div>
        ) : null}
      </section>

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Tambah produk baru</h2>
            <p className="mt-1 text-xs text-[#5C0012]/65">
              Tambah, impor, atau ekspor produk dari sini.
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:justify-end">
            {role === "owner" ? (
              <>
                <button
                  type="button"
                  onClick={handleExportProducts}
                  disabled={exportingFormat !== null}
                  className={compactButtonClassName}
                >
                  {exportingFormat === "xlsx" ? "Mengekspor..." : "Eksport"}
                </button>
                <button
                  type="button"
                  onClick={(event) => openProductImport(event.currentTarget)}
                  className={compactButtonClassName}
                >
                  Import
                </button>
              </>
            ) : null}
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

      {isImportOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
          <button
            type="button"
            aria-label="Tutup import produk"
            onClick={() => setIsImportOpen(false)}
            className="absolute inset-0 bg-[#220008]/45 backdrop-blur-sm"
          />
          <div
            ref={importDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-import-heading"
            tabIndex={-1}
            className="relative z-10 max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-[#F5F2ED] p-5 shadow-2xl focus:outline-none sm:max-w-2xl sm:rounded-3xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/60">
                  Kelola produk
                </p>
                <h2
                  id="product-import-heading"
                  className="mt-1 text-xl font-bold"
                >
                  Import produk XLSX
                </h2>
              </div>
              <button
                type="button"
                aria-label="Tutup import produk"
                onClick={() => setIsImportOpen(false)}
                className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-xl border border-[#5C0012]/15 bg-white text-xl text-[#5C0012]"
              >
                ×
              </button>
            </div>

            <p className="mt-3 text-sm leading-6 text-[#5C0012]/70">
              Pilih file XLSX. Data pada sheet pertama akan divalidasi dan
              ditampilkan terlebih dahulu sebelum disimpan. Maksimal 1 MB dan
              1.000 baris per file.
            </p>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="block min-w-0 flex-1 text-sm font-semibold text-[#5C0012]">
                File XLSX
                <input
                  className={fieldClassName}
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={handleXlsxFileChange}
                  disabled={importParsing || importSubmitting}
                />
              </label>
              <button
                type="button"
                onClick={handleDownloadXlsxTemplate}
                className={compactButtonClassName}
              >
                Download template XLSX
              </button>
            </div>

            {importFileName ? (
              <p className="mt-3 break-all text-sm text-[#5C0012]/70">
                File: {importFileName}
              </p>
            ) : null}

            {importParsing ? (
              <p role="status" className="mt-4 text-sm text-[#5C0012]/70">
                Membaca dan memvalidasi XLSX...
              </p>
            ) : null}

            {importPreview ? (
              <div className="mt-4 rounded-2xl border border-[#5C0012]/10 bg-white p-4">
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                  <p className="font-semibold">
                    {importPreview.rows.length} baris valid:{" "}
                    {importPreview.inserted} insert, {importPreview.updated}{" "}
                    update
                  </p>
                  <p className="text-[#5C0012]/65">
                    {importPreview.rowCount} baris data
                  </p>
                  <p className="text-[#5C0012]/65">
                    {importErrors.length} error
                  </p>
                </div>

                {importErrors.length > 0 ? (
                  <div className="mt-3 max-h-48 overflow-y-auto overscroll-contain rounded-xl bg-red-50 p-3">
                    <ul className="space-y-2 text-sm text-red-800">
                      {importErrors.map((error, index) => (
                        <li key={`${error.row}-${index}`}>
                          Baris {error.row}: {error.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-emerald-800">
                    Semua baris siap diimpor.
                  </p>
                )}

                {importSummary ? (
                  <p
                    role="status"
                    className="mt-3 rounded-xl bg-[#5C0012]/5 px-3 py-2 text-sm text-[#5C0012]"
                  >
                    Import selesai: {importSummary.inserted} ditambahkan,{" "}
                    {importSummary.updated} diperbarui,{" "}
                    {importSummary.createdCategories} kategori dibuat.
                  </p>
                ) : null}
              </div>
            ) : null}

            {importErrorMessage ? (
              <p
                role="alert"
                className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {importErrorMessage}
              </p>
            ) : null}

            <div className="mt-5 flex flex-col-reverse gap-3 border-t border-[#5C0012]/10 pt-5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setIsImportOpen(false)}
                className={compactButtonClassName}
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handleConfirmXlsxImport}
                disabled={
                  !importPreview?.canImport ||
                  importParsing ||
                  importSubmitting ||
                  importSummary !== null
                }
                className={buttonClassName}
              >
                {importSubmitting ? "Mengimpor..." : "Konfirmasi Import"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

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
          <ul className="space-y-3">
            {products.map((product) => (
              <li key={product.id}>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={(event) =>
                    transitionProductDetails(product, event.currentTarget)
                  }
                  className="block w-full rounded-3xl border border-[#5C0012]/10 bg-white p-4 text-left shadow-sm transition-colors hover:border-[#5C0012]/25 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] sm:p-5"
                >
                  <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                    <div
                      className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-[#F5F2ED] sm:h-24 sm:w-24"
                      style={{
                        viewTransitionName:
                          activeProductSnapshot?.id === product.id
                            ? "none"
                            : `product-image-${product.id}`,
                      }}
                    >
                      {product.imageUrl ? (
                        <Image
                          src={product.imageUrl}
                          alt=""
                          fill
                          sizes="(min-width: 640px) 96px, 64px"
                          className="object-cover"
                        />
                      ) : (
                        <span className="grid h-full place-items-center px-1 text-center text-xs font-medium text-[#5C0012]/50">
                          Tanpa foto
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="break-words text-base font-bold sm:text-lg">
                              {product.name}
                            </h3>
                            {product.expiredAt &&
                            getExpirationStatus(
                              product.expiredAt,
                              jakartaToday
                            ).label === "Expired" ? (
                              <ExpirationBadge
                                expiredAt={product.expiredAt}
                                today={jakartaToday}
                              />
                            ) : null}
                          </div>
                          <p className="mt-1 break-words text-sm text-[#5C0012]/65">
                            {product.categoryName ?? "Tanpa kategori"}
                          </p>
                          <p className="mt-0.5 break-all text-xs text-[#5C0012]/55">
                            SKU {product.sku ?? "—"}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-[#5C0012]/5 px-3 py-1.5 text-sm font-semibold">
                          Stok {product.stock}
                        </span>
                      </div>

                      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:max-w-md">
                        <div className="min-w-0">
                          <dt className="text-[#5C0012]/60">Harga beli</dt>
                          <dd className="mt-0.5 break-words font-semibold">
                            Rp {formatRupiah(product.costPrice)}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-[#5C0012]/60">Harga jual</dt>
                          <dd className="mt-0.5 break-words font-semibold">
                            Rp {formatRupiah(product.sellPrice)}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {activeProduct ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
          <button
            type="button"
            aria-label="Tutup detail produk"
            onClick={closeProductDetails}
            className="absolute inset-0 bg-[#220008]/45 backdrop-blur-sm"
          />
          <div
            ref={productDetailsRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-details-heading"
            tabIndex={-1}
            className="relative z-10 max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-[#F5F2ED] p-5 shadow-2xl focus:outline-none sm:max-w-2xl sm:rounded-3xl sm:p-7"
          >
            <div className="flex items-start gap-4">
              <div
                className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-white sm:h-32 sm:w-32"
                style={{
                  viewTransitionName: `product-image-${activeProduct.id}`,
                }}
              >
                {activeProduct.imageUrl ? (
                  <Image
                    src={activeProduct.imageUrl}
                    alt=""
                    fill
                    sizes="(min-width: 640px) 128px, 96px"
                    className="object-cover"
                  />
                ) : (
                  <span className="grid h-full place-items-center px-2 text-center text-sm font-medium text-[#5C0012]/50">
                    Tanpa foto
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/60">
                  Detail produk
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <h2
                    id="product-details-heading"
                    className="break-words text-xl font-bold sm:text-2xl"
                  >
                    {activeProduct.name}
                  </h2>
                  {activeProduct.expiredAt &&
                  getExpirationStatus(
                    activeProduct.expiredAt,
                    jakartaToday
                  ).label === "Expired" ? (
                    <ExpirationBadge
                      expiredAt={activeProduct.expiredAt}
                      today={jakartaToday}
                    />
                  ) : null}
                </div>
                <p className="mt-1 break-words text-sm text-[#5C0012]/65">
                  {activeProduct.categoryName ?? "Tanpa kategori"}
                </p>
                <p className="mt-0.5 break-all text-xs text-[#5C0012]/55">
                  SKU {activeProduct.sku ?? "—"}
                  {activeProduct.barcode
                    ? ` · Barcode ${activeProduct.barcode}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup detail produk"
                onClick={closeProductDetails}
                className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-xl border border-[#5C0012]/15 bg-white text-xl text-[#5C0012]"
              >
                ×
              </button>
            </div>

            <FeedbackMessage feedback={feedback} />

            <dl className="mt-5 grid grid-cols-2 gap-3 rounded-2xl border border-[#5C0012]/10 bg-white p-4 text-sm">
              <div>
                <dt className="text-[#5C0012]/60">Harga beli</dt>
                <dd className="mt-0.5 font-semibold">
                  Rp {formatRupiah(activeProduct.costPrice)}
                </dd>
              </div>
              <div>
                <dt className="text-[#5C0012]/60">Harga jual</dt>
                <dd className="mt-0.5 font-semibold">
                  Rp {formatRupiah(activeProduct.sellPrice)}
                </dd>
              </div>
              <div>
                <dt className="text-[#5C0012]/60">Stok saat ini</dt>
                <dd className="mt-0.5 font-semibold">
                  Stok {activeProduct.stock}
                </dd>
              </div>
            </dl>

            <form
              className="mt-5 rounded-2xl border border-[#5C0012]/10 bg-white p-4 sm:p-5"
              onSubmit={(event) => {
                event.preventDefault();
                void handleStockAdjustment(
                  activeProduct.id,
                  stockAdjustmentDirection
                );
              }}
            >
              <h3 className="font-bold">Penyesuaian stok</h3>
              <label
                className="mt-3 block text-sm font-semibold text-[#5C0012]"
                htmlFor={`stock-adjustment-${activeProduct.id}`}
              >
                Jumlah penyesuaian
                <input
                  id={`stock-adjustment-${activeProduct.id}`}
                  className={fieldClassName}
                  type="number"
                  min="1"
                  max="2147483647"
                  step="1"
                  inputMode="numeric"
                  value={stockQuantities[activeProduct.id] ?? ""}
                  onChange={(event) => {
                    const quantity = event.currentTarget.value;
                    setStockQuantities((current) => ({
                      ...current,
                      [activeProduct.id]: quantity,
                    }));
                  }}
                />
              </label>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={stockAdjustmentDirection === "increase"}
                  onClick={() => setStockAdjustmentDirection("increase")}
                  disabled={pendingProductId !== null}
                  className={
                    stockAdjustmentDirection === "increase"
                      ? buttonClassName
                      : "inline-flex min-h-12 items-center justify-center rounded-xl border border-[#5C0012]/20 px-4 py-3 text-sm font-semibold text-[#5C0012] hover:bg-[#5C0012]/5 disabled:cursor-not-allowed disabled:opacity-60"
                  }
                >
                  Tambah stok
                </button>
                {role === "owner" ? (
                  <button
                    type="button"
                    aria-pressed={stockAdjustmentDirection === "decrease"}
                    onClick={() => setStockAdjustmentDirection("decrease")}
                    disabled={pendingProductId !== null}
                    className={
                      stockAdjustmentDirection === "decrease"
                        ? buttonClassName
                        : "inline-flex min-h-12 items-center justify-center rounded-xl border border-[#5C0012]/20 px-4 py-3 text-sm font-semibold text-[#5C0012] hover:bg-[#5C0012]/5 disabled:cursor-not-allowed disabled:opacity-60"
                    }
                  >
                    Kurangi stok
                  </button>
                ) : null}
              </div>
              <button
                className={`${buttonClassName} mt-3 w-full`}
                type="submit"
                disabled={pendingProductId !== null}
              >
                {pendingProductId === activeProduct.id
                  ? "Menyimpan..."
                  : "Simpan penyesuaian"}
              </button>
            </form>

            {role === "owner" ? (
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() =>
                    setEditingProductId((id) =>
                      id === activeProduct.id ? null : activeProduct.id
                    )
                  }
                  className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#5C0012]/20 px-4 py-3 text-sm font-semibold text-[#5C0012] hover:bg-[#5C0012]/5"
                >
                  {editingProductId === activeProduct.id
                    ? "Tutup edit"
                    : "Edit"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeactivateProduct(activeProduct)}
                  disabled={pendingProductId !== null}
                  className="inline-flex min-h-12 items-center justify-center rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Nonaktifkan
                </button>
              </div>
            ) : null}

            {editingProductId === activeProduct.id && role === "owner" ? (
              <div className="mt-5 rounded-2xl border border-[#5C0012]/10 bg-white/70 p-4 sm:p-5">
                <h3 className="mb-4 font-bold">Edit data produk</h3>
                <ProductForm
                  key={`edit-${activeProduct.id}`}
                  mode="edit"
                  product={activeProduct}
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
      ) : null}
    </div>
  );
}