import { Suspense } from "react";
import Link from "next/link";
import { AuthPanel } from "@/app/_components/auth-panel";
import { ResetPasswordForm } from "@/app/_components/auth-forms";

type ResetPasswordPageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

export default function ResetPasswordPage({
  searchParams,
}: ResetPasswordPageProps) {
  return (
    <Suspense
      fallback={
        <AuthPanel
          title="Atur password baru"
          description="Memeriksa tautan reset..."
        >
          <p role="status" className="text-sm text-[#5C0012]/75">
            Memuat...
          </p>
        </AuthPanel>
      }
    >
      <ResetPasswordPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ResetPasswordPageContent({
  searchParams,
}: ResetPasswordPageProps) {
  const { token } = await searchParams;
  const resetToken = Array.isArray(token) ? token[0] : token;

  return (
    <AuthPanel
      title="Atur password baru"
      description="Buat password baru minimal 8 karakter untuk akun Anda."
    >
      {resetToken ? (
        <ResetPasswordForm token={resetToken} />
      ) : (
        <div>
          <p className="text-sm leading-6 text-[#5C0012]/75">
            Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan baru
            untuk melanjutkan.
          </p>
          <Link
            href="/forgot-password"
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#5C0012] px-5 py-3 font-semibold text-white hover:bg-[#720018]"
          >
            Minta tautan reset baru
          </Link>
        </div>
      )}
    </AuthPanel>
  );
}
