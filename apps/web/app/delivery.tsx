"use client";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { api } from "./shared";
type Job = {
  id: string;
  environment: string;
  stage: string;
  state: string;
  attempt: number;
  created: string;
  history: { state: string; created: string; note: string }[];
};
function active(job: Job) {
  return !["FAILED", "CANCELLED"].includes(job.state);
}
export function Delivery({
  path,
  envs,
  edit,
  standard,
}: {
  path: string;
  envs: { id: string; name: string }[];
  edit: boolean;
  standard: boolean;
}) {
  const jobs = useQuery({
    queryKey: ["deployments", path],
    queryFn: () => api<Job[]>(path),
    refetchInterval: 5000,
  });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const keys = useRef(new Map<string, string>());
  async function submit(
    environment: string,
    previous?: string,
    cancel?: string,
  ) {
    setBusy(true);
    setError("");
    const id = environment + (previous || "");
    const request = keys.current.get(id) ?? crypto.randomUUID();
    keys.current.set(id, request);
    try {
      if (cancel) await api(path + "/" + cancel + "/cancel", {});
      else await api(path, { environment, request, previous });
      keys.current.delete(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      await jobs.refetch();
      setBusy(false);
    }
  }
  return (
    <section className="delivery">
      <h3>DeployShield · CampusFlow</h3>
      <p>
        {standard
          ? "Queue a local template check. Requests expire after 30 minutes. The operator approves GitOps releases separately."
          : "Start Standard with pnpm standard:up and open port 3300 to queue template checks."}
      </p>
      <p>
        <a href="/docs#delivery">Deployment guide</a> ·{" "}
        <a href="http://127.0.0.1:3210">Kubernetes app</a> ·{" "}
        <a href="http://127.0.0.1:3310/d/campusflow/campusflow-order-operations">
          Order metrics
        </a>
      </p>
      {(jobs.error || error) && (
        <p role="alert">{error || "Request history unavailable."}</p>
      )}
      {edit &&
        standard &&
        jobs.data &&
        envs.map((env) => (
          <button
            key={env.id}
            className="btn small"
            disabled={
              busy ||
              jobs.data.some((j) => j.environment === env.id && active(j))
            }
            onClick={() => submit(env.id)}
          >
            Queue {env.name}
          </button>
        ))}
      {jobs.data?.map((j) => (
        <details key={j.id}>
          <summary>
            {j.stage} · {j.state.toLowerCase().replaceAll("_", " ")} ·{" "}
            {new Date(j.created).toLocaleString()}
          </summary>
          <p>
            Request {j.id} · Attempt {j.attempt}
          </p>
          {j.history.map((h, i) => (
            <p key={i}>
              {new Date(h.created).toLocaleTimeString()} · {h.note}
            </p>
          ))}
          {edit && active(j) && (
            <button
              disabled={busy}
              className="btn small"
              onClick={() => submit(j.environment, undefined, j.id)}
            >
              Cancel request
            </button>
          )}
          {edit && standard && j.state === "FAILED" && (
            <button
              disabled={busy}
              className="btn small"
              onClick={() => submit(j.environment, j.id)}
            >
              Retry check
            </button>
          )}
        </details>
      ))}
    </section>
  );
}
