import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { expect, test } from "@playwright/test";
import { AUTH_MCP_TOKEN, AUTH_PORT } from "../playwright.config";
import { addWallet, resetDb } from "./db";

/** The deployed mode: AUTH_ENABLED=1 (second web server). Google itself is not called. */
const BASE = `http://127.0.0.1:${AUTH_PORT}`;
const bearer = { authorization: `Bearer ${AUTH_MCP_TOKEN}` };

test.beforeEach(resetDb);

test("pages redirect to the Google sign-in page", async ({ page }) => {
  await page.goto(`${BASE}/payments`);
  await expect(page).toHaveURL(`${BASE}/sign-in`);
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
});

test("the sign-in button starts the Google OAuth flow", async ({ request }) => {
  const res = await request.post(`${BASE}/api/auth/sign-in/social`, {
    headers: { origin: BASE },
    data: { provider: "google", callbackURL: "/" },
  });
  expect(res.status()).toBe(200);
  const { url } = await res.json();
  expect(url).toContain("https://accounts.google.com/");
  expect(url).toContain(encodeURIComponent(`${BASE}/api/auth/callback/google`));
});

test("REST API: 401 without a session, works with the admin bearer token", async ({ request }) => {
  await addWallet("Cash", "USD", 100);
  expect((await request.get(`${BASE}/api/wallets`)).status()).toBe(401);
  expect((await request.get(`${BASE}/api/wallets`, { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
  const ok = await request.get(`${BASE}/api/wallets`, { headers: bearer });
  expect(ok.status()).toBe(200);
  expect((await ok.json()).totalUsdMinor).toBe(10_000);
  // CSRF check still applies with a token
  const cross = await request.post(`${BASE}/api/wallets`, {
    headers: { ...bearer, origin: "https://evil.example" },
    data: { name: "X", currency: "USD", amount: "1" },
  });
  expect(cross.status()).toBe(403);
});

test("health and session endpoints are public; /api/me reports auth mode", async ({ request }) => {
  expect(await (await request.get(`${BASE}/api/health`)).json()).toEqual({ ok: true });
  expect((await request.get(`${BASE}/api/auth/get-session`)).status()).toBe(200);
  expect(await (await request.get(`${BASE}/api/me`, { headers: bearer })).json()).toEqual({ authEnabled: true, email: null });
});

test("MCP: rejected without the token, works with it", async () => {
  const anonymous = new Client({ name: "e2e", version: "1.0.0" });
  await expect(anonymous.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/api/mcp`)))).rejects.toThrow();

  const client = new Client({ name: "e2e", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${BASE}/api/mcp`), { requestInit: { headers: bearer } }),
  );
  try {
    const { tools } = await client.listTools();
    expect(tools.length).toBe(17);
  } finally {
    await client.close();
  }
});

test("anonymous mode (local run) has no sign-in", async ({ request, page }) => {
  expect(await (await request.get("/api/me")).json()).toEqual({ authEnabled: false, email: null });
  expect((await request.get("/api/auth/get-session")).status()).toBe(404);
  await page.goto("/sign-in");
  await expect(page).toHaveURL(/\/$/);
});
