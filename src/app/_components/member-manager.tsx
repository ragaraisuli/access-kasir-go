"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import {
  createMember,
  getMemberList,
  setMemberActive,
  updateMember,
  updateMemberPointSettings,
} from "@/app/actions/members";
import type {
  MemberFilters,
  MemberListData,
  MemberListItem,
} from "@/lib/member-types";

type MemberManagerProps = {
  initialData: MemberListData;
  initialFilters: MemberFilters;
  role: "owner" | "staff";
};

type Feedback = {
  kind: "error" | "success";
  message: string;
};

const fieldClassName =
  "mt-2 min-h-12 w-full rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-base text-[#5C0012] outline-none placeholder:text-[#5C0012]/40 focus:border-[#5C0012] focus:ring-2 focus:ring-[#5C0012]/15";

const buttonClassName =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-[#5C0012]/20 bg-white px-4 py-2 text-sm font-semibold text-[#5C0012] transition-colors hover:bg-[#5C0012]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60";

const primaryButtonClassName =
  "inline-flex min-h-12 items-center justify-center rounded-xl bg-[#5C0012] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#720018] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60";

function formatRupiah(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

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

export function MemberManager({
  initialData,
  initialFilters,
  role,
}: MemberManagerProps) {
  const [data, setData] = useState(initialData);
  const [filters, setFilters] = useState(initialFilters);
  const [draftFilters, setDraftFilters] = useState(initialFilters);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [pending, setPending] = useState(false);
  const [savingMember, setSavingMember] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [settings, setSettings] = useState(
    initialData.pointSettings ?? {
      pointsPerAmount: 10000,
      pointsEarned: 1,
      pointValueRupiah: 100,
    }
  );

  async function loadMembers(nextFilters: MemberFilters) {
    if (pending) {
      return;
    }
    setPending(true);
    setFeedback(null);

    try {
      const result = await getMemberList(nextFilters);
      if (!result.success) {
        setFeedback({ kind: "error", message: result.message });
        return;
      }

      setFilters(nextFilters);
      setDraftFilters(nextFilters);
      setData(result.data);
      if (result.data.pointSettings) {
        setSettings(result.data.pointSettings);
      }
    } catch {
      setFeedback({
        kind: "error",
        message: "Daftar member belum dapat dimuat. Silakan coba lagi.",
      });
    } finally {
      setPending(false);
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingMember) {
      return;
    }
    const form = event.currentTarget;
    const formData = new FormData(form);
    setSavingMember(true);
    setFeedback(null);

    try {
      const result = await createMember({
        name: formData.get("name"),
        phone: formData.get("phone"),
      });
      setFeedback({
        kind: result.success ? "success" : "error",
        message: result.message,
      });
      if (result.success) {
        form.reset();
        await loadMembers({ ...filters, status: "all", page: 1 });
      }
    } catch {
      setFeedback({
        kind: "error",
        message: "Member belum berhasil ditambahkan. Silakan coba lagi.",
      });
    } finally {
      setSavingMember(false);
    }
  }

  function beginEdit(member: MemberListItem) {
    setEditingMemberId(member.id);
    setEditName(member.name);
    setEditPhone(member.phone);
    setFeedback(null);
  }

  async function handleEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editingMemberId === null || savingMember) {
      return;
    }

    setSavingMember(true);
    setFeedback(null);
    try {
      const result = await updateMember({
        id: editingMemberId,
        name: editName,
        phone: editPhone,
      });
      setFeedback({
        kind: result.success ? "success" : "error",
        message: result.message,
      });
      if (result.success) {
        setEditingMemberId(null);
        await loadMembers(filters);
      }
    } catch {
      setFeedback({
        kind: "error",
        message: "Data member belum berhasil diperbarui.",
      });
    } finally {
      setSavingMember(false);
    }
  }

  async function handleStatusChange(member: MemberListItem) {
    const nextActive = !member.isActive;
    if (
      !nextActive &&
      !window.confirm(
        `Nonaktifkan member ${member.name}? Riwayat dan saldo poin tetap tersimpan.`
      )
    ) {
      return;
    }

    setFeedback(null);
    try {
      const result = await setMemberActive({
        id: member.id,
        isActive: nextActive,
      });
      setFeedback({
        kind: result.success ? "success" : "error",
        message: result.message,
      });
      if (result.success) {
        await loadMembers(filters);
      }
    } catch {
      setFeedback({
        kind: "error",
        message: "Status member belum berhasil diperbarui.",
      });
    }
  }

  async function handleSettingsSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingSettings) {
      return;
    }

    setSavingSettings(true);
    setFeedback(null);
    try {
      const result = await updateMemberPointSettings(settings);
      setFeedback({
        kind: result.success ? "success" : "error",
        message: result.message,
      });
    } catch {
      setFeedback({
        kind: "error",
        message: "Pengaturan poin belum berhasil disimpan.",
      });
    } finally {
      setSavingSettings(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/65">
          Pelanggan
        </p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Membership</h1>
        <p className="mt-2 text-sm leading-6 text-[#5C0012]/70">
          Kelola pelanggan dan saldo poin reward toko.
        </p>
      </header>

      <FeedbackMessage feedback={feedback} />

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold">Tambah member</h2>
        <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={handleCreate}>
          <label className="block text-sm font-semibold">
            Nama pelanggan
            <input
              className={fieldClassName}
              type="text"
              name="name"
              autoComplete="name"
              maxLength={120}
              required
              placeholder="Nama member"
            />
          </label>
          <label className="block text-sm font-semibold">
            Nomor WhatsApp / HP
            <input
              className={fieldClassName}
              type="tel"
              name="phone"
              autoComplete="tel"
              inputMode="tel"
              maxLength={40}
              required
              placeholder="08xxxxxxxxxx"
            />
          </label>
          <button
            className={`${primaryButtonClassName} sm:col-span-2`}
            type="submit"
            disabled={savingMember}
          >
            {savingMember ? "Menyimpan..." : "Tambah member"}
          </button>
        </form>
      </section>

      {role === "owner" ? (
        <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-lg font-bold">Pengaturan poin toko</h2>
          <p className="mt-1 text-sm text-[#5C0012]/65">
            Penukaran poin tidak berlaku untuk transaksi utang.
          </p>
          <form
            className="mt-4 grid gap-4 sm:grid-cols-3"
            onSubmit={handleSettingsSubmit}
          >
            <label className="block text-sm font-semibold">
              Belanja per kelipatan
              <span className="mt-2 flex min-h-12 items-center rounded-xl border border-[#5C0012]/20 bg-white">
                <span className="pl-4 text-sm text-[#5C0012]/60">Rp</span>
                <input
                  className="min-w-0 flex-1 bg-transparent px-3 py-3 outline-none"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  required
                  value={settings.pointsPerAmount}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      pointsPerAmount: Number(event.currentTarget.value),
                    })
                  }
                />
              </span>
            </label>
            <label className="block text-sm font-semibold">
              Poin per kelipatan
              <input
                className={fieldClassName}
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                required
                value={settings.pointsEarned}
                onChange={(event) =>
                  setSettings({
                    ...settings,
                    pointsEarned: Number(event.currentTarget.value),
                  })
                }
              />
            </label>
            <label className="block text-sm font-semibold">
              Nilai 1 poin saat redeem
              <span className="mt-2 flex min-h-12 items-center rounded-xl border border-[#5C0012]/20 bg-white">
                <span className="pl-4 text-sm text-[#5C0012]/60">Rp</span>
                <input
                  className="min-w-0 flex-1 bg-transparent px-3 py-3 outline-none"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  required
                  value={settings.pointValueRupiah}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      pointValueRupiah: Number(event.currentTarget.value),
                    })
                  }
                />
              </span>
            </label>
            <button
              className={`${primaryButtonClassName} sm:col-span-3`}
              type="submit"
              disabled={savingSettings}
            >
              {savingSettings ? "Menyimpan..." : "Simpan pengaturan poin"}
            </button>
          </form>
        </section>
      ) : null}

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold">Cari member</h2>
        <form
          className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            void loadMembers({ ...draftFilters, page: 1 });
          }}
        >
          <label className="block text-sm font-semibold">
            Nama atau nomor HP
            <input
              className={fieldClassName}
              type="search"
              value={draftFilters.search}
              onChange={(event) =>
                setDraftFilters({
                  ...draftFilters,
                  search: event.currentTarget.value,
                })
              }
              maxLength={100}
              placeholder="Cari pelanggan"
            />
          </label>
          <label className="block text-sm font-semibold">
            Status
            <select
              className={fieldClassName}
              value={draftFilters.status}
              onChange={(event) => {
                const status = event.currentTarget.value;
                if (status === "all" || status === "active" || status === "inactive") {
                  setDraftFilters({ ...draftFilters, status });
                }
              }}
            >
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
              <option value="all">Semua</option>
            </select>
          </label>
          <button
            className={`${primaryButtonClassName} self-end`}
            type="submit"
            disabled={pending}
          >
            {pending ? "Mencari..." : "Cari"}
          </button>
        </form>
      </section>

      <section aria-labelledby="member-list-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="member-list-heading" className="text-xl font-bold">
              Daftar member
            </h2>
            <p className="mt-1 text-sm text-[#5C0012]/65">
              {data.members.length} member di halaman ini
              {pending ? " · Memuat..." : ""}
            </p>
          </div>
          <span className="text-sm font-semibold text-[#5C0012]/70">
            Halaman {data.page}
          </span>
        </div>

        {data.members.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#5C0012]/20 bg-white/70 p-8 text-center text-sm text-[#5C0012]/70">
            Belum ada member yang cocok dengan pencarian ini.
          </div>
        ) : (
          <ul className="space-y-3">
            {data.members.map((member) => (
              <li
                key={member.id}
                className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-6"
              >
                {editingMemberId === member.id ? (
                  <form className="space-y-4" onSubmit={handleEdit}>
                    <h3 className="font-bold">Ubah data member</h3>
                    <label className="block text-sm font-semibold">
                      Nama pelanggan
                      <input
                        className={fieldClassName}
                        value={editName}
                        onChange={(event) => setEditName(event.currentTarget.value)}
                        maxLength={120}
                        required
                      />
                    </label>
                    <label className="block text-sm font-semibold">
                      Nomor WhatsApp / HP
                      <input
                        className={fieldClassName}
                        type="tel"
                        inputMode="tel"
                        value={editPhone}
                        onChange={(event) => setEditPhone(event.currentTarget.value)}
                        maxLength={40}
                        required
                      />
                    </label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        className={primaryButtonClassName}
                        type="submit"
                        disabled={savingMember}
                      >
                        {savingMember ? "Menyimpan..." : "Simpan perubahan"}
                      </button>
                      <button
                        className={buttonClassName}
                        type="button"
                        onClick={() => setEditingMemberId(null)}
                      >
                        Batal
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="break-words font-bold">{member.name}</h3>
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            member.isActive
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {member.isActive ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-[#5C0012]/70">
                        {member.phone}
                      </p>
                      <p className="mt-1 text-xs text-[#5C0012]/60">
                        Bergabung {formatDate(member.joinedAt)}
                      </p>
                    </div>
                    <div className="flex flex-col gap-3 sm:items-end">
                      <div className="text-left sm:text-right">
                        <p className="text-xs text-[#5C0012]/60">Saldo poin</p>
                        <p className="text-lg font-bold">
                          {formatRupiah(member.totalPoints)} poin
                        </p>
                      </div>
                      {role === "owner" ? (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className={buttonClassName}
                            onClick={() => beginEdit(member)}
                          >
                            Ubah data
                          </button>
                          <button
                            type="button"
                            className={buttonClassName}
                            onClick={() => void handleStatusChange(member)}
                          >
                            {member.isActive ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 flex justify-between gap-3">
          <button
            type="button"
            className={buttonClassName}
            disabled={pending || data.page <= 1}
            onClick={() => void loadMembers({ ...filters, page: data.page - 1 })}
          >
            Sebelumnya
          </button>
          <button
            type="button"
            className={buttonClassName}
            disabled={pending || !data.hasMore}
            onClick={() => void loadMembers({ ...filters, page: data.page + 1 })}
          >
            Berikutnya
          </button>
        </div>
      </section>
    </div>
  );
}
