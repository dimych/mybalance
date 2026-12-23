import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Auth switch. Local runs (pnpm dev / pnpm start / e2e) are anonymous; the Docker image
 * sets AUTH_ENABLED=1 (deploy/Dockerfile), so a deployed app always requires a login.
 * Read at request time — never at build time.
 */
export function authEnabled(): boolean {
  return process.env.AUTH_ENABLED === "1";
}

/** Variables the app refuses to start without when AUTH_ENABLED=1. */
export const REQUIRED_AUTH_ENV = [
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "ALLOWED_EMAILS",
  "MCP_TOKEN",
] as const;

export function missingAuthEnv(env: Record<string, string | undefined> = process.env): string[] {
  return REQUIRED_AUTH_ENV.filter((name) => !env[name]?.trim());
}

/** ALLOWED_EMAILS="a@gmail.com, b@gmail.com" (commas or whitespace), case-insensitive. */
export function parseAllowedEmails(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAllowedEmail(email: string | null | undefined, raw = process.env.ALLOWED_EMAILS): boolean {
  return !!email && parseAllowedEmails(raw).has(email.trim().toLowerCase());
}

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Checks "Authorization: Bearer <MCP_TOKEN>" in constant time. Always false if no token is configured. */
export function bearerMatches(header: string | null, token = process.env.MCP_TOKEN): boolean {
  if (!token || !header?.startsWith("Bearer ")) return false;
  return timingSafeEqual(digest(header.slice("Bearer ".length).trim()), digest(token));
}
