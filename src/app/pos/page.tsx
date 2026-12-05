import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/app/_components/app-shell";
import { PosTerminal } from "@/app/_components/pos-terminal";
import { getPosCatalog } from "@/app/actions/pos";
import { getStoreSessionContext } from "@/lib/session";

export default function PosPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#F5F2ED] px-4 text-[#5C0012]">
          <p role="status">Memuat kasir...</p>
        </main>
      }
    >
      <PosContent />
    </Suspense>
  );
}

async function PosContent() {
  const storeSession = await getStoreSessionContext();

  if (!storeSession) {
    redirect("/login");
  }

  const catalog = await getPosCatalog();

  return (
    <AppShell role={storeSession.role} storeName={storeSession.name}>
      <PosTerminal
        categories={catalog.categories}
        products={catalog.products}
        activePromos={catalog.activePromos}
      />
    </AppShell>
  );
}
