"use client";

import Link from "next/link";
import { Pictogram } from "@/components/pictograms";
import { Button } from "@/components/ui/button";
import { FormBlock } from "@/components/ui/layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { MEAL_NEW_PATH } from "@/lib/routes";
import { formatDayHeading } from "@/lib/time";
import { useNow } from "@/lib/use-now";

// Mat tab, top part (screens 10, 21): the way into the meal form. The last meal and the
// Food Catalog come with Story 3.3.
export default function Page() {
  const now = useNow(60_000);
  return (
    <>
      <ScreenHeader title="Mat" subline={formatDayHeading(now)} />
      <FormBlock>
        <Button variant="primary" asChild>
          <Link href={MEAL_NEW_PATH}>
            <Pictogram name="plus" size={24} />
            <span className="truncate">Nytt måltid</span>
          </Link>
        </Button>
      </FormBlock>
    </>
  );
}
