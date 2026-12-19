"use client";

import { useCallback, useSyncExternalStore } from "react";

const EVENT = "nexora:storage";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(EVENT, callback);
  };
}

/** A small preference persisted in localStorage, limited to known values. */
export function useStoredChoice<T extends string>(key: string, allowed: readonly T[], fallback: T) {
  const value = useSyncExternalStore(
    subscribe,
    () => {
      const v = window.localStorage.getItem(key);
      return (allowed as readonly string[]).includes(v ?? "") ? (v as T) : fallback;
    },
    () => fallback,
  );
  const set = useCallback(
    (next: T) => {
      window.localStorage.setItem(key, next);
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );
  return [value, set] as const;
}
