"use client";
import { useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  RefreshCw,
  Activity,
  Layers3,
  Box,
  Play,
} from "lucide-react";
import { Header, Footer, useHealth, Status } from "./shared";
import { Terrain } from "./terrain";
const modules = [
  {
    name: "CampusFlow",
    type: "Managed application",
    text: "A campus ordering and pickup queue for students and canteen staff.",
    detail: "Local workload • Separate database",
    icon: Box,
    link: "/docs#campus",
  },
  {
    name: "DeployShield",
    type: "Delivery",
    text: "Build, verify and promote releases with an approval trail.",
    detail: "Local validation • RabbitMQ",
    icon: Layers3,
    link: "/docs#delivery",
  },
  {
    name: "PulseOps",
    type: "Control plane",
    text: "Manage projects and access. Check the API and its database in real time.",
    detail: "Available • Next.js, NestJS and PostgreSQL",
    icon: Activity,
    link: "/demo",
  },
];
export function Landing() {
  const [selected, select] = useState(2);
  const item = modules[selected];
  return (
    <>
      <Header />
      <main>
        <section className="hero">
          <h1>
            Ship with confidence.
            <br />
            Recover with clarity<span>.</span>
          </h1>
          <p>
            Deploy applications, observe infrastructure and investigate
            incidents from one developer workspace.
          </p>
          <div className="ctas">
            <a href="/register" className="btn primary">
              Create workspace <ArrowRight size={18} />
            </a>
            <a className="btn" href="/demo">
              <Play size={15} fill="currentColor" /> Explore live demo
            </a>
          </div>
        </section>
        <Terrain />
        <section id="platform" className="wrap index">
          <div className="eyebrow">01 / Platform</div>
          <h2>Project index</h2>
          <div className="moduleGrid">
            <div>
              {modules.map((m, i) => (
                <button
                  className={"module " + (i === selected ? "selected" : "")}
                  key={m.name}
                  onFocus={() => select(i)}
                  onMouseEnter={() => select(i)}
                  onClick={() => select(i)}
                  aria-pressed={i === selected}
                >
                  <small>0{i + 1}</small>
                  <strong>{m.name}</strong>
                  <span>{m.type}</span>
                  <ArrowUpRight size={18} />
                </button>
              ))}
            </div>
            <article key={item.name} className="preview">
              <item.icon size={30} />
              <h3>{item.name}</h3>
              <p>{item.text}</p>
              <small>{item.detail}</small>
              <a href={item.link}>
                {selected === 2 ? "View live diagnostics" : "Read the guide"}{" "}
                <ArrowRight size={16} />
              </a>
            </article>
          </div>
        </section>
        <div className="wrap split">
          <section id="deployments">
            <div className="eyebrow">02 / Deployments</div>
            <h2>From project to release</h2>
            <p>
              Create a project and choose an environment today. Builds,
              deployment approvals and rollback are planned for DeployShield.
            </p>
            <a href="/docs#delivery">
              Delivery roadmap <ArrowRight />
            </a>
          </section>
          <section id="observability">
            <div className="eyebrow">03 / Observability</div>
            <h2>Inspect the runtime</h2>
            <p>
              Check the control API and PostgreSQL directly. If a check fails,
              compare liveness and readiness to isolate connection problems.
            </p>
            <a href="/status">
              System status <ArrowRight />
            </a>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
export function Diagnostics({ demo = false }: { demo?: boolean }) {
  const { result, refresh } = useHealth();
  return (
    <>
      <Header />
      <main className="wrap content">
        <div className="eyebrow">
          {demo ? "Live demo" : "System status"} / Local runtime
        </div>
        <h1>Infrastructure</h1>
        <div className="bar">
          <Status result={result} />
          <button className="btn small" onClick={refresh}>
            <RefreshCw size={15} /> Check now
          </button>
        </div>
        {result ? (
          <>
            {[
              ["Control API", "Round trip", result.roundTrip + " ms"],
              [
                "PostgreSQL",
                "Query time",
                result.databaseMs.toFixed(2) + " ms",
              ],
              [
                "API process",
                "Resident memory",
                (result.memory / 1048576).toFixed(1) + " MB",
              ],
              ["API process", "Uptime", result.uptime + " s"],
              [
                "Session store",
                "Runtime profile",
                result.profile === "windows" ? "PostgreSQL" : "Redis",
              ],
            ].map(([label, key, value]) => (
              <div key={key} className="row">
                <strong>{label}</strong>
                <span>{key}</span>
                <code>{value}</code>
              </div>
            ))}
            <p>
              Measured at {new Date(result.checkedAt).toLocaleTimeString()}.
              Checks repeat every 15 seconds. Round trip includes the web proxy
              and database query.
            </p>
          </>
        ) : (
          <p>
            {result === null
              ? "Readiness failed. Check the API and database, then retry."
              : "Checking dependencies…"}
          </p>
        )}
        <a href="/docs#checks">
          How to investigate a failed check <ArrowRight size={16} />
        </a>
      </main>
      <Footer />
    </>
  );
}
export function Docs() {
  return (
    <>
      <Header />
      <main className="wrap content prose">
        <div className="eyebrow">Documentation / Local development</div>
        <h1>Using PulseOps</h1>
        <h2>Create a workspace</h2>
        <p>
          <a href="/register">Register</a> with a development email and a unique
          password. On native Windows, open the latest message addressed to you
          under <code>pulseops/.local/mail</code>. With Docker Lite, open{" "}
          <a href="http://127.0.0.1:8025">Mailpit</a>. Follow the link within an
          hour, confirm the same password and sign in.
        </p>
        <p>
          Create an organization to become its owner. Create a project and
          choose an environment. This saves configuration only. Invite
          colleagues from Team. To accept, sign in using the invited address and
          open the invitation link.
        </p>
        <h2 id="checks">Investigate a failed check</h2>
        <p>
          Open <a href="/health/live">API liveness</a>. If it responds but{" "}
          <a href="/health/ready">readiness</a> fails, check PostgreSQL and, for
          Lite, Redis. Run <code>pnpm run doctor</code> from the project folder
          to check tools and ports. Start the local stack with{" "}
          <code>pnpm dev</code> and retry on the{" "}
          <a href="/status">status page</a>.
        </p>
        <h2>Architecture</h2>
        <p>
          The Next.js frontend calls a NestJS API. PostgreSQL stores identity,
          organization membership, projects and audit events. Operations check
          membership and role before accessing organization data.
        </p>
        <h2 id="campus">CampusFlow</h2>
        <p>
          Run <code>pnpm campus:container</code> and{" "}
          <a href="http://127.0.0.1:3200">open CampusFlow</a>. Create a student
          account, verify it in{" "}
          <a href="http://127.0.0.1:8026">Campus Mailpit</a>, and order from a
          canteen. Staff can open the queue in another browser profile.
          CampusFlow has its own logins and database. Pay at pickup.
        </p>
        <h2 id="delivery">Deployment checks</h2>
        <p>
          Run <code>pnpm standard:up</code> and open a project at{" "}
          <a href="http://127.0.0.1:3300/projects">PulseOps Standard</a>. Queue
          a CampusFlow template check and inspect its history. A worker
          validates the target through RabbitMQ. The queue stops at approval.
          The local operator approves a specific manifest in the terminal for
          Argo CD to reconcile.
        </p>
        <p>
          With the local cluster running, open{" "}
          <a href="http://127.0.0.1:3210">CampusFlow on Kubernetes</a> and
          verify student registration in{" "}
          <a href="http://127.0.0.1:8036">cluster Mailpit</a>. Run{" "}
          <code>pnpm dashboard</code> to view{" "}
          <a href="http://127.0.0.1:3310/d/campusflow/campusflow-order-operations">
            order metrics
          </a>
          .
        </p>
      </main>
      <Footer />
    </>
  );
}
