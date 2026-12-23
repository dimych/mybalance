import { noContent, readJson, route } from "@/server/http";
import { deletePayment, updatePayment } from "@/server/services/payments";

type Ctx = RouteContext<"/api/payments/[id]">;

export const PATCH = route<Ctx>(async (req, ctx) => updatePayment((await ctx.params).id, await readJson(req)));
export const DELETE = route<Ctx>(async (_req, ctx) => {
  await deletePayment((await ctx.params).id);
  return noContent();
});
