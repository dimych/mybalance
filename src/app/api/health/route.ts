import { sql } from "drizzle-orm";
import { db } from "@/db";
import { route } from "@/server/http";

/** Liveness + DB check for Docker/Dokploy. Public (no auth), returns no data. */
export const GET = route(async () => {
  await db.execute(sql`select 1`);
  return { ok: true };
});
