import Link from "next/link";

export default function PrivacyPage() {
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
        <h1 className="text-3xl font-semibold text-[var(--ink)]">Privacy Notice</h1>
        <section className="space-y-3 max-w-[65ch]">
          <h2 className="text-xl font-semibold text-[var(--ink)]">1. Local Browser Projects</h2>
          <p className="text-[var(--ink-2)]">
            When you edit mockups without signing in, your site photos, cabinet layouts, and exported PDFs stay in your browser and local `.ledview` files.
          </p>
          <h2 className="text-xl font-semibold text-[var(--ink)]">2. Shared Customer Links</h2>
          <p className="text-[var(--ink-2)]">
            Creating a customer share link stores only the non-pricing mockup visuals and hardware specification needed to display the read-only client page. Internal dealer unit pricing is omitted from public share responses.
          </p>
          <h2 className="text-xl font-semibold text-[var(--ink)]">3. Beta Notification Emails</h2>
          <p className="text-[var(--ink-2)]">
            Emails submitted through the launch notification form are used solely to announce plan availability.
          </p>
        </section>
      </main>
    </div>
  );
}
