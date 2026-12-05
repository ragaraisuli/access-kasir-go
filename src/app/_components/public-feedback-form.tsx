"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { submitPublicFeedback } from "@/app/actions/voc";
import { feedbackCategories } from "@/lib/voc-types";
import type { FeedbackCategory } from "@/lib/voc-types";

type PublicFeedbackFormProps = {
  token: string;
  storeName: string;
};

const fieldClassName =
  "mt-2 min-h-12 w-full rounded-xl border border-[#5C0012]/20 bg-white px-4 py-3 text-base text-[#5C0012] outline-none placeholder:text-[#5C0012]/40 focus:border-[#5C0012] focus:ring-2 focus:ring-[#5C0012]/15";

export function PublicFeedbackForm({
  token,
  storeName,
}: PublicFeedbackFormProps) {
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [rating, setRating] = useState(0);
  const [category, setCategory] = useState<FeedbackCategory | "">("");
  const [message, setMessage] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState(false);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }

    setPending(true);
    setFeedbackMessage(null);
    setFeedbackError(false);
    try {
      const result = await submitPublicFeedback(token, {
        customerName,
        customerPhone: customerPhone.trim() || null,
        rating,
        category,
        message,
        companyWebsite,
      });
      setFeedbackMessage(result.message);
      setFeedbackError(!result.success);
      if (result.success) {
        setCustomerName("");
        setCustomerPhone("");
        setRating(0);
        setCategory("");
        setMessage("");
      }
    } catch {
      setFeedbackMessage(
        "Ulasan belum dapat dikirim. Periksa koneksi lalu coba lagi."
      );
      setFeedbackError(true);
    } finally {
      setPending(false);
    }
  }

  if (feedbackMessage && !feedbackError) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#F5F2ED] px-4 py-10 text-[#5C0012]">
        <section className="w-full max-w-lg rounded-3xl border border-[#5C0012]/10 bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-2xl text-emerald-800">
            ✓
          </div>
          <h1 className="mt-4 text-2xl font-bold">Terima kasih!</h1>
          <p className="mt-2 text-sm leading-6 text-[#5C0012]/75">
            {feedbackMessage}
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F5F2ED] px-4 py-8 text-[#5C0012] sm:py-12">
      <section className="mx-auto w-full max-w-lg rounded-3xl border border-[#5C0012]/10 bg-white p-5 shadow-sm sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-[#5C0012]/65">
          Kritik & Saran
        </p>
        <h1 className="mt-1 break-words text-2xl font-bold">{storeName}</h1>
        <p className="mt-2 text-sm leading-6 text-[#5C0012]/70">
          Bantu kami meningkatkan pelayanan dengan membagikan pengalaman Anda.
        </p>

        {feedbackMessage ? (
          <p
            role="alert"
            className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {feedbackMessage}
          </p>
        ) : null}

        <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
          <label className="block text-sm font-semibold">
            Nama
            <input
              className={fieldClassName}
              type="text"
              autoComplete="name"
              maxLength={120}
              required
              value={customerName}
              onChange={(event) => setCustomerName(event.currentTarget.value)}
              placeholder="Nama Anda"
            />
          </label>

          <label className="block text-sm font-semibold">
            Nomor HP (opsional)
            <input
              className={fieldClassName}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={40}
              value={customerPhone}
              onChange={(event) => setCustomerPhone(event.currentTarget.value)}
              placeholder="08xxxxxxxxxx"
            />
          </label>

          <fieldset>
            <legend className="text-sm font-semibold">
              Rating kepuasan
            </legend>
            <div className="mt-2 flex gap-2" role="group" aria-label="Pilih rating">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`${value} dari 5 bintang`}
                  aria-pressed={rating === value}
                  onClick={() => setRating(value)}
                  className={`grid h-12 w-12 place-items-center rounded-xl text-3xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] ${
                    rating >= value
                      ? "text-amber-500"
                      : "text-[#5C0012]/20"
                  }`}
                >
                  ★
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-[#5C0012]/60">
              {rating === 0
                ? "Pilih 1 sampai 5 bintang."
                : `${rating} dari 5 bintang`}
            </p>
          </fieldset>

          <label className="block text-sm font-semibold">
            Kategori
            <select
              className={fieldClassName}
              required
              value={category}
              onChange={(event) => {
                const value = event.currentTarget.value;
                setCategory(
                  feedbackCategories.find((option) => option === value) ?? ""
                );
              }}
            >
              <option value="" disabled>
                Pilih kategori
              </option>
              {feedbackCategories.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          {category ? (
            <label className="block text-sm font-semibold">
              Kritik atau saran
              <textarea
                className={`${fieldClassName} min-h-32 resize-y`}
                required
                minLength={3}
                maxLength={2000}
                value={message}
                onChange={(event) => setMessage(event.currentTarget.value)}
                placeholder="Ceritakan pengalaman atau saran Anda"
              />
            </label>
          ) : null}

          <label
            aria-hidden="true"
            className="absolute -left-[10000px] h-px w-px overflow-hidden"
          >
            Website
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={companyWebsite}
              onChange={(event) =>
                setCompanyWebsite(event.currentTarget.value)
              }
            />
          </label>

          <button
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#5C0012] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#720018] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] disabled:cursor-not-allowed disabled:opacity-60"
            type="submit"
            disabled={
              pending ||
              rating === 0 ||
              !category ||
              message.trim().length < 3
            }
          >
            {pending ? "Mengirim..." : "Kirim kritik & saran"}
          </button>
        </form>
      </section>
    </main>
  );
}
