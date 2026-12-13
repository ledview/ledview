export type ContentPerfStage =
  | "file_chosen"
  | "validation"
  | "read_memory"
  | "decode"
  | "resize"
  | "texture_upload"
  | "first_frame"
  | "state_update"
  | "autosave"
  | "undo_snapshot"
  | "inspector_render";

export interface ContentPerfEntry {
  stage: string;
  ts: number;
  detail?: string;
}

declare global {
  interface Window {
    __ledviewPerfLog?: ContentPerfEntry[];
  }
}

export function markContentStage(stage: ContentPerfStage | string, detail?: string): number {
  if (typeof performance === "undefined") return 0;
  try {
    performance.mark(`lv:${stage}`);
  } catch {
    // ignore invalid mark errors
  }
  const ts = performance.now();
  if (typeof window !== "undefined") {
    if (!window.__ledviewPerfLog) window.__ledviewPerfLog = [];
    window.__ledviewPerfLog.push({ stage, ts, detail });
    if (window.__ledviewPerfLog.length > 200) {
      window.__ledviewPerfLog.splice(0, window.__ledviewPerfLog.length - 200);
    }
  }
  return ts;
}

export function resetContentPerfLog(): void {
  if (typeof window !== "undefined") {
    window.__ledviewPerfLog = [];
  }
  if (typeof performance !== "undefined" && performance.clearMarks) {
    try {
      performance.clearMarks();
    } catch {
      // ignore
    }
  }
}
