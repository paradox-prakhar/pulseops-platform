"use client";
import { useState, useEffect, type FormEvent } from "react";
import { ArrowRight, MailCheck } from "lucide-react";
import { api, Logo, Theme, ApiError } from "./shared";
const titles: Record<string, string> = {
  login: "Sign in",
  register: "Create your account",
  "resend-verification": "Resend verification",
  "forgot-password": "Forgot password?",
  "verify-email": "Verify your email",
  "reset-password": "Reset password",
  invite: "Accept invitation",
};
export function Account({ page }: { page: string }) {
  const [error, setError] = useState(""),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [token, setToken] = useState(""),
    [verified, setVerified] = useState(false);
  useEffect(() => {
    setToken(location.hash.slice(1));
    setVerified(
      location.search === "?verified" || location.search === "?reset",
    );
  }, []);
  const link = ["invite", "verify-email", "reset-password"].includes(page);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const result = await api<{ id: string }>(
        page === "invite" ? "orgs/accept" : page,
        data,
      );
      if (page === "login") location.assign("/dashboard");
      else if (page === "invite") location.assign("/projects?org=" + result.id);
      else if (link)
        location.replace(
          "/login?" + (page === "verify-email" ? "verified" : "reset"),
        );
      else setSent(true);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401 && page === "invite"
          ? "Sign in with your invited email, then reopen the invitation link."
          : (err as Error).message,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <div className="wrap bar">
        <Logo />
        <Theme />
      </div>
      <section className="panel">
        {sent ? (
          <>
            <MailCheck size={38} />
            <h1>Check your inbox</h1>
            <p>
              If eligible, your email will receive a{" "}
              {page === "forgot-password" ? "password reset" : "verification"}{" "}
              link. Open the latest message in{" "}
              <a href="http://127.0.0.1:8025" target="_blank" rel="noreferrer">
                Mailpit
              </a>{" "}
              on Docker Lite or <code>.local/mail</code> in the native Windows
              profile.
            </p>
            <a className="btn black" href="/login">
              Back to sign in
            </a>
          </>
        ) : (
          <>
            <div className="eyebrow">PulseOps / Account</div>
            <h1>{titles[page]}</h1>
            {verified && (
              <p role="status">You’re all set. Sign in to continue.</p>
            )}
            <form onSubmit={submit}>
              {link ? (
                <label>
                  One-time code
                  <input
                    required
                    name="token"
                    type="password"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    autoComplete="off"
                    placeholder="Use the link in your email"
                  />
                </label>
              ) : (
                <label>
                  Email
                  <input
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                  />
                </label>
              )}
              {["register", "login", "verify-email", "reset-password"].includes(
                page,
              ) && (
                <label>
                  {page === "reset-password"
                    ? "New password"
                    : page === "verify-email"
                      ? "Confirm your registration password"
                      : "Password"}
                  <input
                    name="password"
                    type="password"
                    minLength={12}
                    maxLength={128}
                    required
                    autoComplete={
                      page === "login" ? "current-password" : "new-password"
                    }
                    placeholder="At least 12 characters"
                  />
                </label>
              )}
              {page === "login" && (
                <div className="flex flex-wrap justify-between gap-2">
                  <a href="/forgot-password">Forgot password?</a>
                  <a href="/resend-verification">Resend verification</a>
                </div>
              )}
              {error && <p role="alert">{error}</p>}
              <button className="btn primary" disabled={busy}>
                {busy
                  ? "Working…"
                  : page === "forgot-password"
                    ? "Send reset link"
                    : titles[page]}
                <ArrowRight size={17} />
              </button>
            </form>
            <p>
              {page === "login" ? (
                <>
                  New to PulseOps? <a href="/register">Create account</a>
                </>
              ) : (
                <a href="/login">Back to sign in</a>
              )}
            </p>
          </>
        )}
      </section>
    </main>
  );
}
