"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface Settled<T> {
  key: string | null; // the request this result belongs to
  data: T | undefined;
  error: unknown;
}

// Loads data on mount and whenever `deps` (primitives) change; the previous
// request is aborted. `refetch()` reloads and keeps showing the current data
// until the new result arrives. `setData` applies a write's response without
// a reload.
export function useApiQuery<T>(fn: (signal: AbortSignal) => Promise<T>, deps: readonly unknown[] = []) {
  const [nonce, setNonce] = useState(0);
  const [settled, setSettled] = useState<Settled<T>>({ key: null, data: undefined, error: null });
  const key = JSON.stringify([nonce, ...deps]);

  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });

  useEffect(() => {
    const controller = new AbortController();
    fnRef
      .current(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setSettled({ key, data, error: null });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setSettled((s) => ({ key, data: s.data, error }));
      });
    return () => controller.abort();
  }, [key]);

  const refetch = useCallback(() => setNonce((n) => n + 1), []);
  const setData = useCallback((update: (prev: T | undefined) => T | undefined) => {
    setSettled((s) => ({ ...s, data: update(s.data) }));
  }, []);

  const isLoading = settled.key !== key;
  return { data: settled.data, error: isLoading ? null : settled.error, isLoading, refetch, setData };
}
