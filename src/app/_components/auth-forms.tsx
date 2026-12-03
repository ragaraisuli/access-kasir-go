"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signUpStore } from "@/app/actions/auth";
import { authClient } from "@/lib/auth-client";

const fieldClassName =
  "mt-2 min-h-12 w-full rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-base text-[#5C0012] outline-none placeholder:text-[#5C0012]/40 focus:border-[#5C0012] focus:ring-2 focus:ring-[#5C0012]/15";

const primaryButtonClassName =
  "inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#5C0012] px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-[#720018] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60";

function FormMessage({
  children,
  kind,
}: {
  children: string;
  kind: "error" | "success";
}) {
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      aria-live="polite"
      className={`rounded-xl px-4 py-3 text-sm leading-5 ${
        kind === "error"
          ? "bg-red-50 text-red-800"
          : "bg-[#5C0012]/5 text-[#5C0012]"
      }`}
    >
      {children}
    </p>
  );
}

export function LoginForm({ notice }: { notice?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    setPending(true);
    setError(null);
    const formData = new FormData(event.currentTarget);

    try {
      const result = await authClient.signIn.email({
        email: String(formData.get("email") ?? ""),
        password: String(formData.get("password") ?? ""),
        callbackURL: "/dashboard",
      });

      if (result.error) {
        setError("Email atau password salah. Periksa kembali lalu coba lagi.");
        return;
      }

      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("Login gagal karena koneksi bermasalah. Silakan coba lagi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      {notice ? (
        <div className="mb-4">
          <FormMessage kind="success">{notice}</FormMessage>
        </div>
      ) : null}
      {error ? (
        <div className="mb-4">
          <FormMessage kind="error">{error}</FormMessage>
        </div>
      ) : null}

      <form className="space-y-5" onSubmit={handleSubmit}>
        <label className="block text-sm font-semibold text-[#5C0012]">
          Email
          <input
            className={fieldClassName}
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            required
            maxLength={320}
            placeholder="nama@email.com"
          />
        </label>

        <div>
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="login-password"
              className="text-sm font-semibold text-[#5C0012]"
            >
              Password
            </label>
            <Link
              href="/forgot-password"
              className="min-h-11 inline-flex items-center text-sm font-semibold text-[#5C0012] underline-offset-4 hover:underline"
            >
              Lupa password?
            </Link>
          </div>
          <input
            id="login-password"
            className={fieldClassName}
            type="password"
            name="password"
            autoComplete="current-password"
            required
            maxLength={128}
            placeholder="Masukkan password"
          />
        </div>

        <button className={primaryButtonClassName} type="submit" disabled={pending}>
          {pending ? "Sedang masuk..." : "Masuk"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-[#5C0012]/75">
        Belum punya toko?{" "}
        <Link
          href="/register"
          className="font-semibold text-[#5C0012] underline-offset-4 hover:underline"
        >
          Daftar toko baru
        </Link>
      </p>
    </div>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    setError(null);
    setNotice(null);
    const formData = new FormData(event.currentTarget);
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");

    if (password !== confirmPassword) {
      setError("Konfirmasi password tidak sama.");
      return;
    }

    setPending(true);

    try {
      const registration = await signUpStore(formData);

      if (!registration.success) {
        setError(registration.error);
        return;
      }

      const signIn = await authClient.signIn.email({
        email: String(formData.get("email") ?? ""),
        password,
        callbackURL: "/dashboard",
      });

      if (signIn.error) {
        setNotice(
          "Toko berhasil didaftarkan. Silakan masuk menggunakan email dan password yang baru dibuat."
        );
        return;
      }

      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError(
        "Pendaftaran belum berhasil. Periksa koneksi atau pastikan email belum digunakan, lalu coba lagi."
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      {error ? (
        <div className="mb-4">
          <FormMessage kind="error">{error}</FormMessage>
        </div>
      ) : null}
      {notice ? (
        <div className="mb-4">
          <FormMessage kind="success">{notice}</FormMessage>
        </div>
      ) : null}

      <form className="space-y-4" onSubmit={handleSubmit}>
        <label className="block text-sm font-semibold text-[#5C0012]">
          Nama Toko
          <input
            className={fieldClassName}
            type="text"
            name="storeName"
            autoComplete="organization"
            required
            maxLength={120}
            placeholder="Contoh: Warung Berkah"
          />
        </label>

        <label className="block text-sm font-semibold text-[#5C0012]">
          Nama Owner
          <input
            className={fieldClassName}
            type="text"
            name="ownerName"
            autoComplete="name"
            required
            maxLength={120}
            placeholder="Nama pemilik toko"
          />
        </label>

        <label className="block text-sm font-semibold text-[#5C0012]">
          Email
          <input
            className={fieldClassName}
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            required
            maxLength={320}
            placeholder="nama@email.com"
          />
        </label>

        <label className="block text-sm font-semibold text-[#5C0012]">
          Password
          <input
            className={fieldClassName}
            type="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            placeholder="Minimal 8 karakter"
          />
        </label>

        <label className="block text-sm font-semibold text-[#5C0012]">
          Konfirmasi Password
          <input
            className={fieldClassName}
            type="password"
            name="confirmPassword"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            placeholder="Ulangi password"
          />
        </label>

        <button
          className={primaryButtonClassName}
          type="submit"
          disabled={pending}
        >
          {pending ? "Membuat toko..." : "Daftar toko"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-[#5C0012]/75">
        Sudah punya akun?{" "}
        <Link
          href="/login"
          className="font-semibold text-[#5C0012] underline-offset-4 hover:underline"
        >
          Masuk
        </Link>
      </p>
    </div>
  );
}

export function ForgotPasswordForm() {
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    setPending(true);
    const formData = new FormData(event.currentTarget);

    try {
      await authClient.requestPasswordReset({
        email: String(formData.get("email") ?? ""),
        redirectTo: `${window.location.origin}/reset-password`,
      });
    } catch {
      // Keep the response identical for unknown accounts and delivery failures.
    } finally {
      setSubmitted(true);
      setPending(false);
    }
  }

  return (
    <div>
      {submitted ? (
        <div className="mb-4">
          <FormMessage kind="success">
            Jika email tersebut terdaftar, tautan reset password akan dikirim.
            Periksa kotak masuk dan folder spam.
          </FormMessage>
        </div>
      ) : null}

      <form className="space-y-5" onSubmit={handleSubmit}>
        <label className="block text-sm font-semibold text-[#5C0012]">
          Email akun
          <input
            className={fieldClassName}
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            required
            maxLength={320}
            placeholder="nama@email.com"
          />
        </label>

        <button
          className={primaryButtonClassName}
          type="submit"
          disabled={pending}
        >
          {pending ? "Mengirim permintaan..." : "Kirim tautan reset"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm">
        <Link
          href="/login"
          className="font-semibold text-[#5C0012] underline-offset-4 hover:underline"
        >
          Kembali ke Login
        </Link>
      </p>
    </div>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    setError(null);
    const formData = new FormData(event.currentTarget);
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");

    if (password !== confirmPassword) {
      setError("Konfirmasi password tidak sama.");
      return;
    }

    setPending(true);

    try {
      const result = await authClient.resetPassword({
        newPassword: password,
        token,
      });

      if (result.error) {
        setError(
          "Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan baru."
        );
        return;
      }

      router.replace("/login?reset=success");
      router.refresh();
    } catch {
      setError(
        "Password belum dapat diperbarui. Minta tautan reset baru lalu coba lagi."
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      {error ? (
        <div className="mb-4">
          <FormMessage kind="error">{error}</FormMessage>
        </div>
      ) : null}

      <form className="space-y-4" onSubmit={handleSubmit}>
        <label className="block text-sm font-semibold text-[#5C0012]">
          Password baru
          <input
            className={fieldClassName}
            type="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            placeholder="Minimal 8 karakter"
          />
        </label>

        <label className="block text-sm font-semibold text-[#5C0012]">
          Konfirmasi password baru
          <input
            className={fieldClassName}
            type="password"
            name="confirmPassword"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            placeholder="Ulangi password baru"
          />
        </label>

        <button
          className={primaryButtonClassName}
          type="submit"
          disabled={pending}
        >
          {pending ? "Menyimpan password..." : "Simpan password baru"}
        </button>
      </form>
    </div>
  );
}
