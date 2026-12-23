import { created, readJson, route } from "@/server/http";
import { copyPaymentForward } from "@/server/services/payments";

/** POST { "months": N } — copies the payment into the next N months. */
export const POST = route<RouteContext<"/api/payments/[id]/copy">>(async (req, ctx) =>
  created(await copyPaymentForward((await ctx.params).id, await readJson(req))),
);
