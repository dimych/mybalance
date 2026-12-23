import "server-only";
import { connection } from "next/server";
import type { ApiErrorBody } from "@/lib/api-types";
import { AppError } from "./services/errors";

/** Wraps a route handler: request-time rendering, JSON responses, AppError -> HTTP error. */
export function route<Ctx = unknown>(fn: (req: Request, ctx: Ctx) => Promise<unknown>) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    // Never prerender API responses. Outside `try`: during a build prerender, connection()
    // rejects on purpose to stop it, and that must reach Next.js, not our error handler.
    await connection();
    try {
      const result = await fn(req, ctx);
      return result instanceof Response ? result : Response.json(result);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export function errorResponse(err: unknown): Response {
  if (err instanceof AppError) {
    const body: ApiErrorBody = { error: { code: err.code, message: err.message, issues: err.issues } };
    return Response.json(body, { status: err.status });
  }
  console.error("[api] unexpected error:", err);
  const body: ApiErrorBody = { error: { code: "internal_error", message: "Internal server error" } };
  return Response.json(body, { status: 500 });
}

export async function readJson(req: Request): Promise<unknown> {
  const text = await req.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError(400, "invalid_json", "Request body must be valid JSON");
  }
}

export function queryParams(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of new URL(req.url).searchParams) if (v !== "") out[k] = v;
  return out;
}

export const created = (body: unknown) => Response.json(body, { status: 201 });
export const noContent = () => new Response(null, { status: 204 });
