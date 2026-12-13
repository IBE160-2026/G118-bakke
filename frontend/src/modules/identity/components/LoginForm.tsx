"use client";

import { useState, type FormEvent } from "react";
import { Pictogram } from "@/components/pictograms";
import { Banner } from "@/components/ui/banner";
import { PrimaryButton, SecondaryButton } from "@/components/ui/button";
import { Field, useFocusFirstInvalid } from "@/components/ui/field";
import { FormBlock } from "@/components/ui/layout";
import { ROLES, ROLE_CLASS, ROLE_PICTOGRAM } from "@/components/ui/roles";
import { ApiError } from "@/lib/api/client";
import { errorMessage } from "@/lib/errors";
import { REGISTER_PATH } from "@/lib/routes";
import { useDemoLogin, useLogin } from "../hooks";
import { AuthSwitch } from "./AuthSwitch";

/** What the banner says for a failed sign-in or demo start (screen 18 for wrong credentials). */
export function signInFailure(error: unknown): { title: string; lines: string[]; wrongCredentials: boolean } {
  if (error instanceof ApiError && error.code === "invalid_credentials") {
    return { title: "Feil e-post eller passord", lines: ["Prøv igjen, eller bruk demo-kontoen."], wrongCredentials: true };
  }
  const code = error instanceof ApiError ? error.code : "network_error";
  return { title: errorMessage(code), lines: [], wrongCredentials: false };
}

/**
 * Screens 01 and 18: e-mail and password, "Logg inn", then "Prøv demo" below a divider, and
 * the quiet "Opprett konto" link last (Story 1.6).
 */
export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const signIn = useLogin();
  const demo = useDemoLogin();
  const pending = signIn.isPending || demo.isPending || signIn.isSuccess || demo.isSuccess;
  const failed = signIn.error ?? demo.error;
  const failure = failed ? signInFailure(failed) : null;
  // Wrong credentials mark Passord: focus goes there, so its error is read.
  const { ref } = useFocusFirstInvalid(failed);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    demo.reset();
    signIn.mutate({ email, password });
  }

  function onDemo() {
    if (pending) return;
    signIn.reset();
    demo.mutate();
  }

  return (
    <div className="flex flex-col gap-8 pt-12">
      <div className="flex flex-col gap-4 px-inset">
        <div className="flex gap-1.5" aria-hidden="true">
          {ROLES.map((role) => (
            <span key={role} className={`flex size-7 items-center justify-center rounded-mini ${ROLE_CLASS[role].fill} ${ROLE_CLASS[role].ink}`}>
              <Pictogram name={ROLE_PICTOGRAM[role]} size={18} />
            </span>
          ))}
        </div>
        <div className="flex flex-col gap-1">
          <h1 className="text-wordmark text-ink">Barneloggen</h1>
          <p className="text-title font-normal text-ink-sub">Søvn, måltider og bleier, logget på sekunder.</p>
        </div>
      </div>

      <FormBlock>
        {failure ? <Banner kind="error" title={failure.title} lines={failure.lines} /> : null}
        <form ref={ref} className="flex flex-col gap-stack" onSubmit={onSubmit} noValidate>
          <Field
            label="E-post"
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            placeholder="navn@eksempel.no"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            label="Passord"
            type="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={failure?.wrongCredentials ? "Sjekk e-post og passord." : undefined}
          />
          <PrimaryButton type="submit" disabled={pending || !email.trim() || !password} helper={!pending ? "Fyll inn e-post og passord" : undefined}>
            Logg inn
          </PrimaryButton>
        </form>

        <div className="flex items-center gap-3 py-2" aria-hidden="true">
          <span className="h-px flex-1 bg-control-edge" />
          <span className="text-body-sm text-ink-sub">eller</span>
          <span className="h-px flex-1 bg-control-edge" />
        </div>
        <SecondaryButton type="button" icon="sun" onClick={onDemo} disabled={pending} aria-describedby="demo-note">
          Prøv demo
        </SecondaryButton>
        <p id="demo-note" className="text-center text-body-sm text-ink-sub">
          Fiktive data. Ingen konto eller nøkkel trengs.
        </p>
        <AuthSwitch question="Ny her?" href={REGISTER_PATH} label="Opprett konto" />
      </FormBlock>
    </div>
  );
}
