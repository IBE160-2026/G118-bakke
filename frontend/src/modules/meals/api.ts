// Meal endpoints (AD-2: every call goes through apiFetch).
import { apiFetch } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

type Schemas = components["schemas"];

export type Meal = Schemas["MealResponse"];
export type BreastfeedingCreate = Schemas["BreastfeedingCreate"];
export type BottleCreate = Schemas["BottleCreate"];
export type SolidsCreate = Schemas["SolidsCreate"];
export type MealItemCreate = Schemas["MealItemCreate"];
/** The one meal create contract (AD-10): a union on `meal_type`. */
export type MealCreate = BreastfeedingCreate | BottleCreate | SolidsCreate;
export type MealType = MealCreate["meal_type"];
export type Side = NonNullable<BreastfeedingCreate["side"]>;
export type BottleSubtype = BottleCreate["bottle_subtype"];
export type Unit = NonNullable<MealItemCreate["unit"]>;

const mealsPath = (childId: string) => `/children/${encodeURIComponent(childId)}/meals`;

/** Create a meal. 201 when new, 200 with the stored meal when `id` was already saved (AD-26). */
export const createMeal = (childId: string, body: MealCreate) =>
  apiFetch<Meal>(mealsPath(childId), { method: "POST", body: JSON.stringify(body) });

/** One food of the child's Food Catalog, with stats derived per child (AD-11). */
export type Food = Schemas["FoodResponse"];

/** The child's Food Catalog, newest first by `first_logged_at`. */
export const getFoods = (childId: string, signal?: AbortSignal) =>
  apiFetch<Food[]>(`/children/${encodeURIComponent(childId)}/foods`, { signal });
