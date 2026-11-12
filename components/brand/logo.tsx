import { cn } from "@/lib/utils";

type Tone = "light" | "dark";

interface LogoMarkProps {
  tone?: Tone;
  className?: string;
}

export function LogoMark({ tone = "light", className }: LogoMarkProps) {
  const onDark = tone === "dark";

  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={cn("size-8 shrink-0", className)}
    >
      <rect
        width="64"
        height="64"
        rx="16"
        className={onDark ? "fill-cream" : "fill-primary-main"}
      />
      <path
        d="M32 16 A16 16 0 1 1 16 32"
        fill="none"
        strokeWidth="5.5"
        strokeLinecap="round"
        className={onDark ? "stroke-primary-main" : "stroke-cream"}
      />
      <path
        d="M8.5 31 L23.5 31 L16 40.5 Z"
        className={onDark ? "fill-primary-main" : "fill-cream"}
      />
      <circle cx="32" cy="32" r="4.5" className="fill-saffron" />
    </svg>
  );
}

interface LogoProps {
  tone?: Tone;
  className?: string;
  markClassName?: string;
}

export function Logo({ tone = "light", className, markClassName }: LogoProps) {
  const onDark = tone === "dark";

  return (
    <span className={cn("inline-flex items-center gap-2 text-xl", className)}>
      <LogoMark tone={tone} className={markClassName} />
      <span
        dir="ltr"
        className="font-medium leading-none tracking-tight"
      >
        <span className={onDark ? "text-saffron" : "text-primary-main"}>
          uae
        </span>
        <span className={onDark ? "text-cream" : "text-primary-dark"}>
          resell
        </span>
      </span>
      <span className="sr-only">UAE Resell</span>
    </span>
  );
}
