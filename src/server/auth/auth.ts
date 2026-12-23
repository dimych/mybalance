import { betterAuth } from "better-auth";
import { isAllowedEmail } from "./settings";

/**
 * Better Auth in stateless mode: no database tables, the session lives in an encrypted cookie.
 * Google is the only sign-in method; only ALLOWED_EMAILS may sign in (also re-checked on every
 * request in src/proxy.ts, so removing an email from the list cuts access immediately).
 * Created lazily: when AUTH_ENABLED is off there is no secret and no instance.
 */
function createAuth() {
  const baseURL = process.env.BETTER_AUTH_URL;
  return betterAuth({
    baseURL,
    secret: process.env.BETTER_AUTH_SECRET,
    trustedOrigins: baseURL ? [baseURL] : [],
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID ?? "",
        clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      },
    },
    session: {
      expiresIn: 30 * 24 * 60 * 60,
      cookieCache: { enabled: true, maxAge: 30 * 24 * 60 * 60, strategy: "jwe", refreshCache: true },
    },
    account: { storeStateStrategy: "cookie", storeAccountCookie: true },
    databaseHooks: {
      user: {
        create: {
          // Not on the list -> no user, no session (Better Auth redirects to errorCallbackURL).
          before: async (user) => (isAllowedEmail(user.email) ? { data: user } : false),
        },
      },
    },
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  instance ??= createAuth();
  return instance;
}

/** Email of the signed-in user, or null. */
export async function sessionEmail(headers: Headers): Promise<string | null> {
  const session = await getAuth().api.getSession({ headers });
  return session?.user.email ?? null;
}
