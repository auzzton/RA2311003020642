// server-side only — same logic as logging_middleware, lives here
// because Turbopack can't resolve modules outside the project root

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

type Level = "debug" | "info" | "warn" | "error" | "fatal";
type Package =
  | "api" | "component" | "hook" | "page"
  | "state" | "style" | "auth" | "config"
  | "middleware" | "utils";

export async function Log(level: Level, pkg: Package, message: string) {
  const t = await getToken();
  const res = await axios.post(
    `${BASE}/logs`,
    { stack: "frontend", level, package: pkg, message },
    { headers: { Authorization: `Bearer ${t}` } }
  );
  return res.data;
}
