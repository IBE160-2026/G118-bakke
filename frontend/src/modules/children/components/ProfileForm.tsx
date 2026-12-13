"use client";

import { useState, type FormEvent } from "react";
import { Banner } from "@/components/ui/banner";
import { PrimaryButton, TextLink } from "@/components/ui/button";
import { Field, useFocusFirstInvalid } from "@/components/ui/field";
import { FormBlock } from "@/components/ui/layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { ApiError } from "@/lib/api/client";
import { errorMessage } from "@/lib/errors";
import { formatNbDate, localToday, parseNbDate } from "@/lib/time";
import { useLogout, useMe } from "@/modules/identity/hooks";
import type { Child, ChildUpdate } from "../api";
import { useActiveChild, useUpdateChild } from "../hooks";
import { ChildCard } from "./ChildCard";
import {
  COMMENT_MAX,
  NAME_MAX,
  NICKNAME_MAX,
  saveFailureTitle,
  serverFieldErrors,
  validateChild,
  type FormErrors,
} from "./NewChildForm";

export const PROFILE_MESSAGES = {
  editsKept: "Endringene dine er tatt vare på.",
  saved: "Endringene er lagret.",
  unchanged: "Ingen endringer å lagre.",
} as const;

export type ProfileDraft = { name: string; birthText: string; nickname: string; comment: string };

/** The form text for a child as the server has it (birth date as dd.mm.åååå). */
export function draftOf(child: Child): ProfileDraft {
  return {
    name: child.name,
    birthText: formatNbDate(child.birth_date),
    nickname: child.nickname ?? "",
    comment: child.comment ?? "",
  };
}

/**
 * The fields that differ from `base` (the child as the form was last seeded), so a save
 * sends only what the parent changed. Assumes `validateChild` passed.
 */
export function changedFields(base: Child, draft: ProfileDraft): ChildUpdate {
  const body: ChildUpdate = {};
  const name = draft.name.trim();
  const birthDate = parseNbDate(draft.birthText);
  const nickname = draft.nickname.trim() || null;
  const comment = draft.comment.trim() || null;
  if (name !== base.name) body.name = name;
  if (birthDate && birthDate !== base.birth_date) body.birth_date = birthDate;
  if (nickname !== base.nickname) body.nickname = nickname;
  if (comment !== base.comment) body.comment = comment;
  return body;
}

/** Screen 09: the Profil tab. Renders once the active child is known (the (app) guard). */
export function ProfileScreen() {
  const { child } = useActiveChild();
  return (
    <>
      <ScreenHeader title="Profil" />
      {/* Keyed by the child: the form is seeded once per child, never by a background refetch. */}
      {child ? <ProfileForm key={child.id} child={child} /> : null}
    </>
  );
}

/**
 * The profile card (live from the cache, so it shows the saved child), the four pre-filled
 * fields and "Lagre endringer". The rules run when it is tapped and then follow every
 * keystroke. A failed save keeps the edits and offers "Prøv igjen".
 */
