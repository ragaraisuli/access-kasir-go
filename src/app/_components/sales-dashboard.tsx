"use client";

import { useMemo, useState } from "react";
import { getDashboardSalesSummary } from "@/app/actions/dashboard";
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

const selectClassName =
  "min-h-11 rounded-xl border border-[#5C0012]/20 bg-white px-3 py-2 text-sm text-[#5C0012] outline-none focus:border-[#5C0012] focus:ring-2 focus:ring-[#5C0012]/15";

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

  const [profitCategory, setProfitCategory] = useState("all");
  const [profitMinCount, setProfitMinCount] = useState("");
  const [trendCategory, setTrendCategory] = useState("all");
  const [selectedYear, setSelectedYear] = useState<number>(
    initialSummary.selectedYear
  );
  const [selectedProductId, setSelectedProductId] = useState<string>(
    initialSummary.productOptions[0]
      ? String(initialSummary.productOptions[0].productId)
      : ""
  );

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
      setSelectedYear(result.data.selectedYear);
      if (
        result.data.productOptions.length > 0 &&
        !result.data.productOptions.some(
          (option) => String(option.productId) === selectedProductId
        )
      ) {
        setSelectedProductId(String(result.data.productOptions[0].productId));
      }
    } catch {
      setErrorMessage(
        "Ringkasan belum dapat dimuat. Periksa koneksi lalu coba lagi."
      );
    } finally {
      setPendingPeriod(null);
    }
  }

  const categoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of summary.profitability) {
      map.set(row.categoryName, row.categoryName);
    }
    for (const item of summary.capitalValuation) {
      map.set(item.categoryName, item.categoryName);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, "id-ID"));
  }, [summary.capitalValuation, summary.profitability]);

  const filteredProfitability = useMemo(() => {
    const minSold = Number(profitMinCount);
    return summary.profitability.filter((row) => {
      const matchesCategory =
        profitCategory === "all" || row.categoryName === profitCategory;
      const matchesSold =
        profitMinCount.trim() === "" ||
        (Number.isFinite(minSold) && row.quantitySold >= minSold);
      return matchesCategory && matchesSold;
    });
  }, [profitCategory, profitMinCount, summary.profitability]);

  const filteredProductOptions = useMemo(() => {
    if (trendCategory === "all") {
      return summary.productOptions;
    }
    return summary.productOptions.filter(
      (opt) => opt.categoryName === trendCategory
    );
  }, [summary.productOptions, trendCategory]);

  const activeProductId = useMemo(() => {
    if (
      selectedProductId &&
      filteredProductOptions.some(
        (opt) => String(opt.productId) === selectedProductId
      )
    ) {
      return selectedProductId;
    }
    return filteredProductOptions[0]
      ? String(filteredProductOptions[0].productId)
      : "";
  }, [filteredProductOptions, selectedProductId]);

  const activeProductSeries = useMemo(() => {
    if (!activeProductId) {
      return summary.monthlyTrend;
    }
    return summary.productMonthlySeries[activeProductId] ?? summary.monthlyTrend;
  }, [activeProductId, summary.monthlyTrend, summary.productMonthlySeries]);

  const maxPeakHourAmount = useMemo(
    () =>
      Math.max(
        1,
        ...summary.peakHours.map((item) => item.totalAmount)
      ),
    [summary.peakHours]
  );

  const maxMonthlyTrendAmount = useMemo(
    () =>
      Math.max(
        1,
        ...summary.monthlyTrend.map((item) => item.totalAmount)
      ),
    [summary.monthlyTrend]
  );

  const maxProductChartAmount = useMemo(
    () =>
      Math.max(
        1,
        ...activeProductSeries.map((item) => item.totalAmount)
      ),
    [activeProductSeries]
  );

  const totalCapitalValuation = useMemo(
    () =>
      summary.capitalValuation.reduce((acc, item) => acc + item.assetValue, 0),
    [summary.capitalValuation]
  );

  return (
    <div className="space-y-6 text-[#5C0012]">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/65">
          Khusus Owner
        </p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
          Ringkasan Penjualan
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#5C0012]/70">
          Pantau penjualan, profitabilitas, stok, jam sibuk, dan tren bulanan toko.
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
            {pendingPeriod === period.value ? "Memuat..." : period.label}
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
            Ringkasan · {formatPeriod(summary.period)}
          </h2>
          <p className="mt-1 text-xs text-[#5C0012]/65">
            Pendapatan bruto sebelum potongan diskon/poin; pendapatan bersih setelah potongan.
          </p>
        </div>

        {summary.transactionCount === 0 ? (
          <p className="mb-3 rounded-2xl border border-dashed border-[#5C0012]/20 bg-white/70 px-4 py-3 text-sm text-[#5C0012]/70">
            Belum ada transaksi pada periode ini.
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <article className="rounded-2xl border border-[#5C0012]/10 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-[#5C0012]/65">
              Total transaksi
            </p>
            <p className="mt-2 text-lg font-bold">
              {formatRupiah(summary.transactionCount)}
            </p>
          </article>
          <article className="rounded-2xl border border-[#5C0012]/10 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-[#5C0012]/65">
              Pendapatan bruto
            </p>
            <p className="mt-2 break-words text-lg font-bold">
              Rp{formatRupiah(summary.totalRevenue)}
            </p>
          </article>
          <article className="rounded-2xl border border-[#5C0012]/10 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-[#5C0012]/65">
              Pendapatan bersih
            </p>
            <p className="mt-2 break-words text-lg font-bold">
              Rp{formatRupiah(summary.netRevenue)}
            </p>
          </article>
          <article className="rounded-2xl border border-[#5C0012]/10 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-[#5C0012]/65">
              Piutang belum lunas
            </p>
            <p className="mt-2 break-words text-lg font-bold">
              Rp{formatRupiah(summary.unpaidDebtTotal)}
            </p>
          </article>
          <article className="rounded-2xl border border-[#5C0012]/10 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-[#5C0012]/65">
              Total produk aktif
            </p>
            <p className="mt-2 text-lg font-bold">
              {formatRupiah(summary.productCount)}
            </p>
          </article>
        </div>
      </section>

      <section aria-labelledby="payment-preference-heading">
        <h2 id="payment-preference-heading" className="mb-3 text-lg font-bold">
          Preferensi pembayaran · {formatPeriod(summary.period)}
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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

      <section
        aria-labelledby="stock-summary-heading"
        className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm"
      >
        <h2 id="stock-summary-heading" className="text-lg font-bold">
          Ringkasan & peringatan stok
        </h2>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <div className="rounded-2xl bg-[#F5F2ED] p-3">
            <p className="text-xs text-[#5C0012]/65">Aman (lebih dari 5)</p>
            <p className="mt-1 text-lg font-bold">
              {summary.stockSummary.safeCount}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F5F2ED] p-3">
            <p className="text-xs text-[#5C0012]/65">Menipis (1–5)</p>
            <p className="mt-1 text-lg font-bold text-amber-800">
              {summary.stockSummary.lowCount}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F5F2ED] p-3">
            <p className="text-xs text-[#5C0012]/65">Habis (0)</p>
            <p className="mt-1 text-lg font-bold text-red-800">
              {summary.stockSummary.outCount}
            </p>
          </div>
        </div>

        {summary.stockSummary.alerts.length === 0 ? (
          <p className="mt-3 text-sm text-[#5C0012]/65">
            Tidak ada produk dengan stok menipis atau habis.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-[#5C0012]/10 text-sm">
            {summary.stockSummary.alerts.map((alert) => (
              <li
                key={alert.productId}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div>
                  <p className="font-semibold">{alert.productName}</p>
                  <p className="text-xs text-[#5C0012]/65">
                    {alert.categoryName}
                  </p>
                </div>
                <span
                  className={
                    alert.status === "out"
                      ? "rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800"
                      : "rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800"
                  }
                >
                  {alert.status === "out"
                    ? "Habis (0)"
                    : `Menipis (${alert.stock})`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="peak-hours-heading"
        className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm"
      >
        <h2 id="peak-hours-heading" className="text-lg font-bold">
          Jam sibuk · {formatPeriod(summary.period)}
        </h2>
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-8">
          {summary.peakHours.map((slot) => {
            const widthPercent =
              slot.totalAmount > 0
                ? Math.max(8, Math.round((slot.totalAmount / maxPeakHourAmount) * 100))
                : 0;
            return (
              <div
                key={slot.hour}
                className="rounded-xl border border-[#5C0012]/10 bg-[#F5F2ED] p-2.5"
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{slot.label}</span>
                  <span>{slot.transactionCount}x</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white">
                  <div
                    className="h-full rounded-full bg-[#5C0012]"
                    style={{ width: `${widthPercent}%` }}
                  />
                </div>
                <p className="mt-1.5 truncate text-[11px] text-[#5C0012]/70">
                  Rp{formatRupiah(slot.totalAmount)}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <section
        aria-labelledby="profitability-heading"
        className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="profitability-heading" className="text-lg font-bold">
              Analisis profitabilitas · {formatPeriod(summary.period)}
            </h2>
            <p className="mt-1 text-xs text-[#5C0012]/65">
              Modal (HPP) dan laba kotor dihitung dari snapshot harga beli transaksi.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter kategori profitabilitas"
              value={profitCategory}
              onChange={(event) => setProfitCategory(event.currentTarget.value)}
              className={selectClassName}
            >
              <option value="all">Semua kategori</option>
              {categoryOptions.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              aria-label="Minimal jumlah terjual"
              placeholder="Min. terjual"
              value={profitMinCount}
              onChange={(event) => setProfitMinCount(event.currentTarget.value)}
              className={`${selectClassName} w-32`}
            />
          </div>
        </div>

        {filteredProfitability.length === 0 ? (
          <p className="mt-4 text-sm text-[#5C0012]/65">
            Belum ada data profitabilitas pada filter ini.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#5C0012]/15 text-xs uppercase text-[#5C0012]/65">
                  <th className="py-2.5 pr-3">Produk</th>
                  <th className="py-2.5 px-3">Kategori</th>
                  <th className="py-2.5 px-3 text-right">Terjual</th>
                  <th className="py-2.5 px-3 text-right">Omzet</th>
                  <th className="py-2.5 px-3 text-right">Modal (HPP)</th>
                  <th className="py-2.5 pl-3 text-right">Laba kotor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#5C0012]/10">
                {filteredProfitability.map((row) => (
                  <tr key={row.productId}>
                    <td className="py-2.5 pr-3 font-semibold">
                      {row.productName}
                    </td>
                    <td className="py-2.5 px-3 text-[#5C0012]/70">
                      {row.categoryName}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {formatRupiah(row.quantitySold)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      Rp{formatRupiah(row.revenue)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      Rp{formatRupiah(row.costOfGoodsSold)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-bold">
                      Rp{formatRupiah(row.grossProfit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        aria-labelledby="capital-valuation-heading"
        className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="capital-valuation-heading" className="text-lg font-bold">
            Valuasi modal per produk
          </h2>
          <p className="text-sm font-bold">
            Total aset: Rp{formatRupiah(totalCapitalValuation)}
          </p>
        </div>

        {summary.capitalValuation.length === 0 ? (
          <p className="mt-4 text-sm text-[#5C0012]/65">
            Belum ada produk aktif.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#5C0012]/15 text-xs uppercase text-[#5C0012]/65">
                  <th className="py-2.5 pr-3">Produk</th>
                  <th className="py-2.5 px-3 text-right">Stok sisa</th>
                  <th className="py-2.5 px-3 text-right">Harga beli</th>
                  <th className="py-2.5 pl-3 text-right">Nilai aset</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#5C0012]/10">
                {summary.capitalValuation.map((item) => (
                  <tr key={item.productId}>
                    <td className="py-2.5 pr-3 font-semibold">
                      {item.productName}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {formatRupiah(item.stock)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      Rp{formatRupiah(item.costPrice)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-bold">
                      Rp{formatRupiah(item.assetValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        aria-labelledby="monthly-trend-heading"
        className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="monthly-trend-heading" className="text-lg font-bold">
              Tren penjualan bulanan & grafik ({selectedYear})
            </h2>
            <p className="mt-1 text-xs text-[#5C0012]/65">
              Pantau total penjualan bulanan toko dan grafik produk pilihan.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter kategori tren"
              value={trendCategory}
              onChange={(event) => setTrendCategory(event.currentTarget.value)}
              className={selectClassName}
            >
              <option value="all">Semua kategori</option>
              {categoryOptions.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter tahun tren"
              value={String(selectedYear)}
              onChange={(event) => setSelectedYear(Number(event.currentTarget.value))}
              className={selectClassName}
            >
              {summary.availableYears.map((year) => (
                <option key={year} value={String(year)}>
                  {year}
                </option>
              ))}
            </select>
            <select
              aria-label="Pilih produk untuk grafik"
              value={activeProductId}
              onChange={(event) => setSelectedProductId(event.currentTarget.value)}
              className={selectClassName}
            >
              {filteredProductOptions.length === 0 ? (
                <option value="">Tidak ada produk</option>
              ) : (
                filteredProductOptions.map((option) => (
                  <option
                    key={option.productId}
                    value={String(option.productId)}
                  >
                    {option.productName}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl bg-[#F5F2ED] p-4">
            <h3 className="text-sm font-bold">Total penjualan bulanan</h3>
            <div className="mt-4 space-y-2.5">
              {summary.monthlyTrend.map((row) => {
                const percent =
                  row.totalAmount > 0
                    ? Math.max(
                        4,
                        Math.round((row.totalAmount / maxMonthlyTrendAmount) * 100)
                      )
                    : 0;
                return (
                  <div key={row.month} className="text-xs">
                    <div className="flex justify-between gap-2 font-semibold">
                      <span>{row.monthLabel}</span>
                      <span>Rp{formatRupiah(row.totalAmount)}</span>
                    </div>
                    <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-white">
                      <div
                        className="h-full rounded-full bg-[#5C0012]"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl bg-[#F5F2ED] p-4">
            <h3 className="text-sm font-bold">
              Grafik produk terpilih ({selectedYear})
            </h3>
            <div className="mt-4 space-y-2.5">
              {activeProductSeries.map((row) => {
                const percent =
                  row.totalAmount > 0
                    ? Math.max(
                        4,
                        Math.round(
                          (row.totalAmount / maxProductChartAmount) * 100
                        )
                      )
                    : 0;
                return (
                  <div key={row.month} className="text-xs">
                    <div className="flex justify-between gap-2 font-semibold">
                      <span>{row.monthLabel}</span>
                      <span>
                        Rp{formatRupiah(row.totalAmount)} ({row.transactionCount}x)
                      </span>
                    </div>
                    <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-white">
                      <div
                        className="h-full rounded-full bg-[#720018]"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}