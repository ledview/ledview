import { escapeHtml } from "@/lib/security/mediaValidation";

export interface ShareApprovalEmailPayload {
  toEmail: string;
  shareId: string;
  shareTitle: string;
  decision: "approved" | "changes";
  reviewerName: string;
  comment: string;
  submittedAt: string;
  shareUrl: string;
}

export interface EmailSendResult {
  ok: boolean;
  provider: "console" | "resend";
  messageId?: string;
  error?: string;
}

export interface EmailProvider {
  readonly name: "console" | "resend";
  sendShareApprovalNotification(payload: ShareApprovalEmailPayload): Promise<EmailSendResult>;
}

const memoryOutbox: ShareApprovalEmailPayload[] = [];

export class ConsoleMemoryEmailProvider implements EmailProvider {
  readonly name = "console" as const;

  async sendShareApprovalNotification(
    payload: ShareApprovalEmailPayload
  ): Promise<EmailSendResult> {
    memoryOutbox.push(payload);
    if (memoryOutbox.length > 50) {
      memoryOutbox.shift();
    }
    return {
      ok: true,
      provider: "console",
      messageId: `local-${Date.now()}`,
    };
  }
}

export class ResendEmailProvider implements EmailProvider {
  readonly name = "resend" as const;
  private apiKey: string;
  private fromAddress: string;

  constructor(apiKey: string, fromAddress: string) {
    this.apiKey = apiKey;
    this.fromAddress = fromAddress;
  }

  async sendShareApprovalNotification(
    payload: ShareApprovalEmailPayload
  ): Promise<EmailSendResult> {
    const verb = payload.decision === "approved" ? "Approved" : "Requested changes on";
    const safeTitle = payload.shareTitle.replace(/[\r\n]+/g, " ").slice(0, 200);
    const safeName = payload.reviewerName.replace(/[\r\n]+/g, " ").slice(0, 120);
    const safeComment = payload.comment.slice(0, 1000);
    const subject = `LedView: ${safeName} ${verb.toLowerCase()} "${safeTitle}"`;
    const text = [
      `${safeName} ${verb.toLowerCase()} your customer preview link.`,
      "",
      `Decision: ${payload.decision.toUpperCase()}`,
      `Title: ${safeTitle}`,
      safeComment ? `Comment: ${safeComment}` : "Comment: (none)",
      `Timestamp: ${payload.submittedAt}`,
      `Preview link: ${payload.shareUrl}`,
    ].join("\n");
    const html = [
      `<p><strong>${escapeHtml(safeName)}</strong> ${escapeHtml(verb.toLowerCase())} your customer preview link.</p>`,
      `<p><strong>Decision:</strong> ${escapeHtml(payload.decision.toUpperCase())}<br/>`,
      `<strong>Title:</strong> ${escapeHtml(safeTitle)}<br/>`,
      `<strong>Comment:</strong> ${safeComment ? escapeHtml(safeComment) : "(none)"}<br/>`,
      `<strong>Timestamp:</strong> ${escapeHtml(payload.submittedAt)}</p>`,
      `<p><a href="${escapeHtml(payload.shareUrl)}">Open preview link</a></p>`,
    ].join("");

    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: this.fromAddress,
          to: [payload.toEmail],
          subject,
          text,
          html,
        }),
      });
      if (!res.ok) {
        const errBody = await res.text();
        return {
          ok: false,
          provider: "resend",
          error: `Resend API error ${res.status}: ${errBody.slice(0, 180)}`,
        };
      }
      const data = (await res.json()) as { id?: string };
      return { ok: true, provider: "resend", messageId: data.id };
    } catch (err) {
      return {
        ok: false,
        provider: "resend",
        error: err instanceof Error ? err.message : "Failed to send email",
      };
    }
  }
}

export function getEmailProvider(): EmailProvider {
  const mode = (process.env.EMAIL_PROVIDER || "console").trim().toLowerCase();
  const apiKey = process.env.RESEND_API_KEY?.trim() || "";
  const from =
    process.env.EMAIL_FROM?.trim() || "LedView Proposals <no-reply@example.com>";
  if (mode === "resend" && apiKey) {
    return new ResendEmailProvider(apiKey, from);
  }
  return new ConsoleMemoryEmailProvider();
}

export function getMemoryEmailOutboxForTests(): ShareApprovalEmailPayload[] {
  return [...memoryOutbox];
}

export function clearMemoryEmailOutboxForTests(): void {
  memoryOutbox.length = 0;
}
