// frontend logging — goes through the API route so credentials stay server-side

type Level = "debug" | "info" | "warn" | "error" | "fatal";
type Package =
  | "api" | "component" | "hook" | "page"
  | "state" | "style" | "auth" | "config"
  | "middleware" | "utils";

export async function log(level: Level, pkg: Package, message: string) {
  try {
    await fetch("/api/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ level, package: pkg, message }),
    });
  } catch {
    // logging should never crash the app
  }
}
