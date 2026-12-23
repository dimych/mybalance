import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/server/auth/auth";
import { authEnabled } from "@/server/auth/settings";

/** Better Auth endpoints (Google sign-in, callback, session, sign-out). 404 when auth is off. */
async function handle(request: Request): Promise<Response> {
  if (!authEnabled()) return Response.json({ error: { code: "not_found", message: "Auth is disabled" } }, { status: 404 });
  const handler = toNextJsHandler(getAuth());
  return request.method === "POST" ? handler.POST(request) : handler.GET(request);
}

export { handle as GET, handle as POST };
