"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignOutButton } from "@/app/_components/sign-out-button";
import { ThemeControl } from "@/app/_components/theme-control";

type AppShellProps = {
  children: ReactNode;
  role: "owner" | "staff";
  storeName: string;
};

type NavigationItem = {
  label: string;
  href?: string;
};

const commonItems: NavigationItem[] = [
  { label: "Kasir", href: "/pos" },
  { label: "Kelola Produk", href: "/products" },
  { label: "Riwayat Transaksi", href: "/reports" },
  { label: "Utang Piutang", href: "/debts" },
  { label: "Membership", href: "/members" },
];

const ownerItems: NavigationItem[] = [
  { label: "Diskon & Promo", href: "/promos" },
  { label: "Dashboard", href: "/dashboard" },
  { label: "Kelola Staff", href: "/staff" },
  { label: "VOC", href: "/voc" },
  { label: "Profil Toko", href: "/store-profile" },
];

export function AppShell({ children, role, storeName }: AppShellProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean | null>(null);

  useEffect(() => {
    function updateConnectionStatus() {
      setIsOnline(navigator.onLine);
    }

    updateConnectionStatus();
    window.addEventListener("online", updateConnectionStatus);
    window.addEventListener("offline", updateConnectionStatus);

    return () => {
      window.removeEventListener("online", updateConnectionStatus);
      window.removeEventListener("offline", updateConnectionStatus);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const mobileViewport = window.matchMedia("(max-width: 639px)");
    const previousOverflow = document.body.style.overflow;

    function updateBodyScroll() {
      document.body.style.overflow = mobileViewport.matches
        ? "hidden"
        : previousOverflow;
    }

    updateBodyScroll();
    mobileViewport.addEventListener("change", updateBodyScroll);

    return () => {
      mobileViewport.removeEventListener("change", updateBodyScroll);
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  const roleLabel = role === "owner" ? "Owner" : "Staff";

  function renderNavigationItem(item: NavigationItem) {
    const itemClassName =
      "flex min-h-12 items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-[#5C0012] transition-colors";

    if (!item.href) {
      return (
        <div
          key={item.label}
          className={`${itemClassName} cursor-not-allowed text-[#5C0012]/60`}
        >
          <span>{item.label}</span>
          <span className="shrink-0 rounded-full bg-[#5C0012]/5 px-2 py-1 text-[11px] font-medium">
            Segera hadir
          </span>
        </div>
      );
    }

    const isActive = pathname === item.href;

    return (
      <Link
        key={item.label}
        href={item.href}
        onClick={() => setMenuOpen(false)}
        aria-current={isActive ? "page" : undefined}
        className={`${itemClassName} ${
          isActive
            ? "bg-[#5C0012] text-white"
            : "hover:bg-[#5C0012]/5 focus-visible:bg-[#5C0012]/5"
        }`}
      >
        {item.label}
      </Link>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F2ED] text-[#5C0012]">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-lg bg-white p-3 text-[#5C0012] focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Lewati ke konten
      </a>

      <div
        aria-live="polite"
        className={`border-b px-4 py-2 text-center text-xs font-semibold ${
          isOnline === false
            ? "border-red-200 bg-red-50 text-red-800"
            : isOnline
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-[#5C0012]/10 bg-white/50 text-[#5C0012]/70"
        }`}
      >
        <span
          aria-hidden="true"
          className={`mr-2 inline-block h-2 w-2 rounded-full ${
            isOnline === false
              ? "bg-red-600"
              : isOnline
                ? "bg-emerald-600"
                : "bg-[#5C0012]/40"
          }`}
        />
        {isOnline === null
          ? "Memeriksa koneksi..."
          : isOnline
            ? "Online"
            : "Offline"}
      </div>

      <header
        className={`sticky top-0 ${
          menuOpen ? "z-50" : "z-30"
        } border-b border-[#5C0012]/10 bg-[#F5F2ED] shadow-sm backdrop-blur-xl`}
      >
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <Link
            href={role === "owner" ? "/dashboard" : "/pos"}
            className="min-w-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#5C0012]"
          >
            <span className="block truncate text-base font-bold sm:text-lg">
              Access Kasir Go
            </span>
            <span className="block truncate text-xs text-[#5C0012]/70">
              {storeName}
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeControl />
            <span className="hidden rounded-full border border-[#5C0012]/15 bg-white/70 px-3 py-1.5 text-xs font-semibold sm:inline-flex">
              {roleLabel}
            </span>

            <div className="relative">
              <button
                type="button"
                aria-label={
                  menuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"
                }
                aria-controls="app-navigation"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((isOpen) => !isOpen)}
                className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-[#5C0012]/15 bg-white/60 text-[#5C0012] shadow-sm backdrop-blur-md transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012]"
              >
                <svg
                  aria-hidden="true"
                  className="h-6 w-6"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  {menuOpen ? (
                    <path d="M6 6l12 12M18 6L6 18" />
                  ) : (
                    <path d="M4 6h16M4 12h16M4 18h16" />
                  )}
                </svg>
              </button>

              {menuOpen ? (
                <nav
                  id="app-navigation"
                  aria-label="Navigasi utama"
                  className="absolute right-0 top-[calc(100%+0.75rem)] z-50 max-h-[calc(100dvh-7rem)] w-[min(21rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-[#5C0012]/10 bg-[#F5F2ED] p-3 shadow-xl"
                >
                  <div className="mb-3 flex items-center justify-between px-3 py-2">
                    <span className="text-sm font-bold">{storeName}</span>
                    <span className="rounded-full bg-[#5C0012]/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide">
                      {roleLabel}
                    </span>
                  </div>

                  <div className="space-y-1">
                    {commonItems.map(renderNavigationItem)}
                  </div>

                  {role === "owner" ? (
                    <section
                      aria-labelledby="owner-navigation-heading"
                      className="mt-3 border-t border-[#5C0012]/10 pt-3"
                    >
                      <h2
                        id="owner-navigation-heading"
                        className="px-4 pb-1 text-xs font-bold uppercase tracking-wider text-[#5C0012]/60"
                      >
                        Khusus Owner
                      </h2>
                      <div className="space-y-1">
                        {ownerItems.map(renderNavigationItem)}
                      </div>
                    </section>
                  ) : null}

                  <div className="mt-3 border-t border-[#5C0012]/10 px-1 pt-3">
                    <SignOutButton />
                  </div>
                </nav>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      {menuOpen ? (
        <button
          type="button"
          aria-label="Tutup menu navigasi"
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 sm:hidden"
        />
      ) : null}

      <main
        id="main-content"
        className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-10"
      >
        {children}
      </main>
    </div>
  );
}
