import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/app/_components/app-shell";
import { MemberManager } from "@/app/_components/member-manager";
import { queryMemberList } from "@/lib/member-data";
import type { MemberFilters } from "@/lib/member-types";
import { getStoreSessionContext } from "@/lib/session";

const initialFilters: MemberFilters = {
  search: "",
  status: "active",
  page: 1,
};

export default function MembersPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#F5F2ED] px-4 text-[#5C0012]">
          <p role="status">Memuat membership...</p>
        </main>
      }
    >
      <MembersContent />
    </Suspense>
  );
}

async function MembersContent() {
  const storeSession = await getStoreSessionContext();

  if (!storeSession) {
    redirect("/login");
  }

  const initialData = await queryMemberList(
    storeSession.tenantId,
    storeSession.role,
    initialFilters
  );

  return (
    <AppShell role={storeSession.role} storeName={storeSession.name}>
      <MemberManager
        initialData={initialData}
        initialFilters={initialFilters}
        role={storeSession.role}
      />
    </AppShell>
  );
}
