export type TimingMilestone =
  | "session_started"
  | "first_screen_placed"
  | "scale_set"
  | "product_chosen"
  | "cabinet_grid_toggled"
  | "share_created"
  | "export_completed";

export interface TimingEventRecord {
  milestone: TimingMilestone;
  timestamp: string;
  elapsedSecFromStart: number;
}

const TIMING_STORAGE_KEY = "ledview_timing_events_v1";
const SESSION_START_KEY = "ledview_session_start_ms_v1";

export function startTimingSessionIfNeeded(): void {
  if (typeof window === "undefined") return;
  try {
    if (!window.sessionStorage.getItem(SESSION_START_KEY)) {
      window.sessionStorage.setItem(SESSION_START_KEY, String(Date.now()));
    }
  } catch {
    // ignore
  }
}

export function logTimingEvent(milestone: TimingMilestone): void {
  if (typeof window === "undefined") return;
  try {
    startTimingSessionIfNeeded();
    const startMs = parseInt(
      window.sessionStorage.getItem(SESSION_START_KEY) || String(Date.now()),
      10
    );
    const elapsedSecFromStart = Number(((Date.now() - startMs) / 1000).toFixed(1));
    const raw = window.localStorage.getItem(TIMING_STORAGE_KEY);
    const existing: TimingEventRecord[] = raw ? (JSON.parse(raw) as TimingEventRecord[]) : [];
    existing.push({
      milestone,
      timestamp: new Date().toISOString(),
      elapsedSecFromStart,
    });
    // Keep last 200 events
    window.localStorage.setItem(TIMING_STORAGE_KEY, JSON.stringify(existing.slice(-200)));
  } catch {
    // ignore storage errors
  }
}

export function getTimingEvents(): TimingEventRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TIMING_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as TimingEventRecord[]) : [];
  } catch {
    return [];
  }
}
