// Identity endpoints (AD-2: every call goes through apiFetch).
import { apiFetch } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

export type Me = components["schemas"]["MeResponse"];
export type LoginRequest = components["schemas"]["LoginRequest"];
export type RegisterRequest = components["schemas"]["RegisterRequest"];

export const getMe = () => apiFetch<Me>("/auth/me");

export const login = (body: LoginRequest) =>
  apiFetch<Me>("/auth/login", { method: "POST", body: JSON.stringify(body) });

export const register = (body: RegisterRequest) =>
  apiFetch<Me>("/auth/register", { method: "POST", body: JSON.stringify(body) });

export const demoLogin = () => apiFetch<Me>("/auth/demo", { method: "POST" });

export const logout = () => apiFetch<void>("/auth/logout", { method: "POST" });
