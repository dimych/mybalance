import { queryParams, route } from "@/server/http";
import { getForecast } from "@/server/services/forecast";

/** GET ?year=2026&income=1 */
export const GET = route(async (req) => {
  const { year, income } = queryParams(req);
  return getForecast({ year, withIncome: income ?? false });
});
