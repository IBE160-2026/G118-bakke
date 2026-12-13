"use client";

import { useRef, useState, type FormEvent } from "react";
import { Banner } from "@/components/ui/banner";
import { PrimaryButton, TextLink } from "@/components/ui/button";
import { Field, useFocusFirstInvalid } from "@/components/ui/field";
import { FormBlock } from "@/components/ui/layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { ApiError } from "@/lib/api/client";
import { newClientId } from "@/lib/client-id";
import { errorMessage } from "@/lib/errors";
import { localToday, parseNbDate } from "@/lib/time";
import { useLogout } from "@/modules/identity/hooks";
import type { ChildCreate } from "../api";
import { useCreateChild } from "../hooks";
import { ChildCard } from "./ChildCard";

export const NAME_MAX = 100;
export const NICKNAME_MAX = 100;
export const COMMENT_MAX = 1000;

export const MESSAGES = {
  nameMissing: "Skriv inn navnet til barnet.",
  birthMissing: "Skriv inn fødselsdatoen.",
  birthUnreadable: "Skriv datoen som dd.mm.åååå.",
  birthInFuture: "Datoen kan ikke være frem i tid.",
  saveFailed: "Fikk ikke lagret – sjekk nettet",
} as const;

export type FormErrors = { name?: string; birth?: string };

/** The rules "Lagre og start" checks (screen 24). The server enforces the same (422). */
export function validateChild(name: string, birthText: string, today: string): FormErrors {
  const errors: FormErrors = {};
  if (!name.trim()) errors.name = MESSAGES.nameMissing;
  if (!birthText.trim()) errors.birth = MESSAGES.birthMissing;
  else {
    const iso = parseNbDate(birthText);
    if (!iso) errors.birth = MESSAGES.birthUnreadable;
    else if (iso > today) errors.birth = MESSAGES.birthInFuture;
  }
  return errors;
}

/** Field errors from a server 422, or null when the failure is not one the fields can show. */
export function serverFieldErrors(error: unknown): FormErrors | null {
  if (!(error instanceof ApiError) || error.code !== "validation_error" || !error.fields) return null;
  const errors: FormErrors = {};
  if ("name" in error.fields) errors.name = MESSAGES.nameMissing;
  if ("birth_date" in error.fields) errors.birth = MESSAGES.birthInFuture;
  return errors.name || errors.birth ? errors : null;
}

/** Banner title for a failed save that the fields cannot show (screen 25 for network and server). */
export function saveFailureTitle(error: unknown): string {
  const code = error instanceof ApiError ? error.code : "network_error";
  if (code === "network_error" || code === "internal_error") return MESSAGES.saveFailed;
  return errorMessage(code);
}

/**
 * The request may not have reached the server, or the server failed: the child may be stored
 * already, so a retry of the same payload resends the same id (AD-26).
 */
export function isRetryable(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  return error.code === "network_error" || error.status >= 500;
}

/** The trimmed payload of two saves is the same (the client id aside). */
export function samePayload(a: ChildCreate, b: ChildCreate): boolean {
  return (
    a.name === b.name &&
    a.birth_date === b.birth_date &&
    (a.nickname ?? null) === (b.nickname ?? null) &&
    (a.comment ?? null) === (b.comment ?? null)
  );
}

/**
 * Screens 22–25: "Hvem skal du logge for?". A live preview card, name, birth date and the two
 * optional fields. "Lagre og start" is always enabled; the rules run when it is tapped and
 * then follow every keystroke. A failed save keeps the input and offers "Prøv igjen".
 */
