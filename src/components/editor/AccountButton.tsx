"use client";

import React, { useEffect, useState } from "react";
import { UserCheck, User } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function AccountButton() {
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    if (!sb) return;
    void sb.auth.getUser().then(({ data }) => {
      if (data.user?.email) {
        setSignedInEmail(data.user.email);
      }
    });
  }, []);

  const handleSendMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      setStatusMsg(data.ok ? data.message ?? "Check your inbox." : data.error ?? "Unable to send link.");
    } catch {
      setStatusMsg("Network error sending magic link.");
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    const sb = getSupabaseBrowserClient();
    if (sb) {
      await sb.auth.signOut();
    }
    document.cookie = "lv_sb_access_token=; path=/; max-age=0; SameSite=Lax";
    setSignedInEmail(null);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-[40px] px-2.5 rounded-[6px] bg-[var(--raised)] hover:opacity-90 border border-[var(--edge)] text-[13px] font-medium text-[var(--text)] flex items-center gap-1.5"
        title={signedInEmail ? `Signed in as ${signedInEmail}` : "Sign in via email magic link (local autosave stays active without signing in)"}
      >
        {signedInEmail ? (
          <UserCheck className="size-4 text-[var(--ok)]" strokeWidth={1.5} />
        ) : (
          <User className="size-4 text-[var(--text-2)]" strokeWidth={1.5} />
        )}
        <span className="hidden xl:inline">{signedInEmail ? "Account" : "Sign in"}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[var(--panel)] border border-[var(--edge)] rounded-[6px] max-w-md w-full p-5 text-[var(--text)] space-y-3 text-[13px]">
            <div className="flex items-center justify-between border-b border-[var(--edge)] pb-2">
              <h3 className="font-semibold text-[15px]">Dealer Account</h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="min-h-[36px] px-2.5 rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] text-[var(--text)]"
              >
                Close
              </button>
            </div>

            {signedInEmail ? (
              <div className="space-y-3">
                <p className="text-[var(--text-2)]">
                  Signed in as <strong className="text-[var(--text)]">{signedInEmail}</strong>
                </p>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="min-h-[40px] px-4 rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] text-[var(--text)] font-medium"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <form onSubmit={handleSendMagicLink} className="space-y-3">
                <p className="text-[var(--text-2)]">
                  Enter your email to receive a one-time magic sign-in link for cloud saves and dealer share tracking. Local browser autosave and `.ledview` files continue working offline without an account.
                </p>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="dealer@company.com"
                  className="w-full min-h-[40px] rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] px-3 text-[14px] text-[var(--text)]"
                />
                {statusMsg && <p className="text-[var(--accent)] text-[13px]">{statusMsg}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] px-4 rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  {busy ? "Sending..." : "Email magic link"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
