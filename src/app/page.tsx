import { Suspense } from "react";
import { Loading } from "@/components/form-bits";
import { PageTitle } from "@/components/ui";
import { ForecastView } from "./forecast-view";

export default function ForecastPage() {
  return (
    // ForecastView reads ?year= and ?income= (useSearchParams), so it renders at request time.
    <Suspense
      fallback={
        <>
          <PageTitle>Forecast</PageTitle>
          <Loading />
        </>
      }
    >
      <ForecastView />
    </Suspense>
  );
}
