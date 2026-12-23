import { created, queryParams, readJson, route } from "@/server/http";
import { createPayment, createPayments, listPayments } from "@/server/services/payments";

/** GET ?month=YYYY-MM&categoryId=&tag=&status=paid|unpaid */
export const GET = route(async (req) => listPayments(queryParams(req)));

/** POST one payment object, or an array of them (created in one transaction). */
export const POST = route(async (req) => {
  const body = await readJson(req);
  return created(Array.isArray(body) ? await createPayments(body) : await createPayment(body));
});
