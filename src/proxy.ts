import { NextResponse, type NextRequest } from "next/server";
import { sessionEmail } from "@/server/auth/auth";
import { authEnabled, bearerMatches, isAllowedEmail } from "@/server/auth/settings";

/**
 * Request guard for the whole app.
 *
 * Anonymous mode (local runs, AUTH_ENABLED unset): the app listens on 127.0.0.1 only, and /api/*
 * additionally requires a loopback Host (DNS rebinding) — no login at all.
 *
 * Auth mode (deployed, AUTH_ENABLED=1):
 * - pages need a Google session whose email is in ALLOWED_EMAILS, otherwise -> /sign-in;
 * - /api/mcp needs `Authorization: Bearer <MCP_TOKEN>`;
 * - other /api/* accept either the session or the bearer token;
 * - /api/auth/* (Better Auth), /api/health and /sign-in are public.
 *
 * In both modes, /api/* rejects cross-site Origin and non-JSON bodies (CSRF).
 */
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
const PUBLIC_API = ["/api/auth/", "/api/health"];

function hostname(hostHeader: string | null): string | null {
  if (!hostHeader) return null;
  return hostHeader.startsWith("[") ? hostHeader.slice(0, hostHeader.indexOf("]") + 1) : hostHeader.split(":")[0];
}

function deny(status: number, code: string, message: string, headers?: Record<string, string>) {
  return NextResponse.json({ error: { code, message } }, { status, headers });
}

/** Cross-site Origin and non-JSON bodies are rejected on /api/*. */
function csrfCheck(request: NextRequest): NextResponse | null {
  const host = request.headers.get("host");
  const origin = request.headers.get("origin");
  if (origin) {
    let originHost: string | null = null;
    try {
      originHost = origin === "null" ? null : new URL(origin).host;
    } catch {
      /* invalid origin -> rejected below */
    }
    if (originHost !== host) return deny(403, "forbidden_origin", "Cross-origin requests are not allowed");
  }
  if (request.method === "POST" || request.method === "PATCH" || request.method === "PUT") {
    const type = request.headers.get("content-type") ?? "";
    const hasBody = request.headers.get("content-length") !== "0";
    if (hasBody && !type.toLowerCase().startsWith("application/json")) {
      return deny(415, "unsupported_media_type", "Send JSON with Content-Type: application/json");
    }
  }
  return null;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");

  if (!authEnabled()) {
    if (!isApi) return NextResponse.next();
    const name = hostname(request.headers.get("host"));
    if (!name || !LOOPBACK.has(name)) return deny(403, "forbidden_host", "API is only available on localhost");
    return csrfCheck(request) ?? NextResponse.next();
  }

  if (isApi) {
    if (PUBLIC_API.some((p) => pathname.startsWith(p))) return NextResponse.next();
    const csrf = csrfCheck(request);
    if (csrf) return csrf;
    if (bearerMatches(request.headers.get("authorization"))) return NextResponse.next();
    if (pathname === "/api/mcp") {
      return deny(401, "unauthorized", "Send Authorization: Bearer <MCP_TOKEN>", { "WWW-Authenticate": "Bearer" });
    }
    const email = await sessionEmail(request.headers);
    if (isAllowedEmail(email)) return NextResponse.next();
    return email
      ? deny(403, "forbidden", "This account is not allowed")
      : deny(401, "unauthorized", "Sign in first", { "WWW-Authenticate": "Bearer" });
  }

  if (pathname === "/sign-in") return NextResponse.next();
  const email = await sessionEmail(request.headers);
  if (isAllowedEmail(email)) return NextResponse.next();
  const url = new URL("/sign-in", request.url);
  if (email) url.searchParams.set("error", "not_allowed");
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except Next.js assets and files from /public.
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|ico|webp|txt)$).*)"],
};
