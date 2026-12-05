import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/app/_components/app-shell";
import { PromoManager } from "@/app/_components/promo-manager";
import { queryPromoManagerData } from "@/lib/promo-data";
import { getStoreSessionContext } from "@/lib/session";

export default function PromosPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#F5F2ED] px-4 text-[#5C0012]">
          <p role="status">Memuat diskon dan promo...</p>
        </main>
      }
    >
      <PromosContent />
    </Suspense>
  );
}

async function PromosContent() {
  const storeSession = await getStoreSessionContext();

  if (!storeSession) {
    redirect("/login");
  }
  if (storeSession.role !== "owner") {
    redirect("/pos");
  }

  const initialData = await queryPromoManagerData(storeSession.tenantId);

  return (
    <AppShell role={storeSession.role} storeName={storeSession.name}>
      <PromoManager
        initialPromos={initialData.promos}
        products={initialData.products}
      />
    </AppShell>
  );
}
