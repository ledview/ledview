"use client";

import React, { useEffect, useState } from "react";
import JSZip from "jszip";
import { UserCheck, User, Download, Trash2 } from "lucide-react";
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

  const handleExportAllProjectsZip = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const zip = new JSZip();
      let count = 0;
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (!key) continue;
        if (key === "ledview_autosave_v1" || key.startsWith("ledview_project_")) {
          const val = window.localStorage.getItem(key);
          if (val) {
            zip.file(`${key.replace(/[^a-zA-Z0-9_-]/g, "_")}.ledview`, val);
            count++;
          }
        }
      }
      if (signedInEmail) {
        try {
          const res = await fetch("/api/projects");
          if (res.ok) {
            const payload = (await res.json()) as {
              projects?: Array<{ id: string; name?: string; project_json?: unknown }>;
            };
            for (const p of payload.projects || []) {
              const safeName = (p.name || p.id).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48);
              zip.file(`cloud-${safeName}-${p.id.slice(0, 8)}.ledview`, JSON.stringify(p.project_json ?? p, null, 2));
              count++;
            }
          }
        } catch {
          // Include local projects even if cloud fetch fails
        }
      }
      if (count === 0) {
        setStatusMsg("No saved projects found to export.");
        return;
      }
      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ledview-projects-backup-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg(`Exported ${count} project(s) as .zip.`);
    } catch {
      setStatusMsg("Failed to export projects ZIP. Please retry.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccountData = async () => {
    if (!window.confirm("Permanently delete all your cloud projects, photos, share links, and account?")) {
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/account/delete", { method: "DELETE" });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setStatusMsg(data.error || "Could not delete cloud data. Please retry.");
        return;
      }
      document.cookie = "lv_sb_access_token=; path=/; max-age=0; SameSite=Lax";
      setSignedInEmail(null);
      setStatusMsg("All cloud projects, photos, and shares have been deleted.");
    } catch {
      setStatusMsg("Network error deleting cloud data. Please retry.");
    } finally {
      setBusy(false);
    }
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
                {statusMsg && <p className="text-[var(--accent)] text-[13px]">{statusMsg}</p>}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={busy}
                    className="min-h-[40px] px-4 rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] text-[var(--text)] font-medium"
                  >
                    Sign out
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteAccountData}
                    disabled={busy}
                    data-testid="delete-account-data-btn"
                    className="min-h-[40px] px-3 rounded-[6px] border border-[#EF4444]/40 bg-[#EF4444]/10 text-[#FCA5A5] font-medium inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="size-3.5" />
                    Delete cloud data
                  </button>
                </div>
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

            <div className="pt-3 border-t border-[var(--edge)] flex items-center justify-between gap-2">
              <span className="text-[12px] text-[var(--text-3)]">Backup all local & cloud projects</span>
              <button
                type="button"
                onClick={handleExportAllProjectsZip}
                disabled={busy}
                data-testid="export-all-projects-btn"
                className="min-h-[36px] px-3 rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] text-[var(--text)] text-[12px] font-medium inline-flex items-center gap-1.5 hover:opacity-90"
              >
                <Download className="size-3.5" />
                Export all my projects (.zip)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
