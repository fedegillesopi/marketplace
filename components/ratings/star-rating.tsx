import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function StarRating({
  value,
  label,
  className,
}: {
  value: number;
  label: string;
  className?: string;
}) {
  const rounded = Math.round(value);
  return (
    <span role="img" aria-label={label} className={cn("inline-flex items-center gap-0.5", className)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden="true"
          strokeWidth={1}
          className={cn(
            "size-4",
            n <= rounded ? "fill-current text-primary-main" : "text-sand-line",
          )}
        />
      ))}
    </span>
  );
}
