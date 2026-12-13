// App paths used by more than one module.
import { isIsoDate } from "./time";

export const LOGIN_PATH = "/logg-inn";
/** Create an account (Story 1.6). */
export const REGISTER_PATH = "/registrer";
/** Signed-out screens: a 401 there is the expected answer, not a reason to go to /logg-inn. */
export const SIGNED_OUT_PATHS: ReadonlySet<string> = new Set([LOGIN_PATH, REGISTER_PATH]);
export const HOME_PATH = "/oversikt";
/** Where an account with no child goes (AD-5). The tab bar is hidden there. */
export const NEW_CHILD_PATH = "/barn/ny";
/** The Søvn tab. */
export const SLEEP_PATH = "/sovn";
/** Log a sleep after the fact (Story 2.5); `?dato=YYYY-MM-DD` pins the day. */
export const SLEEP_NEW_PATH = "/sovn/ny";
/** The Mat tab (Story 3.3) and the manual meal form (Story 3.2). */
export const MEALS_PATH = "/mat";
export const MEAL_NEW_PATH = "/mat/ny";
/** The Bleie tab and the diaper form (Story 7.4); `?dato=` and `?fra=` as on `/mat/ny`. */
export const DIAPERS_PATH = "/bleier";
export const DIAPER_NEW_PATH = "/bleier/ny";

const RETURN_PATHS = new Set([HOME_PATH, MEALS_PATH, SLEEP_PATH, DIAPERS_PATH]);

/**
 * Where a form returns to: `fra` when it is one of the app's own screens (`/oversikt`,
 * `/mat`, `/sovn`, `/bleier` or a day view `/oversikt/YYYY-MM-DD`), else `fallback`. Never an outside URL.
 */
export function safeReturnPath(fra: string | null | undefined, fallback: string = MEALS_PATH): string {
  if (!fra) return fallback;
  if (RETURN_PATHS.has(fra)) return fra;
  const day = /^\/oversikt\/(\d{4}-\d{2}-\d{2})$/.exec(fra);
  return day && isIsoDate(day[1]) ? fra : fallback;
}
