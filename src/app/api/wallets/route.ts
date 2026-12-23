import { created, readJson, route } from "@/server/http";
import { createWallet, listWallets } from "@/server/services/wallets";

export const GET = route(() => listWallets());
export const POST = route(async (req) => created(await createWallet(await readJson(req))));
