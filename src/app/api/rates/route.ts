import { route } from "@/server/http";
import { getRates, toRatesDto } from "@/server/services/rates";

export const GET = route(async () => toRatesDto(await getRates()));
