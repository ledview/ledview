"use client";

import { Check, Upload, PlusSquare, Ruler, Share2 } from "lucide-react";

export type EditorWorkflowStep = 1 | 2 | 3 | 4;

interface StepGuideBarProps {
  currentStep: EditorWorkflowStep;
  hasBackground: boolean;
  hasScreen: boolean;
  hasRealSize: boolean;
  onPrimaryAction: (step: EditorWorkflowStep) => void;
  onSelectStep?: (step: EditorWorkflowStep) => void;
}

const STEPS: {
  id: EditorWorkflowStep;
  label: string;
  primaryCta: string;
}[] = [
  { id: 1, label: "1 Photo", primaryCta: "Upload photo" },
  { id: 2, label: "2 Screen", primaryCta: "Place screen" },
  { id: 3, label: "3 Size and product", primaryCta: "Set real size" },
  { id: 4, label: "4 Send", primaryCta: "Send to customer" },
];

export function StepGuideBar({
  currentStep,
  hasBackground,
  hasScreen,
  hasRealSize,
  onPrimaryAction,
  onSelectStep,
}: StepGuideBarProps) {
  const isDone = (stepId: EditorWorkflowStep) => {
    if (stepId === 1) return hasBackground;
    if (stepId === 2) return hasScreen;
    if (stepId === 3) return hasRealSize;
    return false;
  };

  const activeConfig = STEPS.find((s) => s.id === currentStep) ?? STEPS[0];

  const renderPrimaryIcon = () => {
    if (currentStep === 1) return <Upload className="w-4 h-4" strokeWidth={1.5} />;
    if (currentStep === 2) return <PlusSquare className="w-4 h-4" strokeWidth={1.5} />;
    if (currentStep === 3) return <Ruler className="w-4 h-4" strokeWidth={1.5} />;
    return <Share2 className="w-4 h-4" strokeWidth={1.5} />;
  };

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="navigation"
      aria-label="Quote workflow steps"
    >
      <div className="hidden lg:flex items-center gap-1 bg-[var(--bg)] border border-[var(--edge)] rounded-[6px] p-0.5">
        {STEPS.map((step) => {
          const active = step.id === currentStep;
          const done = isDone(step.id) && !active;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => onSelectStep?.(step.id)}
              aria-current={active ? "step" : undefined}
              data-testid={`workflow-step-${step.id}`}
              className={`min-h-[40px] px-2 rounded-[6px] text-[13px] font-medium inline-flex items-center gap-1 transition-colors duration-150 whitespace-nowrap ${
                active
                  ? "bg-[var(--raised)] text-[var(--text)] border border-[var(--accent)]"
                  : done
                  ? "text-[var(--ok)] hover:bg-[var(--raised)] border border-transparent"
                  : "text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--raised)] border border-transparent"
              }`}
            >
              {done && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />}
              <span>{step.label}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => onPrimaryAction(currentStep)}
        data-testid="workflow-primary-cta"
        className="min-h-[40px] px-3.5 rounded-[6px] bg-[var(--accent)] hover:opacity-90 text-[var(--accent-ink)] text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer shrink-0"
      >
        {renderPrimaryIcon()}
        <span>{activeConfig.primaryCta}</span>
      </button>
    </div>
  );
}
