import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/app/_components/app-shell";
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

  return (
    <AppShell role={storeSession.role} storeName={storeSession.name}>
      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-bold sm:text-3xl">Kasir</h1>
        <p className="mt-3 text-sm leading-6 text-[#5C0012]/75">
          Halaman kasir toko Anda siap digunakan.
        </p>
      </section>
    </AppShell>
  );
}
