import { Clock3, ReceiptText } from "lucide-react";
import { money, finished, type Order, type Stats } from "./model";
const names: Record<string, string> = {
  PENDING: "Pending",
  ACCEPTED: "Accepted",
  PREPARING: "Preparing",
  READY: "Ready for pickup",
  COMPLETED: "Collected",
  CANCELLED: "Cancelled",
};
const next: Record<string, [string, string]> = {
  PENDING: ["Accept order", "ACCEPTED"],
  ACCEPTED: ["Start preparation", "PREPARING"],
  PREPARING: ["Mark ready", "READY"],
  READY: ["Confirm pickup", "COMPLETED"],
};
const time = (date: string) =>
  new Date(date).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
function seconds(value: number | null) {
  return value === null ? "—" : value + "s";
}
export function Orders({
  orders,
  stats,
  staff,
  change,
  busy,
}: {
  orders: Order[];
  stats?: Stats;
  staff: boolean;
  change: (id: string, status: string) => void;
  busy: boolean;
}) {
  return (
    <>
      {staff && stats && (
        <>
          <h2>Today · {stats.day} IST</h2>
          <section className="stats">
            {Object.entries({
              "In queue": stats.queue,
              "Last minute": stats.minute,
              Collected: stats.completed,
              "Failed checkouts": stats.failures,
              "Avg. preparation": seconds(stats.prep),
              "Avg. wait": seconds(stats.wait),
            }).map(([key, val]) => (
              <div className="card" key={key}>
                {key}
                <strong>{val}</strong>
              </div>
            ))}
          </section>
        </>
      )}
      {[false, true].map((done) => {
        const list = orders.filter((o) => finished(o) === done);
        if (staff && !done) list.reverse();
        return (
          <section key={String(done)}>
            <h2>
              {done ? "History" : staff ? "Active queue" : "Current orders"} ·{" "}
              {list.length}
            </h2>
            {!list.length ? (
              <div className="blank card">
                <ReceiptText />
                {done ? "No past tickets." : "No active orders."}
              </div>
            ) : (
              <div className="tickets">
                {list.map((o) => {
                  const step = next[o.status];
                  return (
                    <article key={o.id} className="card ticket">
                      <div className="row">
                        <strong>Ticket #{o.ticket}</strong>
                        <b className={"state " + o.status}>{names[o.status]}</b>
                      </div>
                      <p>
                        {o.canteen.name} · {o.day} · {time(o.createdAt)} IST
                      </p>
                      {o.items.map((i) => (
                        <div key={i.itemId} className="row">
                          <span>
                            {i.quantity} × {i.name}
                          </span>
                          <b>{money(i.price * i.quantity)}</b>
                        </div>
                      ))}
                      <div className="row total">
                        <b>{done ? "Total" : "Pay at pickup"}</b>
                        <strong>{money(o.total)}</strong>
                      </div>
                      <details>
                        <summary>
                          <Clock3 size={15} /> Ticket history
                        </summary>
                        {o.history.map((h) => (
                          <div key={h.status} className="row">
                            <span>{names[h.status]}</span>
                            {time(h.createdAt)}
                          </div>
                        ))}
                      </details>
                      <div className="actions">
                        {staff && step && (
                          <button
                            className="primary"
                            disabled={busy}
                            onClick={() => change(o.id, step[1])}
                          >
                            {step[0]}
                          </button>
                        )}
                        {(o.status === "PENDING" ||
                          (staff && o.status === "ACCEPTED")) && (
                          <button
                            className="cancel"
                            disabled={busy}
                            onClick={() => change(o.id, "CANCELLED")}
                          >
                            Cancel order
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}
