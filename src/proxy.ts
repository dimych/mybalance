import { NextResponse, type NextRequest } from "next/server";

/**
 * Guard for /api/* (REST + MCP). The app has no auth by design: it is bound to 127.0.0.1
 * (see package.json scripts), and this proxy stops the two ways a web page could still reach it:
 * - DNS rebinding: the Host header must be a loopback name.
 * - CSRF: a cross-site Origin is rejected, and bodies must be JSON (forces a CORS preflight).
 */
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

function hostname(hostHeader: string | null): string | null {
  if (!hostHeader) return null;
  return hostHeader.startsWith("[") ? hostHeader.slice(0, hostHeader.indexOf("]") + 1) : hostHeader.split(":")[0];
}

function deny(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export function proxy(request: NextRequest) {
  const host = request.headers.get("host");
  const name = hostname(host);
  if (!name || !LOOPBACK.has(name)) return deny(403, "forbidden_host", "API is only available on localhost");

  const origin = request.headers.get("origin");
  if (origin && origin !== "null") {
    let originHost: string | null = null;
    try {
      originHost = new URL(origin).host;
    } catch {
      /* invalid origin -> rejected below */
    }
    if (originHost !== host) return deny(403, "forbidden_origin", "Cross-origin requests are not allowed");
  } else if (origin === "null") {
    return deny(403, "forbidden_origin", "Cross-origin requests are not allowed");
  }

  if (request.method === "POST" || request.method === "PATCH" || request.method === "PUT") {
    const type = request.headers.get("content-type") ?? "";
    const hasBody = request.headers.get("content-length") !== "0";
    if (hasBody && !type.toLowerCase().startsWith("application/json")) {
      return deny(415, "unsupported_media_type", "Send JSON with Content-Type: application/json");
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: "/api/:path*",
};
