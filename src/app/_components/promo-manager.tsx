"use client";

import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  createPromo,
  deletePromo,
  getPromoList,
  setPromoActive,
  updatePromo,
} from "@/app/actions/promos";
import type { PromoActionResult } from "@/app/actions/promos";
import type {
  PromoDiscountType,
  PromoInput,
  PromoListItem,
  PromoPaymentMethod,
  PromoProductOption,
} from "@/lib/promo-types";

type PromoManagerProps = {
  initialPromos: PromoListItem[];
  products: PromoProductOption[];
};

type Feedback = {
  kind: "error" | "success";
  message: string;
};

type SelectablePaymentMethod = Exclude<PromoPaymentMethod, "all">;

const selectablePaymentMethods: {
  value: SelectablePaymentMethod;
  label: string;
}[] = [
  { value: "cash", label: "Tunai" },
  { value: "qris", label: "QRIS" },
  { value: "transfer", label: "Transfer / Debit" },
  { value: "debt", label: "Utang" },
];

const fieldClassName =
  "mt-2 min-h-12 w-full rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-base text-[#5C0012] outline-none placeholder:text-[#5C0012]/40 focus:border-[#5C0012] focus:ring-2 focus:ring-[#5C0012]/15";

const buttonClassName =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-[#5C0012]/20 bg-white px-4 py-2 text-sm font-semibold text-[#5C0012] transition-colors hover:bg-[#5C0012]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60";

const dangerButtonClassName =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-800 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-60";

const primaryButtonClassName =
  "inline-flex min-h-12 items-center justify-center rounded-xl bg-[#5C0012] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#720018] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60";

const paymentMethodLabels: Record<PromoPaymentMethod, string> = {
  all: "Semua metode",
  cash: "Tunai",
  qris: "QRIS",
  transfer: "Transfer / Debit",
  debt: "Utang",
};

function getInitialCheckedMethods(
  method: PromoPaymentMethod
): SelectablePaymentMethod[] {
  if (method === "all") {
    return ["cash", "qris", "transfer", "debt"];
  }
  return [method];
}

function resolvePaymentMethodEnum(
  selected: SelectablePaymentMethod[]
): PromoPaymentMethod {
  if (selected.length === selectablePaymentMethods.length) {
    return "all";
  }
  if (selected.length === 1) {
    return selected[0];
  }
  return "all";
}

function formatRupiah(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(amount);
}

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

function PromoEditor({
  initialPromo,
  products,
  onCancel,
  onSave,
}: {
  initialPromo: PromoListItem | null;
  products: PromoProductOption[];
  onCancel?: () => void;
  onSave: (
    input: PromoInput,
    promoId: number | null
  ) => Promise<PromoActionResult>;
}) {
  const [name, setName] = useState(initialPromo?.name ?? "");
  const [discountType, setDiscountType] = useState<PromoDiscountType>(
    initialPromo?.discountType ?? "percentage"
  );
  const [discountValue, setDiscountValue] = useState(
    initialPromo ? String(initialPromo.discountValue) : ""
  );
  const [targetProductId, setTargetProductId] = useState(
    initialPromo?.targetProductId
      ? String(initialPromo.targetProductId)
      : ""
  );
  const [selectedMethods, setSelectedMethods] = useState<
    SelectablePaymentMethod[]
  >(() =>
    getInitialCheckedMethods(initialPromo?.paymentMethod ?? "all")
  );
  const [code, setCode] = useState(initialPromo?.code ?? "");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  function togglePaymentMethod(method: SelectablePaymentMethod) {
    setSelectedMethods((current) => {
      if (current.includes(method)) {
        return current.filter((item) => item !== method);
      }
      return [...current, method];
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }

    if (selectedMethods.length === 0) {
      setFeedback({
        kind: "error",
        message: "Pilih minimal satu metode pembayaran pada checklist.",
      });
      return;
    }

    const value = Number(discountValue);
    if (!Number.isSafeInteger(value) || value <= 0) {
      setFeedback({
        kind: "error",
        message: "Nilai diskon harus berupa bilangan bulat positif.",
      });
      return;
    }
    if (discountType === "percentage" && value > 100) {
      setFeedback({
        kind: "error",
        message: "Diskon persentase harus antara 1% dan 100%.",
      });
      return;
    }

    const parsedProductId =
      targetProductId === "" ? null : Number(targetProductId);
    if (
      parsedProductId !== null &&
      (!Number.isSafeInteger(parsedProductId) || parsedProductId <= 0)
    ) {
      setFeedback({ kind: "error", message: "Produk target tidak valid." });
      return;
    }

    const resolvedMethod = resolvePaymentMethodEnum(selectedMethods);

    setPending(true);
    setFeedback(null);
    try {
      const result = await onSave(
        {
          name,
          discountType,
          discountValue: value,
          targetProductId: parsedProductId,
          paymentMethod: resolvedMethod,
          code: code.trim() || null,
        },
        initialPromo?.id ?? null
      );
      setFeedback({
        kind: result.success ? "success" : "error",
        message: result.message,
      });
    } catch {
      setFeedback({
        kind: "error",
        message: "Promo belum dapat disimpan. Silakan coba lagi.",
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <FeedbackMessage feedback={feedback} />
      <label className="block text-sm font-semibold">
        Nama promo
        <input
          className={fieldClassName}
          type="text"
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
          maxLength={120}
          required
          placeholder="Contoh: Promo akhir pekan"
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Jenis diskon
          <select
            className={fieldClassName}
            value={discountType}
            onChange={(event) => {
              const value = event.currentTarget.value;
              if (value === "percentage" || value === "fixed") {
                setDiscountType(value);
                setDiscountValue("");
              }
            }}
          >
            <option value="percentage">Persentase</option>
            <option value="fixed">Nominal Rupiah</option>
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Nilai diskon
          <span className="mt-2 flex min-h-12 items-center rounded-xl border border-[#5C0012]/20 bg-white focus-within:border-[#5C0012] focus-within:ring-2 focus-within:ring-[#5C0012]/15">
            {discountType === "fixed" ? (
              <span className="pl-4 text-sm text-[#5C0012]/60">Rp</span>
            ) : null}
            <input
              className="min-w-0 flex-1 bg-transparent px-3 py-3 text-base text-[#5C0012] outline-none"
              type="number"
              inputMode="numeric"
              min={1}
              max={discountType === "percentage" ? 100 : 2_147_483_647}
              step={1}
              value={discountValue}
              onChange={(event) => setDiscountValue(event.currentTarget.value)}
              required
              aria-label={
                discountType === "percentage"
                  ? "Nilai diskon dalam persen"
                  : "Nilai diskon dalam Rupiah"
              }
            />
            {discountType === "percentage" ? (
              <span className="pr-4 text-sm text-[#5C0012]/60">%</span>
            ) : null}
          </span>
        </label>
      </div>

      <label className="block text-sm font-semibold">
        Target produk
        <select
          className={fieldClassName}
          value={targetProductId}
          onChange={(event) => setTargetProductId(event.currentTarget.value)}
        >
          <option value="">Semua produk</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name}
            </option>
          ))}
        </select>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset className="block text-sm font-semibold">
          <legend className="text-sm font-semibold text-[#5C0012]">
            Metode pembayaran
          </legend>
          <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl border border-[#5C0012]/20 bg-white p-3">
            {selectablePaymentMethods.map((item) => {
              const checked = selectedMethods.includes(item.value);
              return (
                <label
                  key={item.value}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm font-medium text-[#5C0012] hover:bg-[#F5F2ED]"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={pending}
                    onChange={() => togglePaymentMethod(item.value)}
                    className="h-4 w-4 rounded border-[#5C0012]/30 text-[#5C0012] focus:ring-[#5C0012]"
                  />
                  <span>{item.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <label className="block text-sm font-semibold">
          Kode promo (opsional)
          <input
            className={fieldClassName}
            type="text"
            autoCapitalize="characters"
            value={code}
            onChange={(event) =>
              setCode(event.currentTarget.value.toUpperCase())
            }
            maxLength={80}
            placeholder="Contoh: HEMAT10"
          />
        </label>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          className={primaryButtonClassName}
          type="submit"
          disabled={pending}
        >
          {pending
            ? "Menyimpan..."
            : initialPromo
              ? "Simpan perubahan"
              : "Tambah promo"}
        </button>
        {onCancel ? (
          <button
            className={buttonClassName}
            type="button"
            onClick={onCancel}
            disabled={pending}
          >
            Batal
          </button>
        ) : null}
      </div>
    </form>
  );
}

export function PromoManager({ initialPromos, products }: PromoManagerProps) {
  const [promos, setPromos] = useState(initialPromos);
  const [search, setSearch] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createFormKey, setCreateFormKey] = useState(0);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [editingPromoId, setEditingPromoId] = useState<number | null>(null);
  const [pendingPromoId, setPendingPromoId] = useState<number | null>(null);

  const visiblePromos = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase("id-ID");
    if (!normalized) {
      return promos;
    }
    return promos.filter((promo) =>
      [
        promo.name,
        promo.code ?? "",
        promo.targetProductName ?? "",
      ].some((value) => value.toLocaleLowerCase("id-ID").includes(normalized))
    );
  }, [promos, search]);

  async function savePromo(input: PromoInput, promoId: number | null) {
    const result = promoId
      ? await updatePromo(promoId, input)
      : await createPromo(input);
    setFeedback({
      kind: result.success ? "success" : "error",
      message: result.message,
    });

    if (result.success) {
      if (promoId === null) {
        setCreateFormKey((key) => key + 1);
        setIsCreateOpen(false);
      } else {
        setEditingPromoId(null);
      }
      try {
        const refreshed = await getPromoList();
        if (refreshed.success) {
          setPromos(refreshed.data.promos);
        } else {
          setFeedback({
            kind: "error",
            message:
              "Promo tersimpan, tetapi daftar gagal dimuat ulang. Muat ulang halaman.",
          });
        }
      } catch {
        setFeedback({
          kind: "error",
          message:
            "Promo tersimpan, tetapi daftar gagal dimuat ulang. Muat ulang halaman.",
        });
      }
    }
    return result;
  }

  async function handleToggle(promo: PromoListItem) {
    if (pendingPromoId !== null) {
      return;
    }

    setPendingPromoId(promo.id);
    setFeedback(null);
    try {
      const result = await setPromoActive(promo.id, !promo.isActive);
      setFeedback({
        kind: result.success ? "success" : "error",
        message: result.message,
      });
      if (result.success) {
        try {
          const refreshed = await getPromoList();
          if (refreshed.success) {
            setPromos(refreshed.data.promos);
          } else {
            setFeedback({
              kind: "error",
              message:
                "Status promo tersimpan, tetapi daftar gagal dimuat ulang. Muat ulang halaman.",
            });
          }
        } catch {
          setFeedback({
            kind: "error",
            message:
              "Status promo tersimpan, tetapi daftar gagal dimuat ulang. Muat ulang halaman.",
          });
        }
      }
    } catch {
      setFeedback({
        kind: "error",
        message:
          "Status promo belum dapat dikonfirmasi. Muat ulang halaman untuk memastikan.",
      });
    } finally {
      setPendingPromoId(null);
    }
  }

  async function handleDelete(promo: PromoListItem) {
    if (
      pendingPromoId !== null ||
      !window.confirm(`Hapus promo "${promo.name}" dari daftar?`)
    ) {
      return;
    }

    setPendingPromoId(promo.id);
    setFeedback(null);
    try {
      const result = await deletePromo(promo.id);
      setFeedback({
        kind: result.success ? "success" : "error",
        message: result.message,
      });
      if (result.success) {
        if (editingPromoId === promo.id) {
          setEditingPromoId(null);
        }
        try {
          const refreshed = await getPromoList();
          if (refreshed.success) {
            setPromos(refreshed.data.promos);
          } else {
            setFeedback({
              kind: "error",
              message:
                "Promo terhapus, tetapi daftar gagal dimuat ulang. Muat ulang halaman.",
            });
          }
        } catch {
          setFeedback({
            kind: "error",
            message:
              "Promo terhapus, tetapi daftar gagal dimuat ulang. Muat ulang halaman.",
          });
        }
      }
    } catch {
      setFeedback({
        kind: "error",
        message: "Promo belum dapat dihapus. Silakan coba lagi.",
      });
    } finally {
      setPendingPromoId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/65">
          Khusus Owner
        </p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
          Diskon & Promo
        </h1>
      </header>

      <FeedbackMessage feedback={feedback} />

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Tambah promo</h2>
            <p className="mt-1 text-xs text-[#5C0012]/65">
              Klik tombol untuk membuka form pembuatan promo baru.
            </p>
          </div>
          <button
            type="button"
            aria-expanded={isCreateOpen}
            onClick={() => setIsCreateOpen((open) => !open)}
            className={isCreateOpen ? buttonClassName : primaryButtonClassName}
          >
            {isCreateOpen ? "Tutup form" : "Tambah promo"}
          </button>
        </div>

        {isCreateOpen ? (
          <div className="mt-5 border-t border-[#5C0012]/10 pt-5">
            <PromoEditor
              key={createFormKey}
              initialPromo={null}
              products={products}
              onCancel={() => setIsCreateOpen(false)}
              onSave={savePromo}
            />
          </div>
        ) : null}
      </section>

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <label className="block text-sm font-semibold">
          Cari promo
          <input
            className={fieldClassName}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder="Nama, kode, atau produk target"
            maxLength={100}
          />
        </label>
      </section>

      <section aria-labelledby="promo-list-heading">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 id="promo-list-heading" className="text-xl font-bold">
              Daftar promo
            </h2>
            <p className="mt-1 text-sm text-[#5C0012]/65">
              {visiblePromos.length} promo ditampilkan
            </p>
          </div>
        </div>

        {visiblePromos.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#5C0012]/20 bg-white/70 p-8 text-center text-sm text-[#5C0012]/70">
            {promos.length === 0
              ? "Belum ada promo. Tambahkan promo untuk digunakan saat checkout."
              : "Tidak ada promo yang cocok dengan pencarian."}
          </div>
        ) : (
          <ul className="space-y-3">
            {visiblePromos.map((promo) => (
              <li
                key={promo.id}
                className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-6"
              >
                {editingPromoId === promo.id ? (
                  <PromoEditor
                    key={promo.id}
                    initialPromo={promo}
                    products={products}
                    onCancel={() => setEditingPromoId(null)}
                    onSave={savePromo}
                  />
                ) : (
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="break-words font-bold">{promo.name}</h3>
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            promo.isActive
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {promo.isActive ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold">
                        {promo.discountType === "percentage"
                          ? `${promo.discountValue}%`
                          : `Rp${formatRupiah(promo.discountValue)}`}
                        {" · "}
                        {promo.targetProductName ?? "Semua produk"}
                      </p>
                      <p className="mt-1 text-sm text-[#5C0012]/65">
                        {promo.code ? `Kode: ${promo.code}` : "Tanpa kode"} ·{" "}
                        {paymentMethodLabels[promo.paymentMethod]}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={buttonClassName}
                        onClick={() => setEditingPromoId(promo.id)}
                        disabled={pendingPromoId !== null}
                      >
                        Ubah
                      </button>
                      <button
                        type="button"
                        className={buttonClassName}
                        onClick={() => void handleToggle(promo)}
                        disabled={pendingPromoId !== null}
                      >
                        {pendingPromoId === promo.id
                          ? "Menyimpan..."
                          : promo.isActive
                            ? "Nonaktifkan"
                            : "Aktifkan"}
                      </button>
                      <button
                        type="button"
                        className={dangerButtonClassName}
                        onClick={() => void handleDelete(promo)}
                        disabled={pendingPromoId !== null}
                      >
                        {pendingPromoId === promo.id ? "Menghapus..." : "Hapus"}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}