import { AuthPanel } from "@/app/_components/auth-panel";
import { ForgotPasswordForm } from "@/app/_components/auth-forms";

export default function ForgotPasswordPage() {
  return (
    <AuthPanel
      title="Lupa password?"
      description="Masukkan email akun. Jika terdaftar, kami akan mengirim tautan untuk mengatur ulang password."
    >
      <ForgotPasswordForm />
    </AuthPanel>
  );
}
