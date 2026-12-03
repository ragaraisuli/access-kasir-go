import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/app/_components/app-shell";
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

  return (
    <AppShell role={storeSession.role} storeName={storeSession.name}>
      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/65">
          Khusus Owner
        </p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Dashboard</h1>
        <p className="mt-4 text-sm leading-6 text-[#5C0012]/75">
          Selamat datang. Ringkasan penjualan dan operasional toko akan tersedia
          di sini.
        </p>
      </section>
    </AppShell>
  );
}
