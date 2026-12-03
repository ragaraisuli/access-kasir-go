import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/app/_components/auth-panel";
import { RegisterForm } from "@/app/_components/auth-forms";
import { getStoreSessionContext } from "@/lib/session";

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <AuthPanel
          title="Daftar toko baru"
          description="Memeriksa sesi Anda..."
        >
          <p role="status" className="text-sm text-[#5C0012]/75">
            Memuat...
          </p>
        </AuthPanel>
      }
    >
      <RegisterPageContent />
    </Suspense>
  );
}

async function RegisterPageContent() {
  const storeSession = await getStoreSessionContext();

  if (storeSession) {
    redirect(storeSession.role === "owner" ? "/dashboard" : "/pos");
  }

  return (
    <AuthPanel
      title="Daftar toko baru"
      description="Buat akun Owner untuk mulai menggunakan Access Kasir Go."
    >
      <RegisterForm />
    </AuthPanel>
  );
}
