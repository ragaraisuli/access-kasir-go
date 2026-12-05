"use client";

import { useSyncExternalStore, useState } from "react";
import type { FormEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  getOrCreatePublicFeedbackToken,
  getVocManagerData,
  updateVocEntry,
} from "@/app/actions/voc";
import type {
  FeedbackTokenResult,
  VocActionResult,
  VocManagerResult,
} from "@/app/actions/voc";
import { feedbackCategories } from "@/lib/voc-types";
import type {
  FeedbackEntry,
  FeedbackStatus,
  VocFilters,
  VocManagementData,
} from "@/lib/voc-types";

type VocManagerProps = {
  initialData: VocManagementData;
  initialFilters: VocFilters;
};

type FeedbackMessage = {
  kind: "error" | "success";
  text: string;
};

const statusLabels: Record<FeedbackStatus, string> = {
  new: "Baru",
  in_progress: "Diproses",
  resolved: "Selesai",
};

const fieldClassName =
  "mt-2 min-h-12 w-full rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-base text-[#5C0012] outline-none placeholder:text-[#5C0012]/40 focus:border-[#5C0012] focus:ring-2 focus:ring-[#5C0012]/15";

const buttonClassName =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-[#5C0012]/20 bg-white px-4 py-2 text-sm font-semibold text-[#5C0012] transition-colors hover:bg-[#5C0012]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60";

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function FeedbackNotice({ message }: { message: FeedbackMessage | null }) {
  if (!message) {
    return null;
  }

  return (
    <p
      role={message.kind === "error" ? "alert" : "status"}
      aria-live="polite"
      className={`rounded-xl px-4 py-3 text-sm ${
        message.kind === "error"
          ? "bg-red-50 text-red-800"
          : "bg-[#5C0012]/5 text-[#5C0012]"
      }`}
    >
      {message.text}
    </p>
  );
}

function createFeedbackUrl(origin: string, token: string) {
  return new URL(`/feedback/${token}`, origin).toString();
}

function subscribeToOrigin(onStoreChange: () => void) {
  window.addEventListener("popstate", onStoreChange);
  return () => window.removeEventListener("popstate", onStoreChange);
}

function getBrowserOrigin() {
  return window.location.origin;
}

function getServerOrigin() {
  return "";
}

function statusOptions(current: FeedbackStatus): FeedbackStatus[] {
  if (current === "new") {
    return ["new", "in_progress", "resolved"];
  }
  if (current === "in_progress") {
    return ["in_progress", "resolved"];
  }
  return ["resolved"];
}

function parseFeedbackStatus(
  value: string,
  current: FeedbackStatus
): FeedbackStatus {
  return statusOptions(current).find((status) => status === value) ?? current;
}

function parseStatusFilter(value: string): VocFilters["status"] {
  if (value === "new" || value === "in_progress" || value === "resolved") {
    return value;
  }
  return "all";
}

function parseCategoryFilter(value: string): VocFilters["category"] {
  return (
    feedbackCategories.find((category) => category === value) ?? "all"
  );
}

export function VocManager({ initialData, initialFilters }: VocManagerProps) {
  const [data, setData] = useState(initialData);
  const [filters, setFilters] = useState(initialFilters);
  const [draftFilters, setDraftFilters] = useState(initialFilters);
  const [message, setMessage] = useState<FeedbackMessage | null>(null);
  const [pending, setPending] = useState(false);
  const [selectedFeedback, setSelectedFeedback] =
    useState<FeedbackEntry | null>(null);
  const [editStatus, setEditStatus] = useState<FeedbackStatus>("new");
  const [editNote, setEditNote] = useState("");
  const [tokenPending, setTokenPending] = useState(false);
  const origin = useSyncExternalStore(
    subscribeToOrigin,
    getBrowserOrigin,
    getServerOrigin
  );

  const publicUrl =
    origin && data.publicFeedbackToken
      ? createFeedbackUrl(origin, data.publicFeedbackToken)
      : null;

  async function loadData(nextFilters: VocFilters) {
    if (pending) {
      return;
    }

    setPending(true);
    setMessage(null);
    try {
      const result = await getVocManagerData(nextFilters);
      if (!result.success) {
        setMessage({ kind: "error", text: result.message });
        return;
      }
      setFilters(nextFilters);
      setDraftFilters(nextFilters);
      setData(result.data);
    } catch {
      setMessage({
        kind: "error",
        text: "Daftar ulasan belum dapat dimuat. Silakan coba lagi.",
      });
    } finally {
      setPending(false);
    }
  }

  async function createPublicLink() {
    if (tokenPending) {
      return;
    }

    setTokenPending(true);
    setMessage(null);
    try {
      const result: FeedbackTokenResult = await getOrCreatePublicFeedbackToken();
      if (!result.success) {
        setMessage({ kind: "error", text: result.message });
        return;
      }
      setData((current) => ({
        ...current,
        publicFeedbackToken: result.token,
      }));
      setMessage({
        kind: "success",
        text: "Tautan dan QR kritik & saran siap digunakan.",
      });
    } catch {
      setMessage({
        kind: "error",
        text: "QR kritik & saran belum dapat dibuat. Silakan coba lagi.",
      });
    } finally {
      setTokenPending(false);
    }
  }

  function openFeedback(feedback: FeedbackEntry) {
    setSelectedFeedback(feedback);
    setEditStatus(feedback.status);
    setEditNote(feedback.followUpNote ?? "");
  }

  async function saveFollowUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFeedback || pending) {
      return;
    }

    setPending(true);
    setMessage(null);
    try {
      let result: VocActionResult;
      try {
        result = await updateVocEntry({
          id: selectedFeedback.id,
          status: editStatus,
          followUpNote: editNote,
        });
      } catch {
        setMessage({
          kind: "error",
          text: "Tindak lanjut belum dapat disimpan. Silakan coba lagi.",
        });
        return;
      }
      if (!result.success) {
        setMessage({ kind: "error", text: result.message });
        return;
      }

      setSelectedFeedback(null);
      setMessage({ kind: "success", text: result.message });
      try {
        const refreshed: VocManagerResult = await getVocManagerData(filters);
        if (refreshed.success) {
          setData(refreshed.data);
          return;
        }
        setMessage({
          kind: "error",
          text: "Tindak lanjut tersimpan, tetapi daftar gagal diperbarui. Muat ulang halaman.",
        });
      } catch {
        setMessage({
          kind: "error",
          text: "Tindak lanjut tersimpan, tetapi daftar gagal diperbarui. Muat ulang halaman.",
        });
      }
    } finally {
      setPending(false);
    }
  }

  function downloadQrCode() {
    const svg = document.getElementById("voc-public-qr");
    if (!(svg instanceof SVGSVGElement)) {
      setMessage({
        kind: "error",
        text: "QR belum siap diunduh. Muat ulang halaman lalu coba lagi.",
      });
      return;
    }

    const serialized = new XMLSerializer().serializeToString(svg);
    const blob = new Blob([serialized], {
      type: "image/svg+xml;charset=utf-8",
    });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = "qr-kritik-dan-saran.svg";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  function handleFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadData({ ...draftFilters, page: 1 });
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/65">
          Khusus Owner
        </p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
          Suara Pelanggan (VOC)
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#5C0012]/70">
          Baca masukan pelanggan dan catat tindak lanjut toko.
        </p>
      </header>

      <FeedbackNotice message={message} />

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold">QR kritik & saran toko</h2>
        <p className="mt-2 text-sm leading-6 text-[#5C0012]/70">
          Pelanggan dapat membuka formulir ini tanpa login. Tautan QR hanya
          menerima ulasan untuk toko aktif Anda.
        </p>

        {publicUrl ? (
          <div className="mt-5 grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
            <div className="mx-auto rounded-2xl border border-[#5C0012]/10 bg-white p-3">
              <QRCodeSVG
                id="voc-public-qr"
                value={publicUrl}
                size={220}
                level="M"
                includeMargin
                title="QR kritik dan saran toko"
              />
            </div>
            <div className="min-w-0 space-y-3">
              <a
                className="block break-all text-sm font-medium text-[#5C0012] underline underline-offset-2"
                href={publicUrl}
                target="_blank"
                rel="noreferrer"
              >
                {publicUrl}
              </a>
              <button
                type="button"
                className={buttonClassName}
                onClick={downloadQrCode}
              >
                Unduh QR Code
              </button>
            </div>
          </div>
        ) : data.publicFeedbackToken ? (
          <p role="status" className="mt-5 text-sm text-[#5C0012]/65">
            Menyiapkan QR kritik & saran...
          </p>
        ) : (
          <button
            type="button"
            className={`${buttonClassName} mt-5`}
            onClick={() => void createPublicLink()}
            disabled={tokenPending}
          >
            {tokenPending ? "Menyiapkan..." : "Buat tautan dan QR"}
          </button>
        )}
      </section>

      <section aria-label="Ringkasan ulasan" className="grid grid-cols-2 gap-3">
        <article className="rounded-2xl border border-[#5C0012]/10 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#5C0012]/65">
            Total ulasan
          </p>
          <p className="mt-2 text-xl font-bold">{data.totalReviews}</p>
        </article>
        <article className="rounded-2xl border border-[#5C0012]/10 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#5C0012]/65">
            Rata-rata rating
          </p>
          <p className="mt-2 text-xl font-bold">
            {data.averageRating.toFixed(1)} / 5
          </p>
        </article>
        <article className="col-span-2 rounded-2xl border border-[#5C0012]/10 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#5C0012]/65">
            Kepuasan pelanggan
          </p>
          <p className="mt-2 text-xl font-bold">
            {data.satisfactionPercentage.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-[#5C0012]/60">
            Rata-rata rating ÷ 5 × 100%
          </p>
        </article>
      </section>

      <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold">Cari dan filter ulasan</h2>
        <form
          className="mt-4 grid gap-4 sm:grid-cols-2"
          onSubmit={handleFilterSubmit}
        >
          <label className="block text-sm font-semibold">
            Status
            <select
              className={fieldClassName}
              value={draftFilters.status}
              onChange={(event) =>
                setDraftFilters({
                  ...draftFilters,
                    status: parseStatusFilter(event.currentTarget.value),
                })
              }
            >
              <option value="all">Semua status</option>
              <option value="new">Baru</option>
              <option value="in_progress">Diproses</option>
              <option value="resolved">Selesai</option>
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Kategori
            <select
              className={fieldClassName}
              value={draftFilters.category}
              onChange={(event) =>
                setDraftFilters({
                  ...draftFilters,
                  category: parseCategoryFilter(event.currentTarget.value),
                })
              }
            >
              <option value="all">Semua kategori</option>
              {feedbackCategories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold sm:col-span-2">
            Cari ulasan
            <input
              className={fieldClassName}
              type="search"
              maxLength={120}
              value={draftFilters.search}
              onChange={(event) =>
                setDraftFilters({
                  ...draftFilters,
                  search: event.currentTarget.value,
                })
              }
              placeholder="Nama, nomor HP, atau kata dalam ulasan"
            />
          </label>
          <button
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#5C0012] px-5 py-3 text-sm font-semibold text-white hover:bg-[#720018] disabled:cursor-not-allowed disabled:opacity-60 sm:col-span-2"
            type="submit"
            disabled={pending}
          >
            {pending ? "Memuat..." : "Terapkan filter"}
          </button>
        </form>
      </section>

      <section aria-labelledby="voc-list-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="voc-list-heading" className="text-xl font-bold">
              Daftar ulasan
            </h2>
            <p className="mt-1 text-sm text-[#5C0012]/65">
              {data.feedbacks.length} ulasan di halaman ini
            </p>
          </div>
          <span className="text-sm font-semibold text-[#5C0012]/70">
            Halaman {data.page}
          </span>
        </div>

        {data.feedbacks.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#5C0012]/20 bg-white/70 p-8 text-center text-sm text-[#5C0012]/70">
            Belum ada ulasan yang cocok dengan filter ini.
          </div>
        ) : (
          <ul className="space-y-3">
            {data.feedbacks.map((feedback) => (
              <li key={feedback.id}>
                <button
                  type="button"
                  className="w-full rounded-3xl border border-[#5C0012]/10 bg-white p-5 text-left shadow-sm transition hover:border-[#5C0012]/25 sm:p-6"
                  onClick={() => openFeedback(feedback)}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold">{feedback.customerName}</h3>
                        <span className="rounded-full bg-[#5C0012]/5 px-2.5 py-1 text-xs font-semibold">
                          {feedback.category}
                        </span>
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                          {statusLabels[feedback.status]}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-amber-700">
                        {"★".repeat(feedback.rating)}
                        <span className="text-[#5C0012]/20">
                          {"★".repeat(5 - feedback.rating)}
                        </span>
                        <span className="ml-2 text-xs text-[#5C0012]/60">
                          {feedback.rating}/5
                        </span>
                      </p>
                      <p className="mt-2 line-clamp-3 text-sm leading-6 text-[#5C0012]/75">
                        {feedback.message}
                      </p>
                    </div>
                    <time
                      className="shrink-0 text-xs text-[#5C0012]/60"
                      dateTime={feedback.createdAt}
                    >
                      {formatDateTime(feedback.createdAt)}
                    </time>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 flex justify-between gap-3">
          <button
            type="button"
            className={buttonClassName}
            disabled={pending || data.page <= 1}
            onClick={() => void loadData({ ...filters, page: data.page - 1 })}
          >
            Sebelumnya
          </button>
          <button
            type="button"
            className={buttonClassName}
            disabled={pending || !data.hasMore}
            onClick={() => void loadData({ ...filters, page: data.page + 1 })}
          >
            Berikutnya
          </button>
        </div>
      </section>

      {selectedFeedback ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <button
            type="button"
            aria-label="Tutup detail ulasan"
            onClick={() => setSelectedFeedback(null)}
            className="absolute inset-0 bg-black/40"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="voc-detail-heading"
            className="relative z-10 max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-[#F5F2ED] p-5 shadow-2xl sm:max-w-xl sm:rounded-3xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/60">
                  Detail ulasan
                </p>
                <h2 id="voc-detail-heading" className="mt-1 text-xl font-bold">
                  {selectedFeedback.customerName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFeedback(null)}
                aria-label="Tutup detail ulasan"
                className="grid min-h-11 min-w-11 place-items-center rounded-xl border border-[#5C0012]/15 bg-white text-xl"
              >
                ×
              </button>
            </div>

            <div className="mt-4 space-y-2 border-y border-[#5C0012]/10 py-4 text-sm">
              <p>
                Rating: {"★".repeat(selectedFeedback.rating)} (
                {selectedFeedback.rating}/5)
              </p>
              <p>Kategori: {selectedFeedback.category}</p>
              {selectedFeedback.customerPhone ? (
                <p>Nomor HP: {selectedFeedback.customerPhone}</p>
              ) : null}
              <p>Waktu: {formatDateTime(selectedFeedback.createdAt)}</p>
            </div>

            <p className="whitespace-pre-wrap py-4 text-sm leading-6">
              {selectedFeedback.message}
            </p>

            <form className="space-y-4" onSubmit={saveFollowUp}>
              <label className="block text-sm font-semibold">
                Status tindak lanjut
                <select
                  className={fieldClassName}
                  value={editStatus}
                  onChange={(event) =>
                    setEditStatus(
                      parseFeedbackStatus(
                        event.currentTarget.value,
                        selectedFeedback.status
                      )
                    )
                  }
                >
                  {statusOptions(selectedFeedback.status).map((status) => (
                    <option key={status} value={status}>
                      {statusLabels[status]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-semibold">
                Catatan tindak lanjut
                <textarea
                  className={`${fieldClassName} min-h-28 resize-y`}
                  value={editNote}
                  onChange={(event) => setEditNote(event.currentTarget.value)}
                  maxLength={2000}
                  placeholder="Catat respons atau tindak lanjut toko"
                />
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="submit"
                  className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-[#5C0012] px-5 py-3 text-sm font-semibold text-white hover:bg-[#720018] disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={pending}
                >
                  {pending ? "Menyimpan..." : "Simpan tindak lanjut"}
                </button>
                <button
                  type="button"
                  className={buttonClassName}
                  onClick={() => setSelectedFeedback(null)}
                  disabled={pending}
                >
                  Tutup
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </div>
  );
}
