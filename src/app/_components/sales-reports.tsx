"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  deleteTransaction,
  getSalesReport,
  getTransactionReceipt,
} from "@/app/actions/reports";
import type {
  ReportFilters,
  ReportPaymentMethod,
  SalesReportData,
  TransactionReceipt,
} from "@/lib/report-types";
import type { StoreRole } from "@/lib/session";

type SalesReportsProps = {
  initialData: SalesReportData;
  initialFilters: ReportFilters;
  role: StoreRole;
};

type Feedback = {
  kind: "error" | "success";
  message: string;
};

const paymentLabels: Record<ReportPaymentMethod, string> = {
  cash: "Tunai",
  qris: "QRIS",
  transfer: "Transfer / Debit",
  debt: "Utang",
};

const fieldClassName =
  "mt-2 min-h-12 w-full rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-base text-[#5C0012] outline-none focus:border-[#5C0012] focus:ring-2 focus:ring-[#5C0012]/15";

const buttonClassName =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-[#5C0012]/20 bg-white px-4 py-2 text-sm font-semibold text-[#5C0012] transition-colors hover:bg-[#5C0012]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60";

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

function getJakartaToday() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function shiftDate(date: string, days: number) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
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

function ReceiptDialog({
  receipt,
  loading,
  onClose,
  onPrint,
}: {
  receipt: TransactionReceipt | null;
  loading: boolean;
  onClose: () => void;
  onPrint: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Tutup detail struk"
        onClick={onClose}
        className="absolute inset-0 bg-[#220008]/50 backdrop-blur-sm"
      />
      <section
        aria-labelledby="transaction-receipt-heading"
        aria-modal="true"
        className="receipt-print relative z-10 max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-[#F5F2ED] p-5 shadow-2xl sm:max-w-lg sm:rounded-3xl sm:p-7"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/60">
              Riwayat Transaksi
            </p>
            <h2
              id="transaction-receipt-heading"
              className="mt-1 text-xl font-bold"
            >
              Detail struk
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="receipt-print-actions inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#5C0012]/15 bg-white text-xl"
            aria-label="Tutup detail struk"
          >
            ×
          </button>
        </div>

        {loading ? (
          <p className="py-12 text-center text-sm" role="status">
            Memuat detail transaksi...
          </p>
        ) : receipt ? (
          <>
            <div className="mt-5 space-y-2 border-y border-dashed border-[#5C0012]/25 py-4 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-[#5C0012]/65">Kode transaksi</span>
                <strong>{receipt.shortCode}</strong>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#5C0012]/65">Waktu</span>
                <time dateTime={receipt.createdAt}>
                  {formatDateTime(receipt.createdAt)}
                </time>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#5C0012]/65">Kasir</span>
                <span>{receipt.cashierName}</span>
              </div>
              {receipt.memberName ? (
                <div className="flex justify-between gap-3">
                  <span className="text-[#5C0012]/65">Member</span>
                  <span>{receipt.memberName}</span>
                </div>
              ) : null}
              {receipt.promoName ? (
                <div className="flex justify-between gap-3">
                  <span className="text-[#5C0012]/65">Promo</span>
                  <span>{receipt.promoName}</span>
                </div>
              ) : null}
              <div className="flex justify-between gap-3">
                <span className="text-[#5C0012]/65">Pembayaran</span>
                <span>
                  {paymentLabels[receipt.paymentMethod]}
                  {receipt.status === "unpaid" ? " · Belum lunas" : ""}
                </span>
              </div>
            </div>

            <ul className="space-y-3 py-4 text-sm">
              {receipt.items.map((item) => (
                <li
                  key={item.id}
                  className="flex justify-between gap-3"
                >
                  <span className="min-w-0">
                    {item.productName}
                    <span className="mt-0.5 block text-xs text-[#5C0012]/60">
                      {item.quantity} × Rp{formatRupiah(item.unitPrice)}
                    </span>
                  </span>
                  <strong className="shrink-0">
                    Rp{formatRupiah(item.lineTotal)}
                  </strong>
                </li>
              ))}
            </ul>

            <div className="space-y-2 border-t border-dashed border-[#5C0012]/25 pt-4 text-sm">
              <div className="flex justify-between gap-3">
                <span>Subtotal</span>
                <span>Rp{formatRupiah(receipt.subtotal)}</span>
              </div>
              {receipt.promoDiscount > 0 ? (
                <div className="flex justify-between gap-3 text-[#5C0012]/70">
                  <span>Diskon promo</span>
                  <span>-Rp{formatRupiah(receipt.promoDiscount)}</span>
                </div>
              ) : null}
              {receipt.pointsDiscount > 0 ? (
                <div className="flex justify-between gap-3 text-[#5C0012]/70">
                  <span>Poin ditukar ({receipt.pointsRedeemed})</span>
                  <span>-Rp{formatRupiah(receipt.pointsDiscount)}</span>
                </div>
              ) : null}
              {receipt.pointsEarned > 0 ? (
                <div className="flex justify-between gap-3 text-[#5C0012]/70">
                  <span>Poin didapat</span>
                  <span>{receipt.pointsEarned} poin</span>
                </div>
              ) : null}
              <div className="flex justify-between gap-3 border-t border-[#5C0012]/10 pt-3 text-base font-bold">
                <span>Total</span>
                <span>Rp{formatRupiah(receipt.totalAmount)}</span>
              </div>
              {receipt.paymentMethod === "cash" ? (
                <>
                  <div className="flex justify-between gap-3">
                    <span>Tunai diterima</span>
                    <span>Rp{formatRupiah(receipt.cashReceived)}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span>Kembalian</span>
                    <span>Rp{formatRupiah(receipt.cashChange)}</span>
                  </div>
                </>
              ) : null}
            </div>
          </>
        ) : null}
        <div className="receipt-print-actions mt-6 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={onPrint}
            disabled={loading || !receipt}
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-[#5C0012] px-4 py-3 text-sm font-semibold text-white hover:bg-[#720018] disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cetak struk
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-sm font-semibold text-[#5C0012] hover:bg-[#5C0012]/5"
          >
            Tutup / lewati cetak
          </button>
        </div>
      </section>
    </div>
  );
}

export function SalesReports({
  initialData,
  initialFilters,
  role,
}: SalesReportsProps) {
  const [report, setReport] = useState(initialData);
  const [filters, setFilters] = useState(initialFilters);
  const [draftFilters, setDraftFilters] = useState(initialFilters);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [pending, setPending] = useState(false);
  const [selectedTransactionId, setSelectedTransactionId] = useState<
    number | null
  >(null);
  const [receipt, setReceipt] = useState<TransactionReceipt | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);

  async function loadReport(nextFilters: ReportFilters) {
    if (pending) {
      return;
    }

    setPending(true);
    setFeedback(null);
    try {
      const result = await getSalesReport(nextFilters);
      if (!result.success) {
        setFeedback({ kind: "error", message: result.message });
        return;
      }

      setFilters(nextFilters);
      setDraftFilters(nextFilters);
      setReport(result.data);
    } catch {
      setFeedback({
        kind: "error",
        message: "Laporan belum dapat dimuat. Periksa koneksi lalu coba lagi.",
      });
    } finally {
      setPending(false);
    }
  }

  function handleFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadReport({ ...draftFilters, page: 1 });
  }

  function applyDateRange(fromDate: string, toDate: string) {
    const nextFilters = { ...draftFilters, fromDate, toDate, page: 1 };
    setDraftFilters(nextFilters);
    void loadReport(nextFilters);
  }

  async function openReceipt(transactionId: number) {
    setSelectedTransactionId(transactionId);
    setReceipt(null);
    setReceiptLoading(true);
    setFeedback(null);

    try {
      const result = await getTransactionReceipt(transactionId);
      if (!result.success) {
        setSelectedTransactionId(null);
        setFeedback({ kind: "error", message: result.message });
        return;
      }
      setReceipt(result.receipt);
    } catch {
      setSelectedTransactionId(null);
      setFeedback({
        kind: "error",
        message: "Struk belum dapat dimuat. Silakan coba lagi.",
      });
    } finally {
      setReceiptLoading(false);
    }
  }

  async function handleDeleteTransaction(
    transactionId: number,
    shortCode: string
  ) {
    if (
      pending ||
      !window.confirm(
        `Hapus permanen transaksi ${shortCode}? Stok dan saldo terkait akan disesuaikan. Tindakan ini tidak dapat dibatalkan.`
      )
    ) {
      return;
    }

    setPending(true);
    setFeedback(null);

    try {
      const result = await deleteTransaction(transactionId);
      if (!result.success) {
        setFeedback({ kind: "error", message: result.message });
        return;
      }

      const refreshedReport = await getSalesReport(filters);
      if (!refreshedReport.success) {
        setFeedback({
          kind: "error",
          message: `${result.message} Namun laporan belum dapat diperbarui: ${refreshedReport.message}`,
        });
        return;
      }

      setReport(refreshedReport.data);
      setFeedback({ kind: "success", message: result.message });
    } catch {
      setFeedback({
        kind: "error",
        message:
          "Penghapusan transaksi belum dapat dipastikan. Periksa koneksi dan muat ulang laporan sebelum mencoba lagi.",
      });
    } finally {
      setPending(false);
    }
  }

  function closeReceipt() {
    setSelectedTransactionId(null);
    setReceipt(null);
  }

  useEffect(() => {
    if (selectedTransactionId === null) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeReceipt();
      }
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [selectedTransactionId]);

  const today = getJakartaToday();
  const last7Days = shiftDate(today, -6);
  const firstOfMonth = `${today.slice(0, 7)}-01`;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/65">
          Penjualan
        </p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
          Laporan & Riwayat
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#5C0012]/70">
          Cari transaksi dan buka kembali detail struk dari toko ini.
        </p>
      </header>

      <FeedbackMessage feedback={feedback} />

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold">Filter transaksi</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className={buttonClassName}
            disabled={pending}
            onClick={() => applyDateRange(today, today)}
          >
            Hari ini
          </button>
          <button
            type="button"
            className={buttonClassName}
            disabled={pending}
            onClick={() => applyDateRange(last7Days, today)}
          >
            7 hari terakhir
          </button>
          <button
            type="button"
            className={buttonClassName}
            disabled={pending}
            onClick={() => applyDateRange(firstOfMonth, today)}
          >
            Bulan ini
          </button>
        </div>

        <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={handleFilterSubmit}>
          <label className="block text-sm font-semibold">
            Dari tanggal
            <input
              className={fieldClassName}
              type="date"
              value={draftFilters.fromDate}
              onChange={(event) =>
                setDraftFilters({
                  ...draftFilters,
                  fromDate: event.currentTarget.value,
                })
              }
              required
            />
          </label>
          <label className="block text-sm font-semibold">
            Sampai tanggal
            <input
              className={fieldClassName}
              type="date"
              value={draftFilters.toDate}
              onChange={(event) =>
                setDraftFilters({
                  ...draftFilters,
                  toDate: event.currentTarget.value,
                })
              }
              required
            />
          </label>
          <label className="block text-sm font-semibold">
            Metode pembayaran
            <select
              className={fieldClassName}
              value={draftFilters.paymentMethod}
              onChange={(event) =>
                setDraftFilters({
                  ...draftFilters,
                  paymentMethod: event.currentTarget.value as
                    | "all"
                    | ReportPaymentMethod,
                })
              }
            >
              <option value="all">Semua metode</option>
              <option value="cash">Tunai</option>
              <option value="qris">QRIS</option>
              <option value="transfer">Transfer / Debit</option>
              <option value="debt">Utang</option>
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Cari struk atau pelanggan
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
              maxLength={80}
              placeholder="Kode struk, nama, atau nomor HP pelanggan"
            />
          </label>
          <button
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#5C0012] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#720018] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60 sm:col-span-2"
            type="submit"
            disabled={pending}
          >
            {pending ? "Memuat..." : "Terapkan filter"}
          </button>
        </form>
      </section>

      <section aria-labelledby="transaction-history-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="transaction-history-heading" className="text-xl font-bold">
              Riwayat transaksi
            </h2>
            <p className="mt-1 text-sm text-[#5C0012]/65">
              {report.rows.length} transaksi di halaman ini
              {pending ? " · Memuat..." : ""}
            </p>
          </div>
          <span className="text-sm font-semibold text-[#5C0012]/70">
            Halaman {report.page}
          </span>
        </div>

        {report.rows.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#5C0012]/20 bg-white/70 p-8 text-center text-sm text-[#5C0012]/70">
            Tidak ada transaksi yang cocok dengan filter ini.
          </div>
        ) : (
          <ul className="space-y-3">
            {report.rows.map((transaction) => (
              <li
                key={transaction.id}
                className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-6"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold">{transaction.shortCode}</h3>
                      <span className="rounded-full bg-[#5C0012]/5 px-2.5 py-1 text-xs font-semibold">
                        {paymentLabels[transaction.paymentMethod]}
                      </span>
                      {transaction.status === "unpaid" ? (
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                          Belum lunas
                        </span>
                      ) : null}
                    </div>
                    <time
                      className="mt-2 block text-sm text-[#5C0012]/70"
                      dateTime={transaction.createdAt}
                    >
                      {formatDateTime(transaction.createdAt)}
                    </time>
                    <p className="mt-1 text-sm text-[#5C0012]/70">
                      Kasir: {transaction.cashierName}
                    </p>
                    {transaction.customerName ? (
                      <p className="mt-1 text-sm text-[#5C0012]/70">
                        Pelanggan: {transaction.customerName}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <strong className="text-base">
                      Rp{formatRupiah(transaction.totalAmount)}
                    </strong>
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        className={buttonClassName}
                        disabled={pending || receiptLoading}
                        onClick={() => void openReceipt(transaction.id)}
                      >
                        Lihat struk
                      </button>
                      {role === "owner" ? (
                        <button
                          type="button"
                          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-800 transition-colors hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                          disabled={pending || receiptLoading}
                          onClick={() =>
                            void handleDeleteTransaction(
                              transaction.id,
                              transaction.shortCode
                            )
                          }
                        >
                          Hapus transaksi
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 flex justify-between gap-3">
          <button
            type="button"
            className={buttonClassName}
            disabled={pending || report.page <= 1}
            onClick={() => void loadReport({ ...filters, page: report.page - 1 })}
          >
            Sebelumnya
          </button>
          <button
            type="button"
            className={buttonClassName}
            disabled={pending || !report.hasMore}
            onClick={() => void loadReport({ ...filters, page: report.page + 1 })}
          >
            Berikutnya
          </button>
        </div>
      </section>

      {selectedTransactionId !== null ? (
        <ReceiptDialog
          receipt={receipt}
          loading={receiptLoading}
          onClose={closeReceipt}
          onPrint={() => window.print()}
        />
      ) : null}
    </div>
  );
}
