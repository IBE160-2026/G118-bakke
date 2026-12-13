"use client";

import * as React from "react";
import Link from "next/link";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { Pictogram, type PictogramName } from "@/components/pictograms";
import { cn } from "@/lib/utils";

// shadcn Button, restyled to DESIGN.md (AD-23). Flat: no shadow, no ring; keyboard focus
// uses the global 2 px navy outline (UX-GAP1). Pressed = a slight tone change.
const buttonVariants = cva(
  "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2.5 whitespace-nowrap rounded-pill select-none transition-colors disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // Colours, heights and radii come from the DESIGN.md component tokens.
        primary:
          "h-(--button-primary-height) w-full rounded-(--button-primary-rounded) bg-(color:--button-primary-background-color) px-6 text-title-lg text-(color:--button-primary-text-color) active:bg-[color-mix(in_srgb,var(--button-primary-background-color),var(--color-ink)_45%)]",
        secondary:
          "w-full rounded-(--button-secondary-rounded) border-[1.5px] border-control-edge bg-(color:--button-secondary-background-color) px-5 text-title text-(color:--button-secondary-text-color) active:bg-quiet-lilac",
        danger:
          "h-(--button-danger-height) rounded-(--button-danger-rounded) bg-(color:--button-danger-background-color) px-5 text-title text-(color:--button-danger-text-color) active:bg-[color-mix(in_srgb,var(--button-danger-background-color),var(--color-error-ink)_50%)]",
        link: "h-11 px-1 text-title text-navy underline underline-offset-4 active:text-ink",
        back: "size-(--button-back-size) rounded-(--button-back-rounded) bg-(color:--button-back-background-color) p-0 text-(color:--button-back-text-color) active:bg-quiet-lilac",
      },
      size: {
        default: "",
        // Secondary heights (DESIGN.md): 52 default, 48 in the add row and under the
        // manual meal forms, 44 in compact empty states.
        regular: "h-(--button-secondary-height)",
        compact: "h-12",
        small: "h-11",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };

function Button({ className, variant, size, asChild = false, type, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      className={cn(buttonVariants({ variant, size }), className)}
      {...(asChild ? {} : { type: type ?? "button" })}
      {...props}
    />
  );
}

type WithIcon = { icon?: PictogramName };

// No asChild on the composed buttons: Slot takes exactly one child, and these render two.
export type PrimaryButtonProps = Omit<ButtonProps, "variant" | "size" | "asChild"> &
  WithIcon & {
    /** Shown below the button while it is disabled, saying why (DESIGN.md). */
    helper?: string;
  };

export function PrimaryButton({ icon, helper, children, disabled, className, ...props }: PrimaryButtonProps) {
  const helperId = React.useId();
  const showHelper = Boolean(disabled && helper);
  const describedBy = cn(props["aria-describedby"], showHelper && helperId) || undefined;
  // Always a fragment, so toggling `disabled` never remounts the button.
  return (
    <>
      <Button variant="primary" disabled={disabled} className={className} {...props} aria-describedby={describedBy}>
        {icon ? <Pictogram name={icon} size={24} /> : null}
        <span className="truncate">{children}</span>
      </Button>
      {showHelper ? (
        <p id={helperId} className="text-center text-body-sm text-ink-sub">
          {helper}
        </p>
      ) : null}
    </>
  );
}

export type SecondaryButtonProps = Omit<ButtonProps, "variant" | "asChild"> & WithIcon;

export function SecondaryButton({ icon, children, size = "regular", ...props }: SecondaryButtonProps) {
  return (
    <Button variant="secondary" size={size} {...props}>
      {icon ? <Pictogram name={icon} size={22} /> : null}
      <span className="truncate">{children}</span>
    </Button>
  );
}

export function DangerButton(props: Omit<ButtonProps, "variant" | "size">) {
  return <Button variant="danger" {...props} />;
}

/** Navy underlined text link. Reserved for leaving the session ("Logg ut"). */
export function TextLink(props: Omit<ButtonProps, "variant" | "size">) {
  return <Button variant="link" {...props} />;
}

export type BackButtonProps = (
  | {
      /**
       * Where "back" goes. Required: a screen opened from a deep link, a new tab or a login
       * redirect has no in-app history, so browser-history back could leave the app.
       */
      href: string;
      onClick?: never;
    }
  | {
      /** Back to an earlier step inside the same page (e.g. the meal draft, Story 4.4). Never history. */
      onClick: () => void;
      href?: never;
    }
) & {
  label?: string;
  className?: string;
};

export function BackButton({ href, onClick, label = "Tilbake", className }: BackButtonProps) {
  if (onClick) {
    return (
      <Button variant="back" aria-label={label} onClick={onClick} className={className}>
        <Pictogram name="back" size={24} />
      </Button>
    );
  }
  return (
    <Button variant="back" asChild className={className}>
      <Link href={href!} aria-label={label}>
        <Pictogram name="back" size={24} />
      </Link>
    </Button>
  );
}

export { Button, buttonVariants };
