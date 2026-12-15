"use client";

import { useLanguage } from "@/contexts/language-context";
import { formatStepTime, formatUsd, formatVnd } from "@/lib/format";
import type { Step } from "@/lib/timeline";
import { cn } from "@/lib/utils";

const DOT: Record<Step["state"], string> = {
  done: "border-primary bg-primary",
  now: "border-primary bg-background border-[5px]",
  todo: "border-input bg-background",
  failed: "border-cancel bg-cancel",
};
const STATE_TEXT = {
  done: "stateDone",
  now: "stateNow",
  todo: "stateTodo",
  failed: "stateFailed",
} as const;

export function Timeline({ steps }: { steps: Step[] }) {
  const { language, t } = useLanguage();

  return (
    <ol>
      {steps.map((step, index) => (
        <li
          key={index}
          aria-current={step.state === "now" ? "step" : undefined}
          className="relative grid grid-cols-[1fr_auto] gap-x-3 pb-5.5 pl-8.5 last:pb-0"
        >
          <span
            aria-hidden
            className={cn(
              "absolute top-0.5 left-0 size-4.5 rounded-full border-2 transition-colors duration-500 motion-reduce:transition-none",
              DOT[step.state]
            )}
          />
          {index < steps.length - 1 && (
            // Đoạn đã đi qua mang màu tia sét của logo.
            <span
              aria-hidden
              className={cn(
                "absolute top-6 bottom-0.5",
                step.state === "done"
                  ? "left-[7.5px] w-[3px] bg-linear-to-b from-brand-cyan to-brand-blue"
                  : "left-2 w-0.5 bg-border"
              )}
            />
          )}
          <span
            className={cn(
              step.state === "todo" ? "text-muted-foreground" : "font-semibold",
              step.state === "failed" && "text-cancel"
            )}
          >
            {t(step.label, {
              usd: formatUsd(step.usd ?? 0, language),
              vnd: formatVnd(step.vnd ?? 0, language),
            })}
            <span className="sr-only">. {t(STATE_TEXT[step.state])}</span>
          </span>
          {step.time && (
            <time dateTime={step.time} className="text-muted-foreground">
              {formatStepTime(step.time, language)}
            </time>
          )}
          {(step.ref || step.note) && (
            <span className="col-span-full text-sm text-muted-foreground">
              {step.ref ? t("noteRef", { ref: step.ref }) : t(step.note!)}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
