import { noContent, route } from "@/server/http";
import { deleteCategory } from "@/server/services/categories";

export const DELETE = route<RouteContext<"/api/categories/[id]">>(async (_req, ctx) => {
  await deleteCategory((await ctx.params).id);
  return noContent();
});
