import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getStoreSessionContext } from "@/lib/session";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#F5F2ED] px-4 text-[#5C0012]">
          <p role="status">Memeriksa sesi...</p>
        </main>
      }
    >
      <HomeRedirect />
    </Suspense>
  );
}

async function HomeRedirect() {
  const storeSession = await getStoreSessionContext();

  if (!storeSession) {
    redirect("/login");
  }

  redirect(storeSession.role === "owner" ? "/dashboard" : "/pos");
  return null;
}
