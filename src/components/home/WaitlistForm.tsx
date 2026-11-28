"use client";

import { useState, type FormEvent } from "react";
import { Check, AlertCircle } from "lucide-react";

export function WaitlistForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("submitting");
    setMessage("");
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), source: "landing-pricing" }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; message?: string };
      if (!res.ok || !data.ok) {
        setStatus("error");
        setMessage(data.error ?? "Please enter a valid work email address.");
        return;
      }
      setStatus("done");
      setMessage(data.message ?? "Saved. We will notify you when paid plans launch.");
      setEmail("");
    } catch {
      setStatus("error");
      setMessage("Could not save right now. Please try again.");
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 max-w-md space-y-2" noValidate>
      <label
        htmlFor="waitlist-email"
        className="block text-[14px] font-medium text-[#16171A]"
      >
        Tell me when plans launch
      </label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          id="waitlist-email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@yourcompany.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="flex-1 min-h-[42px] px-3 rounded-[6px] border border-[#DEDAD0] bg-[#FFFFFF] text-[15px] text-[#16171A] placeholder:text-[#52565E] focus:outline-none focus:border-[#B85028]"
        />
        <button
          type="submit"
          disabled={status === "submitting"}
          className="min-h-[42px] px-4 rounded-[6px] bg-[#16171A] hover:bg-[#2B2D33] text-[#FFFFFF] text-[14px] font-medium transition-colors duration-150 disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028]"
        >
          {status === "submitting" ? "Saving..." : "Notify me"}
        </button>
      </div>
      {status === "done" && (
        <p className="inline-flex items-center gap-1.5 text-[14px] text-[#1F7A52] font-medium">
          <Check className="w-4 h-4" strokeWidth={1.5} />
          {message}
        </p>
      )}
      {status === "error" && (
        <p className="inline-flex items-center gap-1.5 text-[14px] text-[#B42318] font-medium">
          <AlertCircle className="w-4 h-4" strokeWidth={1.5} />
          {message}
        </p>
      )}
    </form>
  );
}
