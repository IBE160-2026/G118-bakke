import Link from "next/link";

/**
 * "Ny her? Opprett konto" / "Har du konto? Logg inn": the quiet way between the two signed-out
 * screens. A text link because the story asks for one; ink, not navy, so the navy underlined
 * link stays reserved for "Logg ut" (DESIGN.md). The link is a 44 px target.
 */
export function AuthSwitch({ question, href, label }: { question: string; href: string; label: string }) {
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-1 text-body-sm text-ink-sub">
      <span>{question}</span>
      <Link
        href={href}
        className="inline-flex min-h-11 min-w-11 items-center justify-center px-1 text-title text-ink underline underline-offset-4 active:text-ink-sub"
      >
        {label}
      </Link>
    </p>
  );
}
