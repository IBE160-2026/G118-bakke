import { AuthShell } from "@/components/ui/layout";

// Placeholder until Story 1.3 turns `/` into a redirect to /oversikt or /logg-inn.
export default function Home() {
  return (
    <AuthShell>
      <div className="flex flex-col gap-2 px-inset pt-16">
        <h1 className="text-wordmark text-ink">Barneloggen</h1>
        <p className="text-[14px] text-ink-sub">Søvn og måltider, logget på sekunder.</p>
      </div>
    </AuthShell>
  );
}