export function NewChildForm() {
  const [name, setName] = useState("");
  const [birthText, setBirthText] = useState("");
  const [nickname, setNickname] = useState("");
  const [comment, setComment] = useState("");
  const [checked, setChecked] = useState(false);
  const create = useCreateChild();
  const signOut = useLogout();
  // The body of a save that failed in a retryable way: its id is reused only for the same payload.
  const kept = useRef<ChildCreate | null>(null);
  // isPending reaches the render a tick later; a fast double tap must not send twice.
  const inFlight = useRef(false);

  const today = localToday();
  const birthDate = parseNbDate(birthText);
  const previewBirth = birthDate && birthDate <= today ? birthDate : null;
  const localErrors = checked ? validateChild(name, birthText, today) : {};
  const serverErrors = serverFieldErrors(create.error);
  const errors: FormErrors = { name: localErrors.name ?? serverErrors?.name, birth: localErrors.birth ?? serverErrors?.birth };
  const saveFailed = create.isError && !serverErrors;
  const busy = create.isPending || create.isSuccess;
  // A failed tap (the local rules, or a 422) takes focus to the first invalid field.
  const { ref, focusFirstInvalid } = useFocusFirstInvalid(serverErrors ? create.error : null);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || inFlight.current) return;
    setChecked(true);
    const found = validateChild(name, birthText, localToday());
    if (found.name || found.birth) {
      create.reset();
      focusFirstInvalid();
      return;
    }
    const payload: ChildCreate = {
      name: name.trim(),
      birth_date: parseNbDate(birthText)!,
      nickname: nickname.trim() || null,
      comment: comment.trim() || null,
    };
    // AD-26: a retry of the unchanged payload resends the kept id, so a save whose reply was
    // lost is not stored twice. Any other save is a new child with a new id.
    const body = kept.current && samePayload(kept.current, payload) ? kept.current : { ...payload, id: newClientId() };
    kept.current = null;
    inFlight.current = true;
    create.mutate(body, {
      onSettled: () => {
        inFlight.current = false;
      },
      onError: (error) => {
        if (isRetryable(error)) kept.current = body;
      },
    });
  }

  // A server rejection of one field clears once that field is edited.
  function edited(field: keyof FormErrors) {
    if (serverErrors?.[field]) create.reset();
  }

  return (
    <>
      <ScreenHeader title="Hvem skal du logge for?" subline="Navn og fødselsdato er nok for å starte." />
      <FormBlock>
        {saveFailed ? <Banner kind="error" title={saveFailureTitle(create.error)} /> : null}
        <ChildCard name={name} birthDate={previewBirth} today={today} />
        <form ref={ref} className="flex flex-col gap-stack pt-2" onSubmit={onSubmit} noValidate>
          <Field
            label="Navn"
            name="name"
            autoComplete="off"
            placeholder="For eksempel Emma"
            maxLength={NAME_MAX}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              edited("name");
            }}
            note="Vises bare i appen. KI-en får aldri navnet."
            error={errors.name}
          />
          <Field
            label="Fødselsdato"
            name="birth_date"
            autoComplete="off"
            inputMode="decimal"
            placeholder="dd.mm.åååå"
            maxLength={12}
            value={birthText}
            onChange={(e) => {
              setBirthText(e.target.value);
              edited("birth");
            }}
            error={errors.birth}
          />
          <Field
            label="Kallenavn (valgfritt)"
            name="nickname"
            autoComplete="off"
            placeholder="Legg til kallenavn"
            maxLength={NICKNAME_MAX}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
          />
          <Field
            label="Kommentar (valgfritt)"
            name="comment"
            autoComplete="off"
            placeholder="For eksempel noe du vil huske"
            maxLength={COMMENT_MAX}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <PrimaryButton type="submit" icon={saveFailed ? "retry" : "check"} disabled={busy} className="mt-2">
            {saveFailed ? "Prøv igjen" : "Lagre og start"}
          </PrimaryButton>
        </form>
        {signOut.error ? (
          <Banner kind="error" title={errorMessage(signOut.error instanceof ApiError ? signOut.error.code : "network_error")} />
        ) : null}
        <div className="flex items-center justify-between gap-3 pl-2">
          <p className="text-body-sm text-ink-sub">Feil konto?</p>
          <TextLink type="button" onClick={() => signOut.mutate()} disabled={signOut.isPending}>
            Logg ut
          </TextLink>
        </div>
      </FormBlock>
    </>
  );
}