export function ProfileForm({ child }: { child: Child }) {
  const [base, setBase] = useState(child);
  const [draft, setDraft] = useState(() => draftOf(child));
  const [checked, setChecked] = useState(false);
  const [notice, setNotice] = useState<"saved" | "unchanged" | null>(null);
  const update = useUpdateChild(child.id);
  const me = useMe();
  const signOut = useLogout();

  const today = localToday();
  const localErrors = checked ? validateChild(draft.name, draft.birthText, today) : {};
  const serverErrors = serverFieldErrors(update.error);
  const errors: FormErrors = { name: localErrors.name ?? serverErrors?.name, birth: localErrors.birth ?? serverErrors?.birth };
  const saveFailed = update.isError && !serverErrors;
  // A failed tap (the local rules, or a 422) takes focus to the first invalid field.
  const { ref, focusFirstInvalid } = useFocusFirstInvalid(serverErrors ? update.error : null);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (update.isPending) return;
    setChecked(true);
    setNotice(null);
    const found = validateChild(draft.name, draft.birthText, localToday());
    if (found.name || found.birth) {
      update.reset();
      focusFirstInvalid();
      return;
    }
    const body = changedFields(base, draft);
    if (Object.keys(body).length === 0) {
      update.reset();
      setNotice("unchanged");
      return;
    }
    const sent = draft;
    update.mutate(body, {
      onSuccess: (saved) => {
        setBase(saved);
        // Re-seed from the server, except fields the parent edited while the save was running.
        const fresh = draftOf(saved);
        setDraft((current) => {
          const next = { ...current };
          for (const key of Object.keys(fresh) as (keyof ProfileDraft)[]) {
            if (current[key] === sent[key]) next[key] = fresh[key];
          }
          return next;
        });
        setChecked(false);
        setNotice("saved");
      },
    });
  }

  function edit(field: keyof ProfileDraft, value: string) {
    setDraft((d) => ({ ...d, [field]: value }));
    setNotice(null);
    // A server rejection of one field clears once that field is edited.
    const errorKey = field === "birthText" ? "birth" : field;
    if (errorKey in (serverErrors ?? {})) update.reset();
  }

  const isDemo = me.data?.is_demo ?? false;

  return (
    <FormBlock>
      {saveFailed ? <Banner kind="error" title={saveFailureTitle(update.error)} lines={[PROFILE_MESSAGES.editsKept]} /> : null}
      <ChildCard name={child.name} birthDate={child.birth_date} today={today} demo={isDemo} />
      <form ref={ref} className="flex flex-col gap-stack pt-2" onSubmit={onSubmit} noValidate>
        <Field
          label="Navn"
          name="name"
          autoComplete="off"
          maxLength={NAME_MAX}
          value={draft.name}
          onChange={(e) => edit("name", e.target.value)}
          error={errors.name}
        />
        <Field
          label="Fødselsdato"
          name="birth_date"
          autoComplete="off"
          inputMode="decimal"
          placeholder="dd.mm.åååå"
          maxLength={12}
          value={draft.birthText}
          onChange={(e) => edit("birthText", e.target.value)}
          error={errors.birth}
        />
        <Field
          label="Kallenavn (valgfritt)"
          name="nickname"
          autoComplete="off"
          placeholder="Legg til kallenavn"
          maxLength={NICKNAME_MAX}
          value={draft.nickname}
          onChange={(e) => edit("nickname", e.target.value)}
        />
        <Field
          label="Kommentar (valgfritt)"
          name="comment"
          autoComplete="off"
          placeholder="For eksempel noe du vil huske"
          maxLength={COMMENT_MAX}
          value={draft.comment}
          onChange={(e) => edit("comment", e.target.value)}
        />
        <PrimaryButton type="submit" icon={saveFailed ? "retry" : "check"} disabled={update.isPending} className="mt-2">
          {saveFailed ? "Prøv igjen" : "Lagre endringer"}
        </PrimaryButton>
        <p role="status" className="min-h-5 text-center text-body-sm text-ink-sub">
          {notice ? PROFILE_MESSAGES[notice] : null}
        </p>
      </form>
      {signOut.error ? (
        <Banner kind="error" title={errorMessage(signOut.error instanceof ApiError ? signOut.error.code : "network_error")} />
      ) : null}
      <div className="flex items-center justify-between gap-3 pl-2">
        <div className="min-w-0 text-body-sm text-ink-sub">
          {isDemo ? (
            <>
              <p>Du er logget inn i demo-kontoen.</p>
              <p>Alle data her er fiktive.</p>
            </>
          ) : me.data ? (
            <p className="[overflow-wrap:anywhere]">Logget inn som {me.data.email}</p>
          ) : null}
        </div>
        <TextLink type="button" onClick={() => signOut.mutate()} disabled={signOut.isPending}>
          Logg ut
        </TextLink>
      </div>
    </FormBlock>
  );
}
