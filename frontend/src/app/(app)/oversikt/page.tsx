import { OverviewScreen } from "@/modules/overview/components/OverviewScreen";

// Screens 02, 02-360 and 03: the status header, today's day band, the one primary and
// "Legg til" (Story 5.1), then "Siste 7 dager" as week rows (Story 5.2). The day view is
// oversikt/[dato] (Story 5.3).
export default function Page() {
  return <OverviewScreen />;
}
