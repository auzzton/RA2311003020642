import express, { Request, Response } from "express";
import cors from "cors";
import * as dotenv from "dotenv";
import * as path from "path";
import { fetchNotifications } from "./api";
import { getTopN } from "./priority";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const { Log } = require("../../logging_middleware/dist/index");

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok" });
});

// all notifications from the test server
app.get("/api/notifications", async (_req: Request, res: Response) => {
  try {
    await Log("backend", "info", "route", "fetching all notifications");

    const notifications = await fetchNotifications();

    await Log(
      "backend",
      "info",
      "service",
      `fetched ${notifications.length} notifications`
    );

    res.json({ success: true, count: notifications.length, notifications });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "unknown error";
    await Log("backend", "error", "handler", `failed to fetch notifications: ${msg}`);
    res.status(500).json({ success: false, error: msg });
  }
});

// top-n priority inbox — n defaults to 10
app.get("/api/notifications/priority", async (req: Request, res: Response) => {
  try {
    const n = parseInt(req.query["n"] as string) || 10;

    await Log(
      "backend",
      "info",
      "route",
      `priority inbox requested, top ${n}`
    );

    const notifications = await fetchNotifications();
    const topN = getTopN(notifications, n);

    await Log(
      "backend",
      "info",
      "service",
      `returning top ${topN.length} from ${notifications.length} total`
    );

    res.json({
      success: true,
      requested: n,
      returned: topN.length,
      notifications: topN,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "unknown error";
    await Log("backend", "error", "handler", `priority inbox failed: ${msg}`);
    res.status(500).json({ success: false, error: msg });
  }
});

const PORT = process.env.PORT ?? 3002;
app.listen(PORT, () => {
  console.log(`notification backend up on http://localhost:${PORT}`);
});
