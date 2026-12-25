"use client";
import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  Layers3,
  Users,
  ScrollText,
  Settings,
  Search,
  Plus,
  ArrowRight,
  LogOut,
  Activity,
  X,
  Menu,
  LayoutDashboard,
} from "lucide-react";
import { api, Logo, Status, Theme, useHealth, ApiError } from "./shared";
type Org = { id: string; name: string; role: string };
type Project = {
  id: string;
  name: string;
  description: string;
  environments: { name: string }[];
};
type Me = { email: string; orgs: Org[] };
type Event = { id: string; subject: string; action: string; createdAt: string };
type Session = { id: string; current: boolean; lastSeen: string };
const nav = [
  ["dashboard", "Overview", LayoutDashboard],
  ["projects", "Projects", Layers3],
  ["team", "Team", Users],
  ["audit", "Audit log", ScrollText],
  ["settings", "Sessions", Settings],
] as const;
export function Workspace({ page }: { page: string }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, refetchOnWindowFocus: true },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <Board page={page} />
    </QueryClientProvider>
  );
}
function Board({ page }: { page: string }) {
  const [orgId, setOrg] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [search, filter] = useState(""),
    [menu, toggle] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { result } = useHealth();
  useEffect(() => {
    const id =
      new URLSearchParams(location.search).get("org") ||
      localStorage.getItem("organization") ||
      "";
    setOrg(id);
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        dialog.current?.showModal();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("me") });
  const org = me.data?.orgs.find((o) => o.id === orgId) || me.data?.orgs[0];
  const admin = org?.role === "OWNER" || org?.role === "ADMIN";
  const canEdit = admin || org?.role === "DEVELOPER";
  const prefix = "orgs/" + org?.id + "/";
  const projects = useQuery({
    queryKey: ["projects", org?.id],
    enabled: !!org,
    queryFn: () => api<Project[]>(prefix + "projects"),
    refetchInterval: 15000,
  });
  const team = useQuery({
    queryKey: ["team", org?.id],
    enabled: !!org && page === "team",
    queryFn: () => api<{ email: string; role: string }[]>(prefix + "team"),
  });
  const audit = useQuery({
    queryKey: ["audit", org?.id],
    enabled: !!org && page === "audit" && admin,
    queryFn: () => api<Event[]>(prefix + "audit"),
  });
  const sessions = useQuery({
    queryKey: ["sessions"],
    enabled: page === "settings",
    queryFn: () => api<Session[]>("sessions"),
  });
  const issue =
    me.error || projects.error || team.error || audit.error || sessions.error;
  useEffect(() => {
    if (issue instanceof ApiError && issue.status === 401)
      location.replace("/login");
  }, [issue]);
  useEffect(() => {
    if (org) localStorage.setItem("organization", org.id);
  }, [org]);
  async function save(path: string, body: object, go: string, method = "POST") {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const data = await api<{ id: string }>(path, body, method);
      if (go === "invite")
        setNotice("Invitation sent. The link expires in 24 hours.");
      else if (go === "refresh") await sessions.refetch();
      else if (go === "add-environment") {
        await projects.refetch();
        setNotice("Environment added.");
      }
      else location.assign(go.replace(":id", data.id));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function form(path: string, go: string, method = "POST") {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      void save(
        path,
        Object.fromEntries(new FormData(e.currentTarget)),
        go,
        method,
      );
    };
  }
  const list = projects.data || [];
  const current = list.find((p) => "projects/" + p.id === page);
  const available = ["Development", "Staging", "Production"].filter(
    (name) => !current?.environments.some((e) => e.name === name),
  );
  const creating = page === "projects/new";
  const onboarding = page === "onboarding" || (!org && page !== "settings");
  const title = onboarding
    ? "Create an organization"
    : creating
      ? "New project"
      : current?.name || nav.find(([id]) => id === page)?.[1] || "Project";
  const links = nav.filter(([id]) => id !== "audit" || admin);
  if (me.isPending)
    return <main className="wrap content">Loading workspace…</main>;
  if (me.error)
    return (
      <main className="wrap content">
        <p role="alert">{me.error.message}</p>
        <a className="btn" href="/login">
          Sign in
        </a>
        <button className="btn" onClick={() => me.refetch()}>
          Retry
        </button>
      </main>
    );
  return (
    <main className="board">
      <aside className={menu ? "shown" : ""}>
        <Logo />
        <button
          className="icon mobile"
          aria-label="Close menu"
          onClick={() => toggle(false)}
        >
          <X />
        </button>
        {org && (
          <select
            aria-label="Organization"
            value={org.id}
            onChange={(e) =>
              location.assign(
                e.target.value === "new"
                  ? "/onboarding"
                  : "/dashboard?org=" + e.target.value,
              )
            }
          >
            {me.data.orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
            <option value="new">+ New organization</option>
          </select>
        )}
        <button className="find" onClick={() => dialog.current?.showModal()}>
          <Search /> Search <code>Ctrl K</code>
        </button>
        {links.map(([path, text, Icon]) => (
          <a
            key={path}
            href={"/" + path}
            aria-current={page === path ? "page" : undefined}
          >
            <Icon />
            {text}
          </a>
        ))}
        <a href="/status">
          <Activity />
          Infrastructure
        </a>
        <div className="bottom">
          <small>{me.data.email}</small>
          <button onClick={() => save("logout", {}, "/login")}>
            <LogOut />
            Sign out
          </button>
        </div>
      </aside>
      <section className="desk">
        <div className="bar">
          <button
            className="mobile icon"
            aria-label="Open menu"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <Status result={result} />
          <Theme />
        </div>
        <div className="eyebrow">
          {org?.name || "Workspace"} / {org?.role || "Onboarding"}
        </div>
        <div className="bar">
          <h1>{title}</h1>
          {!onboarding &&
            canEdit &&
            ["projects", "dashboard"].includes(page) && (
              <a className="btn primary small" href="/projects/new">
                <Plus size={16} /> New project
              </a>
            )}
        </div>
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {issue ? (
          <p role="alert">
            {issue.message}{" "}
            <button onClick={() => location.reload()}>Retry</button>
          </p>
        ) : onboarding ? (
          <form onSubmit={form("orgs", "/dashboard?org=:id")}>
            <p>
              Choose a name for the team that will own your projects. You’ll be
              the first owner.
            </p>
            <label>
              Organization name
              <input
                required
                name="name"
                minLength={2}
                maxLength={60}
                placeholder="Engineering"
              />
            </label>
            <button className="btn black" disabled={busy}>
              Create organization <ArrowRight />
            </button>
          </form>
        ) : page === "settings" ? (
          <>
            {sessions.data?.map((s) => (
              <div key={s.id} className="row">
                <b>{s.current ? "This session" : "Other session"}</b>
                <span>{new Date(s.lastSeen).toLocaleString()}</span>
                {!s.current && (
                  <button
                    className="btn small"
                    disabled={busy}
                    onClick={() =>
                      save("sessions/" + s.id, {}, "refresh", "DELETE")
                    }
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
            <button
              className="btn black"
              disabled={busy}
              onClick={() => save("logout", { all: true }, "/login")}
            >
              Sign out everywhere
            </button>
          </>
        ) : page === "team" ? (
          <>
            {team.data?.map((m) => (
              <div key={m.email} className="row">
                <strong>{m.email}</strong>
                <code>{m.role}</code>
              </div>
            ))}
            {admin && (
              <form onSubmit={form(prefix + "invite", "invite")}>
                <h3>Invite a member</h3>
                <label>
                  Email
                  <input required name="email" type="email" />
                </label>
                <label>
                  Role
                  <select name="role">
                    <option>VIEWER</option>
                    <option>DEVELOPER</option>
                    {org.role === "OWNER" && <option>ADMIN</option>}
                  </select>
                </label>
                <button className="btn black" disabled={busy}>
                  Send invitation
                </button>
              </form>
            )}
          </>
        ) : page === "audit" ? (
          admin ? (
            audit.data?.map((a) => (
              <div key={a.id} className="row">
                <code>{a.action}</code>
                <strong>{a.subject}</strong>
                <span>{new Date(a.createdAt).toLocaleString()}</span>
              </div>
            ))
          ) : (
            <p>Only owners and admins can read the audit log.</p>
          )
        ) : projects.isPending ? (
          <p>Loading projects…</p>
        ) : creating || current ? (
          <>
            {current && (
              <p>
                Environments ·{" "}
                {current.environments.map((e) => e.name).join(", ")}
              </p>
            )}
            {canEdit ? (
              <form
                onSubmit={form(
                  prefix + "projects" + (current ? "/" + current.id : ""),
                  "/projects",
                  current ? "PATCH" : "POST",
                )}
              >
                <label>
                  Project name
                  <input
                    required
                    name="name"
                    minLength={2}
                    maxLength={60}
                    defaultValue={current?.name}
                    placeholder="CampusFlow"
                  />
                </label>
                <label>
                  Description
                  <input
                    name="description"
                    maxLength={250}
                    defaultValue={current?.description}
                  />
                </label>
                {creating && (
                  <label>
                    Environment
                    <select name="environment">
                      <option>Development</option>
                      <option>Staging</option>
                      <option>Production</option>
                    </select>
                  </label>
                )}
                <p>
                  This saves the project configuration without starting a
                  deployment.
                </p>
                <button className="btn black" disabled={busy}>
                  {creating ? "Create project" : "Save changes"}
                </button>
                {current && admin && (
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          "Delete " + current.name + " and its environment?",
                        )
                      )
                        void save(
                          prefix + "projects/" + current.id,
                          {},
                          "/projects",
                          "DELETE",
                        );
                    }}
                  >
                    Delete project
                  </button>
                )}
              </form>
            ) : (
              <p>{current?.description || "Read-only access"}</p>
            )}
            {current && canEdit && available.length > 0 && (
              <form
                onSubmit={form(
                  prefix + "projects/" + current.id + "/environments",
                  "add-environment",
                )}
              >
                <label>
                  Another environment
                  <select name="name">
                    {available.map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <button disabled={busy} className="btn">
                  Add environment
                </button>
              </form>
            )}
          </>
        ) : page.startsWith("projects/") ? (
          <p>Project unavailable in this organization.</p>
        ) : (
          <>
            {page === "dashboard" && <h3>Projects ({list.length})</h3>}
            {list.length ? (
              list.map((p) => (
                <a className="row" href={"/projects/" + p.id} key={p.id}>
                  <strong>{p.name}</strong>
                  <span>{p.description}</span>
                  <code>{p.environments.map((e) => e.name).join(" · ")}</code>
                  <ArrowRight size={17} />
                </a>
              ))
            ) : (
              <p>
                {canEdit
                  ? "Create your first project to configure an environment."
                  : "No projects yet."}
              </p>
            )}
          </>
        )}
      </section>
      <dialog ref={dialog} aria-label="Search workspace">
        <div className="bar">
          <input
            placeholder="Find a page or project"
            aria-label="Search"
            value={search}
            onChange={(e) => filter(e.target.value)}
          />
          <button
            className="icon"
            aria-label="Close search"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        {[
          ...links.map(([id, title]) => ({ id, title })),
          ...list.map((p) => ({ id: "projects/" + p.id, title: p.name })),
        ]
          .filter((x) => x.title.toLowerCase().includes(search.toLowerCase()))
          .map((x) => (
            <a key={x.id} href={"/" + x.id}>
              {x.title}
            </a>
          ))}
      </dialog>
    </main>
  );
}
