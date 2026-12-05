"use client";

import { useState, useSyncExternalStore } from "react";

type ThemePreference = "light" | "dark" | "system";

const STORAGE_KEY = "access-kasir-go-theme";
const SYSTEM_THEME_QUERY = "(prefers-color-scheme: dark)";

let fallbackPreference: ThemePreference = "system";

function isThemePreference(value: string | null): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

function readThemePreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isThemePreference(stored)) {
      return stored;
    }

    return fallbackPreference;
  } catch {
    return fallbackPreference;
  }
}

function applyTheme(preference: ThemePreference) {
  const isDark =
    preference === "dark" ||
    (preference === "system" &&
      window.matchMedia(SYSTEM_THEME_QUERY).matches);

  document.documentElement.dataset.theme = isDark ? "dark" : "light";
  document.documentElement.dataset.themePreference = preference;
}

function subscribeToTheme(onStoreChange: () => void) {
  const mediaQuery = window.matchMedia(SYSTEM_THEME_QUERY);

  function handlePreferenceChange() {
    applyTheme(readThemePreference());
    onStoreChange();
  }

  function handleSystemChange() {
    if (readThemePreference() === "system") {
      applyTheme("system");
    }
    onStoreChange();
  }

  window.addEventListener("storage", handlePreferenceChange);
  window.addEventListener("access-kasir-theme-change", handlePreferenceChange);
  mediaQuery.addEventListener("change", handleSystemChange);

  return () => {
    window.removeEventListener("storage", handlePreferenceChange);
    window.removeEventListener(
      "access-kasir-theme-change",
      handlePreferenceChange
    );
    mediaQuery.removeEventListener("change", handleSystemChange);
  };
}

function getSnapshot() {
  return document.documentElement.dataset.theme === "dark";
}

function getServerSnapshot() {
  return false;
}

function saveThemePreference(preference: "light" | "dark") {
  fallbackPreference = preference;

  let persisted = true;
  try {
    window.localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    persisted = false;
  }

  applyTheme(preference);
  window.dispatchEvent(new Event("access-kasir-theme-change"));
  return persisted;
}

function SunIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />
    </svg>
  );
}

export function ThemeControl() {
  const isDark = useSyncExternalStore(
    subscribeToTheme,
    getSnapshot,
    getServerSnapshot
  );
  const [storageNotice, setStorageNotice] = useState("");

  function toggleTheme() {
    const persisted = saveThemePreference(isDark ? "light" : "dark");
    setStorageNotice(
      persisted
        ? ""
        : "Tema diterapkan, tetapi browser tidak dapat menyimpan pilihan."
    );
  }

  return (
    <div className="shrink-0">
      <button
        type="button"
        role="switch"
        aria-checked={isDark}
        aria-label="Mode gelap"
        title={isDark ? "Beralih ke mode terang" : "Beralih ke mode gelap"}
        onClick={toggleTheme}
        className="relative inline-flex min-h-12 min-w-16 items-center rounded-full border border-border bg-surface-accent p-1 shadow-inner transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5C0012] focus-visible:ring-2 focus-visible:ring-[#5C0012]/30"
      >
        <span
          aria-hidden="true"
          className="absolute left-1 flex h-8 w-8 items-center justify-center text-foreground"
        >
          <SunIcon />
        </span>
        <span
          aria-hidden="true"
          className="absolute right-1 flex h-8 w-8 items-center justify-center text-foreground"
        >
          <MoonIcon />
        </span>
        <span
          aria-hidden="true"
          className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform duration-200 ease-in-out ${
            isDark ? "translate-x-6" : "translate-x-0"
          }`}
        >
          {isDark ? <MoonIcon /> : <SunIcon />}
        </span>
      </button>
      <span className="sr-only" aria-live="polite">
        {storageNotice}
      </span>
    </div>
  );
}
