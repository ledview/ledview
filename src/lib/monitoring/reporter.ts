export interface MonitoringContext {
  route?: string;
  action?: string;
  milestone?: string;
}

interface CapturedMonitoringError {
  message: string;
  route?: string;
  action?: string;
  timestamp: string;
}

const capturedForTests: CapturedMonitoringError[] = [];

export function isMonitoringEnabled(): boolean {
  return (
    process.env.MONITORING_ENABLED === "true" ||
    process.env.NEXT_PUBLIC_MONITORING_ENABLED === "true"
  );
}

/**
 * Privacy-safe error reporting helper.
 * Active only when MONITORING_ENABLED=true and SENTRY_DSN is configured;
 * never forwards local filenames, user emails, or cost fields.
 */
export function captureError(error: unknown, context: MonitoringContext = {}): void {
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : "Unknown error";

  if (process.env.NODE_ENV !== "production") {
    capturedForTests.push({
      message: message.slice(0, 240),
      route: context.route,
      action: context.action,
      timestamp: new Date().toISOString(),
    });
    if (capturedForTests.length > 50) capturedForTests.shift();
  }

  const dsn = process.env.SENTRY_DSN?.trim() || "";
  if (!isMonitoringEnabled() || !dsn) return;

  // Lightweight zero-SDK Sentry store dispatch when explicitly enabled in production
  try {
    const parsed = new URL(dsn);
    const projectId = parsed.pathname.replace(/^\//, "");
    const publicKey = parsed.username;
    if (!projectId || !publicKey || typeof fetch === "undefined") return;
    const storeUrl = `${parsed.protocol}//${parsed.host}/api/${projectId}/store/?sentry_key=${encodeURIComponent(
      publicKey
    )}&sentry_version=7`;
    void fetch(storeUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        platform: "javascript",
        level: "error",
        message: message.slice(0, 240),
        tags: {
          route: context.route || "unknown",
          action: context.action || "unknown",
        },
        timestamp: Math.floor(Date.now() / 1000),
      }),
    }).catch(() => {});
  } catch {
    // Ignore malformed DSN
  }
}

export function getCapturedErrorsForTests(): CapturedMonitoringError[] {
  return [...capturedForTests];
}
