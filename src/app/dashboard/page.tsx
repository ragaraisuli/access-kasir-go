import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/app/_components/app-shell";
import { SalesDashboard } from "@/app/_components/sales-dashboard";
import { queryDashboardSalesSummary } from "@/lib/report-data";
import { getStoreSessionContext } from "@/lib/session";

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#F5F2ED] px-4 text-[#5C0012]">
          <p role="status">Memuat dashboard...</p>
        </main>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  const storeSession = await getStoreSessionContext();

  if (!storeSession) {
    redirect("/login");
  }

  if (storeSession.role !== "owner") {
    redirect("/pos");
  }
  const initialSummary = await queryDashboardSalesSummary(
    storeSession.tenantId,
    "today"
  );

  return (
    <AppShell role={storeSession.role} storeName={storeSession.name}>
      <SalesDashboard initialSummary={initialSummary} />
    </AppShell>
  );
}
