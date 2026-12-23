"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { authClient } from "@/client/auth-client";
import { queries } from "@/client/queries";
import { buttonCls } from "./ui";

/** Signed-in email + sign out. Renders nothing locally (anonymous mode). */
export function UserMenu() {
  const me = useQuery(queries.me());
  const router = useRouter();
  const queryClient = useQueryClient();
  if (!me.data?.authEnabled || !me.data.email) return null;
  return (
    <div className="ml-auto flex items-center gap-3 text-sm">
      <span data-testid="user-email" className="text-zinc-500">
        {me.data.email}
      </span>
      <button
        type="button"
        className={buttonCls("ghost", "sm")}
        onClick={async () => {
          await authClient.signOut();
          queryClient.clear();
          router.replace("/sign-in");
        }}
      >
        Sign out
      </button>
    </div>
  );
}
