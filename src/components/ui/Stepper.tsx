import React from 'react';
import { Check } from 'lucide-react';

export interface StepItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export function Stepper({
  steps,
  activeId,
  completedIds,
}: {
  steps: StepItem[];
  activeId: string;
  completedIds: string[];
}) {
  return (
    <div className="flex items-center justify-between border-b border-border overflow-x-auto">
      {steps.map((step) => {
        const isDone = completedIds.includes(step.id);
        const isActive = step.id === activeId;
        return (
          <div
            key={step.id}
            className={`relative flex flex-col items-center gap-1.5 px-4 py-3 min-w-[96px] transition-colors ${
              isActive
                ? 'text-primary'
                : isDone
                ? 'text-success'
                : 'text-muted'
            }`}
          >
            <div className="flex items-center justify-center w-6 h-6">
              {isDone ? <Check className="w-4 h-4 text-success" /> : step.icon}
            </div>
            <span className="text-[12px] font-medium whitespace-nowrap">
              {step.label}
            </span>
            {isActive && (
              <div className="absolute bottom-0 left-3 right-3 h-0.5 bg-accent rounded-full" />
            )}
          </div>
        );
      })}
    </div>
  );
}
