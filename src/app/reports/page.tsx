import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/app/_components/app-shell";
import { SalesReports } from "@/app/_components/sales-reports";
import { getDefaultReportFilters, querySalesReport } from "@/lib/report-data";
import { getStoreSessionContext } from "@/lib/session";

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#F5F2ED] px-4 text-[#5C0012]">
          <p role="status">Memuat laporan transaksi...</p>
        </main>
      }
    >
      <ReportsContent />
    </Suspense>
  );
}

async function ReportsContent() {
  const storeSession = await getStoreSessionContext();

  if (!storeSession) {
    redirect("/login");
  }

  const initialFilters = getDefaultReportFilters();
  const initialData = await querySalesReport(
    storeSession.tenantId,
    storeSession.role,
    initialFilters
  );

  return (
    <AppShell role={storeSession.role} storeName={storeSession.name}>
      <SalesReports
        initialData={initialData}
        initialFilters={initialFilters}
        role={storeSession.role}
      />
    </AppShell>
  );
}
