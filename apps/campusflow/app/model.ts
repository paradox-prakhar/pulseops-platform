export type Account = {
  id: string | null;
  email?: string;
  staffOf?: string | null;
};
export type Item = {
  id: string;
  name: string;
  description: string;
  price: number;
  available: boolean;
  category: string;
  art: string;
};
export type Canteen = {
  id: string;
  name: string;
  location: string;
  items: Item[];
};
export type Line = Item & { quantity: number };
export type Order = {
  id: string;
  status: string;
  day: string;
  createdAt: string;
  ticket: number;
  total: number;
  canteen: { name: string };
  items: { itemId: string; quantity: number; name: string; price: number }[];
  history: { status: string; createdAt: string }[];
};
export type Stats = {
  queue: number;
  minute: number;
  failures: number;
  completed: number;
  wait: number | null;
  prep: number | null;
  day: string;
};
export const money = (price: number) =>
  "₹" + (price / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const categories = ["Meals", "Snacks", "Drinks"];
export const finished = (o: Order) =>
  ["COMPLETED", "CANCELLED"].includes(o.status);
export async function api<T>(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
): Promise<T> {
  const res = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json", "x-campus": "1" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.message || "Please try again.");
  return data;
}
