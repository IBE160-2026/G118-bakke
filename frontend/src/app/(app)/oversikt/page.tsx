"use client";

import { Avatar } from "@/components/ui/avatar";
import { ScreenHeader } from "@/components/ui/screen-header";
import { formatDayHeading } from "@/lib/time";
import { useActiveChild } from "@/modules/children/hooks";

// Header with the active child (screen 03); the day band and week rows come with Epic 5.
export default function Page() {
  const { child } = useActiveChild();
  return <ScreenHeader title={child?.name ?? "Oversikt"} subline={formatDayHeading()} right={<Avatar name={child?.name} />} />;
}
