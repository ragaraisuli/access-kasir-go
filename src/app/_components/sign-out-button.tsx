"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOut() {
    if (pending) {
      return;
    }

    setPending(true);
    setError(null);

    try {
      const result = await authClient.signOut();

      if (result.error) {
        setError("Tidak dapat keluar. Silakan coba lagi.");
        return;
      }

      router.replace("/login");
      router.refresh();
    } catch {
      setError("Tidak dapat keluar karena koneksi bermasalah.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={signOut}
        disabled={pending}
        className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#5C0012]/20 px-4 py-2 text-sm font-semibold text-[#5C0012] hover:bg-[#5C0012]/5 disabled:opacity-60"
      >
        {pending ? "Keluar..." : "Keluar"}
      </button>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}
    </div>
  );
}
