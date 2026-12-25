"use client";
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./shared";
import { Mail, ShieldCheck, UserPlus } from "lucide-react";

type Entry = { email: string; role: string; id: string };
type Invite = { email: string; role: string; expiresAt: string };
export function Team({
  prefix,
  role,
  email,
}: {
  prefix: string;
  role: string;
  email: string;
}) {
  const owner = role === "OWNER",
    manager = owner || role === "ADMIN";
  const client = useQueryClient();
  const members = useQuery({
    queryKey: ["members", prefix],
    queryFn: () => api<Entry[]>(prefix + "team"),
    refetchInterval: 30000,
  });
  const pending = useQuery({
    queryKey: ["invitations", prefix],
    queryFn: () => api<Invite[]>(prefix + "invitations"),
    enabled: manager,
    refetchInterval: 30000,
  });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [reauth, confirmPassword] = useState(false);
  const levels = owner
    ? ["VIEWER", "DEVELOPER", "ADMIN"]
    : ["VIEWER", "DEVELOPER"];
  async function act(
    path: string,
    data: object,
    success: string,
    method = "POST",
    form?: HTMLFormElement,
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(path, data, method);
      if (path === "reauth") confirmPassword(false);
      form?.reset();
      setNotice(success);
      await client.invalidateQueries();
    } catch (err) {
      const message = (err as Error).message;
      if (message === "Confirm your password to continue.")
        confirmPassword(true);
      setError(message);
    } finally {
      setBusy(false);
    }
  }
  function submit(
    event: FormEvent<HTMLFormElement>,
    path: string,
    message: string,
  ) {
    event.preventDefault();
    void act(
      path,
      Object.fromEntries(new FormData(event.currentTarget)),
      message,
      "POST",
      event.currentTarget,
    );
  }
  if (members.isPending) return <p>Loading team…</p>;
  if (members.error || pending.error)
    return (
      <p role="alert">
        Team unavailable.{" "}
        <button onClick={() => client.invalidateQueries()}>Retry</button>
      </p>
    );
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {reauth && (
        <form
          onSubmit={(e) =>
            submit(e, "reauth", "Password confirmed. Please repeat the action.")
          }
        >
          <label>
            Current password
            <input
              name="password"
              required
              type="password"
              autoComplete="current-password"
            />
          </label>
          <button disabled={busy} className="btn black">
            <ShieldCheck />
            Confirm password
          </button>
        </form>
      )}
      <h3>Members ({members.data.length})</h3>
      {members.data.map((m) => {
        const editable = owner || (role === "ADMIN" && levels.includes(m.role));
        return (
          <div className="row member" key={m.id}>
            <strong>
              {m.email}
              {email === m.email ? " (you)" : ""}
            </strong>
            {editable ? (
              <select
                aria-label={"Role for " + m.email}
                value={m.role}
                disabled={busy}
                onChange={(e) => {
                  const next = e.target.value;
                  if (
                    confirm(
                      "Change " +
                        m.email +
                        " to " +
                        next +
                        "? This signs them out of every session.",
                    )
                  )
                    void act(
                      prefix + "team/" + m.id,
                      { role: next },
                      "Member role updated.",
                      "PATCH",
                    );
                }}
              >
                {[...levels, ...(owner ? ["OWNER"] : [])].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            ) : (
              <code>{m.role}</code>
            )}
            {editable && (
              <button
                disabled={busy}
                className="btn small"
                onClick={() => {
                  if (confirm("Remove " + m.email + " from the organization?"))
                    void act(
                      prefix + "team/" + m.id,
                      { role: "REMOVE" },
                      "Member removed.",
                      "PATCH",
                    );
                }}
              >
                Remove
              </button>
            )}
          </div>
        );
      })}
      {manager && (
        <>
          <form
            onSubmit={(e) =>
              submit(
                e,
                prefix + "invite",
                "Invitation sent. The link expires in 24 hours.",
              )
            }
          >
            <h3>Invite a member</h3>
            <label>
              Email
              <input
                type="email"
                name="email"
                required
                placeholder="teammate@example.com"
              />
            </label>
            <label>
              Role
              <select name="role">
                {levels.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <button className="btn black" disabled={busy}>
              <UserPlus size={18} />
              Send invitation
            </button>
          </form>
          <h3>Pending invitations</h3>
          {pending.isPending ? (
            <p>Checking invitations…</p>
          ) : !pending.data?.length ? (
            <p>No pending invitations.</p>
          ) : (
            pending.data.map((inv) => (
              <div className="row" key={inv.email}>
                <Mail size={17} />
                <strong>{inv.email}</strong>
                <code>{inv.role}</code>
                <span>Expires {new Date(inv.expiresAt).toLocaleString()}</span>
                {(owner || inv.role !== "ADMIN") && (
                  <button
                    className="btn small"
                    disabled={busy}
                    onClick={() =>
                      act(
                        prefix + "invitations",
                        { email: inv.email },
                        "Invitation revoked.",
                        "DELETE",
                      )
                    }
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))
          )}
        </>
      )}
    </>
  );
}
