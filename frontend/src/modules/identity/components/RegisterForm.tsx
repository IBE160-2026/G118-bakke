"use client";

import { useState, type FormEvent } from "react";
import { Banner } from "@/components/ui/banner";
import { PrimaryButton } from "@/components/ui/button";
import { Field, useFocusFirstInvalid } from "@/components/ui/field";
import { FormBlock } from "@/components/ui/layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { ApiError } from "@/lib/api/client";
import { errorMessage } from "@/lib/errors";
import { LOGIN_PATH } from "@/lib/routes";
import { useRegister } from "../hooks";
import { AuthSwitch } from "./AuthSwitch";

export const PASSWORD_MIN = 8;
/** bcrypt reads at most 72 bytes; the server refuses longer passwords (422). */
export const PASSWORD_MAX_BYTES = 72;

export const MESSAGES = {
  emailMissing: "Skriv inn e-posten din.",
  emailInvalid: "Skriv en gyldig e-postadresse.",
  // Also what a retry after a lost 201 sees for the user's own new account, hence the way out.
  emailTaken: "Det finnes allerede en konto med denne e-posten. Logg inn i stedet.",
  passwordShort: `Passordet må ha minst ${PASSWORD_MIN} tegn.`,
  passwordLong: "Passordet er for langt.",
  passwordMismatch: "Passordene er ikke like.",
  /** A server 422 on the password the local rules did not catch. */
  passwordRejected: `Passordet må ha minst ${PASSWORD_MIN} tegn og kan ikke være for langt.`,
  saveFailed: "Fikk ikke opprettet kontoen – sjekk nettet",
} as const;

export type RegisterErrors = { email?: string; password?: string; repeat?: string };

const EMAIL_SHAPE = /^[^@\s]+@[^@\s]+$/;

/** The rules "Opprett konto" checks before any request. The server enforces the same (422). */
export function validateRegistration(email: string, password: string, repeat: string): RegisterErrors {
  const errors: RegisterErrors = {};
  const trimmed = email.trim();
  if (!trimmed) errors.email = MESSAGES.emailMissing;
  else if (!EMAIL_SHAPE.test(trimmed)) errors.email = MESSAGES.emailInvalid;
  // Characters as the server counts them (code points, so an emoji is one).
  if ([...password].length < PASSWORD_MIN) errors.password = MESSAGES.passwordShort;
  else if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) errors.password = MESSAGES.passwordLong;
  if (!errors.password && repeat !== password) errors.repeat = MESSAGES.passwordMismatch;
  return errors;
}

/** Field errors from a server answer (a taken email, or a 422 on a field), else null. */
export function serverFieldErrors(error: unknown): RegisterErrors | null {
  if (!(error instanceof ApiError) || !error.fields) return null;
  if (error.code === "conflict" && "email" in error.fields) return { email: MESSAGES.emailTaken };
  if (error.code !== "validation_error") return null;
  const errors: RegisterErrors = {};
  if ("email" in error.fields) errors.email = MESSAGES.emailInvalid;
  if ("password" in error.fields) errors.password = MESSAGES.passwordRejected;
  return errors.email || errors.password ? errors : null;
}

/** Banner title for a failed request the fields cannot show. */
export function registerFailureTitle(error: unknown): string {
  const code = error instanceof ApiError ? error.code : "network_error";
  if (code === "network_error" || code === "internal_error") return MESSAGES.saveFailed;
  return errorMessage(code);
}

const hasErrors = (e: RegisterErrors) => Boolean(e.email || e.password || e.repeat);

/**
 * Create an account: E-post, Passord and Gjenta passord. "Opprett konto" is always enabled; the
 * rules run when it is tapped and then follow every keystroke. A taken email shows under
 * E-post; a failed request keeps the input and turns the button into "Prøv igjen". Success
 * is signed in and lands on /barn/ny (Story 1.4).
 */
export function RegisterForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [checked, setChecked] = useState(false);
  const signUp = useRegister();

  const local = checked ? validateRegistration(email, password, repeat) : {};
  const server = serverFieldErrors(signUp.error);
  const errors: RegisterErrors = {
    email: local.email ?? server?.email,
    password: local.password ?? server?.password,
    repeat: local.repeat,
  };
  const failed = signUp.isError && !server;
  const busy = signUp.isPending || signUp.isSuccess;
  // A failed tap (the local rules, or a server answer on a field) takes focus to the first
  // invalid field. A banner-only failure leaves focus where it is.
  const { ref, focusFirstInvalid } = useFocusFirstInvalid(server ? signUp.error : null);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setChecked(true);
    if (hasErrors(validateRegistration(email, password, repeat))) {
      signUp.reset();
      focusFirstInvalid();
      return;
    }
    signUp.mutate({ email: email.trim(), password });
  }

  // A server rejection of a field clears once that field is edited.
  function edited(field: keyof RegisterErrors) {
    if (server?.[field]) signUp.reset();
  }

  return (
    <>
      <ScreenHeader title="Opprett konto" subline="E-post og passord er alt som trengs." />
      <FormBlock>
        {failed ? <Banner kind="error" title={registerFailureTitle(signUp.error)} /> : null}
        <form ref={ref} className="flex flex-col gap-stack" onSubmit={onSubmit} noValidate>
          <Field
            label="E-post"
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            placeholder="navn@eksempel.no"
            maxLength={320}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              edited("email");
            }}
            error={errors.email}
          />
          <Field
            label="Passord"
            type="password"
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              edited("password");
            }}
            note={`Minst ${PASSWORD_MIN} tegn.`}
            error={errors.password}
          />
          <Field
            label="Gjenta passord"
            type="password"
            name="repeat"
            autoComplete="new-password"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            error={errors.repeat}
          />
          <PrimaryButton type="submit" icon={failed ? "retry" : "check"} disabled={busy} className="mt-2">
            {failed ? "Prøv igjen" : "Opprett konto"}
          </PrimaryButton>
        </form>
        <AuthSwitch question="Har du konto?" href={LOGIN_PATH} label="Logg inn" />
      </FormBlock>
    </>
  );
}
