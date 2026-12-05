"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import {
  deactivateDebt,
  getDebtList,
  getDebtPaymentHistory,
  recordDebtPayment,
} from "@/app/actions/debts";
import type {
  DebtFilters,
  DebtListData,
  DebtListItem,
  DebtPaymentHistoryItem,
  DebtPaymentMethod,
} from "@/lib/debt-types";

type DebtManagerProps = {
  initialData: DebtListData;
  initialFilters: DebtFilters;
  role: "owner" | "staff";
};

type Feedback = {
  kind: "error" | "success";
  message: string;
};

const paymentMethodLabels: Record<DebtPaymentMethod, string> = {
  cash: "Tunai",
  qris: "QRIS",
  transfer: "Transfer / Debit",
};

const fieldClassName =
  "mt-2 min-h-12 w-full rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-base text-[#5C0012] outline-none focus:border-[#5C0012] focus:ring-2 focus:ring-[#5C0012]/15";

const buttonClassName =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-[#5C0012]/20 bg-white px-4 py-2 text-sm font-semibold text-[#5C0012] transition-colors hover:bg-[#5C0012]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60";

const primaryButtonClassName =
  "inline-flex min-h-12 items-center justify-center rounded-xl bg-[#5C0012] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#720018] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60";

function formatRupiah(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function parseRupiahInput(value: string) {
  const parsed = Number(value.replace(/\D/g, ""));
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

function getDebtStatus(debt: DebtListItem) {
  if (debt.status === "paid") {
    return "Lunas";
  }
  return debt.paidAmount > 0 ? "Sebagian" : "Belum lunas";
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

function DebtDialog({
  debt,
  payments,
  paymentHistoryLoading,
  amountDigits,
  paymentMethod,
  paymentPending,
  feedback,
  canPay,
  onAmountChange,
  onPaymentMethodChange,
  onPaymentSubmit,
  onClose,
}: {
  debt: DebtListItem;
  payments: DebtPaymentHistoryItem[] | null;
  paymentHistoryLoading: boolean;
  amountDigits: string;
  paymentMethod: DebtPaymentMethod;
  paymentPending: boolean;
  feedback: Feedback | null;
  canPay: boolean;
  onAmountChange: (value: string) => void;
  onPaymentMethodChange: (method: DebtPaymentMethod) => void;
  onPaymentSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Tutup detail utang"
        onClick={onClose}
        className="absolute inset-0 bg-[#220008]/50 backdrop-blur-sm"
      />
      <section
        aria-labelledby="debt-dialog-heading"
        aria-modal="true"
        className="relative z-10 max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-[#F5F2ED] p-5 shadow-2xl sm:max-w-xl sm:rounded-3xl sm:p-7"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/60">
              Utang Piutang
            </p>
            <h2
              id="debt-dialog-heading"
              className="mt-1 truncate text-xl font-bold"
            >
              {debt.customerName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#5C0012]/15 bg-white text-xl"
            aria-label="Tutup detail utang"
          >
            ×
          </button>
        </div>

        <div className="mt-4 rounded-2xl border border-[#5C0012]/10 bg-white p-4 text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-[#5C0012]/65">Transaksi POS</span>
            <span className="font-semibold">{debt.transactionCode}</span>
          </div>
          <div className="mt-2 flex justify-between gap-3">
            <span className="text-[#5C0012]/65">Waktu transaksi</span>
            <time dateTime={debt.transactionCreatedAt}>
              {formatDateTime(debt.transactionCreatedAt)}
            </time>
          </div>
          <div className="mt-2 flex justify-between gap-3">
            <span className="text-[#5C0012]/65">Kasir</span>
            <span>{debt.cashierName}</span>
          </div>
          <div className="mt-2 flex justify-between gap-3">
            <span className="text-[#5C0012]/65">Total utang</span>
            <strong>Rp{formatRupiah(debt.totalDebt)}</strong>
          </div>
          <div className="mt-2 flex justify-between gap-3">
            <span className="text-[#5C0012]/65">Sudah dibayar</span>
            <span>Rp{formatRupiah(debt.paidAmount)}</span>
          </div>
          <div className="mt-2 flex justify-between gap-3 font-bold">
            <span>Sisa utang</span>
            <span>Rp{formatRupiah(debt.remainingAmount)}</span>
          </div>
        </div>

        {canPay ? (
          <form
            className="mt-5 space-y-4 rounded-2xl border border-[#5C0012]/10 bg-white p-4"
            onSubmit={onPaymentSubmit}
          >
            <h3 className="font-bold">Catat pembayaran</h3>
            <FeedbackMessage feedback={feedback} />
            <label className="block text-sm font-semibold">
              Nominal pembayaran
              <span className="mt-2 flex min-h-12 items-center rounded-xl border border-[#5C0012]/20 bg-white focus-within:border-[#5C0012] focus-within:ring-2 focus-within:ring-[#5C0012]/15">
                <span className="pl-4 text-sm text-[#5C0012]/60">Rp</span>
                <input
                  className="min-w-0 flex-1 bg-transparent px-3 py-3 text-base text-[#5C0012] outline-none"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  required
                  value={
                    amountDigits
                      ? formatRupiah(Number(amountDigits))
                      : ""
                  }
                  onChange={(event) =>
                    onAmountChange(event.currentTarget.value.replace(/\D/g, ""))
                  }
                  aria-label="Nominal pembayaran dalam Rupiah"
                />
              </span>
              <span className="mt-1 block text-xs font-normal text-[#5C0012]/60">
                Maksimal Rp{formatRupiah(debt.remainingAmount)}
              </span>
            </label>

            <label className="block text-sm font-semibold">
              Metode pembayaran
              <select
                className={fieldClassName}
                value={paymentMethod}
                  onChange={(event) => {
                    const method = event.currentTarget.value;
                    if (
                      method === "cash" ||
                      method === "qris" ||
                      method === "transfer"
                    ) {
                      onPaymentMethodChange(method);
                    }
                  }}
              >
                <option value="cash">Tunai</option>
                <option value="qris">QRIS</option>
                <option value="transfer">Transfer / Debit</option>
              </select>
            </label>

            <button
              className={`${primaryButtonClassName} w-full`}
              type="submit"
              disabled={paymentPending}
            >
              {paymentPending ? "Mencatat pembayaran..." : "Konfirmasi pembayaran"}
            </button>
          </form>
        ) : null}

        <section className="mt-5">
          <h3 className="font-bold">Riwayat pembayaran</h3>
          {paymentHistoryLoading ? (
            <p className="mt-3 text-sm text-[#5C0012]/65" role="status">
              Memuat riwayat pembayaran...
            </p>
          ) : payments && payments.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {payments.map((payment) => (
                <li
                  key={payment.id}
                  className="rounded-2xl border border-[#5C0012]/10 bg-white p-4 text-sm"
                >
                  <div className="flex justify-between gap-3">
                    <strong>Rp{formatRupiah(payment.amount)}</strong>
                    <span className="text-[#5C0012]/65">
                      {payment.paymentMethod
                        ? paymentMethodLabels[payment.paymentMethod]
                        : "Metode tidak tercatat"}
                    </span>
                  </div>
                  <time
                    className="mt-1 block text-xs text-[#5C0012]/65"
                    dateTime={payment.createdAt}
                  >
                    {formatDateTime(payment.createdAt)}
                  </time>
                  <p className="mt-1 text-xs text-[#5C0012]/65">
                    Dicatat oleh {payment.recordedByName}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 rounded-xl bg-white px-4 py-3 text-sm text-[#5C0012]/65">
              Belum ada pembayaran yang tercatat.
            </p>
          )}
        </section>
      </section>
    </div>
  );
}

export function DebtManager({
  initialData,
  initialFilters,
  role,
}: DebtManagerProps) {
  const [data, setData] = useState(initialData);
  const [filters, setFilters] = useState(initialFilters);
  const [draftFilters, setDraftFilters] = useState(initialFilters);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [dialogFeedback, setDialogFeedback] = useState<Feedback | null>(null);
  const [pending, setPending] = useState(false);
  const [paymentPending, setPaymentPending] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [selectedDebt, setSelectedDebt] = useState<DebtListItem | null>(null);
  const [payments, setPayments] = useState<DebtPaymentHistoryItem[] | null>(
    null
  );
  const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(false);
  const [amountDigits, setAmountDigits] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<DebtPaymentMethod>("cash");
  const [paymentKey, setPaymentKey] = useState<string | null>(null);

  async function loadDebts(nextFilters: DebtFilters, clearFeedback = true) {
    if (pending) {
      return;
    }

    setPending(true);
    if (clearFeedback) {
      setFeedback(null);
    }

    try {
      const result = await getDebtList(nextFilters);
      if (!result.success) {
        setFeedback({ kind: "error", message: result.message });
        return;
      }

      setFilters(nextFilters);
      setDraftFilters(nextFilters);
      setData(result.data);
    } catch {
      setFeedback({
        kind: "error",
        message: "Daftar utang belum dapat dimuat. Periksa koneksi lalu coba lagi.",
      });
    } finally {
      setPending(false);
    }
  }

  function handleFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadDebts({ ...draftFilters, page: 1 });
  }

  async function openDebt(debt: DebtListItem) {
    setSelectedDebt(debt);
    setPayments(null);
    setDialogFeedback(null);
    setAmountDigits("");
    setPaymentMethod("cash");
    setPaymentKey(crypto.randomUUID());
    setPaymentHistoryLoading(true);

    try {
      const result = await getDebtPaymentHistory(debt.id);
      if (!result.success) {
        setDialogFeedback({ kind: "error", message: result.message });
        return;
      }
      setPayments(result.payments);
    } catch {
      setDialogFeedback({
        kind: "error",
        message: "Riwayat pembayaran belum dapat dimuat.",
      });
    } finally {
      setPaymentHistoryLoading(false);
    }
  }

  function closeDebtDialog() {
    setSelectedDebt(null);
    setPayments(null);
    setPaymentKey(null);
    setDialogFeedback(null);
  }

  async function handlePaymentSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedDebt || paymentPending) {
      return;
    }

    const amount = parseRupiahInput(amountDigits);
    if (amount <= 0) {
      setDialogFeedback({
        kind: "error",
        message: "Masukkan nominal pembayaran lebih dari Rp0.",
      });
      return;
    }
    if (amount > selectedDebt.remainingAmount) {
      setDialogFeedback({
        kind: "error",
        message: "Nominal pembayaran tidak boleh melebihi sisa utang.",
      });
      return;
    }

    const idempotencyKey = paymentKey ?? crypto.randomUUID();
    setPaymentKey(idempotencyKey);
    setPaymentPending(true);
    setDialogFeedback(null);

    try {
      const result = await recordDebtPayment({
        debtId: selectedDebt.id,
        amount,
        paymentMethod,
        idempotencyKey,
      });
      if (!result.success) {
        setDialogFeedback({ kind: "error", message: result.message });
        return;
      }

      closeDebtDialog();
      await loadDebts(filters, false);
      setFeedback({ kind: "success", message: result.message });
    } catch {
      setDialogFeedback({
        kind: "error",
        message:
          "Pembayaran belum dapat dipastikan. Coba kirim ulang nominal yang sama.",
      });
    } finally {
      setPaymentPending(false);
    }
  }

  async function handleDeactivate(debt: DebtListItem) {
    const confirmed = window.confirm(
      `Hapus catatan utang ${debt.customerName}? Catatan akan disembunyikan, tetapi riwayat transaksi dan pembayaran tetap disimpan.`
    );
    if (!confirmed || pendingDeleteId !== null) {
      return;
    }

    setPendingDeleteId(debt.id);
    setFeedback(null);
    try {
      const result = await deactivateDebt(debt.id);
      if (!result.success) {
        setFeedback({ kind: "error", message: result.message });
        return;
      }

      await loadDebts(filters, false);
      setFeedback({ kind: "success", message: result.message });
    } catch {
      setFeedback({
        kind: "error",
        message: "Catatan utang belum dapat dihapus. Silakan coba lagi.",
      });
    } finally {
      setPendingDeleteId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/65">
          Pelanggan
        </p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Utang Piutang</h1>
        <p className="mt-2 text-sm leading-6 text-[#5C0012]/70">
          Catat cicilan dan pantau sisa pembayaran transaksi utang.
        </p>
      </header>

      <FeedbackMessage feedback={feedback} />

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <p className="text-sm font-semibold text-[#5C0012]/65">
          Total sisa piutang belum lunas
        </p>
        <p className="mt-2 text-2xl font-bold">
          Rp{formatRupiah(data.totalOutstanding)}
        </p>
        <p className="mt-1 text-sm text-[#5C0012]/65">
          {formatRupiah(data.openDebtCount)} catatan belum lunas
        </p>
      </section>

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold">Cari utang</h2>
        <form
          className="mt-4 grid gap-4 sm:grid-cols-2"
          onSubmit={handleFilterSubmit}
        >
          <label className="block text-sm font-semibold">
            Cari pelanggan atau transaksi
            <input
              className={fieldClassName}
              type="search"
              value={draftFilters.search}
              onChange={(event) =>
                setDraftFilters({
                  ...draftFilters,
                  search: event.currentTarget.value,
                })
              }
              maxLength={100}
              placeholder="Nama, nomor HP, catatan, atau kode struk"
            />
          </label>
          <label className="block text-sm font-semibold">
            Status pembayaran
            <select
              className={fieldClassName}
              value={draftFilters.status}
              onChange={(event) => {
                const status = event.currentTarget.value;
                if (
                  status === "all" ||
                  status === "unpaid" ||
                  status === "paid"
                ) {
                  setDraftFilters({ ...draftFilters, status });
                }
              }}
            >
              <option value="unpaid">Belum lunas / sebagian</option>
              <option value="paid">Lunas</option>
              <option value="all">Semua status</option>
            </select>
          </label>
          <button
            className={`${primaryButtonClassName} sm:col-span-2`}
            type="submit"
            disabled={pending}
          >
            {pending ? "Mencari..." : "Terapkan filter"}
          </button>
        </form>
      </section>

      <section aria-labelledby="debt-list-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="debt-list-heading" className="text-xl font-bold">
              Daftar piutang
            </h2>
            <p className="mt-1 text-sm text-[#5C0012]/65">
              {data.debts.length} catatan di halaman ini
              {pending ? " · Memuat..." : ""}
            </p>
          </div>
          <span className="text-sm font-semibold text-[#5C0012]/70">
            Halaman {data.page}
          </span>
        </div>

        {data.debts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#5C0012]/20 bg-white/70 p-8 text-center text-sm text-[#5C0012]/70">
            {filters.search || filters.status === "paid"
              ? "Tidak ada catatan utang yang cocok dengan filter ini."
              : "Belum ada utang pelanggan yang perlu ditagih."}
          </div>
        ) : (
          <ul className="space-y-3">
            {data.debts.map((debt) => {
              const statusLabel = getDebtStatus(debt);
              return (
                <li
                  key={debt.id}
                  className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-6"
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="break-words font-bold">
                            {debt.customerName}
                          </h3>
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                              debt.status === "paid"
                                ? "bg-emerald-50 text-emerald-800"
                                : debt.paidAmount > 0
                                  ? "bg-amber-50 text-amber-800"
                                  : "bg-red-50 text-red-800"
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                        <p className="mt-1 break-words text-sm text-[#5C0012]/65">
                          {debt.customerNote || "Tidak ada nomor HP atau catatan."}
                        </p>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="text-xs text-[#5C0012]/60">Sisa</p>
                        <p className="text-lg font-bold">
                          Rp{formatRupiah(debt.remainingAmount)}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#F5F2ED] p-4 text-sm sm:grid-cols-3">
                      <div>
                        <p className="text-xs text-[#5C0012]/60">Total utang</p>
                        <p className="mt-1 font-semibold">
                          Rp{formatRupiah(debt.totalDebt)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#5C0012]/60">
                          Sudah dibayar
                        </p>
                        <p className="mt-1 font-semibold">
                          Rp{formatRupiah(debt.paidAmount)}
                        </p>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <p className="text-xs text-[#5C0012]/60">
                          Transaksi POS
                        </p>
                        <p className="mt-1 font-semibold">
                          {debt.transactionCode}
                        </p>
                        <p className="mt-1 text-xs text-[#5C0012]/60">
                          {formatDateTime(debt.transactionCreatedAt)} ·{" "}
                          {debt.cashierName}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                      {debt.status === "unpaid" ? (
                        <button
                          type="button"
                          className={`${primaryButtonClassName} w-full sm:w-auto`}
                          onClick={() => void openDebt(debt)}
                          disabled={pending || paymentPending}
                        >
                          Bayar / Lihat riwayat
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={`${buttonClassName} w-full sm:w-auto`}
                          onClick={() => void openDebt(debt)}
                          disabled={pending}
                        >
                          Lihat riwayat pembayaran
                        </button>
                      )}
                      {role === "owner" ? (
                        <button
                          type="button"
                          className={`${buttonClassName} w-full text-red-800 sm:w-auto`}
                          onClick={() => void handleDeactivate(debt)}
                          disabled={pendingDeleteId !== null}
                        >
                          {pendingDeleteId === debt.id
                            ? "Menyimpan..."
                            : "Hapus"}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-4 flex justify-between gap-3">
          <button
            type="button"
            className={buttonClassName}
            disabled={pending || data.page <= 1}
            onClick={() => void loadDebts({ ...filters, page: data.page - 1 })}
          >
            Sebelumnya
          </button>
          <button
            type="button"
            className={buttonClassName}
            disabled={pending || !data.hasMore}
            onClick={() => void loadDebts({ ...filters, page: data.page + 1 })}
          >
            Berikutnya
          </button>
        </div>
      </section>

      {selectedDebt ? (
        <DebtDialog
          debt={selectedDebt}
          payments={payments}
          paymentHistoryLoading={paymentHistoryLoading}
          amountDigits={amountDigits}
          paymentMethod={paymentMethod}
          paymentPending={paymentPending}
          feedback={dialogFeedback}
          canPay={selectedDebt.status === "unpaid"}
          onAmountChange={(value) => {
            setAmountDigits(value);
            setDialogFeedback(null);
          }}
          onPaymentMethodChange={(method) => {
            setPaymentMethod(method);
            setDialogFeedback(null);
          }}
          onPaymentSubmit={(event) => void handlePaymentSubmit(event)}
          onClose={closeDebtDialog}
        />
      ) : null}
    </div>
  );
}
