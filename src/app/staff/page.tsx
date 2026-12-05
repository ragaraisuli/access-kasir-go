import { Suspense } from "react";
import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { AppShell } from "@/app/_components/app-shell";
import { StaffManager } from "@/app/_components/staff-manager";
import { db } from "@/db";
import { authUsers, storeMemberships } from "@/db/schema";
import { getStoreSessionContext } from "@/lib/session";

export default function StaffPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#F5F2ED] px-4 text-[#5C0012]">
          <p role="status">Memuat akun staff...</p>
        </main>
      }
    >
      <StaffContent />
    </Suspense>
  );
}

async function StaffContent() {
  const storeSession = await getStoreSessionContext();

  if (!storeSession) {
    redirect("/login");
  }

  if (storeSession.role !== "owner") {
    redirect("/pos");
  }

  const accounts = await db
    .select({
      id: storeMemberships.id,
      name: storeMemberships.name,
      role: storeMemberships.role,
      isActive: storeMemberships.isActive,
      email: authUsers.email,
    })
    .from(storeMemberships)
    .innerJoin(authUsers, eq(storeMemberships.userId, authUsers.id))
    .where(eq(storeMemberships.tenantId, storeSession.tenantId))
    .orderBy(asc(storeMemberships.role), asc(storeMemberships.name));

  return (
    <AppShell role={storeSession.role} storeName={storeSession.name}>
      <StaffManager accounts={accounts} />
    </AppShell>
  );
}
