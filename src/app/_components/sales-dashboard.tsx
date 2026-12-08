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

const MONTH_HEADERS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MEI",
  "JUN",
  "JUL",
  "AGU",
  "SEP",
  "OKT",
  "NOV",
  "DES",
];

const MONTH_SHORT_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const buttonClassName =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-[#5C0012]/20 bg-white px-4 py-2 text-sm font-semibold text-[#5C0012] transition-colors hover:bg-[#5C0012]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60";

const selectClassName =
  "min-h-10 rounded-xl border border-[#5C0012]/20 bg-white px-3 py-1.5 text-sm font-medium text-[#5C0012] outline-none focus:border-[#5C0012] focus:ring-2 focus:ring-[#5C0012]/15";

function formatRupiah(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatExpirationDate(date: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: "Asia/Jakarta",
  }).format(new Date(`${date}T12:00:00+07:00`));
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
  const [selectedChartProductId, setSelectedChartProductId] = useState("all");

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
      if (!result.data.availableYears.includes(selectedYear)) {
        setSelectedYear(result.data.selectedYear);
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
    for (const option of summary.productOptions) {
      map.set(option.categoryName, option.categoryName);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, "id-ID"));
  }, [
    summary.capitalValuation,
    summary.productOptions,
    summary.profitability,
  ]);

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

  const yearlyMatrixRows = useMemo(() => {
    const rows =
      summary.yearlyProductMatrixByYear[String(selectedYear)] ?? [];
    if (trendCategory === "all") {
      return rows;
    }
    return rows.filter((row) => row.categoryName === trendCategory);
  }, [selectedYear, summary.yearlyProductMatrixByYear, trendCategory]);

  const activeChartProductId = useMemo(() => {
    if (selectedChartProductId === "all") {
      return "all";
    }
    const exists = yearlyMatrixRows.some(
      (row) => String(row.productId) === selectedChartProductId
    );
    return exists ? selectedChartProductId : "all";
  }, [selectedChartProductId, yearlyMatrixRows]);

  const monthlyBarValues = useMemo(() => {
    if (activeChartProductId !== "all") {
      const target = yearlyMatrixRows.find(
        (row) => String(row.productId) === activeChartProductId
      );
      return target ? target.monthlyQuantities : Array(12).fill(0);
    }

    const totals = Array(12).fill(0);
    for (const row of yearlyMatrixRows) {
      for (let i = 0; i < 12; i += 1) {
        totals[i] += row.monthlyQuantities[i] ?? 0;
      }
    }
    return totals;
  }, [activeChartProductId, yearlyMatrixRows]);

  const maxBarValue = useMemo(
    () => Math.max(1, ...monthlyBarValues),
    [monthlyBarValues]
  );

  const maxPeakHourAmount = useMemo(
    () => Math.max(1, ...summary.peakHours.map((item) => item.totalAmount)),
    [summary.peakHours]
  );

  const totalCapitalValuation = useMemo(
    () =>
      summary.capitalValuation.reduce((acc, item) => acc + item.assetValue, 0),
    [summary.capitalValuation]
  );
  const expiredProducts = summary.expirationAlerts.filter(
    (product) => product.daysUntilExpiration < 0
  );
  const soonToExpireProducts = summary.expirationAlerts.filter(
    (product) => product.daysUntilExpiration >= 0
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

      <section
        aria-labelledby="expiration-alerts-heading"
        className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="expiration-alerts-heading" className="text-lg font-bold">
              Peringatan Expired
            </h2>
            <p className="mt-1 text-sm text-[#5C0012]/65">
              Produk aktif yang sudah kedaluwarsa atau masa simpannya tersisa
              7 hari atau kurang.
            </p>
          </div>
          <span className="rounded-full bg-[#5C0012]/5 px-3 py-1 text-xs font-semibold text-[#5C0012]">
            {summary.expirationAlerts.length} produk
          </span>
        </div>

        {summary.expirationAlerts.length === 0 ? (
          <p className="mt-4 text-sm text-[#5C0012]/65">
            Tidak ada produk mendekati tanggal expired.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {expiredProducts.length > 0 ? (
              <div className="rounded-2xl bg-red-50/70 p-4">
                <h3 className="text-sm font-bold text-red-800">
                  Sudah Kedaluwarsa
                </h3>
                <ul className="mt-2 divide-y divide-red-200/70 text-sm">
                  {expiredProducts.map((product) => (
                    <li
                      key={product.productId}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div>
                        <p className="font-semibold">{product.productName}</p>
                        <p className="text-xs text-[#5C0012]/65">
                          Stok tersisa: {formatRupiah(product.stock)}
                        </p>
                      </div>
                      <time
                        dateTime={product.expiredAt}
                        className="shrink-0 text-right text-xs font-semibold text-red-800"
                      >
                        {formatExpirationDate(product.expiredAt)}
                      </time>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {soonToExpireProducts.length > 0 ? (
              <div className="rounded-2xl bg-amber-50/80 p-4">
                <h3 className="text-sm font-bold text-amber-800">
                  Segera Kedaluwarsa (&lt;= 7 hari)
                </h3>
                <ul className="mt-2 divide-y divide-amber-200/70 text-sm">
                  {soonToExpireProducts.map((product) => (
                    <li
                      key={product.productId}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div>
                        <p className="font-semibold">{product.productName}</p>
                        <p className="text-xs text-[#5C0012]/65">
                          Stok tersisa: {formatRupiah(product.stock)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <time
                          dateTime={product.expiredAt}
                          className="block text-xs text-[#5C0012]/65"
                        >
                          {formatExpirationDate(product.expiredAt)}
                        </time>
                        <span className="text-xs font-semibold text-amber-800">
                          {product.daysUntilExpiration === 0
                            ? "Hari ini"
                            : `Sisa ${product.daysUntilExpiration} hari`}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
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
                ? Math.max(
                    8,
                    Math.round((slot.totalAmount / maxPeakHourAmount) * 100)
                  )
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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="monthly-trend-heading" className="text-lg font-bold">
              Tren Penjualan Produk Bulanan ({selectedYear})
            </h2>
            <p className="mt-0.5 text-xs text-[#5C0012]/65">
              Melihat total kuantitas produk yang terjual setiap bulan dalam tahun pilihan
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#5C0012]/75">
              <span>Kategori:</span>
              <select
                aria-label="Filter kategori tren"
                value={trendCategory}
                onChange={(event) =>
                  setTrendCategory(event.currentTarget.value)
                }
                className={selectClassName}
              >
                <option value="all">Semua Kategori</option>
                {categoryOptions.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#5C0012]/75">
              <span>Pilih Tahun:</span>
              <select
                aria-label="Pilih tahun tren"
                value={String(selectedYear)}
                onChange={(event) =>
                  setSelectedYear(Number(event.currentTarget.value))
                }
                className={selectClassName}
              >
                {summary.availableYears.map((year) => (
                  <option key={year} value={String(year)}>
                    {year}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-2xl border border-[#5C0012]/10">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#5C0012]/15 bg-[#F5F2ED]/70 text-[11px] font-bold uppercase tracking-wider text-[#5C0012]/65">
                <th className="py-3 pl-4 pr-3">PRODUK</th>
                <th className="py-3 px-2">KATEGORI</th>
                {MONTH_HEADERS.map((month) => (
                  <th key={month} className="py-3 px-1.5 text-center">
                    {month}
                  </th>
                ))}
                <th className="py-3 pl-2 pr-4 text-right">TOTAL TAHUN</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#5C0012]/10">
              {yearlyMatrixRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={15}
                    className="py-6 text-center text-sm text-[#5C0012]/60"
                  >
                    Belum ada produk pada kategori yang dipilih.
                  </td>
                </tr>
              ) : (
                yearlyMatrixRows.map((row) => (
                  <tr
                    key={row.productId}
                    className="transition-colors hover:bg-[#F5F2ED]/40"
                  >
                    <td className="py-3 pl-4 pr-3 font-semibold text-[#5C0012]">
                      {row.productName}
                    </td>
                    <td className="py-3 px-2">
                      <span className="inline-block rounded-md border border-[#5C0012]/15 bg-[#F5F2ED] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#5C0012]/75">
                        {row.categoryName}
                      </span>
                    </td>
                    {row.monthlyQuantities.map((qty, index) => (
                      <td
                        key={`${row.productId}-${index}`}
                        className={
                          qty > 0
                            ? "py-3 px-1.5 text-center font-bold text-[#5C0012]"
                            : "py-3 px-1.5 text-center text-[#5C0012]/30"
                        }
                      >
                        {formatRupiah(qty)}
                      </td>
                    ))}
                    <td className="py-3 pl-2 pr-4 text-right font-bold text-emerald-700">
                      {formatRupiah(row.yearlyTotalQty)} pcs
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-6 border-t border-[#5C0012]/10 pt-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C0012]/75">
              GRAFIK PENJUALAN BULANAN ({selectedYear})
            </h3>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#5C0012]/75">
              <span>Pilih Produk:</span>
              <select
                aria-label="Pilih produk untuk grafik"
                value={activeChartProductId}
                onChange={(event) =>
                  setSelectedChartProductId(event.currentTarget.value)
                }
                className={selectClassName}
              >
                <option value="all">Semua Produk (Total Kategori)</option>
                {yearlyMatrixRows.map((row) => (
                  <option key={row.productId} value={String(row.productId)}>
                    {row.productName}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-3 overflow-x-auto rounded-2xl border border-[#5C0012]/10 bg-[#F5F2ED]/50 p-4">
            <div className="grid min-w-[640px] grid-cols-12 items-end gap-2.5">
              {MONTH_SHORT_LABELS.map((label, index) => {
                const value = monthlyBarValues[index] ?? 0;
                const heightPercent =
                  value > 0
                    ? Math.max(8, Math.round((value / maxBarValue) * 100))
                    : 2;
                return (
                  <div
                    key={label}
                    className="flex flex-col items-center gap-1.5"
                  >
                    <span className="h-4 text-[11px] font-bold text-[#5C0012]">
                      {value > 0 ? formatRupiah(value) : ""}
                    </span>
                    <div className="flex h-28 w-full items-end overflow-hidden rounded-lg bg-[#5C0012]/10">
                      <div
                        className={
                          value > 0
                            ? "w-full rounded-t-md bg-[#5C0012] transition-all duration-300"
                            : "w-full bg-[#5C0012]/35"
                        }
                        style={{ height: `${heightPercent}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-[#5C0012]/75">
                      {label}
                    </span>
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