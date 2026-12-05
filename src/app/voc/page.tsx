import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/app/_components/app-shell";
import { VocManager } from "@/app/_components/voc-manager";
import { queryVocManagementData } from "@/lib/voc-data";
import type { VocFilters } from "@/lib/voc-types";
import { getStoreSessionContext } from "@/lib/session";

const initialFilters: VocFilters = {
  status: "all",
  category: "all",
  search: "",
  page: 1,
};

export default function VocPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#F5F2ED] px-4 text-[#5C0012]">
          <p role="status">Memuat ulasan pelanggan...</p>
        </main>
      }
    >
      <VocContent />
    </Suspense>
  );
}

async function VocContent() {
  const storeSession = await getStoreSessionContext();
  if (!storeSession) {
    redirect("/login");
  }
  if (storeSession.role !== "owner") {
    redirect("/pos");
  }

  const initialData = await queryVocManagementData(
    storeSession.tenantId,
    initialFilters
  );

  return (
    <AppShell role={storeSession.role} storeName={storeSession.name}>
      <VocManager initialData={initialData} initialFilters={initialFilters} />
    </AppShell>
  );
}
