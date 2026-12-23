import { connection } from "next/server";
import { mcpHandler } from "@/server/mcp";

/** MCP over Streamable HTTP. Host/Origin checks are done in src/proxy.ts. */
async function handle(request: Request): Promise<Response> {
  await connection();
  return mcpHandler.fetch(request);
}

export { handle as GET, handle as POST, handle as DELETE };
