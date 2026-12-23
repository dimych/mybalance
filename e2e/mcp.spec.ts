import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { expect, test } from "@playwright/test";
import { dateIn, monthIn, resetDb } from "./db";

test.beforeEach(resetDb);

async function connect(baseURL: string) {
  const client = new Client({ name: "e2e", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL("/api/mcp", baseURL)));
  return client;
}

function text(result: { content?: unknown }) {
  const first = (result.content as { type: string; text?: string }[] | undefined)?.[0];
  return first?.type === "text" ? (first.text ?? "") : "";
}

test("MCP: tools are listed and drive the same services as the API", async ({ baseURL, request }) => {
  const client = await connect(baseURL!);
  try {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(
      expect.arrayContaining(["get_forecast", "list_wallets", "add_wallet", "add_payments", "update_payment"]),
    );

    await client.callTool({ name: "add_wallet", arguments: { name: "Cash", currency: "USD", amount: "1000" } });
    const added = await client.callTool({
      name: "add_payments",
      arguments: {
        payments: [
          { amount: "700", dueDate: dateIn(1), category: "Rent", tag: "rent" },
          { amount: 500, dueDate: dateIn(2), category: "Rent", tag: "rent" },
        ],
      },
    });
    expect(added.isError).toBeFalsy();
    expect(text(added)).toContain("2 payment(s) added");

    const forecast = await client.callTool({ name: "get_forecast", arguments: {} });
    expect(text(forecast)).toContain("Not enough money from");
    expect(text(forecast)).toContain("short by $200.00");

    // The REST API sees what MCP wrote
    const fromApi = await (await request.get(`/api/payments?month=${monthIn(2)}`)).json();
    expect(fromApi.items).toHaveLength(1);
  } finally {
    await client.close();
  }
});

test("MCP: validation errors come back as tool errors", async ({ baseURL }) => {
  const client = await connect(baseURL!);
  try {
    const res = await client.callTool({ name: "add_wallet", arguments: { name: "X", currency: "USD", amount: "abc" } });
    expect(res.isError).toBe(true);
    expect(text(res)).toContain("Enter an amount");

    const missing = await client.callTool({ name: "delete_payment", arguments: { id: 999 } });
    expect(missing.isError).toBe(true);
    expect(text(missing)).toContain("Payment 999 not found");
  } finally {
    await client.close();
  }
});
