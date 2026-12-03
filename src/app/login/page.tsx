import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/app/_components/auth-panel";
import { LoginForm } from "@/app/_components/auth-forms";
import { getStoreSessionContext } from "@/lib/session";

type LoginPageProps = {
  searchParams: Promise<{ reset?: string | string[] }>;
};

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <Suspense
      fallback={
        <AuthPanel
          title="Masuk ke akun"
          description="Memeriksa sesi Anda..."
        >
          <p role="status" className="text-sm text-[#5C0012]/75">
            Memuat...
          </p>
        </AuthPanel>
      }
    >
      <LoginPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginPageContent({ searchParams }: LoginPageProps) {
  const storeSession = await getStoreSessionContext();

  if (storeSession) {
    redirect(storeSession.role === "owner" ? "/dashboard" : "/pos");
  }

  const { reset } = await searchParams;
  const notice =
    reset === "success" ? "Password berhasil diperbarui. Silakan masuk." : undefined;

  return (
    <AuthPanel
      title="Masuk ke akun"
      description="Kelola transaksi dan toko Anda dengan aman."
    >
      <LoginForm notice={notice} />
    </AuthPanel>
  );
}
