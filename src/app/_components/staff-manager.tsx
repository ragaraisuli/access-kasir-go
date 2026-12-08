"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import {
  createStaff,
  deleteStaff,
  setStaffActive,
  updateStaff,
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

const secondaryButtonClassName = `${buttonBaseClassName} border border-[#5C0012]/20 bg-white text-[#5C0012] hover:bg-[#5C0012]/5`;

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

function EditStaffForm({
  account,
  onCancel,
  onSaved,
}: {
  account: StaffAccount;
  onCancel: () => void;
  onSaved: (message: string) => void;
}) {
  const [name, setName] = useState(account.name);
  const [email, setEmail] = useState(account.email);
  const [isActive, setIsActive] = useState(account.isActive);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }

    setSaving(true);
    setLocalError(null);

    try {
      const result = await updateStaff({
        membershipId: account.id,
        name,
        email,
        isActive,
      });

      if (!result.success) {
        setLocalError(result.message);
        return;
      }

      onSaved(result.message);
    } catch {
      setLocalError("Perubahan akun staff belum berhasil disimpan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 space-y-4 rounded-2xl border border-[#5C0012]/10 bg-[#F5F2ED]/70 p-4"
    >
      <h4 className="text-sm font-bold text-[#5C0012]">Edit data staff</h4>

      {localError ? (
        <p
          role="alert"
          className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          {localError}
        </p>
      ) : null}

      <label className="block text-sm font-semibold text-[#5C0012]">
        Nama staff
        <input
          className={fieldClassName}
          type="text"
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
          required
          maxLength={120}
        />
      </label>

      <label className="block text-sm font-semibold text-[#5C0012]">
        Email
        <input
          className={fieldClassName}
          type="email"
          value={email}
          onChange={(event) => setEmail(event.currentTarget.value)}
          required
          maxLength={320}
        />
      </label>

      <label className="flex items-center gap-2.5 text-sm font-semibold text-[#5C0012]">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(event) => setIsActive(event.currentTarget.checked)}
          className="h-4 w-4 rounded border-[#5C0012]/30 text-[#5C0012] focus:ring-[#5C0012]"
        />
        <span>Akun aktif</span>
      </label>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className={secondaryButtonClassName}
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={saving}
          className={primaryButtonClassName}
        >
          {saving ? "Menyimpan..." : "Simpan perubahan"}
        </button>
      </div>
    </form>
  );
}

export function StaffManager({ accounts }: StaffManagerProps) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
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
        setIsCreateOpen(false);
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

  async function handleDelete(account: StaffAccount) {
    if (
      pendingMembershipId !== null ||
      !window.confirm(
        `Hapus permanen akun staff "${account.name}" (${account.email})?`
      )
    ) {
      return;
    }

    setPendingMembershipId(account.id);
    setFeedback(null);

    try {
      const result = await deleteStaff(account.id);
      setFeedback({
        kind: result.success ? "success" : "error",
        message: result.message,
      });

      if (result.success) {
        if (editingId === account.id) {
          setEditingId(null);
        }
        router.refresh();
      }
    } catch {
      setFeedback({
        kind: "error",
        message: "Akun staff belum berhasil dihapus. Silakan coba lagi.",
      });
    } finally {
      setPendingMembershipId(null);
    }
  }

  return (
    <div className="space-y-6 text-[#5C0012]">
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Tambah staff baru</h2>
            <p className="mt-1 text-xs text-[#5C0012]/65">
              Klik tombol untuk membuka form pembuatan akun kasir.
            </p>
          </div>
          <button
            type="button"
            aria-expanded={isCreateOpen}
            onClick={() => setIsCreateOpen((open) => !open)}
            className={isCreateOpen ? secondaryButtonClassName : primaryButtonClassName}
          >
            {isCreateOpen ? "Tutup form" : "Tambah staff"}
          </button>
        </div>

        {isCreateOpen ? (
          <form
            className="mt-5 space-y-4 border-t border-[#5C0012]/10 pt-5"
            onSubmit={handleCreate}
          >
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

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                disabled={creating}
                className={secondaryButtonClassName}
              >
                Batal
              </button>
              <button
                className={primaryButtonClassName}
                type="submit"
                disabled={creating}
              >
                {creating ? "Menyimpan..." : "Tambah staff"}
              </button>
            </div>
          </form>
        ) : null}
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
              const isEditing = editingId === account.id;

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
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingId((current) =>
                              current === account.id ? null : account.id
                            )
                          }
                          disabled={pendingMembershipId !== null}
                          className={secondaryButtonClassName}
                        >
                          {isEditing ? "Tutup edit" : "Edit"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleStatusChange(account, !account.isActive)
                          }
                          disabled={pendingMembershipId !== null}
                          className={`${buttonBaseClassName} ${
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
                        <button
                          type="button"
                          onClick={() => handleDelete(account)}
                          disabled={pendingMembershipId !== null}
                          className={`${buttonBaseClassName} border border-red-200 bg-white text-red-800 hover:bg-red-50`}
                        >
                          {pendingMembershipId === account.id
                            ? "Menghapus..."
                            : "Hapus"}
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {!isOwner && isEditing ? (
                    <EditStaffForm
                      account={account}
                      onCancel={() => setEditingId(null)}
                      onSaved={(message) => {
                        setEditingId(null);
                        setFeedback({ kind: "success", message });
                        router.refresh();
                      }}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}