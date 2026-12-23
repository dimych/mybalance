"use client";

import { createAuthClient } from "better-auth/react";

/** Better Auth browser client (same origin, /api/auth). Used only when auth is enabled. */
export const authClient = createAuthClient();
