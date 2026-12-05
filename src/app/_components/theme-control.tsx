"use client";

import { useState, useSyncExternalStore } from "react";

export type ThemePreference = "light" | "dark" | "system";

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
  } catch {
    return fallbackPreference;
  }

  return "system";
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
    const preference = readThemePreference();
    applyTheme(preference);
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
  return readThemePreference();
}

function getServerSnapshot(): ThemePreference {
  return "system";
}

function saveThemePreference(preference: ThemePreference) {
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

export function ThemeControl() {
  const preference = useSyncExternalStore(
    subscribeToTheme,
    getSnapshot,
    getServerSnapshot
  );
  const [storageNotice, setStorageNotice] = useState("");

  return (
    <label className="shrink-0">
      <span className="sr-only">Tema tampilan</span>
      <select
        aria-label="Tema tampilan"
        title="Pilih tema: sesuai sistem, terang, atau gelap."
        value={preference}
        onChange={(event) => {
          if (isThemePreference(event.currentTarget.value)) {
            const persisted = saveThemePreference(event.currentTarget.value);
            setStorageNotice(
              persisted
                ? ""
                : "Tema diterapkan, tetapi browser tidak dapat menyimpan pilihan."
            );
          }
        }}
        className="min-h-12 w-[7.25rem] rounded-xl border border-[#5C0012]/15 bg-white/70 px-2 text-xs font-semibold text-[#5C0012] shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-[#5C0012]/30 sm:w-36 sm:px-3 sm:text-sm"
      >
        <option value="system">Sesuai sistem</option>
        <option value="light">Terang</option>
        <option value="dark">Gelap</option>
      </select>
      <span className="sr-only" aria-live="polite">
        {storageNotice}
      </span>
    </label>
  );
}
