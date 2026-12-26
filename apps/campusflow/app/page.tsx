"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import { io } from "socket.io-client";
import {
  ChefHat,
  ChevronDown,
  MapPin,
  LogOut,
  Plus,
  Minus,
  Search,
  ShoppingBag,
  ArrowRight,
  UserRound,
  X,
  Utensils,
  ReceiptText,
  Pencil,
  Store,
} from "lucide-react";
import { Dish } from "./dish";
import { Forms, type Form } from "./forms";
import { Orders } from "./orders";
import {
  api,
  categories,
  money,
  finished,
  type Item,
  type Canteen,
  type Order,
  type Account,
  type Line,
  type Stats,
} from "./model";
const art = ["bowl", "sandwich", "lassi", "dosa", "samosa", "coffee", "house"];
function Stepper({
  item,
  count,
  set,
}: {
  item: Item;
  count: number;
  set: (item: Item, n: number) => void;
}) {
  return count ? (
    <div className="step">
      <button
        aria-label={"Remove one " + item.name}
        onClick={() => set(item, count - 1)}
      >
        <Minus size={15} />
      </button>
      {count}
      <button
        disabled={!item.available || count === 20}
        aria-label={"Add one " + item.name}
        onClick={() => set(item, count + 1)}
      >
        <Plus size={15} />
      </button>
    </div>
  ) : (
    <button
      className="add"
      aria-label={"Add " + item.name}
      disabled={!item.available}
      onClick={() => set(item, 1)}
    >
      {item.available ? (
        <>
          <Plus size={15} />
          Add
        </>
      ) : (
        "Sold out"
      )}
    </button>
  );
}
export default function Page() {
  const [user, setUser] = useState<Account>({ id: null }),
    [shops, setShops] = useState<Canteen[]>([]),
    [selected, select] = useState("");
  const [queue, setQueue] = useState<Order[]>([]),
    [stats, setStats] = useState<Stats>(),
    [live, setLive] = useState(false),
    [offline, setOffline] = useState(false);
  const [bag, setBag] = useState<Line[]>([]),
    [orders, showOrders] = useState(false),
    [filter, choose] = useState("All"),
    [query, search] = useState("");
  const [form, setForm] = useState<Form>(),
    [edit, setEdit] = useState<Item>(),
    [error, warn] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, notify] = useState("");
  const code = useRef(""),
    key = useRef(""),
    seq = useRef(0),
    lock = useRef(false),
    session = useRef<string | null>(null);
  const staff = !!user.staffOf;
  const shop =
    shops.find((s) => s.id === (user.staffOf || selected)) || shops[0];
  const refresh = useCallback(async () => {
    const generation = ++seq.current;
    try {
      const [me, menus] = await Promise.all([
        api<Account>("me"),
        api<Canteen[]>("canteens"),
      ]);
      const [tickets, day] = await Promise.all([
        me.id ? api<Order[]>("orders") : [],
        me.staffOf ? api<Stats>("stats") : undefined,
      ]);
      if (generation !== seq.current) return;
      if (session.current !== me.id) {
        if (session.current || me.staffOf) {
          setBag([]);
          key.current = "";
          select("");
        }
        session.current = me.id;
        showOrders(!!me.staffOf);
      }
      setUser(me);
      setShops(menus);
      setQueue(tickets);
      setStats(day);
      setOffline(false);
    } catch {
      if (generation === seq.current) setOffline(true);
    }
  }, []);
  useEffect(() => {
    const verify = () => {
      if (location.hash.startsWith("#verify=")) {
        code.current = location.hash.slice(8);
        history.replaceState(null, "", location.pathname);
        setForm("verify");
      }
    };
    verify();
    window.addEventListener("hashchange", verify);
    void refresh();
    const timer = setInterval(refresh, 10000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("hashchange", verify);
    };
  }, [refresh]);
  useEffect(() => {
    if (!user.id) return;
    const socket = io({ transports: ["websocket"] });
    socket
      .on("connect", () => {
        setLive(true);
        void refresh();
      })
      .on("disconnect", () => setLive(false))
      .on("order.status_changed", refresh)
      .on("menu.changed", refresh);
    return () => {
      socket.disconnect();
      setLive(false);
    };
  }, [user.id, refresh]);
  function open(mode?: Form) {
    warn("");
    notify("");
    setForm(mode);
  }
  async function act(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    warn("");
    notify("");
    try {
      await fn();
    } catch (e) {
      warn(e instanceof Error ? e.message : "Try again.");
    } finally {
      await refresh();
      setBusy(false);
      lock.current = false;
    }
  }
  function send(data: FormData) {
    void act(async () => {
      const fields = Object.fromEntries(data);
      if (form === "verify") {
        await api("verify", { ...fields, code: code.current });
        open("login");
        notify("Email verified. Sign in to start ordering.");
      } else if (form === "register") {
        await api("register", fields);
        open("inbox");
      } else if (form === "login") {
        await api("login", fields);
        open();
      } else {
        await api(
          edit ? "menu/" + edit.id : "menu",
          {
            ...fields,
            available: data.has("available"),
            price: Math.round(Number(fields.price) * 100),
          },
          edit ? "PATCH" : "POST",
        );
        open();
      }
    });
  }
  const menu = shop?.items ?? [];
  const dishes = menu
    .filter(
      (i) =>
        (filter === "All" || filter === i.category) &&
        (i.name + " " + i.description)
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => art.indexOf(a.art) - art.indexOf(b.art));
  const count = bag.reduce((n, i) => n + i.quantity, 0),
    total = bag.reduce((n, i) => n + i.price * i.quantity, 0);
  const stale = bag.some(
    (line) =>
      !menu.some(
        (i) =>
          i.id === line.id &&
          i.available &&
          i.price === line.price &&
          i.name === line.name,
      ),
  );
  function update(item: Item, quantity: number) {
    if (lock.current) return;
    if (
      quantity &&
      !bag.some((line) => line.id === item.id) &&
      bag.length >= 25
    ) {
      warn("Choose up to 25 different dishes.");
      return;
    }
    key.current = "";
    warn("");
    setBag((old) =>
      !quantity
        ? old.filter((i) => i.id !== item.id)
        : old.some((i) => i.id === item.id)
          ? old.map((i) => (i.id === item.id ? { ...i, quantity } : i))
          : [...old, { ...item, quantity }],
    );
  }
  function checkout() {
    if (!user.id) {
      open("login");
      return;
    }
    if (!shop || stale || !count) return;
    void act(async () => {
      key.current ||= crypto.randomUUID();
      await api("orders", {
        requestId: key.current,
        canteenId: shop.id,
        items: bag.map((i) => ({
          id: i.id,
          quantity: i.quantity,
          expectedPrice: i.price,
        })),
      });
      key.current = "";
      setBag([]);
      showOrders(true);
      window.scrollTo(0, 0);
    });
  }
  const active = queue.filter((i) => !finished(i)).length;
  return (
    <>
      <header>
        <div className="wrap top">
          <button className="brand" onClick={() => showOrders(false)}>
            <span>
              <ChefHat size={25} />
            </span>
            CampusFlow
          </button>
          <nav>
            <button aria-pressed={!orders} onClick={() => showOrders(false)}>
              <Utensils size={16} />
              {staff ? "Manage menu" : "Menu"}
            </button>
            <button
              aria-pressed={orders}
              onClick={() => (user.id ? showOrders(true) : open("login"))}
            >
              <ReceiptText size={17} />
              {staff ? "Queue" : "My orders"}
              {active > 0 && <b>{active}</b>}
            </button>
          </nav>
          {user.id ? (
            <div className="account">
              <span title={user.email}>{staff ? "Staff" : user.email}</span>
              <button
                aria-label="Sign out"
                disabled={busy}
                title="Sign out"
                onClick={() =>
                  act(async () => {
                    await api("logout", {});
                    open();
                  })
                }
              >
                <LogOut size={19} />
              </button>
            </div>
          ) : (
            <button className="primary" onClick={() => open("login")}>
              <UserRound size={16} />
              Sign in
            </button>
          )}
        </div>
      </header>
      <main className="wrap">
        {offline && (
          <p role="alert">
            Connection lost. Retrying automatically.{" "}
            <button onClick={refresh}>Retry now</button>
          </p>
        )}
        {!form && error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <div className="heading">
          <div>
            <h1>
              {orders && !staff ? "My orders" : shop?.name || "Campus dining"}
            </h1>
            {shop && (!orders || staff) && (
              <p>
                <MapPin size={16} />
                {shop.location}
              </p>
            )}
          </div>
          {orders ? (
            <div className="sync" role="status">
              {offline
                ? "Offline"
                : live
                  ? "Live updates"
                  : "Checking every 10s"}
            </div>
          ) : staff ? (
            <button
              className="primary"
              onClick={() => {
                setEdit(undefined);
                open("add");
              }}
            >
              <Plus size={16} />
              Add dish
            </button>
          ) : (
            <label className="select">
              <Store size={18} />
              Switch canteen
              <ChevronDown size={16} />
              <select
                aria-label="Switch canteen"
                disabled={busy}
                value={shop?.id ?? ""}
                onChange={(e) => {
                  if (
                    bag.length &&
                    !confirm("Switch canteen and empty your bag?")
                  )
                    return;
                  select(e.target.value);
                  setBag([]);
                  key.current = "";
                  choose("All");
                  search("");
                  warn("");
                }}
              >
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {orders ? (
          <Orders
            orders={queue}
            stats={stats}
            staff={staff}
            busy={busy}
            change={(id, status) =>
              act(async () => {
                await api("orders/" + id, { status }, "PATCH");
              })
            }
          />
        ) : (
          <div className={staff ? "" : "layout"}>
            <section>
              <div className="tools">
                <div className="chips">
                  {["All", ...categories].map((c) => (
                    <button
                      key={c}
                      aria-pressed={filter === c}
                      onClick={() => choose(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                <label className="search">
                  <Search size={18} />
                  <input
                    aria-label="Search menu"
                    placeholder="Search menu"
                    type="search"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
              </div>
              <div className="grid">
                {dishes.map((item) => (
                  <article className="card food" key={item.id}>
                    <Dish kind={item.art} />
                    <div className="copy">
                      <h2>{item.name}</h2>
                      <p>{item.description}</p>
                      <div className="row">
                        <strong>{money(item.price)}</strong>
                        {staff ? (
                          <>
                            <button
                              aria-label={"Edit " + item.name}
                              onClick={() => {
                                setEdit(item);
                                open("edit");
                              }}
                            >
                              <Pencil size={17} />
                            </button>
                            <button
                              disabled={busy}
                              className="add"
                              onClick={() =>
                                act(async () => {
                                  await api(
                                    "menu/" + item.id,
                                    { available: !item.available },
                                    "PATCH",
                                  );
                                })
                              }
                            >
                              {item.available
                                ? "Mark sold out"
                                : "Make available"}
                            </button>
                          </>
                        ) : (
                          <Stepper
                            item={item}
                            count={
                              bag.find((i) => i.id === item.id)?.quantity || 0
                            }
                            set={update}
                          />
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              {!dishes.length && (
                <p className="blank card">
                  {shop ? "No dishes match your selection." : "Loading menu…"}
                </p>
              )}
            </section>
            {!staff && (
              <aside className="card" id="bag">
                <h2>
                  <ShoppingBag size={21} />
                  Your bag <b>{count}</b>
                </h2>
                {!count ? (
                  <div className="empty">
                    <svg
                      viewBox="0 0 132 114"
                      width="130"
                      aria-hidden="true"
                      fill="none"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      stroke="#275648"
                    >
                      <ellipse
                        cx="66"
                        cy="101"
                        rx="52"
                        ry="6"
                        fill="#ebece1"
                        stroke="none"
                      />
                      <g transform="rotate(-7 65 60)">
                        <path d="M40 39h55l7 59H31Z" fill="#f6c795" />
                        <path d="M34 39h53l4 59H29Z" fill="#ffe2b9" />
                        <path d="M47 48V33a13 13 0 0 1 26 0v15M48 66v3m23-3v3m-18 6q7 8 14 0" />
                        <path d="m91 98 5-8 6 8" />
                      </g>
                      <path
                        d="m21 25 6 6m-11 9 6 1m82-28 2 7 7 2-7 2-2 7-2-7-7-2 7-2Z"
                        stroke="#dc773e"
                      />
                    </svg>
                    <h3>Your bag is empty</h3>
                    <p>Add a dish from the menu to get started.</p>
                  </div>
                ) : (
                  bag.map((i) => (
                    <div className="line" key={i.id}>
                      <div className="row">
                        <b>{i.name}</b>
                        <button
                          aria-label={"Remove " + i.name}
                          onClick={() => update(i, 0)}
                        >
                          <X size={16} />
                        </button>
                      </div>
                      <div className="row">
                        <Stepper item={i} count={i.quantity} set={update} />
                        {money(i.price * i.quantity)}
                      </div>
                    </div>
                  ))
                )}
                {stale && (
                  <p role="alert">
                    Menu changed. Remove affected dishes and check the new
                    prices before ordering.
                  </p>
                )}
                <div className="row total">
                  <b>Total</b>
                  <strong>{money(total)}</strong>
                </div>
                <button
                  className="primary pay"
                  disabled={busy || !count || stale || offline}
                  onClick={checkout}
                >
                  {!count || user.id ? "Place order" : "Sign in to order"}
                  <ArrowRight size={18} />
                </button>
                <small>Pay at pickup</small>
              </aside>
            )}
            {!staff && count > 0 && (
              <a className="mobile primary" href="#bag">
                <ShoppingBag size={18} />
                View bag ({count}) · {money(total)}
              </a>
            )}
          </div>
        )}
      </main>
      {form && (
        <Forms
          key={form}
          mode={form}
          edit={edit}
          open={open}
          send={send}
          error={error}
          busy={busy}
        />
      )}
    </>
  );
}
