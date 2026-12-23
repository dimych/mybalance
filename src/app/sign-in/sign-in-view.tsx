"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Card, buttonCls } from "@/components/ui";
import { authClient } from "@/client/auth-client";
import { queries } from "@/client/queries";

export function SignInView() {
  const router = useRouter();
  const error = useSearchParams().get("error");
  const me = useQuery(queries.me());
  const [pending, setPending] = useState(false);

  // Anonymous mode (local run) or already signed in: nothing to do here.
  useEffect(() => {
    if (me.data && (!me.data.authEnabled || me.data.email)) router.replace("/");
  }, [me.data, router]);

  return (
    <div className="mx-auto mt-16 max-w-sm">
      <Card title="Sign in to MyBalance">
        {error && (
          <Alert tone="red" className="mb-4">
            {error === "not_allowed" || error === "unable_to_create_user"
              ? "This Google account is not allowed. Ask the owner to add your email."
              : "Sign-in failed. Try again."}
          </Alert>
        )}
        <button
          type="button"
          disabled={pending}
          className={`${buttonCls("primary")} w-full`}
          onClick={async () => {
            setPending(true);
            await authClient.signIn.social({
              provider: "google",
              callbackURL: "/",
              errorCallbackURL: "/sign-in?error=not_allowed",
            });
          }}
        >
          Sign in with Google
        </button>
      </Card>
    </div>
  );
}
