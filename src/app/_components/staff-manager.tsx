"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import {
  createStaff,
  setStaffActive,
} from "@/app/actions/staff";

type StaffAccount = {
  id: number;
  name: string;
  role: "owner" | "staff";
  isActive: boolean;
  email: string;
};

type StaffManagerProps = {
  accounts: StaffAccount[];
};

type Feedback = {
  kind: "error" | "success";
  message: string;
};

const fieldClassName =
  "mt-2 min-h-12 w-full rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-base text-[#5C0012] outline-none placeholder:text-[#5C0012]/40 focus:border-[#5C0012] focus:ring-2 focus:ring-[#5C0012]/15";

const buttonBaseClassName =
  "inline-flex min-h-12 items-center justify-center rounded-xl px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60";

const primaryButtonClassName = `${buttonBaseClassName} bg-[#5C0012] text-white hover:bg-[#720018]`;

function FeedbackMessage({ feedback }: { feedback: Feedback | null }) {
  if (!feedback) {
    return null;
  }

  return (
    <p
      role={feedback.kind === "error" ? "alert" : "status"}
      aria-live="polite"
      className={`rounded-xl px-4 py-3 text-sm leading-5 ${
        feedback.kind === "error"
          ? "bg-red-50 text-red-800"
          : "bg-[#5C0012]/5 text-[#5C0012]"
      }`}
    >
      {feedback.message}
    </p>
  );
}

export function StaffManager({ accounts }: StaffManagerProps) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [creating, setCreating] = useState(false);
  const [pendingMembershipId, setPendingMembershipId] = useState<number | null>(
    null
  );

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) {
      return;
    }

    const form = event.currentTarget;
    setCreating(true);
    setFeedback(null);

    try {
      const result = await createStaff(new FormData(form));
      setFeedback({
        kind: result.success ? "success" : "error",
        message: result.message,
      });

      if (result.success) {
        form.reset();
        router.refresh();
      }
    } catch {
      setFeedback({
        kind: "error",
        message: "Akun staff belum berhasil dibuat. Silakan coba lagi.",
      });
    } finally {
      setCreating(false);
    }
  }

  async function handleStatusChange(
    account: StaffAccount,
    isActive: boolean
  ) {
    if (pendingMembershipId !== null) {
      return;
    }

    setPendingMembershipId(account.id);
    setFeedback(null);

    try {
      const result = await setStaffActive(account.id, isActive);
      setFeedback({
        kind: result.success ? "success" : "error",
        message: result.message,
      });

      if (result.success) {
        router.refresh();
      }
    } catch {
      setFeedback({
        kind: "error",
        message: "Status akun belum berhasil diperbarui. Silakan coba lagi.",
      });
    } finally {
      setPendingMembershipId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/65">
          Khusus Owner
        </p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Kelola Staff</h1>
        <p className="mt-2 text-sm leading-6 text-[#5C0012]/70">
          Tambahkan akun kasir dan atur akses staff toko. Maksimal 10 akun
          staff.
        </p>
      </header>

      <FeedbackMessage feedback={feedback} />

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold">Tambah staff baru</h2>
        <form className="mt-4 space-y-4" onSubmit={handleCreate}>
          <label className="block text-sm font-semibold">
            Nama staff
            <input
              className={fieldClassName}
              type="text"
              name="name"
              autoComplete="name"
              required
              maxLength={120}
              placeholder="Nama kasir"
            />
          </label>

          <label className="block text-sm font-semibold">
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
              placeholder="kasir@email.com"
            />
          </label>

          <label className="block text-sm font-semibold">
            Password awal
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

          <p className="text-xs leading-5 text-[#5C0012]/65">
            Password awal dapat diganti staff melalui fitur lupa password.
          </p>

          <button
            className={primaryButtonClassName}
            type="submit"
            disabled={creating}
          >
            {creating ? "Menyimpan..." : "Tambah staff"}
          </button>
        </form>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Akun toko</h2>
            <p className="mt-1 text-sm text-[#5C0012]/65">
              {accounts.length} akun terdaftar
            </p>
          </div>
        </div>

        {accounts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#5C0012]/20 bg-white/60 p-8 text-center text-sm text-[#5C0012]/70">
            Belum ada akun di toko ini.
          </div>
        ) : (
          <ul className="space-y-3">
            {accounts.map((account) => {
              const isOwner = account.role === "owner";

              return (
                <li
                  key={account.id}
                  className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-6"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-bold">{account.name}</h3>
                        <span className="rounded-full bg-[#5C0012]/5 px-2.5 py-1 text-xs font-semibold">
                          {isOwner ? "Owner" : "Staff"}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            account.isActive
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {account.isActive ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                      <p className="mt-1 break-all text-sm text-[#5C0012]/70">
                        {account.email}
                      </p>
                    </div>

                    {!isOwner ? (
                      <button
                        type="button"
                        onClick={() =>
                          handleStatusChange(account, !account.isActive)
                        }
                        disabled={pendingMembershipId !== null}
                        className={`${buttonBaseClassName} w-full sm:w-auto ${
                          account.isActive
                            ? "border border-[#5C0012]/20 bg-white text-[#5C0012] hover:bg-[#5C0012]/5"
                            : "bg-[#5C0012] text-white hover:bg-[#720018]"
                        }`}
                      >
                        {pendingMembershipId === account.id
                          ? "Menyimpan..."
                          : account.isActive
                            ? "Nonaktifkan"
                            : "Aktifkan"}
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
