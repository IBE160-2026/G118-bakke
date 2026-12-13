import { DayScreen } from "@/modules/overview/components/DayScreen";

// Screens 04 and 20: one day's entries, with delete (Story 5.3). The screen checks `dato`
// against the 7-day window on the device and redirects to /oversikt when it is outside.
export default async function Page({ params }: { params: Promise<{ dato: string }> }) {
  const { dato } = await params;
  return <DayScreen dato={dato} />;
}
