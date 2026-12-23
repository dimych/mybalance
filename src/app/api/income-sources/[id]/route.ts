import { noContent, readJson, route } from "@/server/http";
import { deleteIncomeSource, updateIncomeSource } from "@/server/services/income";

type Ctx = RouteContext<"/api/income-sources/[id]">;

export const PATCH = route<Ctx>(async (req, ctx) => updateIncomeSource((await ctx.params).id, await readJson(req)));
export const DELETE = route<Ctx>(async (_req, ctx) => {
  await deleteIncomeSource((await ctx.params).id);
  return noContent();
});
