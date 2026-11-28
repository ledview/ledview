"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { AUTH_COOKIE_NAME } from "@/lib/supabase/config";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [status, setStatus] = useState("Completing sign-in...");

  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    if (!sb) {
      setStatus("Cloud auth is not configured; returning to local studio mode.");
      return;
    }

    void sb.auth.getSession().then(({ data, error }) => {
      if (error || !data.session?.access_token) {
        setStatus("Could not confirm session from this link. Try requesting a fresh link from the editor.");
        return;
      }
      document.cookie = `${AUTH_COOKIE_NAME}=${encodeURIComponent(
        data.session.access_token
      )}; path=/; max-age=604800; SameSite=Lax`;
      setStatus("Signed in. Opening LedView editor...");
      setTimeout(() => router.replace("/editor"), 600);
    });
  }, [router]);

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex flex-col items-center justify-center p-6 font-sans text-[16px]">
      <div className="max-w-md w-full bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-6 text-center space-y-4">
        <h1 className="text-lg font-semibold">LedView Account</h1>
        <p className="text-[14px] text-[var(--ink-2)]">{status}</p>
        <Link
          href="/editor"
          className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-[6px] bg-[var(--ink)] text-[var(--paper)] text-[14px] font-medium"
        >
          Open editor
        </Link>
      </div>
    </div>
  );
}
