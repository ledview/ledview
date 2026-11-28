import Link from "next/link";

export default function ContactPage() {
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
        <h1 className="text-3xl font-semibold text-[var(--ink)]">Contact</h1>
        <p className="text-[var(--ink-2)] max-w-[65ch]">
          Need supplier catalog onboarding help or want to report a site-photo calibration issue? Reach the LedView engineering desk at{" "}
          <span className="font-medium text-[var(--ink)]">support@ledview.app</span>.
        </p>
        <Link
          href="/"
          className="inline-flex items-center min-h-[40px] px-4 rounded-[6px] bg-[var(--ink)] text-[var(--paper)] text-[14px] font-medium"
        >
          Back to overview
        </Link>
      </main>
    </div>
  );
}
