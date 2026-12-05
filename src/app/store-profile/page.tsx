import { Suspense } from "react";
import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/app/_components/app-shell";
import { StoreProfileForm } from "@/app/_components/store-profile-form";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { getStoreSessionContext } from "@/lib/session";

export default function StoreProfilePage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#F5F2ED] px-4 text-[#5C0012]">
          <p role="status">Memuat profil toko...</p>
        </main>
      }
    >
      <StoreProfileContent />
    </Suspense>
  );
}

async function StoreProfileContent() {
  const storeSession = await getStoreSessionContext();
  if (!storeSession) {
    redirect("/login");
  }
  if (storeSession.role !== "owner") {
    redirect("/pos");
  }

  const [profile] = await db
    .select({
      name: tenants.name,
      address: tenants.address,
      phone: tenants.phone,
      logoUrl: tenants.logoUrl,
      paperSize: tenants.paperSize,
      savedPrinterName: tenants.savedPrinterName,
    })
    .from(tenants)
    .where(eq(tenants.id, storeSession.tenantId))
    .limit(1);

  if (!profile) {
    notFound();
  }

  return (
    <AppShell role={storeSession.role} storeName={profile.name}>
      <div className="space-y-6">
        <header>
          <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/65">
            Khusus Owner
          </p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Profil Toko</h1>
          <p className="mt-2 text-sm leading-6 text-[#5C0012]/70">
            Atur identitas toko dan informasi yang digunakan pada struk.
          </p>
        </header>
        <StoreProfileForm profile={profile} />
      </div>
    </AppShell>
  );
}
