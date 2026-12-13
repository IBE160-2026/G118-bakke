import { NewMealScreen } from "@/modules/meals/components/NewMealScreen";

type Query = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? null;

// /mat/ny: sentence step first (Story 4.4). `?type=` pre-selects a tile, `?steg=skjema` with a
// type opens the manual form directly (the Oversikt add tiles, Story 5.1), `?dato=` logs on
// another day, `?fra=` is where to return to. The screen checks them all.
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return <NewMealScreen type={first(query.type)} steg={first(query.steg)} dato={first(query.dato)} fra={first(query.fra)} />;
}
