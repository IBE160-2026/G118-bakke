import { NewDiaperScreen } from "@/modules/diapers/components/NewDiaperScreen";

type Query = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? null;

// /bleier/ny (Story 7.4): log a diaper change. `?dato=` logs on an earlier day, `?fra=` is
// where to return to; the screen checks both.
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return <NewDiaperScreen dato={first(query.dato)} fra={first(query.fra)} />;
}
