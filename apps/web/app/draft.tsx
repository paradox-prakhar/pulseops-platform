"use client";
import {
  useRef,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
// Drafts are confined to non-secret setup fields in this browser.
const fields = ["name", "description", "environment"];
export function Draft({
  storageKey,
  children,
  onSubmit,
}: {
  storageKey?: string;
  children: ReactNode;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [restored, resume] = useState(false);
  useEffect(() => {
    if (!storageKey || !ref.current) return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const values = JSON.parse(raw);
      for (const name of fields) {
        const el = ref.current.elements.namedItem(name);
        if (
          (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) &&
          typeof values[name] === "string"
        )
          el.value = values[name];
      }
      resume(true);
    } catch {
      localStorage.removeItem(storageKey);
    }
  }, [storageKey]);
  return (
    <form
      ref={ref}
      onSubmit={onSubmit}
      onChange={(e) => {
        if (!storageKey) return;
        const values = new FormData(e.currentTarget);
        localStorage.setItem(
          storageKey,
          JSON.stringify(
            Object.fromEntries(fields.map((name) => [name, values.get(name)])),
          ),
        );
      }}
    >
      {restored && <p role="status">Resumed your saved draft.</p>}
      {children}
    </form>
  );
}
