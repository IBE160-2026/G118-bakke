"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Banner } from "@/components/ui/banner";
import { PrimaryButton } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { Field } from "@/components/ui/field";
import { FormBlock } from "@/components/ui/layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { DIAPERS_PATH, safeReturnPath } from "@/lib/routes";
import { formatClock, formatDate, formatDayHeading, isIsoDate, localToday } from "@/lib/time";
import { useNow } from "@/lib/use-now";
import { useActiveChild } from "@/modules/children/hooks";
import { shownTime, withKind } from "../form";
import { COLOUR_OPTIONS, COMMENT_MAX, CONSISTENCY_OPTIONS, DIAPER_MESSAGES, hasDetails, KIND_OPTIONS } from "../messages";
import { useDiaperSave } from "../use-diaper-save";

export type NewDiaperScreenProps = { dato?: string | null; fra?: string | null };

/**
 * `?dato=` when it is a real date before the device's today, else null (ISO dates sort as
 * text). Today itself is the normal form: the time follows the clock.
 */
export function parseDato(raw: string | null | undefined, now: Date = new Date()): string | null {
  return isIsoDate(raw) && raw < localToday(now) ? raw : null;
}

/**
 * `/bleier/ny` (Story 7.4): "Tid" (now, or empty on a past `?dato=` day), the "Type" chips
 * Våt / Skitten / Begge, "Farge" and "Konsistens" for Skitten or Begge, "Kommentar", and
 * "Lagre bleieskift". Saving and the header back return to `fra` (one of the app's screens),
 * else the Bleie tab.
 */
export function NewDiaperScreen({ dato: rawDato, fra }: NewDiaperScreenProps) {
  const router = useRouter();
  const { child } = useActiveChild();
  // Only HH:MM is shown; the tap instant is read at submit.
  const now = useNow(60_000);
  const [dato] = useState(() => parseDato(rawDato));
  const back = safeReturnPath(fra, DIAPERS_PATH);
  const subline = dato ? formatDate(dato) : `${formatDayHeading(now)} · ${formatClock(now.toISOString())}`;

  return (
    <>
      <ScreenHeader title={DIAPER_MESSAGES.title} subline={subline} back={back} />
      {child ? <DiaperForm key={child.id} childId={child.id} dato={dato} now={now} onSaved={() => router.replace(back)} /> : null}
    </>
  );
}

type DiaperFormProps = { childId: string; dato: string | null; now: Date; onSaved: () => void };

function DiaperForm({ childId, dato, now, onSaved }: DiaperFormProps) {
  const save = useDiaperSave({ childId, dato, onSaved });
  const { state, errors } = save;
  const time = shownTime(state, now, dato);
  const details = hasDetails(state.kind);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.submit();
  }

  return (
    <FormBlock>
      <form ref={save.formRef} className="flex flex-col gap-stack" onSubmit={onSubmit} noValidate aria-busy={save.pending || undefined}>
        {save.retrying ? (
          <Banner key={save.failures} kind="error" title={DIAPER_MESSAGES.saveFailed} lines={[DIAPER_MESSAGES.saveKept]} />
        ) : null}
        {save.message ? <Banner kind="error" title={save.message} /> : null}
        <Field
          label={DIAPER_MESSAGES.time}
          type="time"
          name="changed_at"
          value={time}
          required={dato !== null}
          disabled={save.locked}
          onFocus={() => {
            // Tapped into: stop following the clock so the value does not move under the parent.
            if (state.time === null && !dato && time) save.edit({ ...state, time }, { freeze: true });
          }}
          onChange={(e) => save.edit({ ...state, time: e.target.value })}
          error={errors.changed_at}
          // A narrow field, but the help under it may use the whole width (no three-line error).
          className="w-[130px] tabular-nums"
        />
        <ChoiceChips
          label={DIAPER_MESSAGES.kind}
          options={KIND_OPTIONS}
          value={state.kind}
          onChange={(kind) => save.edit(withKind(state, kind))}
          role="diaper"
          name="kind"
          disabled={save.locked}
          error={errors.kind}
        />
        {details ? (
          <>
            <ChoiceChips
              label={DIAPER_MESSAGES.colour}
              options={COLOUR_OPTIONS}
              value={state.colour}
              onChange={(colour) => save.edit({ ...state, colour })}
              role="diaper"
              name="colour"
              disabled={save.locked}
              error={errors.colour}
              columns={3}
            />
            <ChoiceChips
              label={DIAPER_MESSAGES.consistency}
              options={CONSISTENCY_OPTIONS}
              value={state.consistency}
              onChange={(consistency) => save.edit({ ...state, consistency })}
              role="diaper"
              name="consistency"
              disabled={save.locked}
              error={errors.consistency}
            />
          </>
        ) : null}
        <Field
          label={DIAPER_MESSAGES.comment}
          name="comment"
          value={state.comment}
          maxLength={COMMENT_MAX}
          autoComplete="off"
          disabled={save.locked}
          onChange={(e) => save.edit({ ...state, comment: e.target.value })}
          error={errors.comment}
        />
        <div className="flex flex-col gap-2 pt-3">
          <PrimaryButton
            type="submit"
            icon={save.retrying ? "retry" : "check"}
            disabled={save.locked}
            aria-busy={save.pending || undefined}
          >
            {save.retrying ? DIAPER_MESSAGES.retry : DIAPER_MESSAGES.save}
          </PrimaryButton>
        </div>
      </form>
    </FormBlock>
  );
}
