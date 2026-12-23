import { noContent, readJson, route } from "@/server/http";
import { deleteWallet, updateWallet } from "@/server/services/wallets";

type Ctx = RouteContext<"/api/wallets/[id]">;

export const PATCH = route<Ctx>(async (req, ctx) => updateWallet((await ctx.params).id, await readJson(req)));
export const DELETE = route<Ctx>(async (_req, ctx) => {
  await deleteWallet((await ctx.params).id);
  return noContent();
});
