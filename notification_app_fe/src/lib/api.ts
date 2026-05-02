import type { Notification } from "@/types";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3002";

export async function getNotifications(): Promise<Notification[]> {
  const res = await fetch(`${BASE}/api/notifications`, { cache: "no-store" });
  const data = await res.json();
  return data.notifications ?? [];
}

export async function getPriorityNotifications(n = 10): Promise<Notification[]> {
  const res = await fetch(`${BASE}/api/notifications/priority?n=${n}`, {
    cache: "no-store",
  });
  const data = await res.json();
  return data.notifications ?? [];
}
