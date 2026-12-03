import Link from "next/link";
import type { ReactNode } from "react";

type AuthPanelProps = {
  title: string;
  description: string;
  children: ReactNode;
};

export function AuthPanel({
  title,
  description,
  children,
}: AuthPanelProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F5F2ED] px-4 py-8 sm:px-6">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="mb-6 flex min-h-12 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#5C0012]"
        >
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#5C0012] text-lg font-bold text-white"
          >
            AK
          </span>
          <span>
            <span className="block text-base font-bold text-[#5C0012]">
              Access Kasir Go
            </span>
            <span className="block text-sm text-[#5C0012]/70">
              Kasir multi-toko untuk UMKM
            </span>
          </span>
        </Link>

        <section className="rounded-3xl border border-[#5C0012]/10 bg-white p-6 shadow-xl shadow-[#5C0012]/5 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-[#5C0012]">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-[#5C0012]/75">
            {description}
          </p>
          <div className="mt-6">{children}</div>
        </section>
      </div>
    </main>
  );
}
