"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { HOME_PATH } from "@/lib/routes";
import { createChild, listChildren, updateChild, type Child, type ChildCreate, type ChildUpdate } from "./api";

export const CHILDREN_KEY = ["children"] as const;

/** The signed-in account's children, oldest first (the server orders them). */
export function useChildren() {
  return useQuery({ queryKey: CHILDREN_KEY, queryFn: listChildren, staleTime: 60_000 });
}

/**
 * The active child: the earliest-created child of the account (AD-5). Every module gets the
 * child only through this hook.
 * `child` is undefined while loading or after a failed first load, null when the account
 * has no child, and the child otherwise.
 */
export function useActiveChild() {
  const query = useChildren();
  const child: Child | null | undefined = query.data ? (query.data[0] ?? null) : undefined;
  return { ...query, child };
}

/**
 * Create a child, put it in the cache and go to Oversikt. A retry (AD-26) may answer with a
 * child the cache already holds: it is replaced, never listed twice.
 */
export function useCreateChild() {
  const client = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: (body: ChildCreate) => createChild(body),
    onSuccess: (child) => {
      client.setQueryData<Child[]>(CHILDREN_KEY, (prev = []) =>
        prev.some((c) => c.id === child.id) ? prev.map((c) => (c.id === child.id ? child : c)) : [...prev, child],
      );
      void client.invalidateQueries({ queryKey: CHILDREN_KEY });
      router.replace(HOME_PATH);
    },
  });
}

/**
 * Save changed fields of one child. On success the cached list holds the saved child, so
 * every screen (the Oversikt header, the profile card) shows it at once.
 */
export function useUpdateChild(childId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ChildUpdate) => updateChild(childId, body),
    onSuccess: (saved) => {
      client.setQueryData<Child[]>(CHILDREN_KEY, (prev) => prev?.map((c) => (c.id === saved.id ? saved : c)));
      void client.invalidateQueries({ queryKey: CHILDREN_KEY });
    },
  });
}
