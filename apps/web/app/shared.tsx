"use client";
import { useState, useEffect } from "react";
import { Menu, X, ArrowUpRight, Sun, Moon } from "lucide-react";
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  body?: object,
  method = body ? "POST" : "GET",
): Promise<T> {
  const response = await fetch("/api/v1/" + path, {
    method,
    headers: { "Content-Type": "application/json", "x-pulseops": "1" },
    body: body && JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json)
    throw new ApiError(
      json?.message || "Control API unavailable. Please retry.",
      response.status,
    );
  return json;
}
export function Logo() {
  return (
    <a className="logo" href="/" aria-label="PulseOps home">
      <svg width="36" height="32" viewBox="0 0 36 32" aria-hidden="true">
        <path
          fill="currentColor"
          d="M0 23 7 9h6L6 23zm8 6L21 3h6L14 29zm10-2L29 5h6L24 27z"
        />
      </svg>
      PulseOps
    </a>
  );
}
export function Theme() {
  const [dark, set] = useState(false);
  useEffect(() => {
    const d = localStorage.getItem("theme") === "dark";
    document.documentElement.classList.toggle("dark", d);
    set(d);
  }, []);
  return (
    <button
      className="icon"
      aria-label="Switch color theme"
      onClick={() => {
        localStorage.setItem("theme", dark ? "light" : "dark");
        document.documentElement.classList.toggle("dark", !dark);
        set(!dark);
      }}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
export function Header() {
  const [menu, toggle] = useState(false);
  return (
    <header className="top">
      <div className="wrap">
        <Logo />
        <nav className={menu ? "open" : ""} onClick={() => toggle(false)}>
          <a href="/#platform">Platform</a>
          <a href="/#deployments">Deployments</a>
          <a href="/#observability">Observability</a>
          <a href="/docs">Documentation</a>
          <a className="mobile" href="/login">
            Sign in
          </a>
        </nav>
        <div className="actions">
          <a className="signin" href="/login">
            Sign in
          </a>
          <a className="btn small black" href="/register">
            Get started <ArrowUpRight size={16} />
          </a>
          <button
            className="mobile icon"
            aria-label="Navigation"
            aria-expanded={menu}
            onClick={() => toggle(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
export function Footer() {
  return (
    <footer className="wrap">
      <Logo />
      <a href="/docs">Documentation</a>
      <a href="/status">Status</a>
      <Theme />
    </footer>
  );
}
export type Check = {
  profile: string;
  uptime: number;
  memory: number;
  databaseMs: number;
  checkedAt: string;
  roundTrip: number;
};
export function useHealth() {
  const [result, set] = useState<Check | null | undefined>();
  const [counter, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    async function poll() {
      const start = performance.now();
      try {
        const response = await fetch("/health/ready", {
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
        const data = await response.json();
        if (active)
          set(
            response.ok && data.status === "ready"
              ? { ...data, roundTrip: Math.round(performance.now() - start) }
              : null,
          );
      } catch {
        if (active) set(null);
      }
    }
    void poll();
    const timer = setInterval(poll, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [counter]);
  return {
    result,
    refresh: () => {
      set(undefined);
      refresh((c) => c + 1);
    },
  };
}
export function Status({ result }: { result: Check | null | undefined }) {
  return (
    <span className="status">
      <i className={result ? "good" : result === null ? "bad" : ""} />
      {result
        ? "Control API online"
        : result === null
          ? "API unavailable"
          : "Checking API"}
    </span>
  );
}
