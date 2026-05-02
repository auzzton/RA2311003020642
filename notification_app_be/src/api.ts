import axios from "axios";

const BASE = "http://20.207.122.201/evaluation-service";

let token: string | null = null;
let tokenExpiry = 0;

async function getToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (token && now < tokenExpiry - 60) return token;

  const res = await axios.post(`${BASE}/auth`, {
    email: process.env.AFFORDMED_EMAIL,
    name: process.env.AFFORDMED_NAME,
    rollNo: process.env.AFFORDMED_ROLL_NO,
    accessCode: process.env.AFFORDMED_ACCESS_CODE,
    clientID: process.env.AFFORDMED_CLIENT_ID,
    clientSecret: process.env.AFFORDMED_CLIENT_SECRET,
  });

  token = res.data.access_token;
  tokenExpiry = res.data.expires_in;
  return token as string;
}

export type NotificationType = "Placement" | "Result" | "Event";

export type Notification = {
  ID: string;
  Type: NotificationType;
  Message: string;
  Timestamp: string;
};

export async function fetchNotifications(): Promise<Notification[]> {
  const t = await getToken();
  const res = await axios.get(`${BASE}/notifications`, {
    headers: { Authorization: `Bearer ${t}` },
  });
  return res.data.notifications;
}
