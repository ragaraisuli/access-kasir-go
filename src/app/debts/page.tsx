import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/app/_components/app-shell";
import { DebtManager } from "@/app/_components/debt-manager";
import { queryDebtList } from "@/lib/debt-data";
import type { DebtFilters } from "@/lib/debt-types";
import { getStoreSessionContext } from "@/lib/session";

const initialFilters: DebtFilters = {
  search: "",
  status: "unpaid",
  page: 1,
};

export default function DebtsPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#F5F2ED] px-4 text-[#5C0012]">
          <p role="status">Memuat utang piutang...</p>
        </main>
      }
    >
      <DebtsContent />
    </Suspense>
  );
}

async function DebtsContent() {
  const storeSession = await getStoreSessionContext();

  if (!storeSession) {
    redirect("/login");
  }

  const initialData = await queryDebtList(storeSession.tenantId, initialFilters);

  return (
    <AppShell role={storeSession.role} storeName={storeSession.name}>
      <DebtManager
        initialData={initialData}
        initialFilters={initialFilters}
        role={storeSession.role}
      />
    </AppShell>
  );
}
