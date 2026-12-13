import { NewMealScreen } from "@/modules/meals/components/NewMealScreen";

type Query = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? null;

// Screens 11–13: log a meal by hand (Story 3.2). `?type=` pre-selects a tile, `?dato=` logs
// on another day, `?fra=` is where to return to. The screen checks them all.
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return <NewMealScreen type={first(query.type)} dato={first(query.dato)} fra={first(query.fra)} />;
}
