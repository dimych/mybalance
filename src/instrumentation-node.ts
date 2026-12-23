/**
 * Server start (Node.js runtime only):
 * - AUTH_ENABLED=1: refuse to start without the auth variables (fail closed, visible in Dokploy logs).
 * - RUN_MIGRATIONS=1 (set in the Docker image): apply pending Drizzle migrations before serving.
 */
export async function onServerStart() {
  if (process.env.AUTH_ENABLED === "1") {
    const { missingAuthEnv } = await import("./server/auth/settings");
    const missing = missingAuthEnv();
    if (missing.length) {
      console.error(`[startup] AUTH_ENABLED=1 but these variables are not set: ${missing.join(", ")}`);
      process.exit(1);
    }
  }

  if (process.env.RUN_MIGRATIONS === "1") {
    const { runMigrations } = await import("./server/migrate");
    try {
      await runMigrations();
    } catch (err) {
      console.error("[startup] migrations failed:", err);
      process.exit(1);
    }
  }
}
