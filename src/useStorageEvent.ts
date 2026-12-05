import { useEffect, useRef } from "react";

/**
 * Calls `onChange` when another tab writes `key` (or clears all storage).
 * The callback is kept in a ref so subscribing does not depend on its identity.
 */
export function useStorageEvent(
  key: string,
  onChange: (value: string | null) => void
): void {
  const handler = useRef(onChange);

  useEffect(() => {
    handler.current = onChange;
  });

  useEffect(() => {
    const listener = (event: StorageEvent) => {
      if (event.key !== null && event.key !== key) return;
      handler.current(event.key === null ? null : event.newValue);
    };
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
  }, [key]);
}
