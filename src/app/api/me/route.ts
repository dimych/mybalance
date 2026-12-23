import { route } from "@/server/http";
import { sessionEmail } from "@/server/auth/auth";
import { authEnabled } from "@/server/auth/settings";

export type MeResponse = { authEnabled: boolean; email: string | null };

/** Who is using the app: { authEnabled:false } locally, the signed-in email when deployed. */
export const GET = route(async (req): Promise<MeResponse> => {
  if (!authEnabled()) return { authEnabled: false, email: null };
  return { authEnabled: true, email: await sessionEmail(req.headers) };
});
