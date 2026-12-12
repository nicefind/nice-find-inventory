"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface StepperStep {
  id: string;
  label: string;
  hint?: string;
  /** Optional count shown next to the label, e.g. items in that stage. */
  count?: number | null;
}

interface StepperProps {
  steps: StepperStep[];
  /** Index of the current step. */
  current: number;
  /** Steps that are complete (shown with a tick). */
  done?: number[];
  onStep?: (index: number) => void;
  /** Steps the user may jump to. Defaults to done + current. */
  reachable?: number[];
  className?: string;
}

/** A shadcn-style stepper: numbered circles joined by a line, current step
 *  in brand red, completed steps ticked. Horizontal on desktop, scrollable
 *  on phones. There is no stepper in the shadcn registry this app uses, so
 *  this is built in the same look and feel (same radius, borders, muted
 *  text, primary accent). */
export function Stepper({ steps, current, done = [], onStep, reachable, className }: StepperProps) {
  return (
    <ol
      className={cn(
        "flex items-start gap-1 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
      aria-label="Shoot flow progress"
    >
      {steps.map((step, i) => {
        const isDone = done.includes(i);
        const isCurrent = i === current;
        const isClickable = Boolean(onStep) && (reachable ? reachable.includes(i) : isDone || i <= current);
        return (
          <li key={step.id} className="flex min-w-0 flex-1 items-start">
            <button
              type="button"
              disabled={!isClickable}
              onClick={() => onStep?.(i)}
              aria-current={isCurrent ? "step" : undefined}
              className={cn(
                "group flex min-w-0 flex-col items-center gap-1.5 rounded-lg px-1 py-1 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                isClickable ? "cursor-pointer" : "cursor-default",
              )}
            >
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums transition-colors",
                  isCurrent
                    ? "border-brand bg-brand text-brand-foreground"
                    : isDone
                      ? "border-brand bg-brand/10 text-brand"
                      : "border-border bg-muted/50 text-muted-foreground",
                )}
              >
                {isDone ? <Check className="size-4" /> : i + 1}
              </span>
              <span
                className={cn(
                  "w-full truncate text-xs font-medium",
                  isCurrent ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {step.label}
                {step.count !== null && step.count !== undefined ? ` (${step.count})` : ""}
              </span>
              {step.hint && (
                <span className="hidden w-full truncate text-[11px] text-muted-foreground sm:block">
                  {step.hint}
                </span>
              )}
            </button>
            {i < steps.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  "mt-4 h-px min-w-4 flex-1 sm:min-w-8",
                  isDone || i < current ? "bg-brand/60" : "bg-border",
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
