import { created, readJson, route } from "@/server/http";
import { createIncomeSource, listIncomeSources } from "@/server/services/income";

export const GET = route(() => listIncomeSources());
export const POST = route(async (req) => created(await createIncomeSource(await readJson(req))));
