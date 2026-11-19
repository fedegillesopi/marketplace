import type { LucideIcon } from "lucide-react";

export function StepList({
  steps,
}: {
  steps: { icon: LucideIcon; title: string; body: string }[];
}) {
  return (
    <ol className="flex flex-col">
      {steps.map((step, index) => {
        const Icon = step.icon;
        const last = index === steps.length - 1;
        return (
          <li key={step.title} className="relative flex gap-4 pb-8 last:pb-0">
            {!last && (
              <span
                aria-hidden="true"
                className="absolute start-5 top-11 h-[calc(100%-2.75rem)] w-px bg-sand-line"
              />
            )}
            <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary-main">
              <Icon className="size-5" strokeWidth={1} />
            </span>
            <div className="flex flex-col gap-1 pt-1">
              <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
                {String(index + 1).padStart(2, "0")}
              </p>
              <h3 className="text-lg font-semibold text-text-primary">{step.title}</h3>
              <p className="text-sm text-text-secondary md:text-base">{step.body}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
