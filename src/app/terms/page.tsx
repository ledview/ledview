import Link from "next/link";

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] font-sans text-[17px]">
      <header className="max-w-4xl mx-auto px-6 py-5 border-b border-[var(--line)] flex items-center justify-between">
        <Link href="/" className="text-lg font-semibold tracking-tight text-[var(--ink)]">
          LEDVIEW
        </Link>
        <Link
          href="/editor"
          prefetch={false}
          className="min-h-[40px] px-4 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-[14px] font-medium inline-flex items-center hover:bg-[var(--paper)]"
        >
          Open the editor
        </Link>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-12 space-y-6">
        <p className="text-[13px] font-medium uppercase tracking-wider text-[#9A3D1A]">
          Draft — to be reviewed by a lawyer before launch
        </p>
        <h1 className="text-3xl font-semibold text-[var(--ink)]">Terms of Use</h1>
        <p className="text-[var(--ink-2)] max-w-[65ch]">
          LedView generates visual LED screen mockups and hardware estimates from user-supplied photos and product specifications.
        </p>
        <section className="space-y-3 max-w-[65ch]">
          <h2 className="text-xl font-semibold text-[var(--ink)]">1. Engineering &amp; Spec Verification</h2>
          <p className="text-[var(--ink-2)]">
            Default hardware products carry typical values marked clearly as typical. Dealers must confirm cabinet dimensions, power budgets, rigging loads, and structural mounting with their supplier datasheet and licensed site engineers prior to fabrication or installation.
          </p>
          <h2 className="text-xl font-semibold text-[var(--ink)]">2. Beta Service Availability</h2>
          <p className="text-[var(--ink-2)]">
            During beta, features are provided as-is without SLA guarantees. Keep local `.ledview` project backups of important proposals.
          </p>
        </section>
      </main>
    </div>
  );
}
