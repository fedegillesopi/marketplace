import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function FeatureCard({
  icon: Icon,
  title,
  body,
  tone = "light",
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  tone?: "light" | "dark";
}) {
  const dark = tone === "dark";
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2 border p-6",
        dark
          ? "border-primary-main bg-primary-main text-cream"
          : "border-sand-line bg-others-white",
      )}
    >
      <span
        className={cn(
          "flex size-11 items-center justify-center rounded-1",
          dark ? "bg-primary-dark text-cream" : "bg-primary-light text-primary-main",
        )}
      >
        <Icon className="size-5" strokeWidth={1} />
      </span>
      <h3 className={cn("text-lg font-semibold", dark ? "text-cream" : "text-text-primary")}>
        {title}
      </h3>
      <p className={cn("text-sm md:text-base", dark ? "text-primary-light" : "text-text-secondary")}>
        {body}
      </p>
    </div>
  );
}
