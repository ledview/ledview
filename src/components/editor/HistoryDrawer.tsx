"use client";

import React, { useState } from "react";
import { Clock, FolderPlus, Pencil, Check, Trash2, X, Image as ImageIcon, Layers } from "lucide-react";
import type { SavedProjectRecord } from "@/lib/storage/projectHistoryStore";

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  projects: SavedProjectRecord[];
  activeProjectId: string;
  onOpenProject: (record: SavedProjectRecord) => Promise<boolean>;
  onDeleteProject: (id: string) => Promise<boolean>;
  onRenameProject: (id: string, name: string) => Promise<boolean>;
  onNewProject: () => void;
}

export function HistoryDrawer({
  open,
  onClose,
  projects,
  activeProjectId,
  onOpenProject,
  onDeleteProject,
  onRenameProject,
  onNewProject,
}: HistoryDrawerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!open) return null;

  const startRename = (record: SavedProjectRecord) => {
    setEditingId(record.id);
    setDraftName(record.name);
  };

  const commitRename = async (id: string) => {
    if (draftName.trim()) {
      await onRenameProject(id, draftName.trim());
    }
    setEditingId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Saved project history"
    >
      <div className="bg-[var(--panel)] border border-[var(--edge)] rounded-[6px] max-w-2xl w-full max-h-[82vh] flex flex-col text-[var(--text)] shadow-xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--edge)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="size-4 text-[var(--accent)]" strokeWidth={1.6} />
            <div>
              <h2 className="font-semibold text-[15px] text-[var(--text)] leading-tight">
                Saved History
              </h2>
              <p className="text-[12px] text-[var(--text-2)]">
                {projects.length} local {projects.length === 1 ? "project" : "projects"} saved in this browser
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="history-new-project-btn"
              onClick={() => {
                onNewProject();
                onClose();
              }}
              className="min-h-[36px] px-3 rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] hover:border-[var(--accent)] text-[13px] font-medium text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FolderPlus className="size-3.5 text-[var(--accent)]" strokeWidth={1.6} />
              <span>New project</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close history"
              className="min-h-[36px] min-w-[36px] rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] text-[var(--text-2)] hover:text-[var(--text)] inline-flex items-center justify-center cursor-pointer"
            >
              <X className="size-4" strokeWidth={1.6} />
            </button>
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {projects.length === 0 ? (
            <div className="py-10 text-center space-y-2 text-[13px] text-[var(--text-2)]">
              <p className="text-[var(--text)] font-medium">No saved projects yet</p>
              <p>
                Upload a site photo or start a Plan scene — LedView autosaves every edit here so you can reopen it anytime.
              </p>
            </div>
          ) : (
            projects.map((record) => {
              const isActive = record.id === activeProjectId;
              const isEditing = editingId === record.id;
              return (
                <div
                  key={record.id}
                  data-testid={`history-item-${record.id}`}
                  className={`p-3.5 rounded-[6px] border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isActive
                      ? "border-[var(--accent)] bg-[var(--raised)]"
                      : "border-[var(--edge)] bg-[var(--bg)] hover:border-[var(--text-2)]/50"
                  }`}
                >
                  <div className="min-w-0 flex items-start gap-3">
                    <div className="size-9 rounded-[6px] border border-[var(--edge)] bg-[var(--panel)] flex items-center justify-center shrink-0 text-[var(--accent)] mt-0.5">
                      {record.hasPhoto ? (
                        <ImageIcon className="size-4" strokeWidth={1.5} />
                      ) : (
                        <Layers className="size-4" strokeWidth={1.5} />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void commitRename(record.id);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                            autoFocus
                            className="h-7 px-2 rounded-[4px] border border-[var(--accent)] bg-[var(--panel)] text-[13px] text-[var(--text)] outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void commitRename(record.id)}
                            aria-label="Save name"
                            className="size-7 rounded-[4px] bg-[var(--accent)] text-[var(--accent-ink)] inline-flex items-center justify-center cursor-pointer"
                          >
                            <Check className="size-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-[14px] text-[var(--text)] truncate">
                            {record.name}
                          </span>
                          {isActive && (
                            <span className="px-1.5 py-0.5 rounded-[4px] bg-[var(--accent)]/15 text-[var(--accent)] text-[11px] font-medium">
                              Open now
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => startRename(record)}
                            aria-label={`Rename ${record.name}`}
                            className="text-[var(--text-2)] hover:text-[var(--text)] cursor-pointer"
                          >
                            <Pencil className="size-3" />
                          </button>
                        </div>
                      )}

                      <div className="text-[12px] text-[var(--text-2)] spec-num flex items-center gap-2 flex-wrap">
                        <span>{record.summary}</span>
                        <span>·</span>
                        <span>{formatRelativeTime(record.updatedAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === record.id}
                      onClick={async () => {
                        setBusyId(record.id);
                        await onOpenProject(record);
                        setBusyId(null);
                        onClose();
                      }}
                      className="min-h-[34px] px-3 rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] text-[12px] font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      {busyId === record.id ? "Opening..." : isActive ? "Reload" : "Open"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteProject(record.id)}
                      aria-label={`Delete ${record.name}`}
                      className="min-h-[34px] min-w-[34px] rounded-[6px] border border-[var(--edge)] bg-[var(--panel)] text-[var(--text-2)] hover:text-[var(--bad)] hover:border-[var(--bad)] inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
