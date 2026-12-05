"use client";

import { useState } from "react";
import {
  getDashboardSalesSummary,
} from "@/app/actions/dashboard";
import type { DashboardSalesSummary } from "@/lib/report-types";

type SalesDashboardProps = {
  initialSummary: DashboardSalesSummary;
};

const periods = [
  { value: "today", label: "Hari ini" },
  { value: "last7Days", label: "7 hari terakhir" },
  { value: "thisMonth", label: "Bulan ini" },
] as const;

const paymentMethods = [
  { value: "cash", label: "Tunai" },
  { value: "qris", label: "QRIS" },
  { value: "transfer", label: "Transfer / Debit" },
  { value: "debt", label: "Utang" },
] as const;

const buttonClassName =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-[#5C0012]/20 bg-white px-4 py-2 text-sm font-semibold text-[#5C0012] transition-colors hover:bg-[#5C0012]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60";

function formatRupiah(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatPeriod(period: DashboardSalesSummary["period"]) {
  return periods.find((option) => option.value === period)?.label ?? "";
}

export function SalesDashboard({ initialSummary }: SalesDashboardProps) {
  const [summary, setSummary] = useState(initialSummary);
  const [pendingPeriod, setPendingPeriod] =
    useState<DashboardSalesSummary["period"] | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function selectPeriod(period: DashboardSalesSummary["period"]) {
    if (pendingPeriod !== null || period === summary.period) {
      return;
    }

    setPendingPeriod(period);
    setErrorMessage(null);
    try {
      const result = await getDashboardSalesSummary(period);
      if (!result.success) {
        setErrorMessage(result.message);
        return;
      }
      setSummary(result.data);
    } catch {
      setErrorMessage(
        "Ringkasan belum dapat dimuat. Periksa koneksi lalu coba lagi."
      );
    } finally {
      setPendingPeriod(null);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/65">
          Khusus Owner
        </p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
          Ringkasan Penjualan
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#5C0012]/70">
          Pantau penjualan toko berdasarkan periode.
        </p>
      </header>

      <section
        aria-label="Pilih periode ringkasan"
        className="flex flex-wrap gap-2"
      >
        {periods.map((period) => (
          <button
            key={period.value}
            type="button"
            className={
              summary.period === period.value
                ? "inline-flex min-h-11 items-center justify-center rounded-xl bg-[#5C0012] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:opacity-60"
                : buttonClassName
            }
            onClick={() => void selectPeriod(period.value)}
            disabled={pendingPeriod !== null}
            aria-pressed={summary.period === period.value}
          >
            {pendingPeriod === period.value
              ? "Memuat..."
              : period.label}
          </button>
        ))}
      </section>

      {errorMessage ? (
        <p
          role="alert"
          className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorMessage}
        </p>
      ) : null}

      <section aria-labelledby="dashboard-metrics-heading">
        <div className="mb-3">
          <h2 id="dashboard-metrics-heading" className="text-xl font-bold">
            Penjualan · {formatPeriod(summary.period)}
          </h2>
          <p className="mt-1 text-xs text-[#5C0012]/65">
            Total penjualan mencakup transaksi utang yang belum lunas.
          </p>
        </div>

        {summary.transactionCount === 0 ? (
          <p className="mb-3 rounded-2xl border border-dashed border-[#5C0012]/20 bg-white/70 px-4 py-3 text-sm text-[#5C0012]/70">
            Belum ada transaksi pada periode ini.
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <article className="rounded-2xl border border-[#5C0012]/10 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-[#5C0012]/65">
              Total penjualan
            </p>
            <p className="mt-2 break-words text-lg font-bold">
              Rp{formatRupiah(summary.totalRevenue)}
            </p>
          </article>
          <article className="rounded-2xl border border-[#5C0012]/10 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-[#5C0012]/65">
              Jumlah transaksi
            </p>
            <p className="mt-2 text-lg font-bold">
              {formatRupiah(summary.transactionCount)}
            </p>
          </article>
          {paymentMethods.map((method) => {
            const totals = summary.paymentMethods[method.value];
            return (
              <article
                key={method.value}
                className="rounded-2xl border border-[#5C0012]/10 bg-white p-4 shadow-sm"
              >
                <p className="text-xs font-semibold text-[#5C0012]/65">
                  {method.label}
                </p>
                <p className="mt-2 break-words text-base font-bold">
                  Rp{formatRupiah(totals.totalAmount)}
                </p>
                <p className="mt-1 text-xs text-[#5C0012]/60">
                  {formatRupiah(totals.transactionCount)} transaksi
                </p>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
