import { Suspense } from "react";
import { Loading } from "@/components/form-bits";
import { PageTitle } from "@/components/ui";
import { PaymentsView } from "./payments-view";

export default function PaymentsPage() {
  return (
    <>
      <PageTitle>Payments</PageTitle>
      {/* PaymentsView reads the URL query (useSearchParams), so it renders at request time. */}
      <Suspense fallback={<Loading />}>
        <PaymentsView />
      </Suspense>
    </>
  );
}
