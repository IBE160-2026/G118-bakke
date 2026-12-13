import { Suspense } from "react";
import { NewSleepForm } from "@/modules/sleep/components/NewSleepForm";

// Screen 06: log a sleep after the fact (Story 2.5). The form reads `?dato=` with
// useSearchParams, which needs a Suspense boundary for the prerendered page.
export default function NewSleepPage() {
  return (
    <Suspense fallback={null}>
      <NewSleepForm />
    </Suspense>
  );
}
